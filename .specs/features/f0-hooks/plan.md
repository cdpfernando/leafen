# F0 Fundação - Hooks

**Approved**: 2026-12-06 - user: "aprovado"

> Build this with **tlc-implement**. Every criterion becomes a check with a proof; nothing under
> the open questions is settled while building.

## Problem

Numa sessão local do Claude Code neste repositório nada segura o que o PRD §8 lista como hooks. O
Claude grava um arquivo fora do formato do Biome e só descobre no `gates` do CI; pode escrever em
`.env`, em `marca/` ou num arquivo de foto sem que nada o pare (o `.gitignore` só impede o commit,
não a escrita); faz um commit fora de Conventional Commits que só o check `commits` do PR recusa; abre
a sessão sem as decisões de `.specs/STATE.md` (AD-001 a AD-030), que só lê se lembrar; e diz "pronto"
com um gate vermelho, que o dono só vê no CI. Cada um desses custa uma ida e volta ao CI ou uma
releitura do dono, e nos PRs de `claude[bot]` um commit com mensagem errada gasta uma das 3 rodadas
de CI (D5, AD-016). O repositório não tem `.claude/settings.json` nem hook do git hoje
(`git config core.hooksPath` vazio). Ao mesmo tempo, os dois agentes da nuvem rodam a
claude-code-action num checkout do repositório - o Revisor num checkout do head do PR - e passariam a
executar os hooks que um `.claude/settings.json` versionado trouxer. O desenho não traz número a
medir.

Além disso, todo plano aprovado chega a `develop` pelo mesmo trabalho à mão: criar a branch
`feature/<fN>-plano-<resto>`, commitar o plano com o `STATE.md` e o desenho, dar push e abrir o PR
(#13, #18, #20). Enquanto isso não acontece o plano aprovado vive só neste clone, e a issue com `ia`
não pode apontar para ele: AD-013 exige o `plan.md` com `**Approved**` em `develop`.

Quando isto sair, numa sessão local do Claude Code o arquivo editado sai formatado e os erros de lint
voltam ao Claude na hora; a escrita em `.env`, `marca/` e fotos é negada; nenhum commit local fora de
Conventional Commits chega a existir, de quem quer que seja; a sessão abre com `.specs/STATE.md` no
contexto; o turno não termina com código mudado e gate vermelho; e o turno em que um plano é aprovado termina
com o commit feito e o PR para `develop` aberto. Na nuvem só o `commit-msg` vale.

## Shape

Reusa o que já existe: `pnpm gates` (`scripts/gates.ts`, AD-009) como o único comando de gates, o
`commitlint.config.js` do check `commits` (AD-010, AD-012) como a única regra de mensagem, o
`biome.json` como a única regra de formato e lint, e os eventos de hook do Claude Code e o
`core.hooksPath` do git como vêm. As regras que decidem um resultado - qual caminho é protegido, se o
estado do clone mudou desde o último verde, só `*.md` mudou, o commit é de merge - rodam em módulos
TypeScript de `scripts/` cobertos pelo Vitest, como `scripts/*-lib.ts` hoje; os arquivos de
configuração só ligam eventos a esses módulos.

1. sessão local do Claude Code abre -> `.claude/settings.json` (door 2), evento `SessionStart` -
   hook de sessão (new) imprime `.specs/STATE.md`, que o Claude Code põe no contexto
2. Claude chama Write, Edit, MultiEdit ou NotebookEdit -> `.claude/settings.json` (door 2), evento
   `PreToolUse` - guarda de escrita (new) decide pelo caminho (AD-029): nega com o motivo, ou deixa
   passar
3. a ferramenta grava -> evento `PostToolUse` - hook de formato (new) roda `biome check --write` só
   no arquivo gravado, com o `biome.json` (exists); diagnóstico que sobra volta ao Claude
4. `git commit` em qualquer ferramenta local -> git lê `core.hooksPath` (door 1) -> `.githooks/commit-msg`
   (door 1) - deixa passar commit de merge; senão confere a mensagem com o `commitlint.config.js`
   (exists) e recusa o commit se falha
5. o turno do Claude termina -> evento `Stop` - hook de fim de turno (new) compara o conteúdo do
   clone com o último estado verde gravado no clone (AD-030); se mudou fora de `*.md`, roda
   `pnpm gates` (exists): vermelho barra o fim com as falhas, verde grava o estado e deixa terminar
6. no mesmo fim de turno, se algum `.specs/features/<f>/plan.md` (exists) ganhou a linha `**Approved**: ` que
   a versão do HEAD não tem - hook de plano aprovado (new) cria `feature/<fN>-plano-<resto>` a partir
   de `origin/develop`, commita os arquivos da sessão de plano, dá push e abre o PR para `develop`
   com o `gh` (exists, logado como o dono), e mostra a URL do PR ao dono (AD-031)
7. out, na nuvem: `implementador.yml` e `revisor.yml` (exists) chamam a claude-code-action com
   `--settings '{"disableAllHooks":true}'` (door 3), então 1, 2, 3, 5 e 6 não rodam lá; o
   `pnpm install` do job liga o 4 (AD-028)

```mermaid
flowchart TD
    S["1. SessionStart - .claude/settings.json (door 2)"] --> SS["1. hook de sessão (new) imprime .specs/STATE.md"]
    W["2. Write/Edit/MultiEdit/NotebookEdit - .claude/settings.json (door 2)"] --> G{"2. guarda de escrita (new): caminho protegido?"}
    G -- "sim: negado com o motivo" --> W
    G -- não, grava --> F["3. hook de formato (new): biome check --write com biome.json (exists)"]
    F -- "sobra diagnóstico: exit 2 ao Claude" --> W
    C["4. git commit local - core.hooksPath (door 1)"] --> CM{"4. .githooks/commit-msg (door 1): merge?"}
    CM -- "sim: commit criado" --> C
    CM -- não --> CL{"4. commitlint.config.js (exists) aceita?"}
    CL -- "não: recusado, HEAD igual" --> C
    T["5. Stop - .claude/settings.json (door 2)"] --> M{"5. hook de fim de turno (new): mudou fora de *.md desde o último verde?"}
    M -- "não: turno termina" --> T
    M -- sim --> PG["5. pnpm gates (exists)"]
    PG -- "verde: grava o estado, turno termina" --> T
    PG -- "vermelho: fim barrado com as falhas" --> T
    T -- "6. plano ganhou Approved" --> AP["6. hook de plano aprovado (new): branch, commit, push"]
    AP --> PR["6. gh pr create para develop (exists)"]
    N["7. implementador.yml e revisor.yml (exists) com disableAllHooks (door 3)"] -- "só o commit-msg roda" --> C
```

**Changes underneath**

| Front | What changes |
| --- | --- |
| domain | "hooks" do PRD §8 passam a ser duas coisas: os hooks do Claude Code em `.claude/settings.json` (sessão, escrita, formato, fim de turno) e o hook `commit-msg` do git (AD-027); o desenho F0 é emendado junto com este plano |
| stored data | nada a migrar; o último estado verde fica em `leafen-hooks-verde.json` dentro de `.git/` de cada clone (`git rev-parse --git-path`), fora do versionamento, e um clone sem ele roda os gates no primeiro fim de turno com mudança |
| readers | o PR de plano é um PR do dono para `develop`: `gates`, `commits` e o Revisor rodam nele como em #18 e #20 (o Revisor comenta e não despacha, AD-020); `package.json` ganha `prepare`, e `pnpm-workspace.yaml` ganha `optimisticRepeatInstall: false` para o `prepare` rodar também num install repetido em dia (critério 6): o `pnpm install` do build do Railway (Railpack, sem `.git`) passa a executá-lo (critério 6); `gates.yml`, `commits.yml` e os dois jobs do `implementador.yml` o executam no `pnpm install` e ligam o `commit-msg` no checkout do runner, onde os commits do agente passam por ele (critério 18); `implementador.yml` e `revisor.yml` ganham `disableAllHooks` (critério 17), o que também impede que um `.claude/settings.json` trazido por um PR rode no checkout do head que o Revisor faz; toda sessão local do Claude Code do dono passa pelos hooks |

Data: none - nada guardado pelo app é lido ou escrito; o único estado é o último verde de cada
clone, dentro de `.git/`.

```mermaid
stateDiagram-v2
    [*] --> SemVerde : clone novo
    SemVerde --> Rodando : fim de turno
    Mudou --> Rodando : fim de turno
    Verde --> Mudou : arquivo fora de *.md muda
    Verde --> Verde : fim de turno, ou só *.md muda
    Rodando --> Verde : pnpm gates sai 0, estado gravado
    Rodando --> Vermelho : pnpm gates sai 1, fim barrado
    Vermelho --> Rodando : fim de turno seguinte
```

## Surface

None - nothing consumed outside: os hooks são lidos pelo Claude Code e pelo git desta máquina e dos
runners, e nenhuma rota do app muda.

## Landing

| One-way door | Literal shape | Alternative rejected |
| --- | --- | --- |
| 1. hook do git versionado (AD-027) | diretório `.githooks/` com `commit-msg`, que confere a mensagem com o `commitlint.config.js` (o mesmo do check `commits`) e deixa passar commit de merge; `package.json` `"prepare"` grava `git config core.hooksPath .githooks` no clone e não faz nada (sai `0`) onde não há repositório git; todo clone, runner e agente que roda `pnpm install` passa a ter o hook | husky - dependência nova para um hook só; hook `PostToolUse` só do Claude Code que manda corrigir com amend - o dono escolheu o hook do git, que recusa antes de o commit existir e vale para os commits dele |
| 2. hooks do Claude Code versionados | `.claude/settings.json` com `hooks` para `SessionStart`, `PreToolUse` (matcher `Write\|Edit\|MultiEdit\|NotebookEdit`), `PostToolUse` (matcher `Write\|Edit\|MultiEdit`) e `Stop`; cada comando chama um módulo TypeScript de `scripts/` com `node` (Node 24, como `pnpm gates`), para rodar igual no Windows do dono e no Linux; toda sessão do Claude Code em qualquer clone obedece | `.claude/settings.local.json` - não é versionado, e o PRD §8 e o desenho pedem os hooks no repositório; scripts dentro de `.claude/` - o `biome.json` ignora `.claude`, então ficariam fora do lint, e fora do padrão `scripts/*-lib.ts` que o Vitest cobre |
| 3. agentes da nuvem sem hooks do Claude Code (AD-028) | todo passo `anthropics/claude-code-action` de `implementador.yml` (jobs `issue` e `rodada`) e de `revisor.yml` leva `--settings '{"disableAllHooks":true}'` no `claude_args` | `--setting-sources user` - deixa de carregar também as configurações e as instruções do projeto; não desligar - os gates rodariam duas vezes por rodada e o Revisor executaria hooks trazidos pelo PR que revisa |

- Nothing else in this change is hard to reverse

## Criteria

### S1: o arquivo editado sai formatado e a escrita protegida é negada (P1)

Numa sessão local, o Claude edita um `.ts` e ele sai no formato do Biome; tenta gravar `.env` e é
negado.

**Acceptance Criteria**

1. WHEN Claude creates or edits a file with Write, Edit or MultiEdit in a local session THEN the `PostToolUse` hook SHALL run `biome check --write` on that file alone, with the repository's `biome.json`, and the file on disk SHALL end exactly as `pnpm exec biome check --write <arquivo>` leaves it
   - `app/page.tsx` gravado com indentação de 4 espaços → sai com 2; imports fora de ordem num `.ts` → saem ordenados
2. IF Biome leaves diagnostics it cannot fix in the edited file THEN the hook SHALL exit `2` with Biome's diagnostics, naming the rule and the file, on stderr, which Claude Code shows to Claude; with no diagnostic left the hook SHALL exit `0` with nothing on stderr
   - variável não usada num `.ts` → exit `2` com `noUnusedVariables`; arquivo limpo → exit `0`
3. IF the edited file is one the `biome.json` does not process (`*.md`, anything under `.claude/`, `.specs/`, `.agents/`, `.cursor/`, `.windsurf/`, or an unknown extension) THEN the hook SHALL exit `0`, print nothing and leave the file byte-identical
   - `.specs/features/f0-hooks/plan.md` editado → intocado, exit `0`; `.specs/features/x/verify.py` → intocado, exit `0`
4. WHEN Claude calls Write, Edit, MultiEdit or NotebookEdit on a protected path THEN the `PreToolUse` hook SHALL deny the call with the reason `bloqueado: <caminho> é protegido - .env*, marca/ e fotos ficam fora do Claude (PRD §8)`, and the file SHALL stay as it was (absent, or byte-identical); a path is protected when its file name starts with `.env` and is not `.env.example`, when one of its directories is named `marca`, or when its extension, in any case, is one of jpg, jpeg, png, webp, heic, heif, tif, tiff, raw, dng, cr2, cr3, nef, arw (AD-029)
   - negado: `.env`, `.env.local`, `app/.env.production`, `marca/logo.svg`, `public/marca/cores.json`, e2e/fixtures/foto.JPG, x.Cr3
   - liberado: `.env.example`, `env.ts`, `docs/env.md`, `app/marca.ts`, `marcador/a.ts`, `public/icon.svg`, `public/favicon.ico`, `e2e/fixtures/a.avif`, `foto.jpg.md`
5. WHEN Claude calls Write, Edit, MultiEdit or NotebookEdit on any path that is not protected THEN the `PreToolUse` hook SHALL let the call through without asking for permission or changing its input

### S2: nenhum commit local fora de Conventional Commits chega a existir (P1)

O dono ou o Claude tentam `git commit -m "atualiza coisas"` e o commit não é criado; `feat: ...`
passa.

**Acceptance Criteria**

6. WHEN `pnpm install` runs in a clone of the repository THEN `git config core.hooksPath` in that clone SHALL be `.githooks`; IF it runs where there is no git repository THEN it SHALL exit `0` and change nothing
   - clone novo → `.githooks`; o clone do dono, com `node_modules` já em dia, depois de `pnpm install` → `.githooks` (o pnpm pula o `prepare` num install repetido em dia, salvo configuração - o builder confere); uma cópia sem `.git`, como o contexto do build do Railway → `pnpm install` sai `0`
7. WHEN a local commit is attempted with a message the repository's `commitlint.config.js` rejects THEN the `commit-msg` hook SHALL exit non-zero, print commitlint's problems, and no commit SHALL be created (HEAD unchanged)
   - recusados: `atualiza coisas`; `Revert "feat: x"` (AD-012); `fixup! feat: x` (AD-012); `feat: ` seguido de um assunto que leva o cabeçalho a 101 caracteres
   - criado: `feat(hooks): bloqueio de escrita`
8. The `commit-msg` hook and the `commits` check SHALL give the same verdict for the same message, because both read `commitlint.config.js`: for each message of criterion 7, the hook's accept/reject SHALL equal `pnpm commits` on a commit with that message
9. WHEN git creates a merge commit locally (a `git merge` that ends in a two-parent commit) THEN the hook SHALL let it be created with git's default message, as the CI skips two-parent commits (AD-012)
   - `git merge --no-ff develop` com a mensagem `Merge branch 'develop' into feature/x` → criado

### S3: o turno não termina com código mudado e gate vermelho (P1)

O Claude muda um `.ts` e quebra um teste; ao tentar encerrar, o fim é barrado com a falha, até os
gates ficarem verdes.

**Acceptance Criteria**

10. WHEN a local Claude turn ends and the content of the clone - tracked files and untracked files the `.gitignore` does not ignore - differs from the last state recorded green in that clone in at least one file whose name does not end in `.md`, or no green state is recorded THEN the `Stop` hook SHALL run `pnpm gates` (AD-030)
    - `app/page.tsx` mudado → roda; um `.ts` novo não rastreado → roda; `docs/x.md` e `app/page.tsx` mudados → roda; `.specs/features/x/verify.py` mudado → roda
11. IF the content of the clone equals the last state recorded green, or differs from it only in files whose names end in `.md` THEN the `Stop` hook SHALL let the turn end without running `pnpm gates`
    - turno que só responde → não roda; só `.specs/features/x/plan.md` mudado → não roda; o mesmo conteúdo verde, agora commitado → não roda; voltar ao conteúdo verde depois de uma mudança → não roda
12. IF `pnpm gates` exits `1` THEN the `Stop` hook SHALL block the end of the turn with a reason that holds every `<gate>: ok` / `<gate>: falhou` line of the run and the last 80 lines of the gates output, and SHALL block every following end of turn while the gates stay red, `stop_hook_active` true included
    - teste do Vitest quebrado → bloqueado com `vitest: falhou`; segundo fim seguido ainda vermelho → bloqueado de novo
13. WHEN `pnpm gates` exits `0` THEN the `Stop` hook SHALL record the clone's current content as the last green state and let the turn end
    - o fim de turno seguinte sem mudança → não roda os gates (critério 11)
14. The `Stop` hook SHALL have a timeout of `900` seconds in `.claude/settings.json`, above the `300 s` the Playwright `webServer` allows for `next build` and `next start`

### S4: a sessão abre com as decisões do projeto no contexto (P2)

O dono abre o Claude Code no repositório e o Claude já tem `.specs/STATE.md` sem ler o arquivo.

**Acceptance Criteria**

15. WHEN a local Claude Code session starts, resumes, is cleared or is compacted THEN the `SessionStart` hook SHALL print `.specs/STATE.md` to stdout and exit `0`, so Claude Code adds it to the context: the full content when it has fewer than 10 000 characters; otherwise the `active` decisions with only their ID and Decision and a line pointing to the file, the newest that fit under 10 000 with the count omitted when not all fit (amended after approval, AD-032 - user: "Compact when large (Recommended)")
   - `STATE.md` de 9 999 caracteres → inteiro; o de 15 478 caracteres (30 ativas) → as 30 ativas com ID e decisão, sem Rationale, menos de 10 000; 80 ativas longas → as mais recentes que cabem e `N decisões ativas mais antigas omitidas`
16. IF `.specs/STATE.md` does not exist THEN the `SessionStart` hook SHALL print nothing and exit `0`

### S5: na nuvem só o `commit-msg` vale (P1)

O Implementador e o Revisor rodam sem os hooks do Claude Code; um commit do agente fora do padrão é
recusado antes do push.

**Acceptance Criteria**

17. The workflows SHALL pass `--settings '{"disableAllHooks":true}'` in `claude_args` of every step that uses `anthropics/claude-code-action` in `.github/workflows/implementador.yml` (jobs `issue` and `rodada`) and `.github/workflows/revisor.yml`, and a Claude Code run in this repository with that flag SHALL execute none of the hooks of `.claude/settings.json`
    - `claude -p` local com a flag, numa mudança de `.ts` com gate vermelho → nenhum `pnpm gates` roda e nada é barrado
18. WHEN the agent commits in the `issue` or `rodada` job THEN the job's checkout SHALL have `core.hooksPath` `.githooks`, set by the `pnpm install` that runs before the agent step, so a message the commitlint rejects never becomes a commit (AD-028)
    - no `rodada`, o `pnpm install` vem depois do checkout da branch do PR, então o hook vale no checkout onde o agente commita

### S6: o turno que aprova um plano termina com o PR aberto (P1)

O dono aprova o plano, o Claude escreve a linha `**Approved**`, e ao fim do turno o PR do plano para
`develop` já existe.

**Acceptance Criteria**

19. WHEN a local Claude turn ends and a file `.specs/features/<f>/plan.md` holds a line starting with `**Approved**: ` that the same file at HEAD does not hold (or the file is not at HEAD) THEN the `Stop` hook SHALL fetch `origin`, create the branch `feature/<fN>-plano-<resto>` from `origin/develop`, commit there the changed and new files under `.specs/features/<f>/`, `.specs/STATE.md`, `.design/` and `docs/` with the message `docs(specs): plano aprovado de <f>`, push it, open a PR to `develop` whose title is the commit message and whose body cites `.specs/features/<f>/plan.md` and the `**Approved**` line, leave the session on that branch, and show the dono `PR do plano aberto: <url>` (AD-031)
    - aprovar `f0-hooks` em `develop` com o plano, o `STATE.md` e o desenho mudados → branch `feature/f0-plano-hooks`, um commit com os três, PR aberto para `develop`
    - `<f>` `f2-conta` → `feature/f2-plano-conta`; `<f>` sem prefixo `fN-`, como `retencao` → `feature/plano-retencao`
20. IF criterion 10 runs the gates in that same turn and they are red THEN the hook SHALL block as in criterion 12 and create no branch, commit or PR until a turn ends green
21. IF the plan's `**Approved**` line is already at HEAD THEN the hook SHALL do nothing for that plan
    - tlc-implement emenda `Changes underneath` de um plano aprovado → nenhum commit, nenhum PR
22. IF the clone has changes outside the paths of criterion 19, or HEAD has commits not in `origin/develop`, or `feature/<fN>-plano-<resto>` already exists locally or on `origin` THEN the hook SHALL create no branch, commit or PR, leave the clone as it was, let the turn end, and show the dono `PR do plano não aberto: <motivo>`
    - `app/page.tsx` mudado junto com o plano → não abre, motivo cita `app/page.tsx`; sessão numa `feature/x` com commits sem push → não abre
23. IF the push or the PR creation fails THEN the commit SHALL stay on the local branch, and the dono SHALL see `PR do plano não aberto: <erro do git ou do gh>`; the next turn does not retry, because the `**Approved**` line is now at HEAD (criterion 21)
24. The plan commit SHALL be authored by the clone's git user and pass the `commit-msg` hook (criterion 7); the hook SHALL never merge the PR, create an issue, or apply a label

## Out of scope

| Excluded | Why |
| --- | --- |
| Ler comandos Bash para o bloqueio de escrita | AD-029: só as ferramentas de arquivo; o `.gitignore` já tira `.env`, `marca/` e fotos dos commits |
| Bloquear leitura de `.env` | o PRD §8 pede bloqueio de escrita |
| Hooks no Cursor e no Windsurf | desenho F0: lá as regras valem pelo `AGENTS.md`; o `commit-msg` do git vale para eles mesmo assim (AD-027) |
| Hooks do Claude Code na nuvem | AD-028; o CI é a autoridade (D6) |
| Gates no fim de um subagente (`SubagentStop`) | o fim de turno do agente principal já roda os gates sobre o mesmo clone |
| Criar a issue ou aplicar `ia` depois do PR de plano | D3: só o dono aplica `ia`; AD-013: a issue só serve com o plano já em `develop` |
| Merge automático do PR de plano | o merge é sempre humano (D7) |
| Impedir `git commit --no-verify` | o check `commits` do CI decide o merge (D6) |
| `pre-push` ou outro hook do git | o PRD §8 pede só a mensagem de commit |
| Marcar a F0 como feita no `docs/ROADMAP.md` | é do dono, depois do merge desta fatia e da verificação |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Hooks antes da F2 | esta fatia é a próxima | user: "Hooks (Recommended)" | y |
| Como a mensagem é conferida | hook `commit-msg` do git, ligado pelo `pnpm install`, para todo commit local | user: "git commit-msg (Recommended)" | y |
| Quando os gates rodam no fim do turno | só com conteúdo mudado fora de `*.md` desde o último verde | user: "Only if code changed (Recommended)" | y |
| Gate que segue vermelho | barra todo fim de turno; o limite de 8 bloqueios seguidos sem tool call é do Claude Code | user: "Blocks while red (Recommended)" | y |
| Hooks na nuvem | só o `commit-msg` | user: "Only commit-msg (Recommended)" | y |
| Caminhos de escrita do bloqueio | Write, Edit, MultiEdit, NotebookEdit; Bash não | user: "File tools (Recommended)" | y |
| `.env.example` | liberado | user: "Allowed (Recommended)" | y |
| O que é imagem | as extensões de foto do `.gitignore` | user: "The .gitignore photos (Recommended)" | y |
| Commit e PR ao aprovar um plano | hook de fim de turno, com commit e PR | user: "Criar um hook que quando o plan é aprovado um commit e open pr é aberto" | y |
| Quando o hook de plano aprovado roda | no fim do turno em que a linha `**Approved**` entrou, depois dos gates; pega também o que o turno editou depois da linha | um hook logo após a edição deixaria fora do commit o `STATE.md` e o desenho que o turno edita depois | n |
| Arquivos do commit de plano | `.specs/features/<f>/`, `.specs/STATE.md`, `.design/`, `docs/` - nada de código | o que os PRs #18 e #20 levaram | n |
| Branch e sessão | `feature/<fN>-plano-<resto>` a partir de `origin/develop`, e a sessão fica nela; com outras mudanças no clone, não faz nada e diz por quê | segue os nomes de #18 e #20; trocar de branch com trabalho alheio no clone misturaria os dois | n |
| PR de plano | pronto para revisão, não rascunho; base `develop` | o merge é do dono, como nos PRs de plano anteriores | n |
| Fim de turno com tarefa em segundo plano | se o Claude Code informa `background_tasks` ou `session_crons` não vazios, o `Stop` deixa terminar sem rodar os gates: o turno é uma pausa, não o fim da tarefa | os gates disputariam a máquina e a porta com o trabalho em curso | n |
| Gates que estouram os 900 s | o Claude Code encerra o hook com erro e o turno termina; nada é gravado como verde, então o próximo fim de turno roda de novo | o limite é do Claude Code; barrar sem resultado prenderia o turno | n |
| Fontes do `SessionStart` | `startup`, `resume`, `clear` e `compact` | o desenho diz "abertura de sessão"; um resume antigo pode ter um `STATE.md` desatualizado no contexto | n |
| Onde fica o último verde | um arquivo dentro de `.git/` do clone, com a impressão do conteúdo | não é versionado e some com o clone, como deve | n |
| Texto do motivo do bloqueio | `bloqueado: <caminho> é protegido - .env*, marca/ e fotos ficam fora do Claude (PRD §8)` | diz o que foi negado e por quê, na língua do projeto | n |

**Open questions:** none - all resolved or logged above.

## Differences from the source

| Source shows | Product shows | Confirmed |
| --- | --- | --- |
| Fatia Hooks: "Commit: mensagem conferida contra Conventional Commits", entre "os hooks do PRD §8 versionados na configuração do Claude Code" | o hook `commit-msg` do git em `.githooks/`, ligado pelo `pnpm install`, para todo commit local em qualquer ferramenta | y - AD-027 |
| Fatia Hooks, default 1: "Hooks dentro do agente da nuvem. Default: não." | os hooks do Claude Code ficam desligados na nuvem, mas o `commit-msg` do git vale lá | y - AD-028 |
| Fatia Hooks: "Escrita em `.env*`, `marca/` ou arquivo de imagem: Bloqueada." | bloqueio só nas ferramentas de arquivo; `.env.example` liberado; "imagem" são as extensões de foto do `.gitignore` (svg, ico, gif, avif liberados) | y - AD-029 |

## Sources

- `.design/f0-fundacao.md`, seção Fatias → Hooks, D6 e Escopo ("Hooks no Cursor e no Windsurf" fora) - binding - os cinco comportamentos, o default da nuvem; emendado junto com este plano (AD-027, AD-028, AD-029)
- `docs/PRD.md` §8 ("Hooks: formatar + lint a cada edição; bloqueio de escrita em `.env*`, `marca/` e arquivos de imagem; mensagem de commit em Conventional Commits; carregar `.specs/STATE.md` ao abrir a sessão; rodar os gates ao encerrar tarefa e barrar 'pronto' com vermelho") - binding
- `.specs/STATE.md` AD-009, AD-010, AD-012, AD-016, AD-027, AD-028, AD-029, AD-030 - binding
- `scripts/gates.ts`, `scripts/gates-lib.ts`, `commitlint.config.js`, `biome.json`, `.gitignore`, `playwright.config.ts` (`webServer` 300 s), `.github/workflows/implementador.yml` e `revisor.yml` (passos da claude-code-action, `pnpm install` antes do agente, checkout do head do PR no Revisor) - o que os hooks reusam
- Claude Code Docs, via Context7 (`/websites/code_claude`) em 06/12/2026: "Hooks" (exit `2` por evento: `PreToolUse` bloqueia, `PostToolUse` mostra stderr ao Claude, `Stop` impede o fim; entrada do `Stop` com `stop_hook_active`, `background_tasks`, `session_crons`), "Hooks guide" (stdout do `SessionStart` vai ao contexto; matchers `startup`/`resume`/`clear`/`compact`; o Claude Code passa por cima de um `Stop` depois de 8 bloqueios seguidos sem tool call), "Disable or remove hooks" (`--settings '{"disableAllHooks": true}'` tem precedência sobre as configurações do projeto)
- pnpm Docs, via Context7 (`/websites/pnpm_io`) em 06/12/2026: "Lifecycle scripts" (`pnpm install` roda `prepare` do projeto) e notas da 12.9.1 (com `optimisticRepeatInstall`, um install repetido em dia pula os scripts do projeto)
