# F0 Fundação - Revisor

**Approved**: 2026-12-06 - user: "aprovado"
**Revised**: 2026-12-06 - user: "Confirmo (Recommended)" - the Shape kept true while building: the-judge writes the review and the job `publicacao` posts it; `implementador.yml` gains a `run-name`; a review round with no new commit applies `revisao-humano`

> Build this with **tlc-implement**. Every criterion becomes a check with a proof; nothing under
> the open questions is settled while building.

## Problem

Um PR de `claude[bot]` para `develop` hoje chega ao dono só com `gates` e `commits` verdes: nenhum
outro agente lê o código contra o `AGENTS.md` e os critérios do plano aprovado, como o PRD §8 pede
("revisão por agente separado"). O dono é o único revisor de tudo o que o agente escreve, e a
entrada `workflow_dispatch` com `pr` e `review_id` que o Implementador já aceita (AD-017) não tem
quem a chame: o laço "ajustar → reverificar → revisar, máx. 3 rodadas" do PRD §8 não existe, e a F9
não terá rodadas de revisão para contar. Os PRs do próprio dono para `develop` também entram sem
segunda leitura. A fonte não traz número a medir: nenhum PR foi revisado por agente ainda.

Quando isto sair, todo PR de `claude[bot]` para `develop` com os checks verdes recebe uma review de
`github-actions[bot]` escrita em português: `APPROVE` deixa o PR pronto para o merge do dono, e um
pedido de mudanças nas revisões 1 e 2 volta para o Implementador no mesmo PR, até a 3ª revisão sem
aprovação encerrar com `revisao-humano`. Os PRs do dono para `develop` recebem a mesma leitura como
comentário.

## Shape

Reusa a claude-code-action, a skill the-judge já versionada em `.claude/skills/the-judge/`, o
`workflow_dispatch` do `implementador` (AD-017) e os checks `gates` e `commits`, sem orquestrador
próprio (desenho F0, Resumo 4). As regras que decidem se uma revisão acontece e o que vem depois
dela (de quem é o PR, se ele está verde no head, se o head já foi revisado, quantas revisões já houve,
se o PR tem commit humano ou `revisao-humano`, se despacha, encerra ou só comenta) rodam num módulo
TypeScript do repositório coberto pelo Vitest dentro do gate `vitest`, como
`scripts/implementador-lib.ts` faz para o Implementador; o workflow só chama esse módulo e age no
resultado.

1. `gates` ou `commits` (exists) concluem `success` num PR -> `workflow_run` (door 4) no workflow
   `revisor` (new), lido de `develop`; o job não roda nada para PR de fork, de base diferente de
   `develop` ou de autor que não seja `claude[bot]` nem `cdpfernando`
2. decisão de revisão (new) - lê o PR, os checks do head e as reviews de `github-actions[bot]`;
   pula se `gates` ou `commits` do head não estão os dois em `success`, se o head já tem review
   do Revisor ou se o teto de 3 revisões foi atingido; espera enquanto uma execução do
   `implementador` (exists) roda na issue ou no PR, até 70 min; decide o modo: `laço` (PR de
   `claude[bot]` só com commits de `claude[bot]` e sem `revisao-humano`) ou `comentário` (PR do
   dono, ou de `claude[bot]` com commit humano)
3. claude-code-action (door 1) - autenticada no GitHub com o `GITHUB_TOKEN` (door 1) e na Anthropic
   com `CLAUDE_CODE_OAUTH_TOKEN`; roda a the-judge no head do PR, em português, contra o `AGENTS.md`
   e o plano citado no corpo do PR, lido de `develop`; limite de 30 min; o `GITHUB_TOKEN` dela é só
   de leitura e a the-judge para no `findings.json` aprovado pelo gate dela, sem postar
4. publicação (new) - o job `publicacao`, o único que escreve, roda o `review_gate.py` de `develop` e
   posta uma review de `github-actions[bot]` no head (door 2 libera o `APPROVE`); no modo
   `comentário` o evento é sempre `COMMENT`
5. decisão depois da review (new) - modo `laço`, veredito diferente de `APPROVE`: na revisão 1 ou 2
   despacha `workflow_dispatch` no `implementador` (exists, door 5 dele) com `pr` e `review_id`; na
   3ª aplica `revisao-humano` e comenta; agente falhou ou estourou: comentário de handoff e
   `revisao-humano`
6. a rodada do `implementador` (exists) empurra commits de `claude[bot]` -> `gates` e `commits`
   rodam de novo -> volta ao passo 1

```mermaid
flowchart TD
  G["1. gates e commits (exists): success no PR"] -->|"workflow_run (door 4)"| W["workflow revisor (new)"]
  W -->|"fork, base != develop, outro autor"| N["workflow revisor (new): nenhum step do PR"]
  W --> D["2. decisão de revisão (new)"]
  D -->|"head não verde, já revisado, teto 3, revisao-humano sem commit humano"| S["decisão de revisão (new): pula, motivo no log"]
  D -->|"implementador rodando"| ESP["decisão de revisão (new): espera até 70 min"]
  ESP -->|"estourou"| RH0["PR (exists): revisao-humano"]
  ESP --> D
  D -->|"modo laço ou comentário"| A["3. claude-code-action com GITHUB_TOKEN (door 1): the-judge, 30 min"]
  A -->|"4. publicacao: review de github-actions[bot] (door 2)"| R["PR (exists)"]
  A -->|"falhou ou 30 min"| H["PR (exists): handoff + revisao-humano"]
  R --> P["5. decisão depois da review (new)"]
  P -->|"APPROVE, ou modo comentário"| M["PR (exists): aguarda o merge do dono"]
  P -->|"revisão 1 ou 2 sem APPROVE"| I["implementador (exists): workflow_dispatch pr + review_id"]
  P -->|"3ª sem APPROVE"| RH["PR (exists): revisao-humano"]
  I -->|"6. commits de claude[bot]"| G
```

**Changes underneath**

| Front | What changes |
| --- | --- |
| domain | **revisão** (D5) passa a ser uma review de `github-actions[bot]` num PR, de qualquer estado (`APPROVED`, `CHANGES_REQUESTED`, `COMMENTED`); o teto de 3 é contado assim por PR. **rodada de revisão** é uma revisão 1 ou 2 sem `APPROVE` num PR em modo `laço`, seguida do despacho (door 3) - a F9 conta com essa leitura |
| domain | o veredito `COMMENT` da the-judge (🟠 sem 🔴) vale como pedido de mudanças no modo `laço` |
| stored data | nada a migrar; o dono liga a opção do repositório que deixa o `GITHUB_TOKEN` aprovar PRs (door 2) |
| readers | o job `rodada` do `implementador` (exists) recebe o despacho e já confere que a review é de `github-actions[bot]` e do PR (critério 23 dele); a lógica dele não muda. O `implementador.yml` ganha um `run-name` que diz para quem cada execução trabalha (o título da issue, `rodada de revisão no PR #<n>` ou `rodada de CI em <branch>`): é por ele que a decisão de revisão sabe que o Implementador roda no PR (critério 5). Uma rodada de revisão que termina em success sem commit novo no PR passa a aplicar `revisao-humano` com um comentário, porque sem commit os checks não rodam de novo e o laço pararia sem label (decidido pelo dono na verificação: "revisao-humano (Recommended)") |
| readers | `gates.yml` e `commits.yml` não mudam, mas o `name:` deles passa a ser lido também pelo `workflow_run` do `revisor` (critério 27) |
| readers | `.claude/skills/the-judge/scripts/post_review.py` descobre o próprio login com `gh api user`, rota de token de usuário que o `GITHUB_TOKEN` não tem; no CI ele não roda: o agente para no Step 6 (o `findings.json` aprovado pelo `review_gate.py`), com um `GITHUB_TOKEN` só de leitura, e o job `publicacao` do `revisor` roda o mesmo `review_gate.py` de `develop` e posta a review com o veredito da the-judge (critério 13), `commit_id` no head revisado; a skill não muda |
| readers | a F9 lê as reviews de `github-actions[bot]` e os despachos do `implementador` para contar rodadas de revisão |

Data: none - nenhum dado da aplicação; o estado do laço é o que o GitHub registra (D4): reviews,
execuções do CI, autores dos commits e labels.

```mermaid
stateDiagram-v2
  [*] --> Verde: gates e commits success no head
  Verde --> EmRevisao: decisão de revisão aceita
  EmRevisao --> Aprovado: APPROVE (modo laço)
  EmRevisao --> Corrigindo: sem APPROVE, revisão 1 ou 2 (modo laço)
  Corrigindo --> Verde: rodada do implementador, commits novos, checks verdes
  EmRevisao --> PrecisaHumano: 3ª revisão sem APPROVE (modo laço)
  EmRevisao --> PrecisaHumano: agente revisor falha ou estoura 30 min
  Verde --> PrecisaHumano: implementador não terminou em 70 min
  EmRevisao --> Comentado: modo comentário
  Comentado --> Verde: commit novo, até 3 revisões
  Aprovado --> Mergeado: dono faz o merge
  Comentado --> Mergeado: dono faz o merge
  PrecisaHumano --> Mergeado: dono faz o merge
  Mergeado --> [*]
```

## Surface

None - nothing consumed outside: o `revisor` só roda por `workflow_run` e só chama o
`workflow_dispatch` que o `implementador` já expõe (AD-017).

## Landing

| One-way door | Literal shape | Alternative rejected |
| --- | --- | --- |
| 1. identidade do Revisor (D2) | `anthropics/claude-code-action@v1` com `github_token: ${{ github.token }}` e `claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}`; toda review, comentário e label do Revisor sai como `github-actions[bot]` (id 41898282); o workflow nunca usa o app Claude (`id-token: write` ausente) nem referencia `anthropic_api_key` | o app Claude, padrão da action - a review sairia de `claude[bot]`, o autor do PR, que não aprova o próprio PR, e a F9 confundiria revisor com implementador (D1); um PAT do dono - a review contaria como humana |
| 2. o `GITHUB_TOKEN` aprova PRs (AD-019) | `PUT /repos/cdpfernando/leafen/actions/permissions/workflow` com `can_approve_pull_request_reviews: true` e `default_workflow_permissions: read`; os rulesets de `develop` e `master` seguem com `required_approving_review_count: 0` | check obrigatório `revisor` em `develop` no lugar da review (default 2 do desenho) - o dono escolheu a review; e um job de `workflow_run` não põe check no PR sem criar um status pela API no SHA do head |
| 3. contagem de revisões lida pela F9 (AD-020) | revisão = review de `github-actions[bot]` no PR; teto de 3 por PR em qualquer modo; no modo `laço` as revisões 1 e 2 sem `APPROVE` despacham `implementador` com `pr` e `review_id`, e a 3ª aplica `revisao-humano` com o comentário `Laço encerrado: 3ª revisão sem aprovação. Precisa de revisão humana.` | contar só `CHANGES_REQUESTED` - o veredito `COMMENT` da the-judge sairia do teto e o laço poderia girar sem fim |
| 4. gatilho do Revisor | workflow `.github/workflows/revisor.yml`, `on: workflow_run` com `workflows: [gates, commits]` e `types: [completed]`, só `conclusion == "success"` e `event == "pull_request"`; o arquivo e o decisor vêm de `develop` (protegida) e o decisor é copiado antes de qualquer checkout do PR | `pull_request` ou `pull_request_target` - o primeiro deixa o PR decidir a própria revisão (L-002) e nenhum dos dois espera os checks terminarem |

- Nothing else in this change is hard to reverse

## Criteria

### S1: PR de `claude[bot]` verde recebe a review de `github-actions[bot]` (P1)

O dono abre um PR de `claude[bot]` com os checks verdes e encontra uma review do Revisor no head.

**Acceptance Criteria**

1. WHEN `gates` and `commits` have both concluded `success`, on `pull_request` runs, on the head commit of an open PR into `develop` whose author is `claude[bot]` THEN the system SHALL post exactly one review on that PR with `user.login` `github-actions[bot]` and `commit_id` equal to that head commit
   - `gates` termina `success` e `commits` ainda roda → nenhuma review; quando `commits` termina `success` → uma review
   - os dois terminam `success` no mesmo minuto → uma review só, não duas
2. IF `gates` or `commits` on the head commit concluded `failure` or `cancelled`, or has not completed THEN the system SHALL post no review for that commit
3. IF a review of `github-actions[bot]` with `commit_id` equal to the head commit already exists on the PR THEN the system SHALL post no second review for that commit
   - o dono reexecuta `gates` à mão num head já revisado → nenhuma review nova
4. The review SHALL be written by the skill the-judge, in Brazilian Portuguese with diacritics, with the verdict tokens `APPROVE`, `COMMENT` and `REQUEST_CHANGES`, code identifiers and tool output kept literal, judging against `AGENTS.md` and, when the PR body cites exactly one `.specs/features/<feature>/plan.md` that exists on `develop`, against the criteria of that plan as it is on `develop`
   - o PR muda o próprio `plan.md` → a review julga contra a versão de `develop`
   - corpo sem caminho de plano, ou com dois → a review julga só contra o `AGENTS.md` e diz isso no resumo
5. WHILE a run of the workflow `implementador` is queued or in progress for the PR or for the issue of its branch `feature/issue-<N>`, the system SHALL wait before deciding, re-reading the PR every 30 s, and SHALL review only a head commit that is still the PR's head when that run has ended
6. IF the wait of criterion 5 passes 70 minutes THEN the system SHALL post no review, apply `revisao-humano` to the PR and comment `A revisão esperou 70 minutos sem que o Implementador terminasse neste PR. Precisa de revisão humana.`
7. The agent of the review SHALL run with the model `claude-opus-5-5`, authenticated by the secret `CLAUDE_CODE_OAUTH_TOKEN`, limited to 30 minutes, and the workflow `revisor` SHALL NOT reference `anthropic_api_key` or `ANTHROPIC_API_KEY`
8. IF the review agent fails or reaches 30 minutes THEN the system SHALL comment on the PR `O Revisor falhou ao revisar <sha>: <motivo>. Execução: <link da execução>. Precisa de revisão humana.`, with `<motivo>` `falhou` or `estourou 30 minutos`, apply `revisao-humano`, and dispatch no round; that attempt SHALL NOT count as a review for criterion 11
9. The repository setting `can_approve_pull_request_reviews` SHALL be `true` and `default_workflow_permissions` SHALL stay `read`, as read from `GET /repos/cdpfernando/leafen/actions/permissions/workflow`, and the rulesets `develop` and `master` SHALL keep `required_approving_review_count` `0`

### S2: Pedido de mudanças volta para o Implementador, até 3 revisões (P1)

Uma review sem `APPROVE` num PR de `claude[bot]` vira uma rodada no mesmo PR; a 3ª sem aprovação encerra o laço.

**Acceptance Criteria**

10. WHEN the review on a PR in mode `laço` - author `claude[bot]`, every commit by `claude[bot]`, no label `revisao-humano` - has a verdict other than `APPROVE` and is review 1 or 2 THEN the system SHALL dispatch the workflow `implementador` with `pr` the PR number and `review_id` the id of that review, and the dispatch SHALL answer `204`
    - veredito `COMMENT` (🟠, nenhum 🔴) na revisão 1 → despacha
    - veredito `REQUEST_CHANGES` na revisão 2 → despacha
11. The review number of a PR SHALL be the count of reviews of `github-actions[bot]` on that PR, in any state, including the one just posted
12. IF the review on a PR in mode `laço` is review 3 and its verdict is not `APPROVE` THEN the system SHALL dispatch no round, apply `revisao-humano` and comment `Laço encerrado: 3ª revisão sem aprovação. Precisa de revisão humana.`
13. WHEN the verdict on a PR in mode `laço` is `APPROVE` THEN the review SHALL have state `APPROVED`, and the system SHALL dispatch no round and apply no label
14. IF the PR has 3 reviews of `github-actions[bot]` THEN the system SHALL post no further review on it, in any mode
15. IF a PR whose author is `claude[bot]` has the label `revisao-humano` and every commit is by `claude[bot]` THEN the system SHALL post no review and dispatch nothing

### S3: PRs do dono, e de `claude[bot]` com commit humano, recebem comentário (P1)

**Acceptance Criteria**

16. WHEN the checks of criterion 1 conclude `success` on the head of an open PR into `develop` whose author is `cdpfernando`, or whose author is `claude[bot]` with at least one commit by another author, THEN the system SHALL post one review as in criteria 1 to 4 with event `COMMENT` whatever the verdict, carrying the-judge's verdict token in its summary, and SHALL dispatch no round and apply no label
    - PR do dono com 🔴 → review `COMMENTED` cujo resumo diz `REQUEST_CHANGES`; nenhum despacho
    - PR de `claude[bot]` com commit do dono e `revisao-humano` → revisado em modo `comentário`
    - 4º head verde num PR do dono → nenhuma review (critério 14)

### S4: Quem não é revisado (P1)

**Acceptance Criteria**

17. IF the PR's head repository is not `cdpfernando/leafen`, its base is not `develop`, or its author is neither `claude[bot]` nor `cdpfernando` THEN the system SHALL run no step that checks out the PR, runs the agent, posts a review or comments
    - PR de fork de um terceiro com os checks aprovados e verdes → nada
    - PR `develop` → `master` do dono → nada
18. IF the PR is closed or merged when the decision runs THEN the system SHALL post no review

### S5: As regras cobertas pelos gates (P1)

**Acceptance Criteria**

19. The rules of criteria 1, 2, 3, 4 (which plan, if any), 5, 6, 10, 11, 12, 13, 14, 15, 16, 17 and 18 SHALL run in a TypeScript module of the repository covered by Vitest tests that run inside the `vitest` gate, and `pnpm gates` SHALL exit 0
20. The workflow `revisor` SHALL trigger on `workflow_run` of workflows named exactly `gates` and `commits`, read its decision module from `develop` before any checkout of the PR, and a Vitest test SHALL fail if it stops declaring that trigger
21. WHEN the next PR of `claude[bot]` into `develop` after this slice is merged reaches `gates` and `commits` `success` THEN that PR SHALL carry a review of `github-actions[bot]` on its head commit, in Portuguese, and, if its verdict is not `APPROVE`, a run of `implementador` dispatched with that PR and that review id

## Out of scope

| Excluded | Why |
| --- | --- |
| Exigir aprovação no ruleset de `develop` ou `master` | user: "Você aprova também, sem regra" - a segunda aprovação é a review do dono, como prática, e o merge segue humano (D7) |
| Revisar PRs para `master` | o desenho põe o Revisor em PRs para `develop`; `develop` → `master` é o PR do dono que só move o que já foi revisado |
| Despacho manual de uma revisão (`workflow_dispatch` no `revisor`) | nenhuma fonte pede; o dono reexecuta o job pelo GitHub se precisar |
| Revisor de outro fornecedor | alternativa considerada no desenho; o PRD pede agente separado, não fornecedor separado |
| Deploy de homologação e produção | fatia Railway |
| Hooks do Claude Code | fatia Hooks |
| Script de métricas | F9; esta fatia fixa a contagem que ele lê (AD-020) |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Como a aprovação do Revisor aparece | o dono liga "Allow GitHub Actions to create and approve pull requests"; o Revisor posta review `APPROVE` como `github-actions[bot]` (AD-019) | user: "Ligar e usar approve e exigir segunda aprovação" | y |
| A "segunda aprovação" | o dono posta a própria review `APPROVE` num PR de `claude[bot]` antes do merge, como prática; nenhum ruleset muda e nada bloqueia o merge sem ela | user: "Você aprova também, sem regra" | y |
| Veredito `COMMENT` da the-judge nas revisões 1 e 2 | despacha a rodada como um pedido de mudanças e conta para o teto de 3 | user: "Sim, como pedido (Recommended)" | y |
| PRs do dono para `develop` | o Revisor revisa e comenta, e nunca despacha o Implementador (default 1 do desenho) | user: "Sim, comenta (Recommended)" | y |
| Idioma da review | português do Brasil, com acentos; tokens de veredito, código e saídas de ferramenta literais | user: "Português (Recommended)" | y |
| Modelo e limite do Revisor | `claude-opus-5-5` com `CLAUDE_CODE_OAUTH_TOKEN`, no máximo 30 min por revisão | user: "Opus 5.5, 30 min (Recommended)" | y |
| O agente revisor falha ou estoura | comentário de handoff no PR (o commit, o que falhou e o link da execução) e label `revisao-humano`; a falha não conta como revisão | user: "Faz o handoff e marca como revisao humana" | y |
| Commit humano num PR de `claude[bot]` | o Revisor segue revisando cada commit novo verde, como num PR do dono: comenta e nunca despacha | user: "Revisa e comenta (Recommended)" | y |
| Teto de revisões num PR do dono | 3 por PR, como no modo `laço`; depois disso os commits novos não são revisados, sem label nem despacho | user: "Teto de 3, como o bot (Recommended)" | y |
| O Implementador ainda roda no PR | espera até 70 min, como a decisão de rodada do Implementador; estourou, `revisao-humano` e comentário, sem review | user: "Espera até 70 min, depois revisao-humano (Recommended)" | y |
| Prova ao vivo | a review do Revisor no primeiro PR de `claude[bot]` depois do merge desta fatia (critério 21); sem issue de prova própria | user: "Primeiro PR real do bot (Recommended)" | y |
| Evento da review no modo `comentário` | sempre `COMMENT`, com o veredito da the-judge no resumo; o PR do dono nunca fica com `CHANGES_REQUESTED` de `github-actions[bot]` | "revisa e comenta" nas respostas do dono e no default 1 do desenho | n |
| De onde vem o plano que a review usa | o caminho citado no corpo do PR (critério 6 do Implementador), lido de `develop`, nunca do PR | um PR não pode reescrever os critérios pelos quais é julgado (L-002) | n |

**Open questions:**

- `blocks go-live` - o dono liga "Allow GitHub Actions to create and approve pull requests" em Settings → Actions → General (ou o builder chama a API do door 2 com o aval do dono) antes da primeira review real (critério 9)
- `blocks go-live` - o critério 21 só se prova quando a primeira issue com `ia` depois desta fatia gerar um PR de `claude[bot]`; a verificação da fatia fica aberta até lá

## Differences from the source

| Source shows | Product shows | Confirmed |
| --- | --- | --- |
| Desenho F0, Revisor, default 2: "o veredito do revisor vira um check obrigatório em `develop`, no lugar da review aprovada" | o `GITHUB_TOKEN` passa a poder aprovar; o veredito é a review `APPROVE` de `github-actions[bot]`, sem check obrigatório e sem aprovação exigida no ruleset | y - AD-019 |

## Sources

- `.design/f0-fundacao.md`, seção Fatias → Revisor, Ciclo de vida e D1, D2, D4, D5 - binding - escopo, comportamento e defaults da fatia
- `docs/PRD.md` §8 - binding - revisão por agente separado, máx. 3 rodadas, `revisao-humano`
- `.specs/features/f0-implementador/plan.md`, door 5 e critérios 6, 23 e 24 - binding - o contrato de despacho que esta fatia consome
- `.specs/STATE.md` AD-003, AD-005, AD-006, AD-011, AD-015, AD-016, AD-017, AD-018 - binding
- `.claude/skills/the-judge/SKILL.md` e `scripts/post_review.py` - vereditos `APPROVE`/`COMMENT`/`REQUEST_CHANGES`, idioma pedido na invocação, teto de rodadas, `gh api user`
- claude-code-action (github.com/anthropics/claude-code-action), `action.yml`, `docs/faq.md` e `src/github/token.ts`, lidos via Context7 em 06/12/2026 - `github_token` tem prioridade sobre o app e as mensagens saem com o usuário do token
- GitHub Docs, "Managing GitHub Actions settings for a repository" e REST `actions/permissions/workflow`, lidos via Context7 em 06/12/2026 - a opção "Allow GitHub Actions to create and approve pull requests" é `can_approve_pull_request_reviews`
- Estado do repositório lido via `gh api` em 06/12/2026: `can_approve_pull_request_reviews: false`, `default_workflow_permissions: read`, rulesets `develop` e `master` com `required_approving_review_count: 0` e checks obrigatórios `gates` e `commits` (e `release-guard` em `master`)
