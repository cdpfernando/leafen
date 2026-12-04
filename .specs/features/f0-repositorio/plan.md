# F0 Fundação - Repositório

**Approved**: 2026-12-04 - user: "Aprovado"

> Build this with **tlc-implement**. Every criterion becomes a check with a proof; nothing under
> the open questions is settled while building.

## Problem

O projeto existe só nesta máquina: não há remote no GitHub, as skills do ciclo (`.claude/`,
`.cursor/`, `.windsurf/`, `.agents/`) estão fora do Git e quatro arquivos (`AGENTS.md`,
`README.md`, `docs/PRD.md`, `docs/ROADMAP.md`) têm a troca de nome para `leafen` sem commit. Os
dois commits que existem levam o e-mail pessoal do dono como autor. Sem um repositório no GitHub,
nenhuma das outras fatias da F0 (Gates, Implementador, Revisor, Railway, Hooks) tem onde rodar, e
cada feature construída antes do ciclo é uma feature a menos na métrica da F9 (`.design/f0-fundacao.md`,
"Por que agora"). A janela da F0 termina hoje, 04/12/2026.

Quando isto sair, `cdpfernando/leafen` é público no GitHub com o histórico e as skills, sem o
e-mail pessoal, e `develop` e `master` só mudam por PR mergeado - por qualquer pessoa, o dono
incluído - com `master` aceitando só o que vem de `develop`, e o label `ia` só pode ser aplicado pelo dono.

## Shape

Reusa o que o GitHub já oferece como vem - rulesets, configurações do repositório, labels - sem
script de provisionamento versionado; a única regra que decide um resultado e não é configuração
(a origem do PR para `master`) roda num workflow do GitHub Actions, verificado por PRs reais, já
que ainda não há suíte de testes (ela chega na fatia Gates).

1. repositório local `master` (exists) - os 2 commits são reescritos com o autor e o committer
   noreply (door 1); `git config user.email` local passa a ser o noreply; `.gitignore` ganha
   `*.backup`; `precisa-humano` vira `revisao-humano` no PRD e no desenho; as mudanças pendentes,
   as skills, o lock de `.agents/`, `.design/` e `.specs/` entram em commits Conventional Commits
2. `gh repo create` -> repositório `cdpfernando/leafen` público (door 2) - recebe o push de `master`
   e de `develop`, criada a partir de `master`
3. configurações do repositório (door 3) - branch padrão `develop`, só merge commit (door 4),
   labels `ia` e `revisao-humano` (door 5), aprovação para todo workflow de PR de fork de
   contribuidor externo
4. workflow `release-guard` (door 6) - em todo PR para `master`, rodando a cópia da branch padrão,
   passa se a branch de origem é exatamente `develop` e falha em qualquer outra
5. rulesets `develop` e `master` (door 7) - PR obrigatório, sem force-push nem deleção, sem bypass;
   o de `master` exige o check `release-guard`
6. out: push direto recusado pelo GitHub; PR para `master` de outra branch fica com o merge bloqueado

```mermaid
flowchart LR
  L["1. repo local master (exists)"] -->|2. push master e develop| R["2. cdpfernando/leafen (door 2)"]
  R --> C["3. configurações (door 3)"]
  R --> G["4. release-guard (door 6)"]
  G -->|check obrigatório| RS["5. rulesets (door 7)"]
  C --> RS
  RS -->|"6. out: push direto recusado; PR feature/* para master bloqueado; PR develop para master liberado"| O[GitHub]
```

**Changes underneath**

| Front | What changes |
| --- | --- |
| domain | o label `precisa-humano` do PRD §8 e do desenho F0 passa a se chamar `revisao-humano` (AD-005); nada o lê hoje, as fatias Implementador e Revisor o lerão com o nome novo |
| stored data | o histórico local é reescrito: os hashes `0abcaf4` e `9a4ef35` deixam de existir antes do primeiro push; nada publicado aponta para eles |
| readers | a F9 lerá os autores dos commits deste repositório; os commits humanos aparecem como `cdpfernando` com o e-mail noreply |

Data: none - nenhum dado da aplicação; o que persiste é configuração do GitHub, listada em `Landing`.

## Surface

None - nothing consumed outside. O que as fatias seguintes consomem (labels, nome do check, rulesets) está em `Landing`.

## Landing

| One-way door | Literal shape | Alternative rejected |
| --- | --- | --- |
| 1. identidade dos commits humanos (AD-001) | autor e committer `cdpfernando <19779796+cdpfernando@users.noreply.github.com>` em todos os commits publicados, os 2 antigos incluídos; `git config user.email` local igual | manter o e-mail pessoal - fica exposto para sempre num repositório público |
| 2. visibilidade | `cdpfernando/leafen`, `public`, desde o primeiro push | privado até a F9 - o PRD pede o processo registrado e aberto |
| 3. branch padrão (AD-002) | `default_branch: develop` | `master` - o agente teria de mirar `develop` em cada issue |
| 4. método de merge (AD-004) | `allow_merge_commit: true`, `allow_squash_merge: false`, `allow_rebase_merge: false`; nos rulesets, `allowed_merge_methods: ["merge"]` | squash em `develop` - o autor do commit squash passa a ser decidido pelo GitHub, não pelo agente (D1) |
| 5. labels que o laço lê (AD-005) | `ia` e `revisao-humano`, nomes exatos | `precisa-humano` do desenho - o dono escolheu `revisao-humano` |
| 6. check de origem do PR para `master` | job com nome de check `release-guard`, disparado por `pull_request_target` para `master` - o workflow e o script vêm da branch padrão, e o código do PR não é baixado (AD-007); passa se `head.ref == "develop"` e o PR vem deste repositório | restringir por ruleset - o GitHub não restringe a branch de origem de um PR; `pull_request` - o PR traz o próprio workflow e script e decide o próprio resultado |
| 7. proteção das branches (AD-003) | rulesets `develop` e `master`, `enforcement: active`, `bypass_actors: []`, regras `pull_request` (0 aprovações), `non_fast_forward`, `deletion`; `master` também `required_status_checks: [release-guard]`. As fatias Gates e Revisor acrescentam checks a esses mesmos rulesets | proteção clássica de branch - não restringe o método de merge por branch e mistura dois mecanismos quando as próximas fatias acrescentarem checks |

| 8. política de Actions para `release-guard` (AD-008) | política do repositório `release-guard em pull_request_target`, `enforcement: active`, `workflow_path` só `.github/workflows/release-guard.yml`, regra `restrict_action_events` com `allowed_events: ["pull_request_target"]` | voltar para `pull_request` - o PR decide o próprio resultado; liberar `pull_request_target` para todos os workflows - um workflow futuro poderia rodar código de PR com token e segredos |

- Nothing else in this change is hard to reverse

## Criteria

### S1: Repositório público com o histórico e as skills (P1)

`cdpfernando/leafen` existe, público, com tudo que hoje está só nesta máquina e sem o e-mail pessoal.

**Acceptance Criteria**

1. The system SHALL expose `cdpfernando/leafen` with `visibility` `PUBLIC` (`gh repo view cdpfernando/leafen --json visibility`)
2. The system SHALL have, in every branch of `cdpfernando/leafen`, only commits whose author and committer e-mail are `19779796+cdpfernando@users.noreply.github.com` or `noreply@github.com` (o committer dos merges feitos pelo GitHub), so the owner's personal e-mail appears in no commit
   - os 2 commits reescritos → `19779796+cdpfernando@users.noreply.github.com`; o commit mais antigo (raiz) também
   - o e-mail pessoal não é escrito em nenhum arquivo versionado: a prova é a lista do que é permitido
3. The system SHALL keep the existing history on `master`: the oldest commits are, in order, `chore: esqueleto do repositório` and `docs: PRD e roadmap da versão 1`, each with the same file tree as `0abcaf4` and `9a4ef35`
4. The system SHALL set the local `git config user.email` of the repository to `19779796+cdpfernando@users.noreply.github.com`
5. The system SHALL track on `master` and `develop` the current content of `AGENTS.md`, `README.md`, `docs/PRD.md` and `docs/ROADMAP.md` (title `leafen`), with `git status --porcelain` empty for those four after the push
6. The system SHALL track every `SKILL.md` under `.claude/skills/`, `.cursor/skills/` and `.windsurf/skills/` (6 skills each: best-practices, the-judge, tlc-discover, tlc-implement, tlc-plan, tlc-spec-lean), with their `references/` and `scripts/`, and `.agents/.skill-lock.json`
7. The system SHALL track `.specs/STATE.md` and `.specs/features/f0-repositorio/plan.md`
8. The system SHALL keep `AGENTS.md`, `CLAUDE.md` and `.gitignore` without any removed line compared with `9a4ef35` plus the pending rename diff
9. The system SHALL have every commit created by this slice with a Conventional Commits subject (`type(scope)?: description`), except the merge commits GitHub writes with its own subject `Merge pull request #N from cdpfernando/<branch>`
10. The system SHALL have no occurrence of `precisa-humano` in `docs/PRD.md` or `.design/f0-fundacao.md`; each one reads `revisao-humano`
11. The system SHALL track `.design/f0-fundacao.md`
12. The system SHALL ignore `.agents/.skill-lock.json.backup` through a `*.backup` line in `.gitignore`, so `git status --porcelain` does not list it

### S2: `develop` e `master` protegidas (P1)

Nada muda em `develop` ou `master` sem PR, e `master` só aceita PR de `develop`.

**Acceptance Criteria**

13. The system SHALL have `develop` and `master` on `cdpfernando/leafen`, with `develop` created from the tip of `master`, and `default_branch` `develop`
14. WHEN anyone, the owner (admin) included, pushes a commit directly to `develop` or to `master` THEN the system SHALL reject the push with a repository rule violation and leave the branch tip unchanged
    - push do dono em `develop` → recusado; push do dono em `master` → recusado
15. WHEN a PR into `master` has head branch `develop` THEN the check `release-guard` SHALL pass
16. IF a PR into `master` has any head branch other than exactly `develop` THEN the check `release-guard` SHALL fail and the merge button SHALL stay blocked
    - head `feature/x` → falha; head `develop-hotfix` → falha (comparação exata); head `develop` de um fork → falha
17. WHEN the owner merges a PR into `develop` or `master` THEN the system SHALL offer only "Create a merge commit"; squash and rebase SHALL be refused
18. The system SHALL require 0 approving reviews to merge into `develop` or `master` (D7: o merge do dono é a aprovação humana)
19. The system SHALL have `cdpfernando` as the only collaborator with write, triage or admin permission, so no one else can apply a label
20. The system SHALL reject a force-push to, and the deletion of, `develop` or `master`, the owner included
21. The system SHALL have exactly the labels `ia` and `revisao-humano` created by this slice (GitHub's default labels may remain), and no label named `precisa-humano`
22. The system SHALL set "Approval for running fork pull request workflows from contributors" to "Require approval for all external contributors"
    - PR de fork de quem nunca contribuiu → workflow aguarda aprovação; PR de fork de quem já teve PR mergeado → também aguarda

## Out of scope

| Excluded | Why |
| --- | --- |
| Check dos gates obrigatório em `develop` e `master` | fatia Gates: o check não existe antes dela; ela o acrescenta aos rulesets desta fatia |
| Veredito do revisor como check ou review obrigatória | fatia Revisor (D2 e o default 2 dela) |
| Permissão "Allow GitHub Actions to create and approve pull requests" e segredos do agente | fatias Implementador e Revisor |
| Segredos negados a PRs de fork | padrão do GitHub Actions para `pull_request`; não há segredo antes da fatia Implementador, que o verifica |
| LICENSE, CODEOWNERS, templates de issue, Dependabot, quadro do GitHub Projects | não estão no desenho da F0 |
| Railway | fatia Railway |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| E-mail pessoal nos 2 commits | reescrever com o noreply antes do primeiro push (AD-001) | user: "Trocar pelo noreply" | y |
| A proteção vale para o dono | sem bypass para ninguém (AD-003) | user: "Vale para todos" | y |
| Método de merge | só merge commit (AD-004) | user: "Só merge commit" | y |
| Branch padrão | `develop` (AD-002) | user: "develop" | y |
| Force-push e deleção de `develop` e `master` | recusados | user: "Recusam os dois" | y |
| Labels do laço | `ia` e `revisao-humano` (AD-005) | user: "ia e revisao-humano" | y |
| `.design/` e o backup do lock | `.design/` versionado; `*.backup` no `.gitignore` | user: ".design entra; backup ignorado" | y |
| Workflows de PR de fork | aprovação para todo contribuidor externo (AD-006) | user: "Todo contribuidor externo" | y |

**Open questions:** none - all resolved or logged above.

## Differences from the source

| Source shows | Product shows | Confirmed |
| --- | --- | --- |
| label `precisa-humano` (`.design/f0-fundacao.md`, default 2 da fatia e D5; `docs/PRD.md` §8) | label `revisao-humano`, e os dois documentos atualizados para o nome novo | y - AD-005 |

## Sources

- `.design/f0-fundacao.md`, seção Fatias → Repositório, e D3, D7 - binding - escopo, comportamento e os 2 defaults da fatia
- `docs/PRD.md` §8 - binding - o ciclo, os labels `ia` e `precisa-humano`, branches `feature/*`, `develop`, `master`
- GitHub Docs (via Context7 `/github/docs`), lido em 04/12/2026 - rulesets: `bypass_actors`, regra `pull_request` com método de merge restrito, `non_fast_forward`, `deletion`; aprovação de workflows de fork
