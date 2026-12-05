# Synthetix · Ciência de dados (ETL em Python)

Serviço em **Python com FastAPI** responsável pelo ETL do CTI Insights. Recebe da API Java as linhas já validadas, limpa e padroniza os dados, calcula as estatísticas da carteira, escreve as análises em texto e grava tudo no PostgreSQL. O dashboard do front-end mostra o que este serviço gravou.

| | Produção (Azure App Service) | Local |
|---|---|---|
| Health check | https://cti-python-cygxedekbfb3h8dd.brazilsouth-01.azurewebsites.net/saude | http://localhost:8000/saude |
| Swagger UI | https://cti-python-cygxedekbfb3h8dd.brazilsouth-01.azurewebsites.net/docs | http://localhost:8000/docs |
| ReDoc | https://cti-python-cygxedekbfb3h8dd.brazilsouth-01.azurewebsites.net/redoc | http://localhost:8000/redoc |

O health check responde `{"status":"ok"}`. O Swagger permite testar as rotas pelo navegador; o ReDoc mostra a especificação com os modelos de dados.

## Tecnologias

| Pacote (`requirements.txt`) | Uso |
|---|---|
| FastAPI | Rotas da API e documentação automática (`/docs` e `/redoc`) |
| Uvicorn | Servidor que mantém a API no ar |
| Pydantic | Valida o corpo do `POST /etl` (modelo `Pedido`) |
| pandas | Tabela de clientes, limpeza e agrupamentos |
| NumPy | Base numérica do pandas e do SciPy |
| SciPy | Correlação de Pearson e Spearman, Shapiro-Wilk e qui-quadrado |
| SQLAlchemy | Conexão e gravação no PostgreSQL, com transação |
| psycopg | Driver do PostgreSQL usado pelo SQLAlchemy |
| python-dotenv | Lê o `.env` com os dados do banco |
| Matplotlib | Gráficos do relatório gerado em arquivo (`relatorio.py`) |

## Pipeline

```mermaid
flowchart TD
    J["API Java<br/>POST /etl + X-ETL-Key"] --> A["api.py<br/>confere a chave e o corpo"]
    A --> M["main.py<br/>processar_lote()"]
    M --> L1["banco.py<br/>criar_lote(): status PROCESSANDO"]
    L1 --> T["limpeza.py<br/>tratar(): limpa, padroniza e descarta"]
    T --> C["analise.py<br/>calcular(): indicadores"]
    C --> TE["testes_estatisticos.py<br/>Shapiro-Wilk e qui-quadrado"]
    C --> I["insights.py<br/>gerar_insights(): frases"]
    TE --> G
    I --> G["banco.py<br/>gravar_resultado(): uma transação"]
    G --> P["Lote PROCESSADO"]
    G --> DB[("PostgreSQL")]
    T -. "falha" .-> E["banco.py<br/>marcar_erro(): lote ERRO com o motivo"]
    C -. "falha" .-> E
    G -. "falha" .-> E
    P --> R["200 {ok: true, loteId}"]
    E --> R5["500 Falha no ETL"]
```

### O lote

Cada planilha enviada vira um **lote** na tabela `upload_lote`:

1. `criar_lote()` grava o lote com status **PROCESSANDO**, o nome do arquivo e as contagens de linhas recebidas, válidas, inválidas e com aviso.
2. `tratar()` e `calcular()` rodam em memória, com pandas.
3. `gravar_resultado()` grava consultores, segmentos, serviços, clientes, contratos e o JSON das estatísticas **em uma única transação**, e muda o lote para **PROCESSADO**. Se algo falhar no meio, nada dessa etapa fica gravado.
4. Se qualquer etapa falhar, `marcar_erro()` muda o lote para **ERRO** com o motivo, e a API responde `500`. O dashboard mostra o motivo ao usuário.
5. `registrar_telemetria()` grava na tabela `telemetria` dois eventos por lote: `UPLOAD_PLANILHA` (lote criado) e `EXECUCAO_SCRIPT` (sucesso ou falha, com a duração em milissegundos).

## Limpeza e padronização (`limpeza.py`)

As linhas chegam da API Java já validadas e padronizadas. A limpeza do Python é uma segunda barreira: aplica as próprias regras e descarta o que não serve, para que um pedido feito direto ao `/etl` não grave dado errado.

O nome das colunas é aceito em `snake_case` (`codigo_cliente`) ou `camelCase` (`codigoCliente`). Colunas que faltam viram vazias.

| Dado | Regra | Antes | Depois |
|---|---|---|---|
| Todos os textos | Tira espaços nas pontas e espaços repetidos; texto vazio vira nulo | `"  ANA   SOUZA "` | `"ANA SOUZA"` |
| Consultor | Nome próprio, com as preposições "de", "da", "do", "das", "dos" e "e" em minúsculas | `"ANA SOUZA"`, `"maria da silva"` | `"Ana Souza"`, `"Maria da Silva"` |
| Segmento | Compara sem acento, sem maiúsculas e sem pontuação contra o dicionário de sinônimos | `"IND."`, `"Comercio"`, `"TI"` | `"Indústria"`, `"Comércio"`, `"Tecnologia"` |
| Serviços | Separa por `;`, padroniza pelo dicionário e tira repetidos; serviço desconhecido vira nome próprio | `" internet dedicada ; FIREWALL;Firewall"` | `["Internet Dedicada", "Firewall"]` |
| Faturamento | Tira `R$` e espaços e entende ponto de milhar e vírgula decimal | `"R$ 1.850.000,50"`, `"1850000.50"` | `1850000.5` |
| Data | Aceita `aaaa-mm-dd` e `dd/mm/aaaa`; data inexistente vira nula | `"15/01/2025"`, `"31/02/2025"` | `2025-01-15`, nula |
| Código e nível | Maiúsculas | `"cti004"`, `"b"` | `"CTI004"`, `"B"` |
| UF | Maiúsculas se tiver 2 letras; caso contrário vira nula | `"sp"`, `"São Paulo"` | `"SP"`, nula |

### Dicionários

| Segmento oficial | Sinônimos aceitos (já sem acento e pontuação) |
|---|---|
| Indústria | `ind`, `industria`, `industrial` |
| Comércio | `com`, `comercio` |
| Serviços | `serv`, `servico`, `servicos` |
| Saúde | `saude` |
| Educação | `edu`, `educacao` |
| Tecnologia | `tec`, `ti`, `tecnologia` |

Serviços oficiais: Internet Dedicada, Link Empresarial, Firewall, Backup, MPLS e Cloud.

### Regras de descarte

Uma linha é recusada, e não entra no banco, quando:

| Regra | Motivo registrado |
|---|---|
| Campo obrigatório vazio ou impossível de converter (código, nome, consultor, segmento, nível, faturamento, serviços, data) | `faturamento_anual: vazio ou inválido` |
| Segmento fora do dicionário | `segmento: 'Agro' não reconhecido` |
| Nível diferente de A, B ou C | `nivel_cliente: 'E' fora de A/B/C` |
| Faturamento negativo | `faturamento_anual: negativo` |
| Código repetido (fica a primeira ocorrência) | `codigo_cliente: duplicado` |

Quando há linhas recusadas nesta etapa, a mensagem do lote informa quantas: "ETL concluído: N clientes tratados, M linhas recusadas na limpeza."

## Estatística (`analise.py` e `testes_estatisticos.py`)

`calcular()` recebe a tabela tratada e devolve o JSON que vai para `estatistica_lote.resultado`. É esse JSON que a API Java entrega ao dashboard.

### Medidas do faturamento anual

| Medida | Campo no JSON | Como é calculada |
|---|---|---|
| Total de clientes | `resumo.totalClientes` | Linhas tratadas |
| Faturamento total | `resumo.faturamentoTotal` | Soma |
| Média | `resumo.media` | `mean()` |
| Mediana | `resumo.mediana` | `median()` |
| Desvio padrão | `resumo.desvioPadrao` | Desvio amostral, `std(ddof=1)` (exige 2 clientes ou mais) |
| Mínimo e máximo | `resumo.minimo`, `resumo.maximo` | `min()` e `max()`. A **amplitude** é `maximo - minimo` e não é gravada como campo próprio |
| Quartis | `resumo.q1`, `resumo.q3` | `quantile(0.25)` e `quantile(0.75)` |
| Coeficiente de variação | `resumo.coeficienteVariacao` | Desvio padrão dividido pela média: quanto maior, mais desigual a carteira |
| Mais frequentes | `segmentoMaisFrequente`, `nivelMaisFrequente`, `servicoMaisContratado` | Moda |
| Serviços por cliente | `mediaServicosPorCliente` | Média da quantidade de serviços |

### Agrupamentos

| Campo | O que traz |
|---|---|
| `porSegmento`, `porNivel`, `porConsultor` | Clientes, % dos clientes, faturamento total, % do faturamento, média, mediana, desvio padrão, mínimo e máximo de cada grupo |
| `porServico` | Clientes que contrataram (`contratos`), % dos clientes e faturamento médio |
| `porMes` | Contratações, faturamento e total acumulado em cada mês, incluindo os meses sem contratação |
| `topClientes` | Os 5 maiores faturamentos |
| `qualidade` | Linhas recebidas, válidas e inválidas, quantas correções de segmento, consultor e nível e a lista "grafia original → segmento oficial" |

### Testes estatísticos

| Teste | Variáveis | Interpretação |
|---|---|---|
| Correlação de **Pearson** e **Spearman** | Quantidade de serviços × faturamento | Força: forte se \|r\| ≥ 0,7, moderada se \|r\| ≥ 0,4, fraca abaixo disso. Exige 3 clientes ou mais |
| **Shapiro-Wilk** | Faturamento | Com p ≥ 0,05 o faturamento pode ser tratado como normal; abaixo disso, a mediana descreve melhor o cliente típico |
| **Qui-quadrado** de independência | Segmento × nível | Com p < 0,05 a classificação A/B/C muda conforme o segmento. Avisa quando mais de 20% das frequências esperadas são menores que 5 |

### Análises em texto (`insights.py`)

Frases em português geradas a partir dos números, mostradas no dashboard em "O que os dados mostram":

- o segmento com a maior carteira;
- a comparação entre média e mediana (se a média passa a mediana em mais de 10%, poucos clientes grandes puxam a média para cima);
- a participação dos clientes nível A no faturamento;
- o consultor com maior faturamento sob gestão;
- o serviço mais contratado;
- o pico de contratações por mês;
- a força e o sentido da correlação, e as conclusões do Shapiro-Wilk e do qui-quadrado.

## Gravação (`banco.py`)

Único módulo que acessa o banco.

| Tabela | O que grava |
|---|---|
| `upload_lote` | O lote, o status e a mensagem |
| `consultor`, `segmento`, `servico` | Só os nomes novos (`INSERT ... ON CONFLICT (nome) DO NOTHING`); os que já existem são reaproveitados |
| `cliente` | Um registro por linha tratada, ligado ao lote, ao consultor e ao segmento |
| `contrato` | Um registro por serviço do cliente, com a data de contratação |
| `estatistica_lote` | O JSON completo de `calcular()` |
| `telemetria` | Eventos de cada execução; uma falha aqui não derruba o lote |

As tabelas são criadas pela API Java (Hibernate) na primeira vez que ela sobe. O Python só insere e atualiza.

## API (`api.py`)

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/saude` | Confere se o serviço está no ar |
| `POST` | `/etl` | Processa e grava um lote. Chamada pela API Java |
| `POST` | `/testar` | Limpa e calcula uma lista de linhas e devolve o JSON de indicadores, **sem gravar** |
| `GET` | `/lotes` | Lista `id`, `arquivo_nome` e `status` dos lotes gravados |

`/etl` e `/lotes` exigem o cabeçalho `X-ETL-Key` igual a `ETL_API_KEY`. Se `ETL_API_KEY` estiver vazia, a chave não é exigida.

### `POST /etl`

```json
{
  "arquivoNome": "dados.xlsx",
  "recebidas": 36,
  "invalidas": 4,
  "comAviso": 20,
  "linhas": [
    {
      "linha": 1,
      "codigo_cliente": "CTI001",
      "nome_cliente": "Metalúrgica Horizonte",
      "consultor": "Ana Souza",
      "segmento": "Indústria",
      "nivel_cliente": "A",
      "faturamento_anual": 1850000.00,
      "servicos_contratados": "Internet Dedicada;Firewall",
      "data_contratacao": "2025-01-15",
      "cidade": "Campinas",
      "uf": "SP"
    }
  ]
}
```

| Status | Quando |
|---|---|
| `200` | Lote processado e gravado: `{"ok": true, "loteId": 12}` |
| `401` | `X-ETL-Key` ausente ou errada |
| `422` | Lista de linhas vazia, ou corpo fora do modelo `Pedido` |
| `500` | Falha no processamento; o lote fica com `ERRO` e o motivo |

## Estrutura

| Arquivo | Responsabilidade |
|---|---|
| `api.py` | Rotas, modelo `Pedido` e conferência da chave |
| `main.py` | `processar_lote()`: coordena o lote do começo ao fim |
| `limpeza.py` | `tratar()`: limpeza, padronização e descarte |
| `analise.py` | `calcular()`: indicadores e agrupamentos |
| `testes_estatisticos.py` | Shapiro-Wilk e qui-quadrado |
| `insights.py` | `gerar_insights()`: frases de análise |
| `banco.py` | Conexão, lote, gravação, erro e telemetria |
| `config.py` | Lê o `.env` e monta o endereço de conexão |
| `testar_conexao.py` | Testa o acesso ao banco |
| `relatorio.py` + `graficos.py` | Relatório em arquivo, sem banco: JSON de indicadores, JSON de insights e 4 gráficos |
| `amostras/clientes.json` | 2 linhas de exemplo para o `/testar` |
| `amostras/lote_exemplo.json` | Lote de exemplo para o `relatorio.py` |
| `output/` | Saída do `relatorio.py` |

## Configuração

Copie `.env.example` para `.env` (o `.env` fica fora do Git) e preencha:

| Variável | Para quê | Padrão |
|---|---|---|
| `DB_HOST` | Servidor do banco. No Azure: `SEU-SERVIDOR.postgres.database.azure.com` | `localhost` |
| `DB_PORT` | Porta | `5432` |
| `DB_NAME` | Nome do banco (o mesmo da API Java) | `ctiinsights` |
| `DB_USER`, `DB_PASSWORD` | Credenciais | `cti`, `cti123` |
| `DB_SSLMODE` | `require` no Azure e em qualquer banco na nuvem | `prefer` |
| `ETL_API_KEY` | Chave exigida em `X-ETL-Key`; igual ao `ETL_KEY` da API Java | vazia (sem chave) |

## Execução

No Windows (PowerShell):

```powershell
cd analytics-python
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn api:app --port 8000
```

No Linux ou macOS, ative com `source .venv/bin/activate` e copie com `cp .env.example .env`. O serviço sobe em http://localhost:8000. Para a API Java chamá-lo, o `ETL_URL` dela precisa apontar para `http://localhost:8000/etl`.

## Testes

| Teste | Como | Resultado esperado |
|---|---|---|
| Conexão com o banco | `python testar_conexao.py` | "Conectou!", a versão do PostgreSQL e a quantidade de lotes. Se as tabelas ainda não existem, avisa para subir a API Java uma vez |
| Cálculo sem gravar | No Swagger, `POST /testar` com o conteúdo de `amostras/clientes.json` | 2 clientes, média e mediana de R$ 1.135.000,00; `IND.` vira `Indústria` e `carlos lima` vira `Carlos Lima` |
| Relatório em arquivo | `python relatorio.py` | `output/indicadores.json`, `output/insights.json` e 4 gráficos em `output/graficos/` (contratações por mês, dispersão serviços × faturamento, histograma e boxplot por segmento) |
| Ponta a ponta | Enviar `sample-data/dados.xlsx` pelo site | Lote `PROCESSADO` com 32 clientes, 61 contratos, 6 segmentos, 4 consultores, 6 serviços, faturamento total de R$ 72.360.000,00 e média de R$ 2.261.250,00 |

## Deploy

O workflow [`.github/workflows/main_cti-python.yml`](../.github/workflows/main_cti-python.yml) publica a pasta `analytics-python/` no App Service `cti-python` (Linux, Python 3.12) a cada push na `main`. Comando de inicialização: `python -m uvicorn api:app --host 0.0.0.0 --port 8000`. No painel do Azure ficam `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSLMODE=require` e `ETL_API_KEY`.
