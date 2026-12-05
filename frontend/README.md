# Synthetix · Front-end

Aplicação web do CTI Insights, em **Vue 3**. É por ela que o usuário entra no sistema, envia a planilha de clientes, vê os erros antes de qualquer gravação e acompanha os indicadores da carteira.

**No ar:** https://synthetix-cti.vercel.app (Vercel)

## Tecnologias

| Pacote | Versão | Uso |
|---|---|---|
| Vue | 3.5 | Interface, com Composition API e `<script setup>` |
| Vite | 8 | Servidor de desenvolvimento e build |
| Pinia | 4 | Estado global: sessão, planilha, contas pendentes e notificações |
| Vue Router | 4.6 | Rotas e controle de acesso por login e perfil |
| Axios | 1.20 | Comunicação com a API Java |
| Tailwind CSS | 4.3 | Estilos, com os tokens de cor definidos em `style.css` |
| Chart.js | 4.5 | Gráficos da tela **Gráficos** |
| SheetJS (`xlsx`) | 0.20.3 | Leitura de `.xlsx`, `.xls` e `.csv` no navegador e exportação de relatórios |

O SheetJS vem do CDN oficial (`https://cdn.sheetjs.com/xlsx-0.20.3/...`), não do registro do npm. O pacote no npm parou na versão 0.18.5, que tem falhas de segurança conhecidas e sem correção lá.

## O que esta camada faz

| Função | Onde |
|---|---|
| Cadastro e login. A conta nasce pendente e só entra depois que um administrador aprova | `pages/Cadastro.vue`, `pages/Login.vue`, `stores/authStore.js` |
| Leitura do `.xlsx`, `.xls` ou `.csv` (até 25 MB) e validação de cada linha, com o motivo de cada erro | `pages/Upload.vue`, `stores/uploadStore.js`, `dados/esquemaPlanilha.js` |
| Envio só das linhas válidas, primeiro para conferência (`POST /api/clientes/validar`) e depois para gravação (`POST /api/uploads/validadas`) | `stores/uploadStore.js` |
| Gráficos e indicadores do lote: total de clientes, faturamento, média, mediana, desvio padrão, gráficos, maiores clientes, testes estatísticos e análises em texto | `views/DashboardView.vue` |
| Relatórios: resultado da validação, histórico de lotes, comparação com o lote anterior, evolução e exportação em CSV, XLSX e PDF | `pages/Relatorio.vue`, `components/HistoricoProcessamentos.vue` |
| Gestão de contas (só `ADMIN`): aprovar, bloquear, reativar e promover a administrador | `pages/Usuarios.vue` |

### O front-end não acessa o banco

O navegador não tem nenhuma credencial do banco e não conversa com ele. Tudo passa pela API Java, que confere o token, o perfil e os dados antes de responder. Quem grava a planilha no banco é o ETL Python, chamado pela API Java.

### Por que validar no navegador, se o servidor valida de novo

A validação no navegador existe para a **usabilidade**: o usuário vê na hora, sem esperar o servidor, a linha do Excel, a coluna e o motivo de cada erro, corrige a planilha e só envia quando estiver tudo certo. As linhas com erro nem saem do navegador.

Ela **não substitui** a validação do servidor. Tudo o que roda no navegador pode ser alterado: alguém pode desligar o JavaScript, editar a store pelas ferramentas do navegador ou chamar a API direto, sem passar pela tela. Por isso a API Java confere todas as linhas de novo e recusa o pedido se encontrar qualquer problema. O front-end ajuda o usuário; quem garante os dados é o servidor.

## Estrutura

```
frontend/
├── index.html
├── vite.config.js            plugins do Vue e do Tailwind
├── vercel.json               manda todas as rotas para o index.html
├── planilhas-exemplo/        planilha de teste (fora do build)
└── src/
    ├── main.js               cria o app, registra Pinia e Router e liga o Axios à sessão
    ├── App.vue
    ├── style.css             Tailwind e tokens de cor, sombra e animação
    ├── router/
    │   └── index.js          rotas e guarda de navegação
    ├── services/
    │   └── api.js            instância do Axios, interceptadores e funções de cada rota
    ├── stores/
    │   ├── authStore.js      sessão: token, usuário e perfil
    │   ├── uploadStore.js    leitura, validação, envio e acompanhamento do lote
    │   ├── adminStore.js     contador de contas pendentes no menu
    │   └── notificacoes.js   avisos flutuantes de progresso, sucesso e erro
    ├── dados/
    │   ├── esquemaPlanilha.js  colunas, apelidos, dicionários e regras de validação
    │   ├── exportar.js         exportação em CSV e XLSX
    │   ├── lote.js             texto de cada status do lote
    │   └── painel.js           formatação de datas
    ├── composables/
    │   └── useLargura.js     largura de um elemento, para os gráficos em SVG
    ├── layouts/
    │   └── AppLayout.vue     menu lateral das telas logadas
    ├── pages/                Home, Login, Cadastro, Upload, Relatorio, Usuarios, NaoEncontrada
    ├── views/
    │   └── DashboardView.vue tela Gráficos
    ├── components/           componentes reutilizáveis
    │   └── graficos/         gráfico de área em SVG e cartão de gráfico
    └── assets/               logotipos e imagens
```

## Arquitetura

```mermaid
flowchart LR
    V["Telas<br/>pages/ e views/"] -->|"estado compartilhado"| S["Stores Pinia<br/>stores/"]
    S --> A["Service<br/>services/api.js"]
    V -->|"dados só da tela"| A
    A -->|"HTTPS + JSON<br/>Authorization: Bearer token"| B["API Java<br/>Spring Boot"]
    R["Vue Router<br/>router/index.js"] -.->|"logado e ehAdmin"| S
    C["Componentes<br/>components/"] --> V
    D["Regras<br/>dados/esquemaPlanilha.js"] --> S
```

- **Telas** (`pages/`, `views/`) montam a interface e reagem ao usuário. Não fazem requisição HTTP direto com o Axios.
- **Stores** (`stores/`) guardam o estado que mais de uma tela usa. A planilha lida na tela Upload, por exemplo, aparece também em Relatórios sem ser lida de novo.
- **Service** (`services/api.js`) é o único ponto que conhece o Axios, o endereço da API e o token.
- **Regras** (`dados/`) são funções JavaScript puras, sem Vue, que dá para testar isoladas.

Telas com dados que só elas usam (Gráficos, Usuários e o histórico de lotes) chamam o service direto, sem passar por uma store.

### Princípios

| Princípio | Como aparece no código |
|---|---|
| Separação de responsabilidades | A tela não sabe o endereço da API, a store não sabe desenhar e as regras da planilha não dependem do Vue |
| Componentização | `BaseChart` desenha todos os gráficos do dashboard; `KpiCard`, `StatusBadge`, `StatusConta` e `EtapasEnvio` se repetem entre telas |
| Estado centralizado | A sessão e a planilha ficam no Pinia; o token fica também no `localStorage`, para a sessão sobreviver ao recarregar a página |
| Configuração em um só lugar | Para incluir uma coluna nova na planilha, basta editar o `ESQUEMA` em `esquemaPlanilha.js`: a validação, a prévia e a exportação percorrem essa lista |

## Mapa dos arquivos por domínio

### Sessão e contas

| Arquivo | O que faz |
|---|---|
| `stores/authStore.js` | `login()`, `cadastrar()`, `entrar()` e `logout()`. Getters `logado` (token presente e não vencido), `ehAdmin` e `nomeExibicao` |
| `pages/Login.vue` | Formulário de login; avisa quando a sessão expirou ou a conta foi suspensa |
| `pages/Cadastro.vue` | Cria a conta com nome (o mesmo da coluna consultor da planilha), e-mail, matrícula e senha |
| `pages/Usuarios.vue` | Lista as contas, filtra por status e aprova, bloqueia, reativa ou promove a `ADMIN` |
| `stores/adminStore.js` | Conta as contas pendentes para o selo do menu |
| `components/StatusConta.vue` | Etiqueta colorida do status da conta |

### Planilha

| Arquivo | O que faz |
|---|---|
| `pages/Upload.vue` | Área de arrastar e soltar, prévia dos dados tratados, linhas com erro e botão de envio |
| `stores/uploadStore.js` | `carregar()` lê o arquivo, `validarNoServidor()` faz a conferência, `enviar()` grava e `acompanharLote()` consulta o lote a cada 2 segundos até o Python terminar (limite de 5 minutos) |
| `dados/esquemaPlanilha.js` | `ESQUEMA` (colunas e apelidos), dicionários de segmento e serviço, `tratarLinhas()` e `resumir()` |
| `components/EtapasEnvio.vue` | Etapas do envio: leitura, conferência no servidor, envio e processamento |

### Gráficos e relatórios

| Arquivo | O que faz |
|---|---|
| `views/DashboardView.vue` | Indicadores, cinco gráficos, maiores clientes, testes estatísticos e análises. Troca de lote pela caixa "Planilha (lote)" e atualiza sozinha a cada 5 segundos enquanto o lote está `PROCESSANDO` |
| `components/BaseChart.vue` | Gráfico de barra, barra horizontal, linha ou rosca com Chart.js; acompanha o tema claro e escuro |
| `components/KpiCard.vue` | Cartão com um indicador em destaque |
| `components/TestesEstatisticos.vue` | Resultado do Shapiro-Wilk e do qui-quadrado calculados pelo Python |
| `pages/Relatorio.vue` | Resultado da validação da planilha carregada e o histórico de lotes |
| `components/HistoricoProcessamentos.vue` | Lotes enviados, comparação com o lote anterior, evolução entre lotes e exportação CSV, XLSX e PDF (impressão do navegador) |
| `components/graficos/GraficoArea.vue` | Gráfico de área em SVG próprio, usado na evolução entre lotes |
| `dados/exportar.js` | Gera CSV e XLSX; protege células que começam com `=`, `+`, `-` ou `@` contra injeção de fórmula |

### Estrutura visual

| Arquivo | O que faz |
|---|---|
| `layouts/AppLayout.vue` | Menu lateral das telas logadas; no celular vira um botão de abrir e fechar |
| `components/Notificacoes.vue` + `stores/notificacoes.js` | Avisos flutuantes; os de erro ficam até o usuário fechar |
| `components/Header.vue`, `Footer.vue`, `Card3D.vue`, `MatrixRain.vue` | Página inicial |
| `components/StatusBadge.vue` | Etiqueta do status do lote: `PROCESSANDO`, `PROCESSADO` ou `ERRO` |

## Pinia

| Store | Estilo | Estado principal | Getters | Ações |
|---|---|---|---|---|
| `authStore` | Options (`state`, `getters`, `actions`) | `token`, `expiraEm`, `usuario`, `email`, `perfil`, `consultor` | `logado`, `ehAdmin`, `nomeExibicao` | `login`, `cadastrar`, `entrar`, `logout` |
| `uploadStore` | Setup (`ref` e `computed`) | `dadosBrutos`, `dadosValidos`, `dadosInvalidos`, `avisos`, `estado`, `validacaoServidor`, `lote` | `quantidadeValidas`, `quantidadeInvalidas`, `resumo`, `podeValidar`, `podeEnviar`, `etapaEtl` | `carregar`, `validarNoServidor`, `enviar`, `limpar` |
| `adminStore` | Setup | `pendentes` | | `atualizarPendentes` |
| `notificacoes` | Setup | `lista` | | `notificar`, `atualizar`, `remover`, `pausar`, `retomar` |

O botão de envio só é liberado quando `podeEnviar` é verdadeiro, ou seja, depois que o servidor aprovou as linhas em `POST /api/clientes/validar`.

## Axios (`services/api.js`)

| Peça | O que faz |
|---|---|
| `baseURL` | Vem de `VITE_API_URL`. Aceita o endereço com ou sem `/api` no final e acrescenta quando falta |
| Interceptador de requisição | Põe `Authorization: Bearer <token>` em toda chamada |
| Interceptador de resposta | Se a API responder `401` a uma chamada que levava token, encerra a sessão e volta para o login |
| `mensagemDeErro(erro)` | Transforma a resposta de erro da API (`{ mensagem, erro, campos }`) em uma frase para a tela |
| `uploadService` | `enviarValidadas()` e `listar()` |
| `adminService` | `listar(status)`, `alterarStatus()` e `alterarPerfil()` |
| `dashboardService` | `obter(loteId)` e `lotes()` |

Para não criar importação circular entre `api.js` e a store, o `main.js` entrega ao Axios as funções que leem o token e encerram a sessão, por meio de `configurarSessao()`.

## Rotas (`router/index.js`)

| Rota | Tela | Acesso |
|---|---|---|
| `/` | `Home` | Público |
| `/login` | `Login` | Só sem login (logado vai para `/upload`) |
| `/cadastro` | `Cadastro` | Só sem login |
| `/dashboard` | `DashboardView` (menu **Gráficos**) | Logado |
| `/upload` | `Upload` | Logado |
| `/relatorio` | `Relatorio` | Logado |
| `/usuarios` | `Usuarios` | Logado com perfil `ADMIN` (os demais vão para `/dashboard`) |
| qualquer outra | `NaoEncontrada` | Público |

As telas logadas ficam dentro do `AppLayout` e são carregadas sob demanda com `import()`. A guarda (`router.beforeEach`) só controla a navegação; quem protege os dados é a API, que exige o token em cada pedido.

## Validação da planilha

A primeira aba é lida; as demais são ignoradas e informadas na tela. O cabeçalho é reconhecido por apelidos, sem diferenciar acento, maiúsculas e pontuação: `codigo_cliente`, `Código Cliente` e `CODIGO CLIENTE` são a mesma coluna. Colunas fora do esquema são listadas como ignoradas.

| Coluna | Obrigatória | Regra no navegador |
|---|---|---|
| `codigo_cliente` | Sim | Fica em maiúsculas; código repetido na planilha é erro |
| `nome_cliente` | Sim | Nome próprio, mantendo "de", "da", "do" em minúsculas |
| `consultor` | Sim | Nome próprio: `ANA SOUZA` vira `Ana Souza` |
| `segmento` | Sim | Dicionário de sinônimos: `IND.`, `Industria` e `fabrica` viram `Indústria`. Fora do dicionário passa com aviso |
| `nivel_cliente` | Sim | Fica em maiúsculas; fora de A, B ou C é erro |
| `faturamento_anual` | Sim | Aceita `1850000`, `1.850.000,50` e `R$ 1.850.000,50`; negativo ou não numérico é erro |
| `servicos_contratados` | Sim | Separa por `;`, `,` ou `/`, padroniza pelo dicionário e tira repetidos. Serviço fora do dicionário passa com aviso |
| `data_contratacao` | Sim | `dd/mm/aaaa` ou data do Excel; data que não existe, como `31/02/2025`, é erro |
| `cidade` | Não | Nome próprio |
| `uf` | Não | Uma das 27 siglas do Brasil |

Os problemas são agrupados por tipo:

| Erros (a linha fica de fora) | Avisos (a linha segue) |
|---|---|
| Campos obrigatórios vazios | Espaços extras removidos |
| Registros duplicados | Textos padronizados |
| Dados fora do padrão | Valores fora do dicionário |
| Problemas na estrutura do arquivo (planilha vazia ou sem coluna obrigatória) | |

### Planilha de exemplo

[`planilhas-exemplo/dados.xlsx`](planilhas-exemplo/) fica fora de `src/` e de `public/`, então não entra no build. Ela tem 6 abas, e só a primeira (`upload_clientes`) é lida. Resultado esperado: **39 linhas lidas, 31 válidas e 8 com erro**.

| Erro | Linhas |
|---|---|
| Nível fora de A, B ou C | 2 (`F`), 38, 39 e 40 (`E`) |
| Campo obrigatório vazio | 32 (faturamento), 33 (serviços) e 34 (consultor) |
| Código repetido | 37 (`CTI035`, que já apareceu na linha 36) |

A planilha [`sample-data/dados.xlsx`](../sample-data/), na raiz, é a usada no teste de ponta a ponta: 36 linhas lidas, 32 válidas e 4 com erro.

### Leitura das células

A leitura usa `sheet_to_json(..., { header: 1, raw: true })`, e as duas opções importam:

- `header: 1` devolve uma matriz de linhas, em vez de objetos com os nomes do cabeçalho como chave. Assim, uma coluna chamada `__proto__` nunca vira chave de objeto.
- `raw: true` faz número chegar como número e data como `Date`. Com `raw: false`, o SheetJS formataria a célula no padrão americano (`"R$ 1,850,000.00"`, `"1/15/25"`) e a conversão falharia em todas as linhas. O CSV, que não tem tipo, continua chegando como texto e passa pelas mesmas regras.

## Interface

| Recurso | Como funciona |
|---|---|
| Tema claro e escuro | Segue o sistema operacional (`prefers-color-scheme`); os gráficos trocam de cor junto |
| Responsividade | Abaixo de 1024 px o menu lateral vira botão; tabelas largas ganham rolagem horizontal |
| Feedback | Cada operação abre uma notificação de progresso que vira sucesso, aviso ou erro com o motivo |
| Estados vazios | Sem planilha processada, a tela Gráficos explica a situação e leva para **Enviar planilha** |
| Cores | Definidas uma vez em `style.css` (`@theme`): `brand` para ações e destaques, `ok`, `alerta` e `erro` para os status, `ink` e `night` para texto e fundo nos dois temas |

## Configuração

Crie `frontend/.env` com o endereço da API Java:

```
VITE_API_URL=http://localhost:8080
```

Sem o arquivo, o padrão é `http://localhost:8080`. O `/api` é acrescentado quando falta. Variáveis `VITE_` entram no código no momento do build: ao trocar o endereço, reinicie o `npm run dev` ou gere o build de novo. Na Vercel, a variável fica no painel do projeto, com o endereço da API no Azure.

## Execução

```bash
cd frontend
npm install
npm run dev
```

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento em http://localhost:5173, com recarga automática |
| `npm run build` | Build de produção em `dist/` |
| `npm run preview` | Serve o `dist/` para conferir o build |

O `package.json` fica em `frontend/`, não na raiz: rodar `npm run dev` na raiz falha com `ENOENT`. A API Java precisa estar no ar para login, envio e gráficos.

## Deploy

Na Vercel, com **Root Directory** `frontend`, comando de build `npm run build` e saída `dist`. O `vercel.json` manda todas as rotas para o `index.html`, então abrir ou recarregar `/dashboard` direto não dá 404. No back-end, o endereço da Vercel precisa estar em `CORS_ORIGINS`.
