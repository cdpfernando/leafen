# F0 Fundação - Railway

**Approved**: 2026-12-06 - user: "railway logado, plan aprovado"

> Build this with **tlc-implement**. Every criterion becomes a check with a proof; nothing under
> the open questions is settled while building.

## Problem

O leafen não roda em lugar nenhum além desta máquina e dos runners do CI. Um PR mergeado em
`develop` termina num commit que ninguém de fora consegue abrir: não há homologação onde o dono veja
o resultado, onde a F5 rode o Playwright a 360 px que o PRD §10 (critério 6) exige "em homologação",
nem para onde a F7 aponte um webhook. `master` recebeu o último PR `develop` → `master` em 04/12
(#11) e também não serve nada, então o "deploy em homologação" e o "deploy em produção" do ciclo do
PRD §8 não existem, e a meta do desenho F0 ("homologação e produção no ar com o código" da issue de
prova) segue aberta: a rota `GET /api/saude` construída por `claude[bot]` (#16) existe só em
`develop`. O `gates` já roda em todo push para `develop` e `master` à espera desta fatia
(`.github/workflows/gates.yml`). O desenho não traz número a medir.

Quando isto sair, um merge em `develop` com os workflows verdes põe o commit em
`https://leafen-homologacao.up.railway.app`, um merge `develop` → `master` põe em
`https://leafen.up.railway.app`, um commit com workflow vermelho não sobe, e um deploy cuja
`/api/saude` não responde `200` nunca tira a versão anterior do ar.

## Shape

Reusa a integração GitHub do Railway, o Wait for CI, o healthcheck, o Serverless e o builder
Railpack como vêm - sem workflow de deploy, sem token do Railway no GitHub - e a rota `GET /api/saude`
da fatia Saúde como healthcheck. As regras que decidem se um commit sobe são do Railway,
configuradas no serviço de cada ambiente (o healthcheck também, door 3b) e lidas da API do Railway
pelas provas; o repositório não guarda configuração do Railway.

1. merge de um PR em `develop` ou `master` -> GitHub (exists) - grava o commit na branch e dispara
   o `gates` de `push` (exists); `implementador` e `revisor` recebem o `workflow_run` do `gates` e
   terminam sem job executado (exists, `if` só para `pull_request`)
2. integração GitHub do Railway (door 1) - vê o push na branch de gatilho do ambiente (`develop` →
   `homologacao`, `master` → `producao`) e segura o deploy em `WAITING` até todo workflow do GitHub
   Actions no commit terminar; um `failure` marca o deploy `SKIPPED`
3. Railpack (new) - constrói a imagem: Node da faixa `engines.node`
   (24), pnpm do `packageManager`, `next build`
4. deploy do Railway (door 1) - sobe o container no `PORT` que o Railway injeta e chama
   `GET /api/saude` (exists) até `200`, por até 300 s: com `200` o deploy fica `SUCCESS` e passa a
   receber o tráfego; sem `200` fica `FAILED` e o anterior segue servindo
5. out: o domínio do ambiente (door 2) serve o commit; 10 min sem pacote de saída põem o serviço em
   `SLEEPING` (door 4), e a próxima requisição o acorda

```mermaid
flowchart LR
    M["1. merge em develop ou master - GitHub (exists)"] --> G["1. gates no push (exists)"]
    G --> R{"2. Wait for CI do Railway (door 1)"}
    R -- algum failure --> S["2. deploy SKIPPED - Railway (door 1)"]
    R -- success, skipped ou neutral --> B["3. Railpack (new)"]
    B --> H{"4. healthcheck GET /api/saude (exists) = 200 em até 300 s?"}
    H -- não --> F["4. deploy FAILED, o anterior segue no ar - Railway (door 1)"]
    H -- sim --> A["5. domínio do ambiente (door 2)"]
    A -- 10 min sem saída --> Z["5. SLEEPING - Serverless (door 4)"]
    Z -- próxima requisição --> A
```

**Changes underneath**

| Front | What changes |
| --- | --- |
| domain | "homologação" e "produção" do PRD §8/§9 passam a ser os ambientes `homologacao` e `producao` do Railway (AD-021); ninguém ramifica nesses nomes hoje |
| stored data | nada a migrar - o app não tem banco nem armazenamento |
| readers | `GET /api/saude` ganha um leitor, o healthcheck do Railway (AD-023), que o plano da Saúde deixou para esta fatia; `.design/f0-fundacao.md` "Em aberto": a linha da branch por ambiente passa a verificada (emendada junto com este plano); `gates.yml` já roda no push, sem mudança |

Data: none - nada guardado é lido ou escrito; a configuração do Railway vive no serviço de cada ambiente, na conta do Railway (door 3b).

```mermaid
stateDiagram-v2
    [*] --> WAITING : push na branch de gatilho
    WAITING --> SKIPPED : um workflow do commit termina failure
    WAITING --> SKIPPED : 2 h sem todos terminarem
    WAITING --> BUILDING : todos terminam success, skipped ou neutral
    BUILDING --> FAILED : build falha
    BUILDING --> DEPLOYING : imagem pronta
    DEPLOYING --> FAILED : /api/saude sem 200 em 300 s
    DEPLOYING --> SUCCESS : /api/saude responde 200
    SUCCESS --> SLEEPING : 10 min sem pacote de saída
    SLEEPING --> SUCCESS : próxima requisição
    SUCCESS --> REMOVED : deploy seguinte fica SUCCESS
```

## Surface

| Route | In | Out | Status | Who |
| --- | --- | --- | --- | --- |
| `GET https://leafen-homologacao.up.railway.app/<qualquer rota do app>` | a requisição | o que o commit de `develop` ativo serve; `/api/saude` → `{"status":"ok"}` | `200` em `/` e `/api/saude`; `404` numa rota que o app não tem | anyone - sem autenticação, como o app |
| `GET https://leafen.up.railway.app/<qualquer rota do app>` | a requisição | o que o commit de `master` ativo serve; `/api/saude` → `{"status":"ok"}` | `200` em `/` e `/api/saude`; `404` numa rota que o app não tem | anyone - sem autenticação, como o app |

## Landing

| One-way door | Literal shape | Alternative rejected |
| --- | --- | --- |
| 1. projeto, ambientes e gatilho (AD-021) | projeto Railway `leafen`, um serviço ligado a `cdpfernando/leafen` pela integração GitHub do Railway; ambiente `homologacao` com branch de gatilho `develop`, ambiente `producao` (o `production` padrão renomeado) com `master`; Wait for CI ligado nos dois; PR environments desligado | dois projetos, um por ambiente - só servia se o Railway não aceitasse branch por ambiente, e a doc diz que aceita; duplica variáveis e configuração. `staging`/`production` - o dono escolheu o vocabulário do PRD. Um workflow que chama `railway up` com um token nos secrets - põe uma credencial do Railway no repositório público e reimplementa o Wait for CI |
| 2. endereços públicos (AD-022) | `https://leafen.up.railway.app` (produção) e `https://leafen-homologacao.up.railway.app` (homologação); a F5, a F7 e a apresentação passam a depender deles | o nome que o Railway gera (`leafen-production-xxxx.up.railway.app`) - ninguém escolhe e muda se o domínio for recriado; domínio próprio - o projeto não tem um |
| 3. configuração do deploy no repositório | `railway.json` na raiz com `"$schema": "https://railway.com/railway.schema.json"` e `deploy.healthcheckPath` `"/api/saude"`, `deploy.healthcheckTimeout` `300`; build e start, se o Railpack precisar, também aqui; branch de gatilho, Wait for CI, Serverless, domínio e variáveis ficam no serviço (o config as code não os tem) | só o painel - a configuração que decide se um commit sobe fica fora do PR, invisível para o Revisor e para o dono, e muda sem rastro |
| 4. os dois ambientes dormem (AD-024) | Serverless ligado no serviço em `homologacao` e em `producao`; variável `NEXT_TELEMETRY_DISABLED=1` nos dois, porque a telemetria do Next é pacote de saída e impede o sono; uma feature futura com conexão permanente conecta por requisição ou supersede AD-024 | sempre ligados - custo de dois Next.js ociosos o mês todo; só homologação dormindo - era a recomendação, o dono escolheu "Os dois dormem" |
| 3a. prazo do `railway.json` (AD-025, achado no build) | o Railway descontinuou o config as code: `railway.json` vale até 2027-01-01; o healthcheck do door 3 migra para `.railway/railway.ts` antes dessa data, numa tarefa depois da v1 | migrar já para o IaC - padrão e pacote novos no meio da F0, a 7 dias da entrega; healthcheck só no serviço - some do PR e do Revisor |
| 3b. healthcheck no serviço (AD-026, achado no build; substitui 3 e 3a) | `healthcheckPath` `/api/saude` e `healthcheckTimeout` `300` no serviço `leafen` de `homologacao` e de `producao`, gravados pela API do Railway; nenhum `railway.json` ou `railway.toml` no repositório. O Railway recusa config as code em serviço novo ("Config as Code (railway.json / railway.toml) is deprecated. Use Infrastructure as Code (.railway/railway.ts) instead") e ignorou o `railway.json` no deploy do #21 | migrar já para o IaC (`.railway/railway.ts`) - padrão e dependência novos e checks reescritos a 7 dias da entrega; fica como tarefa depois da v1 |

- Nothing else in this change is hard to reverse

## Criteria

### S1: merge em `develop` põe o commit em homologação (P1)

O dono mergeia um PR em `develop`, os workflows terminam verdes, e o commit responde no host `leafen-homologacao.up.railway.app`.

**Acceptance Criteria**

1. The Railway project `leafen` SHALL have exactly two environments, named `homologacao` and `producao`, and one service connected to the GitHub repository `cdpfernando/leafen`, as listed by the Railway API
   - um ambiente `production`, `staging` ou `pr-<n>` a mais → falha
2. The service SHALL have trigger branch `develop` and Wait for CI enabled in `homologacao`, and trigger branch `master` and Wait for CI enabled in `producao`, as read from the Railway API for each service instance
3. WHEN a PR is merged into `develop` and every GitHub Actions workflow run on the merge commit concludes `success`, `skipped` or `neutral` THEN Railway SHALL create a deployment of that commit SHA in `homologacao` that reaches status `SUCCESS`, and `GET /api/saude` on the host `leafen-homologacao.up.railway.app` over HTTPS SHALL answer `200` with the JSON `{"status":"ok"}`
   - o PR desta fatia mergeado em `develop` → o deploy do SHA do merge fica `SUCCESS` e `/api/saude` responde `200`
   - `implementador` e `revisor` no mesmo commit, disparados pelo `workflow_run` do `gates` de push, terminam sem job executado → não seguram nem pulam o deploy
4. WHEN a commit lands on `develop` THEN Railway SHALL create no deployment of it in `producao`: the active deployment of `producao` keeps the same commit SHA it had before the merge
5. IF a GitHub Actions workflow run on a commit of the trigger branch concludes `failure` THEN Railway SHALL deploy nothing of that commit - its deployment ends `SKIPPED` - and the previous deployment SHALL keep serving; this holds by the Wait for CI of criterion 2, and no deployment in either environment's history SHALL be `SUCCESS` for a commit whose `gates` push run concluded `failure`
   - `gates` vermelho no push de um merge feito com a branch desatualizada (AD-011) → `SKIPPED`, homologação segue no commit anterior
6. WHEN `GET /` is sent to the host `leafen-homologacao.up.railway.app` over HTTPS THEN it SHALL answer `200` with the home page of the commit, the same page `e2e/home.spec.ts` checks

### S2: um deploy sem `/api/saude` verde nunca tira o anterior do ar (P1)

Uma versão nova só recebe tráfego depois que `GET /api/saude` responde `200`; se não responder em 300 s, a anterior segue no ar.

**Acceptance Criteria**

7. The service SHALL have `healthcheckPath` `/api/saude` and `healthcheckTimeout` `300` in both `homologacao` and `producao`, as read from the Railway API, and the deployments of criteria 3 and 10 SHALL report those two values in their Railway configuration (reworded after AD-026: the healthcheck lives in the service, not in `railway.json`)
8. The repository SHALL track no `railway.json` or `railway.toml`, and `pnpm gates` SHALL exit `0` (reworded after AD-026: a config-as-code file the Railway ignores would read as configuration that does nothing)
   - um `railway.json` de volta na raiz → falha
9. IF a new deployment's `GET /api/saude` does not answer `200` within 300 s THEN Railway SHALL mark that deployment `FAILED` and the previous `SUCCESS` deployment SHALL keep answering `200` `{"status":"ok"}` on the environment's domain
   - provado num ambiente descartável do mesmo projeto, criado e apagado pela prova, com um commit cuja `/api/saude` responde `503`: o deploy fica `FAILED` e o domínio desse ambiente segue servindo o deploy anterior; ao fim, o projeto volta a ter só os dois ambientes do critério 1

### S3: merge `develop` → `master` põe o commit em produção (P1)

O dono mergeia o PR `develop` → `master` e o mesmo código responde no host `leafen.up.railway.app`.

**Acceptance Criteria**

10. WHEN the owner merges a PR from `develop` into `master` and every GitHub Actions workflow run on the merge commit concludes `success`, `skipped` or `neutral` THEN Railway SHALL create a deployment of that commit SHA in `producao` that reaches status `SUCCESS`, `GET /api/saude` on the host `leafen.up.railway.app` over HTTPS SHALL answer `200` with the JSON `{"status":"ok"}`, and `GET /` on the same host SHALL answer `200`
    - o primeiro PR `develop` → `master` depois desta fatia leva também a rota de saúde de #16, que `master` ainda não tem
11. WHEN a commit lands on `master` THEN Railway SHALL create no deployment of it in `homologacao`

### S4: os dois ambientes dormem sem tráfego e acordam na requisição (P2)

Sem ninguém usando, homologação e produção param de gastar; a primeira requisição traz o app de volta.

**Acceptance Criteria**

12. The service SHALL have Serverless (sleep when idle) enabled and the variable `NEXT_TELEMETRY_DISABLED` set to `1` in both `homologacao` and `producao`, as read from the Railway API
13. WHILE an environment receives no request for 15 minutes, its active deployment SHALL be in status `SLEEPING` at the end of those 15 minutes
14. WHEN `GET /api/saude` is sent to an environment whose deployment is `SLEEPING` THEN it SHALL answer `200` with `{"status":"ok"}` within 60 s, and the deployment SHALL leave `SLEEPING`
    - medido nos dois domínios, com o tempo da primeira requisição registrado na prova

### S5: nenhuma credencial do Railway no repositório (P1)

O deploy acontece sem que o GitHub guarde um token do Railway.

**Acceptance Criteria**

15. The repository SHALL have no Actions secret or variable whose name contains `RAILWAY`, as listed by `gh secret list` and `gh variable list`, and no tracked file SHALL contain a Railway API or project token
16. WHEN a PR is opened against `develop` THEN Railway SHALL create no environment for it: the project still lists exactly the two environments of criterion 1 while the PR is open

## Out of scope

| Excluded | Why |
| --- | --- |
| Postgres, R2 e n8n no Railway | entram na F2, F3 e F7, cada uma na feature que usa |
| Domínio próprio | opcional do roadmap ("domínio próprio por fotógrafo"); o leafen não tem domínio |
| PR environments do Railway | fora do desenho; um PR de `claude[bot]` não sobe infraestrutura (critério 16) |
| Workflow de deploy no GitHub Actions ou `railway up` no CI | o deploy é a integração GitHub do Railway com Wait for CI (door 1) |
| Monitoramento contínuo, alerta ou uptime | o healthcheck do Railway roda só no deploy; observabilidade não está no desenho F0 |
| Rollback automático além do healthcheck | o Railway mantém o anterior no ar quando o novo falha (critério 9); rollback manual é o do painel |
| Migrations ou pre-deploy command | não há banco; a F2 decide |
| Playwright rodando contra homologação | PRD §10 critério 6, fluxo 1-4; entra quando o fluxo existir (F5) |
| Marcar a F0 como feita no `docs/ROADMAP.md` | a fatia Hooks ainda falta |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Nomes dos ambientes | `homologacao` e `producao`; o `production` padrão é renomeado | user: "homologacao e producao (Recommended)" | y |
| Endereços públicos | `leafen.up.railway.app` (produção) e `leafen-homologacao.up.railway.app` (homologação); se um estiver tomado, o builder para e pergunta | user: "Subdomínios Railway escolhidos (Recommended)" | y |
| Healthcheck | `GET /api/saude`, prazo de 300 s | user: "Sim, GET /api/saude (Recommended)" | y |
| Dormir sem tráfego | os dois ambientes dormem | user: "Os dois dormem" | y |
| Região | `us-east4` (US East, Virginia) nos dois ambientes | a região do Railway mais próxima do Brasil, onde estão a fotógrafa e os clientes; o banco da F2 vai para a mesma | n |
| Quem configura o Railway | o builder, uma vez, pelo MCP ou pela CLI do Railway com o login do dono nesta máquina; nada no GitHub fala com o Railway | sem token no repositório público (critério 15); o Railway lê o GitHub pelo próprio app | n |
| Réplicas | 1 por ambiente | app sem estado e sem carga; o Serverless já pressupõe poucas instâncias | n |
| Start do Next | `next start` ouvindo o `PORT` que o Railway injeta; o builder confere se o Railpack já o faz ou se o serviço precisa de `startCommand` | a doc do Railway pede `--port $PORT` para o Next; é detalhe do diff, preso pelos critérios 3 e 10 | n |
| Prova dos critérios 13 e 14 (sono medido) | nenhuma nesta fatia; o critério 12 (configuração do sono) segue provado, e `verify_railway.py sono` fica disponível para rodar à mão | user: "nao vou esperar até as 21h31, pula esse check" | y |
| Prova do critério 9 | ambiente descartável do mesmo projeto, apagado ao fim, em vez de quebrar homologação | quebrar `develop` exigiria um PR com `/api/saude` vermelha mergeado, o que os gates impedem | n |

**Open questions:**

- `blocks` - a CLI do Railway (4.62.0) está logada desde 06/12/2026 (user: "railway logado"), mas o MCP do Railway nesta sessão ainda responde `Unauthorized`: o builder usa a CLI, ou reinicia o MCP. Falta conferir, na primeira ação do build, que o app GitHub do Railway tem acesso a `cdpfernando/leafen` e que o plano da conta permite Serverless e o subdomínio escolhido; se não, para e pergunta ao dono
- `blocks go-live` - o critério 10 só se prova quando o dono mergear o PR `develop` → `master` depois do merge desta fatia; a verificação fica aberta até lá

## Differences from the source

None - the product matches the source

## Sources

- `.design/f0-fundacao.md`, seção Fatias → Railway, D7 e "Em aberto" - binding - homologação em `develop`, produção em `master`, deploy automático pelo GitHub, Wait for CI, workflow falho pula o deploy, limite de 2 h, alternativa de dois projetos
- `docs/PRD.md` §8, §9 e §10 critério 6 - binding - deploy em homologação após merge em `develop`, em produção após `develop` → `master`, Railway como hospedagem, Playwright em homologação
- `.specs/STATE.md` AD-002, AD-003, AD-011, AD-021, AD-022, AD-023, AD-024 - binding
- `.specs/features/f0-saude/plan.md`, door 1 e Out of scope ("fatia Railway; ela decide se usa esta rota") - binding - a rota que vira healthcheck
- `.github/workflows/gates.yml` (push em `develop` e `master`, sem cancelar), `revisor.yml` e `implementador.yml` (`workflow_run` do `gates`, jobs só para `pull_request`, issue e dispatch) - os workflows que o Wait for CI vai ler no commit
- Railway Docs, via Context7 (`/railwayapp/docs`) em 06/12/2026: "GitHub autodeploys" (Wait for CI: `WAITING` até todo check suite do GitHub Actions terminar; `failure` pula; `skipped`/`neutral` não seguram; `cancelled` só segura sem outro sucesso; 2 h), "Isolate staging and production" (cada serviço em cada ambiente tem a própria branch de gatilho; renomear e duplicar ambientes), "Healthchecks" (`2xx` até o prazo, padrão 300 s; falha mantém o anterior; só no deploy; host `healthcheck.railway.app`), "Config as code" (`railway.json`, `deploy.healthcheckPath`, precedência sobre o painel), "Cut idle costs with Serverless" (10 min sem pacote de saída; telemetria do Next conta), "Manage services" (`sleepApplication` é do serviço, não do config as code)
- Railpack Docs, via Context7 (`/railwayapp/railpack`) em 06/12/2026, "Node" - versão do Node por `engines.node` antes de `.nvmrc`; pnpm pelo `packageManager`
