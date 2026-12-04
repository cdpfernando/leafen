# F0 Fundação - Gates

**Approved**: 2026-12-04 - user: "plan aprovado"

> Build this with **tlc-implement**. Every criterion becomes a check with a proof; nothing under
> the open questions is settled while building.

## Problem

O repositório `cdpfernando/leafen` não tem aplicação nem teste: o único check é o `release-guard`,
que só olha a origem dos PRs para `master`. Um PR para `develop` é mergeável com qualquer conteúdo,
porque não existe comando que diga se o código está bom, e nada confere as mensagens de commit que
a F9 vai ler. Com isso, o Implementador não tem sinal de CI vermelho para contar rodadas (D5), o
Railway não tem o "CI verde" que D7 exige antes do deploy, e os Hooks não têm o comando que devem
rodar ao fim de uma tarefa (D6). O desenho não traz número a medir: nada foi construído ainda.

Quando isto sair, `pnpm gates` roda Biome, `tsc --noEmit`, Vitest e Playwright a 360 px sobre um
app Next.js vazio, nesta máquina e no CI, e um PR para `develop` ou `master` só fica mergeável com
os checks `gates` e `commits` verdes - Conventional Commits conferido em todo commit do PR, os de
`claude[bot]` incluídos.

## Shape

Reusa o GitHub Actions, os rulesets `develop` e `master` da fatia Repositório e as ferramentas da
pilha (Biome, TypeScript, Vitest, Playwright, commitlint) como vêm, sem runner de CI próprio; a
única regra que decide um resultado e não é de uma ferramenta - rodar os quatro gates, resumir cada
um e sair 1 se algum falhou - roda num script Node do repositório coberto pelo próprio Vitest.

1. commit de qualquer autor -> PR para qualquer branch, ou push em `develop` ou `master` ->
   GitHub Actions (exists) dispara os workflows
2. workflow com o check `gates` (door 3) - instala Node 24 e pnpm, `pnpm install --frozen-lockfile`,
   o Chromium do Playwright, e roda `pnpm gates`
3. `pnpm gates` (door 2), o runner (new) - roda em ordem `biome`, `tsc`, `vitest`, `playwright`
   (contra `next build` + `next start`, a 360 px); roda os quatro mesmo com falha, imprime
   `<gate>: ok` ou `<gate>: falhou` por gate e sai 0 ou 1
4. app Next.js (door 1) - a página inicial `/` que o Playwright abre
5. workflow com o check `commits` (door 4), só em PR - commitlint com `@commitlint/config-conventional`
   sobre os commits que o PR acrescenta, fora os de merge
6. rulesets `develop` e `master` (exists, door 5) - passam a exigir `gates` e `commits`, sem
   exigir branch atualizada
7. out: merge bloqueado enquanto `gates` ou `commits` não estiver verde; o resultado do `gates` no
   push de `develop` e `master` é o que a fatia Railway espera antes do deploy

```mermaid
flowchart LR
  C["1. commit (PR ou push)"] --> GA["GitHub Actions (exists)"]
  GA --> WG["2. check gates (door 3)"]
  WG --> R["3. pnpm gates (door 2): biome, tsc, vitest, playwright"]
  R -->|playwright 360 px| APP["4. app Next.js / (door 1)"]
  GA -->|só PR| WC["5. check commits (door 4)"]
  WG --> RS["6. rulesets develop e master (door 5)"]
  WC --> RS
  RS -->|"7. out: merge bloqueado ou liberado"| O[GitHub]
  WG -->|"7. out: conclusão no push"| RW["fatia Railway"]
```

**Changes underneath**

| Front | What changes |
| --- | --- |
| domain | **gates** (vocabulário do desenho F0) passa a ser o comando `pnpm gates`; os Hooks e o Implementador o chamam por esse nome |
| stored data | nada a migrar; os rulesets ganham uma regra `required_status_checks` em `develop` e dois checks na de `master` |
| readers | `.specs/features/f0-repositorio/verify_repo.py` C20 hoje exige que `master` peça exatamente `release-guard` - passa a exigir `release-guard`, `gates` e `commits` (critério 20); os PRs-prova #1, #2 e #6 para `master` seguem bloqueados, como a C16 e a C23 esperam (critério 21) |

Data: none - nenhum dado da aplicação; o que persiste é configuração do GitHub e arquivos do repositório, listados em `Landing`.

## Surface

None - nothing consumed outside. O que as outras fatias consomem (o comando, os nomes dos checks, os rulesets) está em `Landing`.

## Landing

| One-way door | Literal shape | Alternative rejected |
| --- | --- | --- |
| 1. pilha do app | Next.js (App Router) + TypeScript na raiz do repositório, `package.json` com `packageManager: "pnpm@<versão>"` e o lockfile do pnpm versionado; Node 24 em `.nvmrc` e em `engines.node`; Tailwind incluído; dependências Biome, Vitest, Playwright, `@commitlint/cli` e `@commitlint/config-conventional`, versões conferidas na documentação atual (PRD §9) | app em `apps/web` com workspace pnpm - não há segundo pacote planejado na versão 1, e cada comando, hook e config do Railway passaria a apontar para a subpasta |
| 2. comando de gates (AD-009) | `pnpm gates`; gates nesta ordem e com estes nomes: `biome` (`biome ci`), `tsc` (`tsc --noEmit`), `vitest` (`vitest run`), `playwright` (`playwright test`); roda os quatro sempre; uma linha por gate, `<gate>: ok` ou `<gate>: falhou`; sai 0 só se os quatro passaram, senão 1 | parar na primeira falha - o agente veria uma falha por rodada e tem só 3 rodadas (D5) |
| 3. check `gates` | job com nome de check `gates`, disparado por `pull_request` (qualquer branch de destino) e por `push` em `develop` e `master`; roda `pnpm gates` | um check por gate - os rulesets listariam quatro nomes e o CI deixaria de rodar o mesmo comando dos Hooks (D6) |
| 4. check `commits` (AD-010) | job com nome de check `commits`, disparado por `pull_request`; `commitlint` com a config versionada que estende `@commitlint/config-conventional`, sobre cada commit de `base.sha..head.sha` com um só pai | só o formato `type(scope)?: description` - o dono escolheu o padrão do commitlint; conferir só o título do PR - com merge commit (AD-004) todo commit do PR fica no histórico que a F9 lê |
| 5. checks obrigatórios (AD-003, AD-011) | regra `required_status_checks` nos rulesets: `develop` com `gates` e `commits`, `master` com `release-guard`, `gates` e `commits`, todos com `integration_id` 15368 (GitHub Actions); `strict_required_status_checks_policy: false`; o resto dos rulesets intacto | exigir branch atualizada (`strict: true`) - o botão "Update branch" num PR de `claude[bot]` cria um commit do dono, que conta como humano e para o laço do PR (D1, D5) |

- Nothing else in this change is hard to reverse

## Criteria

### S1: O app e o comando de gates nesta máquina (P1)

Num clone limpo, `pnpm gates` roda os quatro gates sobre um app Next.js cuja página inicial funciona a 360 px.

**Acceptance Criteria**

1. The system SHALL have at the repository root a `package.json` with `packageManager` starting with `pnpm@`, `engines.node` accepting Node 24 only, the pnpm lockfile tracked in Git, and `.nvmrc` reading `24`, and `next` as a dependency built with the App Router
2. WHEN a visitor opens `/` THEN the system SHALL answer 200 with `<html lang="pt-BR">`, exactly one `h1` reading `leafen`, the text `Galeria de seleção e entrega de fotos`, and no `img` and no `a` element
3. WHILE the viewport is 360 px wide, the page `/` SHALL have no horizontal overflow: `document.documentElement.scrollWidth` ≤ 360
4. WHEN anyone runs `pnpm gates` on a clean clone after `pnpm install --frozen-lockfile` and `pnpm exec playwright install chromium` THEN the system SHALL run, in this order, `biome`, `tsc`, `vitest` and `playwright`, print `biome: ok`, `tsc: ok`, `vitest: ok`, `playwright: ok`, one per line, and exit 0
5. IF any gate fails THEN `pnpm gates` SHALL still run every remaining gate, print `<gate>: falhou` for each failed one and `<gate>: ok` for the rest, and exit 1
   - só `biome` falha → `tsc`, `vitest` e `playwright` rodam, `biome: falhou`, saída 1; só `playwright` (o último) falha → saída 1
   - `tsc` falha e os três seguintes passam → saída 1: um gate verde depois não apaga a falha anterior
6. The rule that turns the four gate results into the summary and the exit code SHALL be covered by a Vitest test that runs inside the `vitest` gate
7. The `playwright` gate SHALL run against the production server (`next build` then `next start`), never `next dev`, in Chromium with a viewport 360 px wide
8. IF a Vitest test fails THEN the `vitest` gate SHALL fail; IF a Playwright test fails THEN the `playwright` gate SHALL fail; IF a type error exists in any `.ts` or `.tsx` file of the app or its scripts THEN the `tsc` gate SHALL fail; IF a file Biome reads is unformatted or breaks a lint rule THEN the `biome` gate SHALL fail
   - `expect(1).toBe(2)` num teste → `vitest: falhou`; `const n: number = "a"` → `tsc: falhou`; o `h1` da página trocado → `playwright: falhou`
9. The `biome` gate SHALL NOT read `.claude/`, `.cursor/`, `.windsurf/`, `.agents/` or `.specs/`
   - `.specs/lessons.json` e `.agents/.skill-lock.json` como estão hoje → `biome: ok`
10. WHEN `pnpm gates` runs on this machine (Windows, PowerShell) and on the CI runner (Ubuntu) on the same commit THEN both SHALL exit 0
11. WHEN `pnpm gates` finishes on a clean clone THEN `git status --porcelain` SHALL be empty (build output, reports and dependencies ignored)
12. The system SHALL keep `.gitignore` without any removed line compared with `develop` before this slice

### S2: Os gates no CI bloqueiam o merge (P1)

Todo PR roda `pnpm gates` no CI, e `develop` e `master` só aceitam merge com o check `gates` verde.

**Acceptance Criteria**

13. WHEN a PR is opened, reopened or receives a commit, into any branch, THEN the system SHALL run `pnpm gates` and report a check named `gates`, whose log carries the per-gate summary of criterion 4
14. WHEN a commit is pushed to `develop` or `master` (a PR merge included) THEN the system SHALL run `pnpm gates` on that commit and report the check `gates` on it
15. IF `pnpm gates` exits 1 in the CI THEN the check `gates` SHALL conclude `failure` and the PR into `develop` or `master` SHALL stay blocked from merging
    - PR para `develop` com um teste Vitest falhando → `gates` `failure`, merge bloqueado; o mesmo PR com o teste corrigido → `gates` `success`, merge liberado
16. The system SHALL require, in ruleset `develop`, the checks `gates` and `commits`, and in ruleset `master`, the checks `release-guard`, `gates` and `commits`, all bound to `integration_id` 15368, with every other rule and setting of both rulesets unchanged
17. WHEN a PR into `develop` or `master` is behind its base and its required checks pass THEN the owner SHALL be able to merge it without updating the branch (`strict_required_status_checks_policy` `false`)

### S3: Conventional Commits conferido em todo PR (P1)

Um PR com um commit fora de Conventional Commits fica bloqueado, seja o autor o dono ou `claude[bot]`.

**Acceptance Criteria**

18. WHEN a PR is opened, reopened or receives a commit THEN the system SHALL lint with commitlint, using the repository's config that extends `@commitlint/config-conventional`, every commit in `base.sha..head.sha` that has one parent, and report a check named `commits`
19. IF any linted commit breaks a rule THEN the check `commits` SHALL conclude `failure`, its log SHALL name the SHA of each failing commit and the rule it broke, and the PR SHALL stay blocked from merging
    - `feat: adiciona galeria` → ok; `fix(ci)!: troca o runner` → ok
    - `adiciona galeria` → falha (`type-empty`); `feature: adiciona galeria` → falha (`type-enum`); `feat: Adiciona galeria` → falha (`subject-case`); título com 101 caracteres → falha (`header-max-length`); `Update file` de `claude[bot]` → falha
    - PR com 3 commits em que só o do meio é inválido → falha, com o SHA do do meio e só ele
    - `Merge branch 'develop' into feature/x` e `Merge pull request #N from cdpfernando/develop` (dois pais) → não conferidos
20. The system SHALL update `.specs/features/f0-repositorio/verify_repo.py` C20 so that it expects `master` to require exactly `release-guard`, `gates` and `commits` from `integration_id` 15368, and the script SHALL exit 0 after this slice
21. WHEN the owner opens a PR from `develop` into `master` after this slice merges into `develop` THEN `release-guard`, `gates` and `commits` SHALL all conclude `success`, while PRs #1 (`feature/x`), #2 (`develop-hotfix`) and #6 (`guard-bypass`) into `master` SHALL stay blocked

## Out of scope

| Excluded | Why |
| --- | --- |
| Impedir que um PR enfraqueça os próprios gates (editar o workflow, o script `gates`, a config do Biome ou do commitlint, apagar testes) | `pull_request` roda a versão do PR; quem julga a mudança é o Revisor e o merge humano (D2, D7). `pull_request_target` aqui rodaria o código do PR com o token da branch padrão |
| Deploy só com o CI verde ("Wait for CI") | fatia Railway; esta fatia entrega o check `gates` no push de `develop` e `master` que ela espera |
| Hooks locais que rodam `pnpm gates` e o commitlint | fatia Hooks; esta fatia deixa o comando e a config do commitlint versionados para ela |
| Contar falhas de CI e disparar rodadas de correção | fatia Implementador |
| Limite mínimo de cobertura de testes | não está no desenho da F0 nem no PRD |
| Outros navegadores ou larguras no Playwright | o PRD §9 e o desenho pedem o fluxo a 360 px; outros entram se uma feature pedir |
| Banco, armazenamento, autenticação, telas do Stitch | F2 em diante (desenho F0, Escopo → Fora) |
| Dependabot ou Renovate | não estão no desenho da F0 |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Regras de Conventional Commits | commitlint com `@commitlint/config-conventional` (AD-010) | user: "commitlint conventional (Recommended)" | y |
| Gate falhando no meio | roda os quatro e sai 1 (AD-009) | user: "Run all, then fail (Recommended)" | y |
| Branch atualizada antes do merge | não exigida (AD-011) | user: "No (Recommended)" | y |
| Conteúdo da página inicial | `h1` `leafen` e a linha `Galeria de seleção e entrega de fotos`, em pt-BR, sem imagem nem link | user: "Name + one line (Recommended)" | y |
| Commits de merge num PR | não conferidos pelo `commits` (todo commit com dois pais) | o `Merge pull request #N` do GitHub e o merge de `develop` numa feature não são escritos por quem faz o commit; o commitlint já os ignora pelo título | n |
| Versão do Node | 24 (LTS até 04/2028), em `.nvmrc` e `engines` | é a instalada nesta máquina (v24.16.0); local e CI iguais | n |
| Onde o app fica | na raiz do repositório | um só app na versão 1 (PRD §9) | n |
| Tailwind | incluído agora | PRD §9 escolhe Tailwind; a F2 já precisa dele | n |
| Navegador e tela do Playwright | só Chromium, 360 × 800 | o PRD fixa só a largura; um motor mantém o gate rápido | n |
| O que o Biome lê | o app, os scripts e as configs; nunca `.claude/`, `.cursor/`, `.windsurf/`, `.agents/`, `.specs/` | as skills são instaladas pelo lock de `.agents/` e o `lessons.json` é escrito por script: reformatar quebra quem os escreve | n |
| Push novo num PR com `gates` rodando | a execução anterior é cancelada (`cancelled`, não `failure`) | economiza minutos de Actions; o Implementador conta só execuções `failure` | n |

**Open questions:** none - all resolved or logged above.

## Differences from the source

None - the product matches the source

## Sources

- `.design/f0-fundacao.md`, seção Fatias → Gates, Vocabulário (**gates**) e D6, D7 - binding - escopo e comportamento da fatia
- `docs/PRD.md` §8 e §9 - binding - Conventional Commits no CI, pilha (Next.js App Router, TypeScript, Tailwind, pnpm, Biome, Vitest, Playwright a 360 px, `tsc --noEmit`)
- `.specs/features/f0-repositorio/plan.md`, Out of scope e Landing 7 - binding - esta fatia acrescenta o check dos gates aos mesmos rulesets
- Rulesets `develop` (28720302) e `master` (28720304), lidos via `gh api` em 04/12/2026 - estado atual: `master` exige só `release-guard` (`integration_id` 15368), `strict` `false`
