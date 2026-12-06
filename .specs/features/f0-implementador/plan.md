# F0 Fundação - Implementador

**Approved**: 2026-12-05 - user: "plan aprovado"

> Build this with **tlc-implement**. Every criterion becomes a check with a proof; nothing under
> the open questions is settled while building.

## Problem

Uma feature com plano aprovado em `.specs/features/<feature>/plan.md` hoje só vira código se o dono
abrir uma sessão local e construir à mão ou com um agente na própria máquina. O commit sai com o autor
humano, então pela regra D1 a F9 conta esse PR como trabalho humano, e o ciclo do PRD §8 ("código +
testes (IA, GitHub Actions)") não existe: nenhum workflow lê o label `ia`, os checks `gates` e
`commits` ficam vermelhos sem que ninguém além do dono reaja, e o Revisor (próxima fatia) não tem
para quem despachar uma rodada. Cada feature construída assim é uma a menos na métrica do critério
de aceite 7 do PRD. O desenho não traz número a medir: nenhuma feature foi construída por agente.

Quando isto sair, o dono aplica `ia` numa issue que aponta para um plano aprovado e recebe um PR
para `develop` aberto por `claude[bot]`, com todos os commits de `claude[bot]`. Um `gates` ou
`commits` vermelho nesse PR volta para o agente até 3 vezes, uma rodada despachada pelo Revisor
também, e o laço para com `revisao-humano` quando estoura ou quando alguém mais faz commit no PR.

## Shape

Reusa a claude-code-action e o app GitHub Claude como vêm, a skill tlc-implement já versionada em
`.claude/skills/` e os checks `gates` e `commits` da fatia Gates, sem orquestrador próprio (desenho
F0, Resumo 4). As regras que decidem se uma execução acontece - achar o plano na issue, conferir a
linha `**Approved**:`, contar as falhas de CI do PR, recusar PR com commit humano ou com
`revisao-humano` - rodam num módulo TypeScript do repositório coberto pelo Vitest dentro do gate
`vitest`, como `scripts/gates-lib.ts` faz para os gates; o workflow só chama esse módulo e age no
resultado.

1. o dono aplica `ia` numa issue -> GitHub Actions (exists) dispara `issues: labeled` no workflow
   `implementador` (door 5); o job só começa se `sender.login == "cdpfernando"` e o label é `ia`
2. decisão de entrada (new) - lê o corpo da issue e o plano em `develop` (door 3); sem plano
   aprovado comenta e encerra; com PR aberto de `feature/issue-<N>` comenta o link e encerra; com a
   branch sem PR aberto apaga a branch (door 4)
3. claude-code-action (door 1, door 2) - autentica no app Claude com o token da assinatura,
   cria `feature/issue-<N>` a partir de `develop`, roda tlc-implement sobre o plano e abre o PR para
   `develop` como `claude[bot]`; limite de 60 min
4. out: PR de `claude[bot]`; o push e a abertura feitos com o token do app disparam `gates` e
   `commits` (exists); comentário na issue com o link do PR, ou `revisao-humano` e o link da
   execução se o agente falhou
5. `gates` ou `commits` (exists) concluem `failure` num PR -> `workflow_run` (door 6) no
   `implementador`; decisão de rodada (new) - PR de `claude[bot]`, aberto, sem `revisao-humano`,
   todos os commits de `claude[bot]`, contagem de falhas ≤ 3 - espera os dois checks do commit e
   o agente da issue terminarem, comenta no PR `Rodada de CI em <sha>.` (uma rodada por commit) e
   despacha a rodada, ou aplica `revisao-humano`
6. o Revisor (fatia seguinte) despacha `workflow_dispatch` com `pr` e `review_id` (door 5) ->
   mesma decisão de rodada, sem a contagem de CI
7. claude-code-action (door 1) - roda na branch do PR com o log da falha ou com a review; limite de
   30 min; out: commits novos no mesmo PR, que disparam `gates` e `commits` de novo

```mermaid
flowchart TD
  D["1. dono aplica ia na issue"] --> IMP["workflow implementador (door 5)"]
  IMP --> E["2. decisão de entrada (new)"]
  E -->|sem plano aprovado| C1["issue (exists): comentário"]
  E -->|PR aberto| C2["issue (exists): link do PR"]
  E -->|ok| A["3. claude-code-action (door 1, 2): tlc-implement em feature/issue-N"]
  A -->|"4. PR de claude[bot]"| PR["PR para develop (exists)"]
  A -->|falhou ou 60 min| RH1["issue (exists): revisao-humano"]
  PR --> G["gates e commits (exists)"]
  G -->|"5. failure (workflow_run, door 6)"| R["decisão de rodada (new)"]
  REV["6. Revisor: workflow_dispatch pr + review_id (door 5)"] --> R
  R -->|commit humano ou revisao-humano| X["PR (exists): sem rodada"]
  R -->|4ª falha| RH2["PR (exists): revisao-humano"]
  R -->|ok| A2["7. claude-code-action (door 1) na branch do PR, 30 min"]
  A2 -->|commits novos| PR
```

**Changes underneath**

| Front | What changes |
| --- | --- |
| domain | **rodada** (vocabulário do desenho F0) passa a ser uma execução do job de rodada do `implementador`; a falha de CI que conta é a de `gates` ou `commits` no PR. O Revisor e a F9 contam com a mesma leitura (D4) |
| domain | **plano aprovado** passa a ter forma conferida por máquina: a linha `**Approved**: AAAA-MM-DD - user: "..."` em `develop` (door 3) - toda issue futura com `ia` depende dela |
| stored data | nada a migrar; o repositório ganha o app Claude instalado e o segredo `CLAUDE_CODE_OAUTH_TOKEN`, criados pelo dono |
| readers | `gates.yml` e `commits.yml` não mudam, mas o `name:` deles (`gates`, `commits`) passa a ser lido pelo `workflow_run` (door 6): renomear um deles desliga as rodadas de CI (critério 27) |
| readers | a fatia Revisor consome o `workflow_dispatch` do `implementador` (door 5) e identifica o PR do agente por `user.login == "claude[bot]"` (critério 6) |
| readers | a F9 lê o autor dos commits: só os de `claude[bot]` (id 209825114) contam como do agente (critério 7) |

Data: none - nenhum dado da aplicação; o estado do laço é o que o GitHub registra (D4): autores dos
commits, execuções do CI, labels e reviews.

```mermaid
stateDiagram-v2
  [*] --> Aberto: claude[bot] abre o PR (critério 1)
  Aberto --> CorrigindoCI: gates ou commits failure, falha 1 a 3
  CorrigindoCI --> Aberto: claude[bot] faz commit
  Aberto --> PrecisaHumano: 4ª falha de CI
  Aberto --> CorrigindoRevisao: Revisor despacha pr + review_id
  CorrigindoRevisao --> Aberto: claude[bot] faz commit
  CorrigindoCI --> PrecisaHumano: agente falha, estoura ou pergunta
  CorrigindoRevisao --> PrecisaHumano: agente falha, estoura ou pergunta
  Aberto --> Humano: commit de outro autor
  CorrigindoCI --> Humano: commit de outro autor
  CorrigindoRevisao --> Humano: commit de outro autor
  PrecisaHumano --> Humano
  Aberto --> Mergeado: cdpfernando faz o merge
  Humano --> Mergeado: cdpfernando faz o merge
  Mergeado --> [*]
```

## Surface

| Route | In | Out | Status | Who |
| --- | --- | --- | --- | --- |
| `workflow_dispatch` `.github/workflows/implementador.yml` | `pr` (número do PR), `review_id` (id da review) | commits novos na branch do PR, ou nada com o motivo no log da execução | `204` no despacho; a execução conclui `success` quando roda ou recusa pela regra e `failure` quando o agente falha; `403`/`404` para quem não pode despachar | quem tem escrita no repositório (o dono) e o `GITHUB_TOKEN` do próprio repositório com `actions: write` (o Revisor); os demais recebem 404/403 do GitHub |

## Landing

| One-way door | Literal shape | Alternative rejected |
| --- | --- | --- |
| 1. identidade do agente (D1, AD-018) | `anthropics/claude-code-action@v1` autenticada pelo app GitHub Claude (OIDC, `permissions: id-token: write`), com `bot_id: "209825114"` e `bot_name: "claude[bot]"`; commits com autor e committer `claude[bot] <209825114+claude[bot]@users.noreply.github.com>`; o PR aberto com o token do mesmo app | o `bot_id` padrão da action, `41898282` - é o id de `github-actions[bot]`, a identidade do Revisor (D2), e a F9 atribuiria os commits ao bot errado; `GITHUB_TOKEN` - o PR sairia de `github-actions[bot]` e os eventos dele não disparam `gates` e `commits`; um PAT do dono - os commits contariam como humanos (D1) |
| 2. conta de IA (D3) | segredo `CLAUDE_CODE_OAUTH_TOKEN` (token da assinatura Claude, gerado com `claude setup-token`) passado em `claude_code_oauth_token`; o workflow nunca referencia `anthropic_api_key` | chave de API cobrada por uso - o dono decidiu a assinatura (D3) |
| 3. ponteiro issue → plano (AD-013) | o corpo da issue cita exatamente um caminho que casa com `\.specs/features/[a-z0-9][a-z0-9-]*/plan\.md`; o arquivo existe em `develop` e tem uma linha que casa com `^\*\*Approved\*\*: \d{4}-\d{2}-\d{2} - user: ".+"$` | primeira linha fixa `Plano: <caminho>` - o dono escolheu o caminho no corpo |
| 4. branch do agente (AD-014) | `feature/issue-<N>` a partir de `develop`; sem PR aberto nela, a branch velha é apagada e recriada no próximo `ia` | `feature/<pasta-do-plano>` - colide com branches humanas e com uma segunda issue do mesmo plano; `claude/issue-<N>`, padrão da action - foge do `feature/*` do PRD §8 |
| 5. contrato de rodada consumido pelo Revisor (AD-017) | workflow `.github/workflows/implementador.yml`, nome `implementador`, gatilho `workflow_dispatch` com inputs obrigatórios `pr` e `review_id` (strings com o número do PR e o id da review); o Revisor despacha com o `GITHUB_TOKEN` e `permissions: actions: write` | `repository_dispatch` - sem inputs tipados nem botão para o dono repetir uma rodada à mão; review ou label do Revisor como gatilho - eventos do `GITHUB_TOKEN` não disparam workflows (D4) |
| 6. gatilho das rodadas de CI | `workflow_run` com `workflows: [gates, commits]` e `types: [completed]`, só `conclusion == "failure"` e `event == "pull_request"`; o arquivo vem da branch padrão (`develop`, protegida) | `check_suite`/`check_run` - não disparam para checks criados pelo GitHub Actions; o próprio `gates.yml` chamar o agente - o PR decidiria o próprio gatilho (L-002) |

- Nothing else in this change is hard to reverse

## Criteria

### S1: Issue com `ia` vira PR de `claude[bot]` (P1)

O dono aplica `ia` numa issue que aponta para um plano aprovado e recebe um PR para `develop` aberto e escrito só por `claude[bot]`.

**Acceptance Criteria**

1. WHEN cdpfernando applies the label `ia` to an issue whose body cites exactly one `.specs/features/<feature>/plan.md` that exists on `develop` with an approval line THEN the system SHALL run the agent with the skill tlc-implement on that plan, on a branch `feature/issue-<N>` created from the current head of `develop`, and open exactly one PR from it into `develop`
2. The approval line SHALL be a line of the plan that matches `^\*\*Approved\*\*: \d{4}-\d{2}-\d{2} - user: ".+"$`
   - `**Approved**: 2026-12-04 - user: "plan aprovado"` → aceita; `**Approved**: pending` → recusa; `**Approved**: <written when the user approves - YYYY-MM-DD - user: "their words">` (a linha do template) → recusa
   - plano aprovado só numa branch `feature/*` e não em `develop` → recusa
3. IF the issue body cites no such path, cites two or more different ones, or the cited file does not exist on `develop` or has no approval line THEN the system SHALL create no branch and no PR and SHALL comment on the issue `Esta issue precisa citar exatamente um .specs/features/<feature>/plan.md que exista em develop com a linha **Approved**.`
   - corpo cita `.specs/features/f2-conta/plan.md` duas vezes → um caminho só, aceita; cita `f2-conta` e `f3-upload` → recusa
4. IF the label `ia` is applied by anyone other than cdpfernando, or a label other than `ia` is applied THEN the system SHALL run no job step that reads the issue, creates a branch or comments
5. IF the issue already has an open PR whose head is `feature/issue-<N>` THEN the system SHALL open no second PR and run no agent, and SHALL comment on the issue with that PR's link
6. The PR SHALL have `user.login` `claude[bot]`, base `develop`, head `feature/issue-<N>`, and a body that cites the plan path and contains `Closes #<N>`, so that its merge into `develop` closes the issue
7. The system SHALL give every commit the agent adds author and committer name `claude[bot]` and e-mail `209825114+claude[bot]@users.noreply.github.com`, and the GitHub API SHALL report its `author.login` as `claude[bot]`
   - um commit com e-mail `41898282+claude[bot]@users.noreply.github.com` → falha: o GitHub o atribui a `github-actions[bot]`
8. WHEN the PR is opened THEN the checks `gates` and `commits` SHALL run on its head commit without anyone re-running them
9. WHEN the PR is opened THEN the system SHALL comment on the issue with the PR's link
10. IF `feature/issue-<N>` exists and has no open PR (its PR was closed or merged, or none was opened) THEN the system SHALL delete it and start the new run from the current head of `develop`
11. IF the agent fails, reaches 60 minutes, or ends without an open PR from `feature/issue-<N>` THEN the issue SHALL receive the label `revisao-humano` and a comment with the link of the workflow run, and the workflow SHALL open no PR itself
12. IF tlc-implement reaches a point where it asks a human THEN the agent SHALL post the question as a comment - on the PR if one is open, otherwise on the issue - apply `revisao-humano` to that PR or issue, and end with no further commit; the label `ia` counts as the owner's go-ahead to push and open the PR, so those are not questions
13. WHILE a run for an issue is in progress, WHEN `ia` is applied to the same issue again THEN the system SHALL NOT start a second agent run in parallel for that issue; the later run, when it starts, follows criterion 5. Runs for different issues SHALL run in parallel, each on its own branch and PR
    - `ia` em #20 e #21 no mesmo minuto → duas execuções ao mesmo tempo, PRs de `feature/issue-20` e `feature/issue-21`
14. The agent SHALL run with the model `claude-opus-5-5`, authenticated by the secret `CLAUDE_CODE_OAUTH_TOKEN`, and no workflow in the repository SHALL reference `anthropic_api_key` or `ANTHROPIC_API_KEY`

15. WHEN cdpfernando applies `ia` to the proof issue, which cites `.specs/features/f0-saude/plan.md` (a plan for `GET /api/saude` answering 200 `{"status":"ok"}`, written with tlc-plan and approved by the owner before the proof) THEN the system SHALL open a PR as in criteria 1, 6 and 7 whose `gates` and `commits` conclude `success`, and the issue SHALL be closed when the owner merges it into `develop`

### S2: CI vermelho volta para o agente até 3 vezes (P1)

Um `gates` ou `commits` vermelho num PR de `claude[bot]` vira uma rodada de correção no mesmo PR; a 4ª falha encerra com `revisao-humano`.

**Acceptance Criteria**

16. WHEN `gates` or `commits` concludes `failure` on an open PR whose author is `claude[bot]`, every commit is by `claude[bot]`, and the label `revisao-humano` is absent, and the failure count is 1, 2 or 3 THEN the system SHALL run the agent on the PR's branch with the failed run's log, limited to 30 minutes, and the agent's commits SHALL land on the same PR
17. The failure count of a PR SHALL be the number of distinct head commits of that PR on which a `gates` or `commits` run triggered by `pull_request` concluded `failure`; a `cancelled` run counts nothing, and one round is decided per commit only once both `gates` and `commits` have completed on it and that commit is still the PR's head (AD-016)
    - commit A com `gates` e `commits` em `failure` → contagem 1, uma rodada só, com os logs dos dois
    - A, B e C vermelhos → 3 rodadas; D vermelho → contagem 4, nenhuma rodada (critério 18)
    - `gates` de A `cancelled` por um push novo → A não conta
    - `gates` de A falha mas a rodada de A já empurrou B antes do `commits` de A terminar → nenhuma segunda rodada para A
18. IF the failure count reaches 4 THEN the system SHALL run no agent, apply `revisao-humano` to the PR, and comment on the PR `Laço encerrado: 4ª falha de CI. Precisa de revisão humana.`
19. IF any commit of the PR has an author other than `claude[bot]` THEN the system SHALL run no round for that PR, now or after any later commit
    - commit do dono e depois um commit de `claude[bot]` que falha no `gates` → nenhuma rodada
20. IF the PR has the label `revisao-humano` THEN the system SHALL run no round for it
21. IF the failing PR's author is not `claude[bot]` (a PR of the owner, for example) THEN the system SHALL run no round and post nothing
22. IF the agent of a round (CI or review) fails or reaches 30 minutes THEN the PR SHALL receive the label `revisao-humano` and a comment with the link of the workflow run, and no further round SHALL run on it (criterion 20); a question to a human follows criterion 12

### S3: Rodada despachada pelo Revisor (P1)

O Revisor (fatia seguinte), ou o dono à mão, despacha uma rodada com o número do PR e a review; o agente corrige no mesmo PR.

**Acceptance Criteria**

23. WHEN the workflow `implementador` is dispatched with `pr` and `review_id`, and the PR passes the guards of criteria 19, 20 and 21, and the review belongs to that PR and was submitted by `github-actions[bot]` THEN the system SHALL run the agent on the PR's branch with the body and the inline comments of that review, limited to 30 minutes, and the agent's commits SHALL land on the same PR
24. IF the review does not belong to the PR or was not submitted by `github-actions[bot]` THEN the system SHALL run no agent and the run's log SHALL say which input was refused
25. WHILE a round runs on a PR, WHEN another round is triggered for the same PR THEN the system SHALL NOT run both agents at the same time on that PR's branch

### S4: As regras cobertas pelos gates (P1)

**Acceptance Criteria**

26. The rules of criteria 2, 3, 5, 10, 17, 18, 19, 20, 21 and 24 SHALL run in a TypeScript module of the repository covered by Vitest tests that run inside the `vitest` gate, and `pnpm gates` SHALL exit 0
27. The workflow `implementador` SHALL trigger on `workflow_run` of workflows named exactly `gates` and `commits`, and a Vitest test SHALL fail if `.github/workflows/gates.yml` or `.github/workflows/commits.yml` stops declaring that `name:`

## Out of scope

| Excluded | Why |
| --- | --- |
| A review, o veredito e a contagem das 3 revisões | fatia Revisor (D2, D5); esta fatia só recebe a rodada despachada |
| A permissão "Allow GitHub Actions to create and approve pull requests" | fatia Revisor (default 2 dela); o PR do agente sai com o token do app Claude e não precisa dela |
| Hooks do Claude Code dentro do agente da nuvem | desenho F0, fatia Hooks, default 1: lá o CI cumpre o papel; a fatia Hooks garante que eles não rodem na action |
| Deploy de homologação e produção | fatia Railway |
| Script de métricas | F9; esta fatia garante o autor `claude[bot]` que ele lê |
| Agente em PR de fork ou acionado por terceiro | D3: só o label do dono aciona; a action ignora forks por padrão |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Como a issue aponta para o plano | exatamente um `.specs/features/<feature>/plan.md` no corpo, aprovado em `develop` (AD-013) | user: "Caminho no corpo (Recommended)" | y |
| Nome da branch do agente | `feature/issue-<N>`; sem PR aberto, a branch velha é apagada e recriada (AD-014) | user: "feature/issue-<N> (Recommended)" | y |
| Unidade da contagem de falhas de CI | um commit do PR com `gates` ou `commits` em `failure` conta 1; `cancelled` não conta (AD-016) | user: "Uma por commit (Recommended)" | y |
| Agente de uma rodada falha ou estoura | `revisao-humano` no PR e comentário com o link da execução | user: "revisao-humano no PR (Recommended)" | y |
| A issue fecha no merge | o corpo do PR traz `Closes #<N>`; o merge em `develop` fecha a issue | user: "Fecha no merge em develop (Recommended)" | y |
| O que a issue de prova pede | `GET /api/saude` → 200 `{"status":"ok"}`, com plano próprio aprovado pelo dono | user: "Rota GET /api/saude (Recommended)" | y |
| Duas issues com `ia` ao mesmo tempo | uma execução por issue, em paralelo | user: "Em paralelo (Recommended)" | y |
| Modelo e limites | `claude-opus-5-5`; 60 min por issue, 30 min por rodada | user: "Opus 5.5, 60 / 30 min (Recommended)" | y |
| tlc-implement pergunta a um humano na nuvem | comenta a pergunta, aplica `revisao-humano` e encerra; o label `ia` é o aval de push e PR (AD-015) | user: "Para e pede humano (Recommended)" | y |
| `revisao-humano` na issue quando o dono aplica `ia` de novo | não bloqueia: o label do dono é a decisão de tentar de novo; o workflow remove `revisao-humano` da issue ao começar | o desenho põe `revisao-humano` como fim do laço automático, e o `ia` aplicado de novo é humano | n |
| Texto da issue lido pelo agente | o título, o corpo e o plano; comentários da issue de outros autores não entram no prompt | repositório público: comentário de terceiro é injeção de prompt (desenho F0, D3) | n |

**Open questions:**

- `blocks go-live` - o dono instala o app GitHub Claude (github.com/apps/claude) em `cdpfernando/leafen` e cria o segredo `CLAUDE_CODE_OAUTH_TOKEN` com `claude setup-token`; o builder pede os dois quando chegar na primeira execução real (critério 1)
- `blocks go-live` - o plano `.specs/features/f0-saude/plan.md` da issue de prova, escrito com tlc-plan e aprovado pelo dono (critério 15)

## Differences from the source

None - the product matches the source

## Sources

- `.design/f0-fundacao.md`, seção Fatias → Implementador, Ciclo de vida, Vocabulário e D1, D3, D4, D5 - binding - escopo, comportamento e contrato da fatia
- `docs/PRD.md` §8 - binding - ciclo, branch `feature/*`, máx. 3 rodadas e `revisao-humano`
- `.specs/STATE.md` AD-002, AD-003, AD-005, AD-009, AD-010, AD-011 - binding - branch padrão, rulesets, labels, gates e commits
- claude-code-action (github.com/anthropics/claude-code-action), `action.yml`, `docs/security.md`, `docs/faq.md`, `docs/configuration.md`, lidos via Context7 em 05/12/2026 - a action não abre PR sozinha; `bot_id` padrão `41898282`; `CLAUDE_BRANCH`; `workflow_dispatch` sem checagem de ator própria; `workflow_run` confere o ator da execução de origem; `actions: read` para ler logs de CI
- `gh api users/claude[bot]` → id 209825114; `gh api users/github-actions[bot]` → id 41898282, lidos em 05/12/2026
- Estado do repositório lido via `gh api` em 05/12/2026: `can_approve_pull_request_reviews: false`, nenhum segredo, labels `ia` e `revisao-humano` existem
