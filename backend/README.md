# Synthetix · Back-end

API do CTI Insights, em **Java 21 com Spring Boot**. Fica entre o front-end e o ETL Python e cuida de três coisas: quem pode entrar, se os dados recebidos estão corretos e a chamada ao Python, que processa e grava a planilha.

**No ar:** https://cti-api-fvd5gwgxcwczfqgn.brazilsouth-01.azurewebsites.net (Azure App Service). Teste rápido: [`/api/health`](https://cti-api-fvd5gwgxcwczfqgn.brazilsouth-01.azurewebsites.net/api/health) responde `{"status":"ok"}`.

## Tecnologias

| Biblioteca (`pom.xml`) | Uso |
|---|---|
| Java 21 | Linguagem; `record` para DTOs e configuração |
| Spring Boot 4.1 (`spring-boot-starter-parent` 4.1.1) | Base da aplicação e versões compatíveis de todas as bibliotecas |
| Spring Web MVC (`spring-boot-starter-webmvc`) | Controllers REST e servidor Tomcat embutido |
| Spring Security (`spring-boot-starter-security`) | Autenticação, autorização por perfil, CORS e BCrypt |
| OAuth2 Resource Server (`spring-boot-starter-security-oauth2-resource-server`) | Emite e confere o token JWT (HS256) com a biblioteca Nimbus JOSE + JWT |
| Spring Data JPA / Hibernate (`spring-boot-starter-data-jpa`) | Entidades, repositórios e criação das tabelas |
| Bean Validation (`spring-boot-starter-validation`) | Validação declarativa dos DTOs: `@NotBlank`, `@Email`, `@Pattern`, `@PositiveOrZero`... |
| Driver JDBC do PostgreSQL (`org.postgresql:postgresql`) | Conexão com o banco |
| `java.net.http.HttpClient` (JDK) | Chamada HTTP ao ETL Python |
| H2 (só nos testes) | Banco em memória para rodar os testes sem PostgreSQL |

## O que esta camada faz

| # | Função | Como |
|---|---|---|
| 1 | **Autenticação** | Cadastro com senha em BCrypt, login que devolve um token JWT, limite de tentativas de senha errada |
| 2 | **Autorização** | Perfis `USER` e `ADMIN` dentro do token; contas `PENDENTE`, `APROVADO` ou `BLOQUEADO`, conferidas a cada pedido |
| 3 | **Validação no servidor** | Cada linha da planilha passa de novo pelas regras do DTO e pelo `ClienteValidacaoService` |
| 4 | **Chamada ao Python** | O `PythonEtlService` envia as linhas válidas para `POST /etl` e espera o lote ficar pronto |
| 5 | **Leitura do dashboard** | Devolve ao front o JSON de estatísticas que o Python gravou |

### Regra de ouro: nunca confiar no cliente

O front-end já valida a planilha, mas tudo o que roda no navegador pode ser alterado ou contornado chamando a API direto. Por isso a API **valida tudo de novo**, sem levar em conta o que o front já conferiu:

- o token é conferido em toda rota protegida, e o perfil vem do token assinado, não de um campo enviado pelo navegador;
- a cada pedido, o `ContaLiberadaFilter` consulta o banco para saber se a conta continua aprovada. Bloquear uma conta tira o acesso na hora, mesmo com o token ainda válido;
- cada linha recebida passa pelas anotações do `ClienteDTO` e pelas regras do `ClienteValidacaoService`. Se uma linha falhar, o pedido inteiro é recusado e a resposta aponta a posição e o campo.

### Quem grava o quê

**Os dados da planilha são gravados só pelo Python.** No fluxo do upload, o Java valida e encaminha: não grava cliente, contrato, lote nem estatística.

| Tabela | Quem grava |
|---|---|
| `usuario` | Java (cadastro, aprovação, perfil) |
| `consultor` | Java, ao ligar a conta ao nome do consultor no cadastro; Python, ao gravar os clientes do lote |
| `upload_lote`, `cliente`, `segmento`, `servico`, `contrato`, `estatistica_lote`, `telemetria` | Python, a cada planilha processada |

O Java também lê `upload_lote` e `estatistica_lote` para o dashboard. As rotas `/api/clientes` e `/api/contratos` formam um cadastro manual, fora do fluxo da planilha: os clientes criados por elas ficam sem lote e não entram nos gráficos.

As tabelas são criadas e atualizadas pelo Hibernate quando a API sobe (`spring.jpa.hibernate.ddl-auto=update`), a partir das entidades do pacote `model`. O arquivo [`database/schema.sql`](../database/schema.sql) é o retrato dessa estrutura.

## Arquitetura

O código fica em `src/main/java/br/com/cti/insights/` e segue a arquitetura em camadas: cada pacote tem uma responsabilidade, e uma camada só chama a de baixo.

```
backend/
├── pom.xml
├── mvnw, mvnw.cmd                         Maven Wrapper (não precisa instalar o Maven)
└── src/
    ├── main/
    │   ├── java/br/com/cti/insights/
    │   │   ├── CtiApplication.java        método main
    │   │   ├── controller/                rotas HTTP e tratamento de erros
    │   │   ├── service/                   regras de negócio
    │   │   ├── repository/                acesso ao banco (Spring Data JPA)
    │   │   ├── model/                     entidades e enums
    │   │   ├── dto/                       formato do JSON que entra e sai
    │   │   ├── exception/                 exceções próprias
    │   │   ├── config/                    segurança, JWT, CORS e configurações
    │   │   └── validacao/                 anotação de validação própria
    │   └── resources/
    │       ├── application.properties
    │       └── application-local.properties.exemplo
    └── test/                              testes com H2 em memória
```

| Pacote | Papel |
|---|---|
| `controller` | Recebe o pedido HTTP, aciona o service e devolve a resposta com o status certo. Não tem regra de negócio |
| `service` | Regras de negócio: cadastro, login, validação e padronização das linhas, chamada ao Python, leitura do dashboard |
| `repository` | Interfaces do Spring Data JPA; as consultas saem do nome do método (`findByEmailIgnoreCase`, `findTop20ByOrderByIdDesc`) |
| `model` | Entidades JPA que representam as tabelas, e os enums `Perfil`, `StatusUsuario`, `StatusLote` e `NivelCliente` |
| `dto` | `record`s com o formato do JSON e as anotações de validação. A senha nunca aparece em DTO de saída |
| `exception` | Uma exceção para cada situação de erro, traduzida em resposta HTTP pelo `ErroHandler` |
| `config` | `SecurityConfig` (rotas, JWT, CORS, BCrypt), `ContaLiberadaFilter`, `AdminInicial` e `AppProperties` |

```mermaid
flowchart LR
    F["Front-end"] -->|"HTTP + JSON + JWT"| SEC["Spring Security<br/>JWT + ContaLiberadaFilter"]
    SEC --> C["controller"]
    C --> S["service"]
    S --> R["repository"]
    R --> DB[("PostgreSQL")]
    S -->|"POST /etl"| P["ETL Python"]
    P --> DB
    C -.->|"exceções"| E["ErroHandler"]
    E -.->|"JSON de erro"| F
```

### Fluxo do upload

```mermaid
sequenceDiagram
    participant F as Front (Vue)
    participant C as UploadController
    participant U as UploadService
    participant V as ClienteValidacaoService
    participant P as PythonEtlService
    participant Py as Python /etl
    F->>C: POST /api/uploads/validadas (JWT)
    C->>U: registrar(arquivo, recebidas, comAviso, linhas)
    U->>U: extensão, colunas obrigatórias e Bean Validation em cada linha
    U->>V: validarEPreparar(linhas)
    V-->>U: linhas padronizadas (ou erro de código repetido)
    U->>P: enviar(só as linhas válidas)
    P->>Py: POST /etl + X-ETL-Key
    Py-->>P: 200 {ok: true, loteId}
    P-->>U: loteId
    U-->>C: lote lido do banco
    C-->>F: 201 com o lote
```

O Java espera o Python terminar (até 5 minutos). Se o Python estiver fora do ar, a resposta é `503` e nada é gravado. Se ele responder com erro, a resposta é `502`; quando o erro aconteceu no meio do processamento, o lote fica com status `ERRO` e o motivo.

### Padrões usados

| Padrão | Onde |
|---|---|
| **Injeção de dependência pelo construtor** | Todo controller e service recebe as dependências no construtor e guarda em campos `final`. Não há `@Autowired` em campo, o que deixa a classe testável e as dependências explícitas |
| **DTOs com `record`** | `ClienteDTO`, `UsuarioRequest`, `LoginRequest`, `LoginResponse`, `UsuarioDTO`, `UploadLoteDTO`, `DashboardDTO`... São imutáveis e carregam as anotações de validação. Os de saída têm um método `de(entidade)` que escolhe o que sai, e a senha nunca sai |
| **Tratamento centralizado de erros** | O `ErroHandler` (`@RestControllerAdvice`) converte cada exceção em uma resposta JSON com o status certo. Nenhum controller tem `try/catch` |
| **Configuração tipada** | `AppProperties` é um `record` com `@ConfigurationProperties(prefix = "app")`, lido do `application.properties` |
| **Transações** | Services de leitura com `@Transactional(readOnly = true)`; os métodos que gravam abrem a própria transação |

## Mapa das classes

### Autenticação e contas

| Classe | O que faz |
|---|---|
| `controller/AuthController` | `POST /api/auth/register`, `POST /api/auth/login` e `GET /api/auth/me` |
| `controller/AdminUsuarioController` | Lista contas por status e altera status e perfil (só `ADMIN`) |
| `controller/UsuarioController` | CRUD completo de usuários (só `ADMIN`) |
| `service/UsuarioService` | Cadastro (conta nasce `PENDENTE`), login, aprovação, bloqueio e perfil. Ninguém altera a própria conta |
| `service/TokenService` | Monta o JWT com e-mail, nome, perfil e consultor, assinado em HS256 |
| `service/TentativasLoginService` | Bloqueia o login de um e-mail depois de 5 senhas erradas seguidas, por 15 minutos |
| `service/CatalogoService` | Busca ou cria consultor, segmento e serviço pelo nome; confere matrícula repetida |
| `config/SecurityConfig` | Rotas públicas e protegidas, codificador e decodificador JWT, perfis, CORS e BCrypt |
| `config/ContaLiberadaFilter` | Recusa com `401` o token de uma conta que deixou de estar aprovada |
| `config/AdminInicial` | Ao subir, garante a conta de `ADMIN_EMAIL` como administrador aprovado |
| `validacao/CabeNoBcrypt` | Recusa senha que passa de 72 bytes, o limite do BCrypt |
| `model/Usuario`, `Perfil`, `StatusUsuario` + `repository/UsuarioRepository` | Tabela `usuario` |

### Upload

| Classe | O que faz |
|---|---|
| `controller/ClienteValidacaoController` | `POST /api/clientes/validar`: valida e devolve as linhas padronizadas, sem gravar e sem chamar o Python |
| `controller/UploadController` | `POST /api/uploads/validadas` (envia ao Python) e `GET /api/uploads` (histórico de lotes) |
| `service/UploadService` | Confere a extensão (`.xlsx`, `.xls`, `.csv`), as colunas obrigatórias e cada linha com Bean Validation, padroniza e chama o Python |
| `service/ClienteValidacaoService` | Recusa código repetido e padroniza nomes, segmentos e serviços pelos mesmos dicionários do front-end |
| `service/PythonEtlService` | Monta o JSON do lote, faz `POST /etl` com `X-ETL-Key` e traduz as falhas em `502` ou `503` |
| `dto/ClienteDTO` | Uma linha da planilha, com as regras de cada campo |
| `dto/UploadLoteDTO` | Lote: arquivo, data, status, total de linhas, válidas, inválidas, com aviso e mensagem |

### Dashboard

| Classe | O que faz |
|---|---|
| `controller/DashboardController` | `GET /api/dashboard` e `GET /api/dashboard/lotes` |
| `service/DashboardService` | Busca o lote pedido (ou o último processado) e devolve o JSON de `estatistica_lote` como veio do Python |
| `model/UploadLote`, `EstatisticaLote`, `StatusLote` + repositórios | Tabelas `upload_lote` e `estatistica_lote`, só lidas pelo Java |

### Cadastro manual de clientes

| Classe | O que faz |
|---|---|
| `controller/ClienteController`, `ContratoController` | CRUD de clientes, alteração de nível e contratos |
| `service/ClienteService` | Regras do cadastro manual: código único entre os clientes sem lote, contratar, cancelar e remover contrato |
| `model/Cliente`, `Consultor`, `Segmento`, `Servico`, `Contrato`, `NivelCliente` | Entidades do domínio da carteira |
| `model/FaixaFaturamento` | Enum que classifica o cliente pela faixa de faturamento |
| `model/Insight` e subclasses, `Telemetria` | Entidades que definem as tabelas `insights` e `telemetria` |

### Apoio

| Classe | O que faz |
|---|---|
| `controller/ErroHandler` | Tradução de todas as exceções em JSON |
| `controller/HealthController` | `GET /api/health` |
| `config/AppProperties` | Endereço e chave do ETL Python e dados do primeiro administrador |
| `exception/*` | `ExcelInvalidoException`, `ColunaObrigatoriaException`, `LinhaInvalidaException`, `ClienteDuplicadoException`, `EmailDuplicadoException`, `MatriculaDuplicadaException`, `ConsultorJaVinculadoException`, `CredenciaisInvalidasException`, `ContaNaoLiberadaException`, `TentativasExcedidasException`, `ProcessamentoException`, `RecursoNaoEncontradoException` |

## Validação de uma linha (`ClienteDTO`)

| Campo | Regra | Mensagem |
|---|---|---|
| `codigoCliente` | Obrigatório, até 30 caracteres | "O código do cliente é obrigatório" |
| `nomeCliente` | Obrigatório, até 150 caracteres | "O nome do cliente é obrigatório" |
| `consultor` | Obrigatório, até 120 caracteres | "O consultor é obrigatório" |
| `segmento` | Obrigatório, até 100 caracteres | "O segmento é obrigatório" |
| `nivelCliente` | Obrigatório, A, B ou C | "O nível deve ser A, B ou C" |
| `faturamentoAnual` | Obrigatório, zero ou mais | "O faturamento anual não pode ser negativo" |
| `servicosContratados` | Obrigatório | "Os serviços contratados são obrigatórios" |
| `dataContratacao` | Obrigatória, `aaaa-mm-dd` | "A data de contratação é obrigatória" |
| `cidade` | Até 100 caracteres | "A cidade deve ter no máximo 100 caracteres" |
| `uf` | Vazia ou 2 letras | "A UF deve possuir duas letras" |

Depois da Bean Validation, o `ClienteValidacaoService` recusa códigos repetidos e padroniza: nomes viram nome próprio, `IND.` vira `Indústria`, `internet` vira `Internet Dedicada`, nível e UF ficam em maiúsculas.

## Rotas da API

Base local: `http://localhost:8080`. Base em produção: `https://cti-api-fvd5gwgxcwczfqgn.brazilsouth-01.azurewebsites.net`. As rotas marcadas como **Logado** ou **ADMIN** exigem o cabeçalho `Authorization: Bearer <token>`.

| Método | Rota | Acesso | O que faz |
|---|---|---|---|
| `GET` | `/api/health` | Público | Confere se a API está no ar: `{"status":"ok"}` |
| `POST` | `/api/auth/register` | Público | Cadastro: `nome`, `email`, `senha` (8 a 72 caracteres, com letras e números), `matricula` opcional e `consultor` opcional (quando diferente do nome). A conta nasce `PENDENTE` |
| `POST` | `/api/auth/login` | Público | Devolve `{ token, tipo, expiraEm, usuario }` |
| `GET` | `/api/auth/me` | Logado | Dados do usuário do token |
| `POST` | `/api/clientes/validar` | Logado | Valida e padroniza as linhas recebidas; não grava |
| `POST` | `/api/uploads/validadas?arquivo=&recebidas=&comAviso=` | Logado | Valida de novo e envia ao Python. `201` com o lote processado |
| `GET` | `/api/uploads` | Logado | Todos os lotes, do mais recente para o mais antigo |
| `GET` | `/api/dashboard?loteId=` | Logado | `{ lote, geradoEm, estatisticas }`. Sem `loteId`, o último lote processado |
| `GET` | `/api/dashboard/lotes` | Logado | Os 20 lotes mais recentes |
| `GET` | `/api/admin/usuarios?status=` | ADMIN | Contas filtradas por `PENDENTE`, `APROVADO` ou `BLOQUEADO` |
| `PATCH` | `/api/admin/usuarios/{id}/status` | ADMIN | `{"status":"APROVADO"}` aprova ou reativa; `BLOQUEADO` bloqueia |
| `PATCH` | `/api/admin/usuarios/{id}/perfil` | ADMIN | `{"perfil":"ADMIN"}` ou `USER`. O perfil novo vale a partir do próximo login |
| `GET`, `POST` | `/api/usuarios` | ADMIN | Lista e cria usuários |
| `GET`, `PUT`, `DELETE` | `/api/usuarios/{id}` | ADMIN | Consulta, altera e remove um usuário |
| `GET`, `POST` | `/api/clientes` | Logado | Lista e cria clientes no cadastro manual |
| `GET`, `PUT`, `DELETE` | `/api/clientes/{id}` | Logado | Consulta, altera e remove um cliente |
| `PATCH` | `/api/clientes/{id}/nivel` | Logado | Altera só o nível A, B ou C |
| `GET`, `POST` | `/api/clientes/{id}/contratos` | Logado | Lista e cria contratos do cliente |
| `PATCH` | `/api/contratos/{id}/cancelamento` | Logado | Cancela o contrato, que continua no histórico |
| `DELETE` | `/api/contratos/{id}` | Logado | Remove o contrato |

### Formato dos erros

Todo erro volta em JSON com o campo `mensagem`. Nos erros de validação vêm também `campo` e `erro` (o primeiro problema), `posicao` (o item da lista, quando o corpo é uma lista) e `campos` (todos os problemas):

```json
{
  "mensagem": "Dados inválidos",
  "campo": "nivelCliente",
  "erro": "O nível deve ser A, B ou C",
  "posicao": 3,
  "campos": { "[2].nivelCliente": "O nível deve ser A, B ou C" }
}
```

| Status | Quando |
|---|---|
| `400` | Dados inválidos, JSON mal formado, formato de arquivo não aceito, código repetido na planilha |
| `401` | Sem token, token vencido, e-mail ou senha errados, conta bloqueada durante a sessão |
| `403` | Conta pendente ou bloqueada no login, ou rota só de `ADMIN` |
| `404` | Registro não encontrado, ou nenhuma planilha processada ainda |
| `409` | E-mail, matrícula, consultor ou código de cliente já cadastrado |
| `422` | Falta uma coluna obrigatória em todas as linhas |
| `429` | Senhas erradas demais seguidas: espere o bloqueio vencer |
| `502` | O Python respondeu com erro: chave `X-ETL-Key` errada ou falha no processamento (nesse caso o lote fica com `ERRO`) |
| `503` | O Python está fora do ar; nada foi gravado e dá para enviar de novo |

## Configuração

Os valores vêm de variáveis de ambiente. Sem nenhuma definida, a API procura um PostgreSQL em `localhost:5432`, banco `cti`, usuário e senha `postgres`.

| Variável | Para quê | Padrão |
|---|---|---|
| `DB_URL` | Endereço JDBC completo. No Azure: `jdbc:postgresql://SEU-SERVIDOR.postgres.database.azure.com:5432/BANCO?sslmode=require`. Quando definida, vale no lugar das quatro abaixo | vazia |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_SSLMODE` | Partes da conexão. Use `DB_SSLMODE=require` em banco na nuvem | `localhost`, `5432`, `cti`, `prefer` |
| `DB_USER`, `DB_PASSWORD` | Credenciais do banco | `postgres`, `postgres` |
| `JWT_SECRET` | Chave que assina o token, com 32 caracteres ou mais. **Obrigatória em produção**: sem ela a chave é aleatória e todos os logins caem quando a API reinicia | aleatória |
| `JWT_VALIDADE` | Validade do token (`2h`, `30m`...) | `2h` |
| `CORS_ORIGINS` | Endereços do front-end que podem chamar a API, separados por vírgula | `http://localhost:5173` |
| `ETL_URL` | Endereço do `POST /etl` do Python | `http://localhost:8000/etl` |
| `ETL_KEY` | Chave enviada em `X-ETL-Key`; igual ao `ETL_API_KEY` do Python | vazia (sem chave) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Primeiro administrador. A senha (8 caracteres ou mais) só é usada se a conta ainda não existir | vazias |
| `LOGIN_TENTATIVAS`, `LOGIN_BLOQUEIO` | Senhas erradas seguidas antes do bloqueio, e duração do bloqueio | `5`, `15m` |

Para rodar na sua máquina com o banco do Azure sem expor senha, copie `src/main/resources/application-local.properties.exemplo` para `application-local.properties` (fica fora do Git), preencha e rode com o perfil `local`.

## Execução

**Pré-requisito:** JDK 21 ou mais novo. O Maven vem pelo Maven Wrapper (`mvnw`), e o Spring Boot é baixado a partir do `pom.xml`.

| Sistema | Comando |
|---|---|
| Linux, macOS ou Git Bash | `./mvnw spring-boot:run` |
| Windows (PowerShell) | `.\mvnw.cmd spring-boot:run` |
| Com o perfil `local` (Linux/macOS) | `./mvnw spring-boot:run -Dspring-boot.run.profiles=local` |
| Com o perfil `local` (PowerShell) | `.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=local"` |

A API sobe em http://localhost:8080. Na primeira execução, o Hibernate cria as tabelas e o `AdminInicial` cria o administrador, se `ADMIN_EMAIL` e `ADMIN_PASSWORD` estiverem definidos. Para enviar planilhas, o ETL Python precisa estar no ar no endereço de `ETL_URL`.

## Testes

```bash
./mvnw test
```

Os testes usam H2 em memória (`src/test/resources/application.properties`), então não precisam de PostgreSQL nem do Python.

| Classe | O que confere |
|---|---|
| `UsuarioControllerTests` | Cadastro, regras da senha, BCrypt, login, token adulterado, CORS, aprovação, bloqueio na hora, perfis, permissões e limite de tentativas |
| `TentativasLoginServiceTests` | Bloqueio na quinta senha errada e liberação depois do prazo |
| `AdminInicialTests` | O primeiro administrador nasce aprovado e consegue entrar |
| `ClienteValidacaoControllerTests` | Padronização das linhas em `/api/clientes/validar`, posição do erro, código repetido, data fora do formato e login obrigatório |
| `UploadControllerTests` | Formato de arquivo, lista vazia, coluna ausente (`422`), linha inválida com a posição, código repetido, Python desligado (`503`, sem gravar lote) e as rotas do dashboard |
| `PythonEtlServiceTests` | Sobe um servidor HTTP falso no lugar do Python, confere o JSON e a chave enviados e a resposta `502` quando o Python falha |
| `ClienteControllerTests` | CRUD de clientes e contratos, código repetido (`409`) e faixa de faturamento |
| `ModeloDominioTests` | Regras das entidades: faixa de faturamento, faturamento negativo, contratos, consultor e insights |
| `SchemaSqlTests` | Confere se o `database/schema.sql` bate com as entidades |
| `CtiApplicationTests` | A aplicação sobe |

Depois de mudar uma entidade, gere o `schema.sql` de novo:

```bash
./mvnw test -Dtest=SchemaSqlTests -DatualizarSchema=true
```

## Deploy

O workflow [`.github/workflows/main_cti-api.yml`](../.github/workflows/main_cti-api.yml) roda a cada push na `main`: gera o jar com `mvn -f backend/pom.xml clean package -DskipTests` e publica no App Service `cti-api` (Linux, Java SE 21). No painel do Azure ficam `DB_URL` (com `sslmode=require`), `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`, `CORS_ORIGINS` com o endereço da Vercel, `ETL_URL` com o endereço do Python terminado em `/etl`, `ETL_KEY`, `ADMIN_EMAIL` e `ADMIN_PASSWORD`. No firewall do PostgreSQL, o acesso do App Service precisa estar liberado.
