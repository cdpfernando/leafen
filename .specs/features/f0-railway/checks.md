# F0 Fundação - Railway - checks

Build: `pnpm exec biome ci`; `pnpm exec tsc --noEmit`
Run railway: `python .specs/features/f0-railway/verify_railway.py railway`
Plan: `.specs/features/f0-railway/plan.md`

17 checks in 6 slices (C15 dropped by the owner) · 6 one-way doors (3 and 3a superseded by 3b) · 2 open, both resolved during the build (Railway access granted; `develop` → `master` merged in #22)

Nothing of the Railway configuration lives in the repository (AD-026): it is in the service of each
environment and is read live:
`verify_railway.py railway` reads the project through the Railway CLI (`--json`, the owner's login
on this machine), the domains over HTTPS and the repository through `gh`, and prints
`PASS Cn <claim>` or `FAIL Cn <claim>`. One claim needs its own run, because it changes the live project: `healthcheck` creates a
throwaway environment, breaks its `/api/saude` and deletes it. `sono` (15 minutes without a
request) stays in the script but proves no check: the owner dropped C15. The live claims pass only
after this slice's PR is merged into `develop` (C3-C6) and after the owner merges `develop` into
`master` (C12, C13).

## Checks

### S1 - merge em `develop` põe o commit em homologação

**C1** - The Railway project `leafen` lists exactly two environments, `homologacao` and `producao`, no ephemeral one, and exactly one service, whose source is the GitHub repository `cdpfernando/leafen` in both (AC 1, door 1)
Proof: run railway | PASS C1 the project leafen has exactly the environments homologacao and producao
Proof: run railway | PASS C1 the project has one service sourced from cdpfernando/leafen in both environments

**C2** - In `homologacao` the service's trigger branch is `develop` and Wait for CI is on; in `producao` it is `master` and Wait for CI is on, as `railway environment config --json` reports each (AC 2, door 1)
Proof: run railway | PASS C2 homologacao deploys develop with Wait for CI
Proof: run railway | PASS C2 producao deploys master with Wait for CI

**C3** - For the head commit of `origin/develop`, every GitHub Actions run on that SHA concluded `success`, `skipped` or `neutral`, the service in `homologacao` has a deployment of that SHA with status `SUCCESS`, and `GET /api/saude` on `leafen-homologacao.up.railway.app` over HTTPS answers `200` with a JSON body equal to `{"status":"ok"}` (AC 3)
Proof: run railway | PASS C3 every workflow run on the develop head concluded success skipped or neutral
Proof: run railway | PASS C3 homologacao has a SUCCESS deployment of the develop head
Proof: run railway | PASS C3 homologacao answers /api/saude with 200 {"status":"ok"}

**C4** - While the `origin/develop` head differs from the `origin/master` head, `producao` has no deployment of the `develop` head SHA (AC 4)
Proof: run railway | PASS C4 producao has no deployment of the develop head

**C5** - A commit whose workflow fails does not go live because of Railway's Wait for CI, which C2 proves on in both environments; the rule itself (`failure` → `SKIPPED`) is Railway's and is not observed live, since no push `gates` has failed on `develop` or `master`. In addition, no deployment in `homologacao` or `producao` with status `SUCCESS`, `SLEEPING` or `REMOVED` is of a commit whose push `gates` concluded `failure`, and the proof prints how many such commits it found (AC 5; reworded after Verifier finding 1, see Settled)
Proof: run railway | PASS C5 Wait for CI is on in both environments
Proof: run railway | PASS C5 no SUCCESS deployment of a commit whose push gates failed

**C6** - `GET /` on `leafen-homologacao.up.railway.app` over HTTPS answers `200`, `content-type` `text/html`, with `<html lang="pt-BR"` and exactly one `<h1>` whose text is `leafen` (AC 6)
Proof: run railway | PASS C6 homologacao serves the home page

**C7** - `leafen-homologacao.up.railway.app` is the service domain of `homologacao` and `leafen.up.railway.app` is the service domain of `producao`, each environment with exactly that one Railway domain (door 2)
Proof: run railway | PASS C7 homologacao has the domain leafen-homologacao.up.railway.app
Proof: run railway | PASS C7 producao has the domain leafen.up.railway.app

### S2 - um deploy sem `/api/saude` verde nunca tira o anterior do ar

**C8** - In both `homologacao` and `producao` the service has `deploy.healthcheckPath` `/api/saude` and `deploy.healthcheckTimeout` `300`, as `railway environment config --json` reports each, and the repository tracks no `railway.json` or `railway.toml` in any folder (AC 7, AC 8, door 3b; reworded after AD-026, see Settled)
Proof: run railway | PASS C8 homologacao has the healthcheck /api/saude and 300 s in the service
Proof: run railway | PASS C8 producao has the healthcheck /api/saude and 300 s in the service
Proof: run railway | PASS C8 no railway.json or railway.toml is tracked

**C9** - The latest `SUCCESS` deployment in `homologacao` and in `producao` carries `healthcheckPath` `/api/saude` and `healthcheckTimeout` `300` in its Railway configuration (AC 7)
Proof: run railway | PASS C9 homologacao deploys with the healthcheck /api/saude and 300 s
Proof: run railway | PASS C9 producao deploys with the healthcheck /api/saude and 300 s

**C10** - In a throwaway environment duplicated from `homologacao` with its own Railway domain, a first deployment reaches `SUCCESS`; a redeploy whose server answers `503` on every path ends `FAILED` no sooner than 300 s after its first `DEPLOYING` status, with `healthcheckPath` `/api/saude` and `healthcheckTimeout` `300` in its own configuration (tightened after Verifier finding 5), and during and after it the domain keeps answering `GET /api/saude` with `200` `{"status":"ok"}`; the throwaway environment is deleted at the end and the project is back to the two environments of C1 (AC 9)
Proof: `python .specs/features/f0-railway/verify_railway.py healthcheck`

**C11** - `pnpm gates` exits 0 (AC 8)
Proof: `pnpm gates`

### S3 - merge `develop` → `master` põe o commit em produção

**C12** - For the head commit of `origin/master`, every GitHub Actions run on that SHA concluded `success`, `skipped` or `neutral`, the service in `producao` has a deployment of that SHA with status `SUCCESS`, and on `leafen.up.railway.app` over HTTPS `GET /api/saude` answers `200` with `{"status":"ok"}` and `GET /` answers `200` with one `<h1>` `leafen` (AC 10)
Proof: run railway | PASS C12 every workflow run on the master head concluded success skipped or neutral
Proof: run railway | PASS C12 producao has a SUCCESS deployment of the master head
Proof: run railway | PASS C12 producao answers /api/saude with 200 {"status":"ok"} and serves the home page

**C13** - While the `origin/master` head differs from the `origin/develop` head, `homologacao` has no deployment of the `master` head SHA (AC 11)
Proof: run railway | PASS C13 homologacao has no deployment of the master head

### S4 - os dois ambientes dormem sem tráfego e acordam na requisição

**C14** - In both `homologacao` and `producao` the service has `deploy.sleepApplication` `true` and the variable `NEXT_TELEMETRY_DISABLED` equal to `1` (AC 12, door 4)
Proof: run railway | PASS C14 homologacao sleeps when idle with Next telemetry off
Proof: run railway | PASS C14 producao sleeps when idle with Next telemetry off

### S5 - nenhuma credencial do Railway no repositório

**C16** - `gh secret list` and `gh variable list` for `cdpfernando/leafen` list no name containing `RAILWAY`; `git grep` over the tracked files finds no `RAILWAY_TOKEN` or `RAILWAY_API_TOKEN` assignment and no tracked `.railway/` path; no workflow (tightened after Verifier finding 3: `@railway/cli`, a path to `railway`, and a job-level `uses:` count) under `.github/workflows/`, parsed as YAML, has a step whose `run:` invokes the `railway` CLI or whose `uses:` names a Railway action (AC 15; reworded mid-build, see Settled)
Proof: run railway | PASS C16 no Railway secret or variable in the repository
Proof: run railway | PASS C16 no Railway token in a tracked file and no workflow calls Railway

**C17** - While at least one PR into `develop` is open, the project lists no environment beyond `homologacao` and `producao` and no ephemeral environment, and the project has `prDeploys` and `botPrEnvironments` `false` (AC 16; tightened after Verifier finding 2)
Proof: run railway | PASS C17 an open PR has no Railway environment

### S6 - o caminho do commit até o deploy

**C18** - On the `develop` head commit, the runs of `implementador` and `revisor` fired by the `workflow_run` of the push `gates` concluded `skipped` or `success` with no job run, so none of them can skip a deploy (AC 3 second example)
Proof: run railway | PASS C18 implementador and revisor on the develop head ran no job

## Coverage

| Set (size) | Member -> proof | Unproven |
| --- | --- | --- |
| environments (2) | `homologacao` C1 C2 C3 C7 C9 C14 · `producao` C1 C2 C7 C9 C12 C14 | - |
| environment → branch (2) | `homologacao`←`develop` C2 · `producao`←`master` C2 | - |
| Wait for CI conclusions, AC 3 and AC 5 (4) | `success` C3 C12 · `skipped` C3 C18 · `neutral` C3 C12 · `failure` C5 (Railway's rule held by the C2 setting, not observed live) | - |
| AC 5 example: push `gates` red after a stale merge (1) | C5, by the C2 setting and over every push `gates` failure in the history (none so far) | - |
| `GET https://leafen-homologacao.up.railway.app/...` statuses (2) | `200` on `/api/saude` C3 · `200` on `/` C6; `404` is Next's own, unchanged and covered by no claim of this slice | - |
| `GET https://leafen.up.railway.app/...` statuses (2) | `200` on `/api/saude` C12 · `200` on `/` C12; `404` as above | - |
| Landing doors (6) | 1 project, environments, trigger C1 C2 C17 · 2 domains C7 · 3 `railway.json`, superseded by 3b C8 · 3a its deadline, superseded by 3b C8 · 3b healthcheck in the service C8 C9 · 4 sleep C14 | - |
| healthcheck values per environment, AC 7 (2) | `homologacao` C8 C9 · `producao` C8 C9 | - |
| deployment states drawn in the plan, minus `SLEEPING` whose proof the owner dropped (7) | `WAITING` C2 · `SKIPPED` C5 (by the C2 setting) · `BUILDING` C3 · `DEPLOYING` C3 · `SUCCESS` C3 C12 · `FAILED` C10 · `REMOVED` C10 | - |
| GitHub credentials surfaces (3) | Actions secrets C16 · Actions variables C16 · tracked files and workflows C16 | - |

## Swept

- validation: n/a - the slice takes no input; the healthcheck values are exact strings read by C8
- failure modes: C10 (a broken deploy keeps the previous), C5 (a red workflow skips)
- idempotency: n/a - the verification only reads, except C10, which creates and deletes its own throwaway environment and fails if one by that name already exists
- authorization: C16, C17 - no Railway credential in the public repo, no PR deploys; the app has no authentication to keep (unchanged)
- concurrency: existing - Railway's deploy queue per service and environment; the `gates` push concurrency never cancels (`.github/workflows/gates.yml`, AD-009), so a cancelled run cannot unblock or skip a deploy (Railway reads `cancelled` as blocking only with no other success)
- data lifecycle: n/a - nothing stored; the throwaway environment of C10 is deleted by its proof
- dependency failure: C10 (healthcheck failure), C5 (CI failure); a Railway outage is Railway's, out of scope with monitoring
- state transitions: C3, C5, C10, C12 - the deployment states of the plan's diagram
- observability: n/a - monitoring and alerts are out of scope in the plan; the Railway deployment history is what C3-C14 read

## Handoff

- **Settled mid-build:** 2026-12-06 - C5 passa a se apoiar no Wait for CI do C2, sem observar ao vivo um commit vermelho virar `SKIPPED` (nunca houve `gates` de push vermelho); a prova imprime quantos commits vermelhos achou - user: "Reescrever sobre o C2 (Recommended)"; 2026-12-06 - C15 (o sono medido: `SLEEPING` após 15 min e o acordar em até 60 s) sai dos checks; os critérios 13 e 14 ficam sem prova nesta fatia e C14 prova só a configuração - user: "nao vou esperar até as 21h31, pula esse check"; 2026-12-06 - o Railway ignorou o `railway.json` no deploy do #21 e recusa config as code em serviço novo; o healthcheck vai para o serviço pela API, o `railway.json` e `tests/railway.test.ts` saem, C8 passa a ler o serviço (AD-026, supersede AD-025) - user: "Healthcheck no serviço (Recommended)"; 2026-12-06 - C16 lê os workflows como YAML e exige que nenhum `run:` chame a CLI `railway` e nenhum `uses:` use uma action do Railway, em vez de proibir a palavra (um comentário de `gates.yml` cita a fatia) - user: "Ajustar o check (Recommended)"; 2026-12-06 - door 3 fica em `railway.json` apesar do aviso de descontinuação (válido até 2027-01-01), AD-025 - user: "Manter railway.json e registrar (Recommended)"; 2026-12-06 - atualizar a CLI do Railway e o dono libera o app GitHub do Railway - user: "Libero o app e atualizo a CLI (Recommended)"; 2026-12-06 - criar e configurar o projeto no Railway pela CLI, com os primeiros deploys de `develop` e `master` de hoje - user: "Pode criar e deployar (Recommended)"
- **Dispatched:** Verifier at `8e21362` (sent while `check_proofs.py` runs at the same HEAD) - returned, FAIL with 5 findings
- **Boundary:** C8 green locally at `f4b77c6`. Railway (06/12/2026, CLI 5.77.2 via `railway api`): project `leafen` `f0701732-3611-4f29-8aee-8a04ef086b21`, service `leafen` `9b8ad332-803d-4bd8-9d0d-810190c1aabe` with source `cdpfernando/leafen`; `homologacao` `fb91ddd0-97f2-4241-8a6f-257f34122346` and `producao` `dfdfd2d5-43bd-48ca-bba4-826e94dd6437` (the default `production` was renamed, then deleted for having no service instance, and `producao` recreated as a duplicate of `homologacao`), both with `sleepApplication: true`, region `us-east4-eqdc4a`, `NEXT_TELEMETRY_DISABLED=1` and their domains `leafen-homologacao.up.railway.app` / `leafen.up.railway.app` (port 8080); `homologacao` deployed `7749d2d` (`develop`, #20) `SUCCESS` and answers `/api/saude` `200`; the first `producao` deployment of that `develop` commit was cancelled while building. Missing: the deployment triggers (branch + Wait for CI) - `deploymentTriggerCreate` answers "no one in the project has access to it" until the Railway GitHub app can see `cdpfernando/leafen`
- **Abandoned:** `railway environment edit --service-config` (answers "No changes to apply" in CLI 4.62.0 and 5.77.2) - the settings went through `railway api` (GraphQL) and `railway service source connect`; `--branch` on `railway add` (absent in 4.62.0)
- **Next:** PR #21 open at `a547b10`; `verify_railway.py railway` green except C4, C9 (wait for the merge of #21 into `develop`) and C12 `/api/saude` (waits for `develop` → `master`); then `check_proofs.py f0-railway` (runs `healthcheck` and `sono`, about 30 minutes) and the Verifier
