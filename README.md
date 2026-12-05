# Synthetix · CTI Insights

Projeto Integrador II do curso de Tecnologia em Análise e Desenvolvimento de Sistemas (SENAI "Roberto Mange"). A empresa parceira é a **Provedor CTI** (Cti Comunicação de Dados e Tecnologia LTDA). **Synthetix** é o nome da aplicação.

A CTI controla a carteira de clientes em planilhas preenchidas à mão. Por isso a mesma informação aparece escrita de vários jeitos ("IND.", "Industria", "INDUSTRIA"), alguns campos ficam em branco e não há nenhuma análise de segmentos, níveis A/B/C ou serviços.

O sistema recebe a planilha, valida e padroniza os dados, grava tudo em um banco PostgreSQL, calcula as estatísticas da carteira e mostra o resultado em gráficos. Só entram no banco as linhas válidas.

## Sistema no ar

| Camada | Endereço |
|---|---|
| Site (Vue, na Vercel) | https://synthetix-cti.vercel.app |
| API Java (Spring Boot, no Azure) | https://cti-api-fvd5gwgxcwczfqgn.brazilsouth-01.azurewebsites.net/api/health |
| ETL Python (FastAPI, no Azure): health check | https://cti-python-cygxedekbfb3h8dd.brazilsouth-01.azurewebsites.net/saude |
| ETL Python: documentação Swagger | https://cti-python-cygxedekbfb3h8dd.brazilsouth-01.azurewebsites.net/docs |
| ETL Python: documentação ReDoc | https://cti-python-cygxedekbfb3h8dd.brazilsouth-01.azurewebsites.net/redoc |

O banco é um **Azure Database for PostgreSQL**. Ele não tem endereço para abrir no navegador: só a API Java e o ETL Python se conectam a ele. Depois de um tempo parados, os serviços do Azure podem levar alguns segundos para responder ao primeiro pedido.

## Estrutura do repositório

| Pasta | O que tem | Documentação |
|---|---|---|
| [`frontend/`](frontend/) | Aplicação web em Vue 3: login, leitura e validação da planilha no navegador, envio, gráficos, relatórios e gestão de contas | [frontend/README.md](frontend/README.md) |
| [`backend/`](backend/) | API em Java 21 com Spring Boot: autenticação JWT, autorização por perfil, nova validação das linhas e chamada ao ETL Python | [backend/README.md](backend/README.md) |
| [`analytics-python/`](analytics-python/) | ETL em Python com FastAPI e pandas: limpa, padroniza, calcula as estatísticas, escreve as análises e grava no banco | [analytics-python/README.md](analytics-python/README.md) |
| [`database/`](database/) | `schema.sql` (estrutura das tabelas, gerada a partir das entidades do Java) e dois scripts de migração para bancos criados por versões anteriores | esta página |
| [`sample-data/`](sample-data/) | `dados.xlsx`: planilha fictícia para testar o sistema de ponta a ponta | esta página |
| [`.github/workflows/`](.github/workflows/) | Publicação automática da API Java e do ETL Python no Azure | esta página |

## Arquitetura

O navegador conversa só com a API Java. A API Java conversa com o ETL Python e com o banco. O ETL Python grava os dados da planilha no banco. O front-end nunca acessa o banco.

```mermaid
flowchart LR
    U(("Usuário")) --> F["Front-end<br/>Vue 3 · Vercel"]
    F -->|"HTTPS + JSON<br/>Authorization: Bearer JWT"| J["API Java<br/>Spring Boot · Azure"]
    J -->|"POST /etl<br/>X-ETL-Key"| P["ETL Python<br/>FastAPI · Azure"]
    J -->|"JPA: lê lotes e estatísticas,<br/>grava usuários"| DB[("PostgreSQL<br/>Azure")]
    P -->|"SQLAlchemy: grava lote, clientes,<br/>contratos e estatísticas"| DB

    classDef front fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef java fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef py fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef banco fill:#ffe4e6,stroke:#e11d48,color:#881337
    class F front
    class J java
    class P py
    class DB banco
```

| Camada | Responsabilidade | Grava no banco |
|---|---|---|
| Front-end | Ler a planilha, validar cada linha, mostrar os erros antes do envio, desenhar os gráficos | Nada. Não acessa o banco |
| API Java | Login, perfis e aprovação de contas, nova validação das linhas recebidas, chamada ao Python, leitura do dashboard | Tabela `usuario` (e o consultor ligado à conta). Os dados da planilha, não |
| ETL Python | Limpeza, padronização, estatística, análises em texto e gravação do lote | `upload_lote`, `cliente`, `consultor`, `segmento`, `servico`, `contrato`, `estatistica_lote` e `telemetria` |

### O caminho de uma planilha

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant F as Front-end (Vue)
    participant J as API Java
    participant P as ETL Python
    participant DB as PostgreSQL
    U->>F: escolhe o .xlsx
    F->>F: lê e valida cada linha no navegador
    F->>J: POST /api/clientes/validar (só as linhas válidas)
    J-->>F: 200 com as linhas padronizadas
    U->>F: confirma o envio
    F->>J: POST /api/uploads/validadas
    J->>J: valida tudo de novo
    J->>P: POST /etl + X-ETL-Key
    P->>DB: cria o lote (PROCESSANDO)
    P->>P: limpa, calcula e escreve as análises
    P->>DB: grava clientes, contratos e estatísticas (PROCESSADO)
    P-->>J: 200 {ok, loteId}
    J-->>F: 201 com o lote
    F->>J: GET /api/dashboard?loteId=
    J->>DB: lê o JSON das estatísticas
    J-->>F: indicadores para os gráficos
```

É um ETL: **extrair** (o Java entrega ao Python só as linhas válidas, em JSON), **transformar** (o Python limpa, padroniza e calcula) e **carregar** (o Python grava no banco). Se qualquer etapa do Python falhar, o lote fica com status `ERRO` e o motivo, e nada pela metade é gravado.

### Tabelas

```mermaid
erDiagram
    UPLOAD_LOTE ||--o{ CLIENTE : "origina"
    UPLOAD_LOTE ||--o| ESTATISTICA_LOTE : "gera"
    CONSULTOR ||--o{ CLIENTE : "atende"
    SEGMENTO ||--o{ CLIENTE : "classifica"
    CLIENTE ||--o{ CONTRATO : "possui"
    SERVICO ||--o{ CONTRATO : "compõe"
    CONSULTOR ||--o| USUARIO : "conta de"
```

A estrutura completa, com colunas e restrições, está em [`database/schema.sql`](database/schema.sql). Quem cria e atualiza as tabelas é o Hibernate, quando a API Java sobe (`spring.jpa.hibernate.ddl-auto=update`).

## Tecnologias

| Camada | Tecnologias |
|---|---|
| Front-end | Vue 3 (Composition API), Vite 8, Pinia, Vue Router 4, Axios, Tailwind CSS 4, Chart.js 4, SheetJS |
| Back-end | Java 21, Spring Boot 4.1, Spring Web MVC, Spring Security (OAuth2 Resource Server com JWT HS256), Spring Data JPA/Hibernate, Bean Validation, driver JDBC do PostgreSQL |
| Ciência de dados | Python 3.12, FastAPI, Uvicorn, Pydantic, pandas, NumPy, SciPy, SQLAlchemy, psycopg, python-dotenv, Matplotlib |
| Banco | PostgreSQL (Azure Database for PostgreSQL) |
| Hospedagem | Vercel (front-end) e Azure App Service (Java e Python), com deploy pelo GitHub Actions |

## Como rodar na sua máquina

**Pré-requisitos:** JDK 21 ou mais novo, Node.js 22 ou mais novo, Python 3.11 ou mais novo e acesso a um PostgreSQL (local, no Docker ou na nuvem).

Rode nesta ordem: **banco, Python, back-end e front-end**. O Python precisa estar no ar antes do envio da planilha, e o back-end cria as tabelas na primeira vez que sobe.

### 1. Banco

Use um PostgreSQL que você já tenha ou suba um com Docker:

```bash
docker run -d --name cti-postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=cti -p 5432:5432 postgres:17
```

Esse banco local já bate com os valores padrão do back-end (`localhost:5432`, banco `cti`, usuário e senha `postgres`). Para usar o banco do Azure, veja a configuração em [backend/README.md](backend/README.md#configuração).

### 2. ETL Python (porta 8000)

No Windows (PowerShell):

```powershell
cd analytics-python
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn api:app --port 8000
```

No Linux ou macOS, ative com `source .venv/bin/activate` e copie com `cp .env.example .env`. Preencha o `.env` com os dados do mesmo banco do back-end. Teste em http://localhost:8000/saude, que responde `{"status":"ok"}`.

### 3. Back-end (porta 8080)

```bash
cd backend
./mvnw spring-boot:run
```

No Windows, use `.\mvnw.cmd spring-boot:run`. Teste em http://localhost:8080/api/health. Para criar o primeiro administrador, defina `ADMIN_EMAIL` e `ADMIN_PASSWORD` antes de subir (veja [backend/README.md](backend/README.md#configuração)).

### 4. Front-end (porta 5173)

```bash
cd frontend
npm install
npm run dev
```

Abra http://localhost:5173, crie uma conta em `/cadastro`, aprove-a com o administrador na tela **Usuários** e envie a planilha [`sample-data/dados.xlsx`](sample-data/).

### Resultado esperado com a planilha de exemplo

| Etapa | Resultado |
|---|---|
| Validação no navegador | 36 linhas lidas, 32 válidas e 4 com erro (3 campos obrigatórios vazios e 1 código repetido) |
| Lote gravado pelo Python | Status `PROCESSADO`, 32 clientes, 61 contratos, 6 segmentos, 4 consultores e 6 serviços |
| Indicadores | Faturamento total de R$ 72.360.000,00 e média de R$ 2.261.250,00 |

## Variáveis de ambiente

Senhas e chaves ficam só no `.env` local e nas configurações do Azure e da Vercel, nunca no Git.

| Camada | Variáveis | Detalhes |
|---|---|---|
| Front-end | `VITE_API_URL` | [frontend/README.md](frontend/README.md#configuração) |
| Back-end | `DB_URL` ou `DB_HOST`/`DB_PORT`/`DB_NAME`/`DB_SSLMODE`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`, `JWT_VALIDADE`, `CORS_ORIGINS`, `ETL_URL`, `ETL_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `LOGIN_TENTATIVAS`, `LOGIN_BLOQUEIO` | [backend/README.md](backend/README.md#configuração) |
| ETL Python | `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSLMODE`, `ETL_API_KEY` | [analytics-python/README.md](analytics-python/README.md#configuração) |

`ETL_KEY` (back-end) e `ETL_API_KEY` (Python) precisam ter o mesmo valor: é a chave que o Java manda no cabeçalho `X-ETL-Key`.

## Deploy

| Camada | Onde | Como publica |
|---|---|---|
| Front-end | Vercel, com **Root Directory** `frontend` | A cada push na `main`. `VITE_API_URL` aponta para a API Java terminada em `/api` |
| API Java | Azure App Service (Linux, Java SE 21), app `cti-api` | [`main_cti-api.yml`](.github/workflows/main_cti-api.yml): `mvn -f backend/pom.xml clean package` e publica o jar |
| ETL Python | Azure App Service (Linux, Python 3.12), app `cti-python` | [`main_cti-python.yml`](.github/workflows/main_cti-python.yml): publica `analytics-python/`. Inicialização: `python -m uvicorn api:app --host 0.0.0.0 --port 8000` |
| Banco | Azure Database for PostgreSQL | Conexão com `sslmode=require`. O firewall libera os dois App Services |

## Testes

| Camada | Como testar |
|---|---|
| Back-end | `cd backend` e `./mvnw test`. Usa H2 em memória e um servidor HTTP falso no lugar do Python, então não precisa de PostgreSQL nem do ETL no ar |
| ETL Python | No Swagger (`/docs`), `POST /testar` com o conteúdo de `analytics-python/amostras/clientes.json`: deve dar 2 clientes e média de R$ 1.135.000,00, sem gravar nada |
| Ponta a ponta | Enviar `sample-data/dados.xlsx` pelo site e conferir a tabela de resultado esperado acima |

## Bancos criados por versões anteriores

Um banco novo já nasce certo. Os scripts abaixo só servem para bancos antigos e devem ser rodados uma vez, com o back-end desligado:

- [`database/migracao-01-nomes-das-tabelas.sql`](database/migracao-01-nomes-das-tabelas.sql) renomeia `clientes`, `contratos`, `consultores` e `servicos` para os nomes no singular, sem perder dados.
- [`database/migracao-02-python-grava-o-lote.sql`](database/migracao-02-python-grava-o-lote.sql) renomeia `usuarios` para `usuario`, cria a tabela `segmento`, cria `linhas_com_aviso` no lote e apaga a antiga `upload_linha`.

## Dados e privacidade (LGPD)

- As planilhas deste repositório são **fictícias**. Os dados reais da CTI são confidenciais, usados só para fins acadêmicos, e não podem ser commitados nem publicados.
- As senhas ficam guardadas só como hash BCrypt, e a senha nunca sai em nenhuma resposta da API.
- Todas as telas com dados exigem login, as contas novas dependem de aprovação de um administrador e bloquear uma conta tira o acesso na hora.
- A API só aceita chamadas dos endereços do front-end configurados em `CORS_ORIGINS`.
