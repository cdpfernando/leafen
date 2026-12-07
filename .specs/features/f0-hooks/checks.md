# F0 Fundação - Hooks - checks

Build: `pnpm exec biome ci`; `pnpm exec tsc --noEmit`
Run unit: `pnpm exec vitest run --reporter=verbose`
Plan: `.specs/features/f0-hooks/plan.md`

30 checks in 6 slices · 3 one-way doors · 0 open

The rules live in `scripts/hooks-lib.ts`: the pure decisions (protected path, plan branch, newly
approved line, gates needed, block reason, commit message clean-up) and the git work of the `Stop`
hook, with the gates and `gh` injected. `scripts/hooks.ts` is the one CLI every hook calls:
`sessao`, `escrita`, `formato`, `fim`, `commit-msg` and `prepare`. `tests/hooks.test.ts` proves the
pure rules; `tests/hooks-io.test.ts` runs `scripts/hooks.ts` as a process, or the `Stop` work on
throwaway git repositories (a bare `origin` and its clone); `tests/hooks-config.test.ts` reads
`.claude/settings.json`, `package.json`, `pnpm-workspace.yaml` and the workflows as data (L-005)
and asserts the doors with exact strings (L-014). `verify_hooks.py claude` runs the local `claude`
CLI twice, with `LEAFEN_HOOKS_TRACE` pointing at a file every hook writes its event to.

## Checks

### S1 - o arquivo editado sai formatado e a escrita protegida é negada

**C1** - The `formato` hook, given a `PostToolUse` input whose `tool_input.file_path` is a `.tsx` written with 4-space indentation, leaves it byte-identical to a copy run through `biome check --write` (2 spaces); a `.ts` with imports out of order ends with them sorted (AC 1)
Proof: run unit | ✓ tests/hooks-io.test.ts > formato > leaves a tsx with 4 spaces exactly as biome check --write does
Proof: run unit | ✓ tests/hooks-io.test.ts > formato > sorts the imports of a ts file

**C2** - A `.ts` with an unused variable → the hook exits `2` with stderr naming `noUnusedVariables` and the file; a clean `.ts` → exit `0`, stderr empty (AC 2)
Proof: run unit | ✓ tests/hooks-io.test.ts > formato > exits 2 naming noUnusedVariables and the file
Proof: run unit | ✓ tests/hooks-io.test.ts > formato > exits 0 with empty stderr on a clean file

**C3** - A `.md` file, a `.py` under `.specs/` and a file with an unknown extension → exit `0`, stdout and stderr empty, the file byte-identical (AC 3)
Proof: run unit | ✓ tests/hooks-io.test.ts > formato > leaves a markdown a .specs python and an unknown extension untouched

**C4** - `isProtected` is true for `.env`, `.env.local`, `app/.env.production`, `marca/logo.svg`, `public/marca/cores.json`, `e2e/fixtures/foto.JPG`, `x.Cr3` and each of the 14 photo extensions; the `escrita` hook on an absolute `.env` path in the project prints a `PreToolUse` `deny` whose reason is exactly `bloqueado: .env é protegido - .env*, marca/ e fotos ficam fora do Claude (PRD §8)`, and on `NotebookEdit` reads `notebook_path` (AC 4)
Proof: run unit | ✓ tests/hooks.test.ts > isProtected > protects every path the plan denies
Proof: run unit | ✓ tests/hooks-io.test.ts > escrita > denies a protected path with the exact reason
Proof: run unit | ✓ tests/hooks-io.test.ts > escrita > reads notebook_path for NotebookEdit

**C5** - `isProtected` is false for `.env.example`, `env.ts`, `docs/env.md`, `app/marca.ts`, `marcador/a.ts`, `public/icon.svg`, `public/favicon.ico`, `e2e/fixtures/a.avif`, `foto.jpg.md`; the `escrita` hook on an allowed path exits `0` with stdout empty (no decision, input unchanged) (AC 5)
Proof: run unit | ✓ tests/hooks.test.ts > isProtected > allows every path the plan allows
Proof: run unit | ✓ tests/hooks-io.test.ts > escrita > prints nothing and exits 0 for an allowed path

### S2 - nenhum commit local fora de Conventional Commits chega a existir

**C6** - `package.json` `scripts.prepare` is `node scripts/hooks.ts prepare` and `pnpm-workspace.yaml` sets `optimisticRepeatInstall: false`; `prepare` in a git repository's root sets `core.hooksPath` to `.githooks`; in a directory with no git repository it exits `0` and creates nothing; `pnpm install` twice in this clone, with `core.hooksPath` unset before each, leaves it `.githooks` both times (AC 6, door 1)
Proof: run unit | ✓ tests/hooks-config.test.ts > package.json > runs the hooks prepare on install even when node_modules is up to date
Proof: run unit | ✓ tests/hooks-io.test.ts > prepare > sets core.hooksPath to .githooks in a git repository
Proof: run unit | ✓ tests/hooks-io.test.ts > prepare > exits 0 and creates nothing without git
Proof: `git config --unset core.hooksPath; pnpm install --frozen-lockfile && test "$(git config --get core.hooksPath)" = .githooks && git config --unset core.hooksPath && pnpm install --frozen-lockfile && test "$(git config --get core.hooksPath)" = .githooks`

**C7** - In a repository with `core.hooksPath` at this repo's `.githooks`, `git commit -m` with `atualiza coisas`, `Revert "feat: x"`, `fixup! feat: x` and a `feat: ` header of 101 characters each exits non-zero, prints commitlint's rule, and leaves `HEAD` unchanged; `feat(hooks): bloqueio de escrita` creates the commit (AC 7, door 1)
Proof: run unit | ✓ tests/hooks-io.test.ts > commit-msg > refuses every message commitlint rejects and leaves HEAD unchanged
Proof: run unit | ✓ tests/hooks-io.test.ts > commit-msg > creates a commit with a conventional message

**C8** - For each of the five messages of C7, the hook's accept or reject equals the verdict of `scripts/commits.ts` on a commit with that message (AC 8)
Proof: run unit | ✓ tests/hooks-io.test.ts > commit-msg > gives the same verdict as pnpm commits for every message

**C9** - `git merge --no-ff develop` on `feature/x` with git's default message `Merge branch 'develop' into feature/x` creates a two-parent commit through the hook (AC 9)
Proof: run unit | ✓ tests/hooks-io.test.ts > commit-msg > lets a merge commit with git's default message through

### S3 - o turno não termina com código mudado e gate vermelho

**C10** - The `Stop` work runs the gates when, against the recorded green state, `app/page.tsx` changed, a new untracked `.ts` appeared, `docs/x.md` and `app/page.tsx` both changed, or `.specs/features/x/verify.py` changed; and when no green state is recorded (AC 10)
Proof: run unit | ✓ tests/hooks-io.test.ts > fim > runs the gates for each change outside md
Proof: run unit | ✓ tests/hooks-io.test.ts > fim > runs the gates with no green state recorded

**C11** - The `Stop` work does not run the gates when nothing changed, when only `.specs/features/x/plan.md` changed, when the green content was committed, and when a change was reverted to the green content; a file ignored by `.gitignore` changing does not run them (AC 11)
Proof: run unit | ✓ tests/hooks-io.test.ts > fim > skips the gates when only md changed or the content is the green one

**C12** - Gates exiting `1` with 100 lines of output → `{"decision":"block"}` whose reason holds every `<gate>: ok` / `<gate>: falhou` line (`vitest: falhou` among them) and output lines 21-100, not line 20; a second end of turn with `stop_hook_active` `true` and the gates still red is blocked again (AC 12)
Proof: run unit | ✓ tests/hooks.test.ts > blockReason > holds every gate line and the last 80 lines
Proof: run unit | ✓ tests/hooks.test.ts > blockReason > keeps gate lines that fall before the last 80 lines
Proof: run unit | ✓ tests/hooks-io.test.ts > fim > blocks again while the gates stay red with stop_hook_active

**C13** - Gates exiting `0` → the state is recorded under the clone's git dir, the turn ends with no `decision`, and the next end of turn with no change does not run the gates (AC 13)
Proof: run unit | ✓ tests/hooks-io.test.ts > fim > records the green state and skips the gates on the next turn

**C14** - `.claude/settings.json` gives the `Stop` hook `timeout` `900` (AC 14)
Proof: run unit | ✓ tests/hooks-config.test.ts > .claude/settings.json > gives the Stop hook a 900 second timeout

### S4 - a sessão abre com as decisões do projeto no contexto

**C15** - The `SessionStart` matcher is `startup|resume|clear|compact`; the `sessao` hook with `CLAUDE_PROJECT_DIR` at a directory holding a short `.specs/STATE.md` prints exactly its content and exits `0`; `sessionContext` returns a 9 999-character file unchanged, and for a file of 10 000 characters or more returns under 10 000 characters only the `active` rows as `| <ID> | <Decision> |` (escaped `\|` kept), no Rationale, no superseded row, a line pointing to `.specs/STATE.md`, and, when not all fit, the newest that fit with `<N> decisões ativas mais antigas omitidas`; on this repository's `STATE.md` the hook prints under 10 000 characters with every active ID (AC 15 as amended, AD-032; Revisor F1 on PR #26)
Proof: run unit | ✓ tests/hooks-config.test.ts > .claude/settings.json > loads the session hook on startup resume clear and compact
Proof: run unit | ✓ tests/hooks-io.test.ts > sessao > prints STATE.md exactly
Proof: run unit | ✓ tests/hooks.test.ts > sessionContext > prints the whole file under 10000 characters
Proof: run unit | ✓ tests/hooks.test.ts > sessionContext > keeps only active decisions with ID and Decision when the file is large
Proof: run unit | ✓ tests/hooks.test.ts > sessionContext > compacts a file of exactly 10000 characters
Proof: run unit | ✓ tests/hooks.test.ts > sessionContext > keeps the newest active decisions that fit and counts the omitted
Proof: run unit | ✓ tests/hooks-io.test.ts > sessao > puts every active decision of the repository's STATE.md under the hook limit

**C16** - With no `.specs/STATE.md` the `sessao` hook prints nothing and exits `0` (AC 16)
Proof: run unit | ✓ tests/hooks-io.test.ts > sessao > prints nothing without STATE.md

### S5 - na nuvem só o `commit-msg` vale

**C17** - Every `anthropics/claude-code-action` step - `implementador.yml` jobs `issue` and `rodada`, `revisor.yml` job `revisao`, 3 in all - has `--settings '{"disableAllHooks":true}'` in `claude_args`; `claude -p` in this repository with that flag writes no hook event to `LEAFEN_HOOKS_TRACE`, and the same run without it writes `sessao` (AC 17, door 3)
Proof: run unit | ✓ tests/hooks-config.test.ts > workflows > passes disableAllHooks to every claude-code-action step
Proof: `python .specs/features/f0-hooks/verify_hooks.py claude`

**C18** - In `implementador.yml`, a step running `pnpm install` comes before the agent step in `issue`, and in `rodada` after the checkout of the PR branch and before the agent step (AC 18)
Proof: run unit | ✓ tests/hooks-config.test.ts > workflows > installs before the agent so commit-msg is on in the agent's checkout

### S6 - o turno que aprova um plano termina com o PR aberto

**C19** - `planBranch`: `f0-hooks` → `feature/f0-plano-hooks`, `f2-conta` → `feature/f2-plano-conta`, `retencao` → `feature/plano-retencao`; a plan that gains `**Approved**: ` in a clone of a bare `origin`, with `STATE.md`, a `.design/` file and a `docs/` file changed and `origin/develop` one commit ahead of the clone, ends with the session on `feature/f0-plano-hooks`, whose parent is `origin/develop`'s new head, one commit `docs(specs): plano aprovado de f0-hooks` with those four files, the branch pushed, `gh pr create --base develop --head feature/f0-plano-hooks --title <message> --body <body>` with the plan path and the `**Approved**` line in the body, and `systemMessage` `PR do plano aberto: <url>`; a plan not at HEAD counts as newly approved (AC 19)
Proof: run unit | ✓ tests/hooks.test.ts > planBranch > names the plan branch with and without an fN prefix
Proof: run unit | ✓ tests/hooks.test.ts > newlyApproved > finds an Approved line missing at HEAD or a plan not at HEAD
Proof: run unit | ✓ tests/hooks-io.test.ts > plano > opens the plan PR from the fetched origin/develop with the plan files

**C20** - Gates red in the turn the plan gained `**Approved**` → blocked as in C12, no branch, commit or `gh` call (AC 20)
Proof: run unit | ✓ tests/hooks-io.test.ts > plano > creates nothing while the gates are red

**C21** - The `**Approved**` line already at HEAD and the plan edited → no branch, commit or `gh` call, no `systemMessage` (AC 21)
Proof: run unit | ✓ tests/hooks-io.test.ts > plano > does nothing when the Approved line is already at HEAD

**C22** - `app/page.tsx` changed with the plan → `PR do plano não aberto: ` citing `app/page.tsx`; HEAD with a commit not on `origin/develop` → not opened; `feature/f0-plano-hooks` existing locally, or only on `origin` → not opened; in each the branch, `HEAD` and `git status` stay as they were and the turn ends (AC 22)
Proof: run unit | ✓ tests/hooks-io.test.ts > plano > does not open with a change outside the plan paths
Proof: run unit | ✓ tests/hooks-io.test.ts > plano > does not open with HEAD ahead of origin/develop
Proof: run unit | ✓ tests/hooks-io.test.ts > plano > does not open when the branch exists locally or on origin

**C23** - A push refused by `origin` → the commit stays on the local branch and the message is `PR do plano não aberto: ` with git's error; `gh` failing → `PR do plano não aberto: ` with `gh`'s error; the next end of turn calls nothing (AC 23)
Proof: run unit | ✓ tests/hooks-io.test.ts > plano > keeps the commit and reports when the push fails
Proof: run unit | ✓ tests/hooks-io.test.ts > plano > reports when gh fails and does not retry

**C24** - The plan commit's author is the clone's `user.name` and `user.email`, its message passes `lintMessage`, and `gh` is called exactly once, with `pr create` and no `merge`, `issue` or `--label` (AC 24)
Proof: run unit | ✓ tests/hooks-io.test.ts > plano > commits as the clone's user with a conventional message and only creates the PR

### Doors and assumptions

**C25** - `.claude/settings.json` has `hooks` for exactly `SessionStart`, `PreToolUse` (matcher `Write|Edit|MultiEdit|NotebookEdit`), `PostToolUse` (matcher `Write|Edit|MultiEdit`) and `Stop`, each one command `node "$CLAUDE_PROJECT_DIR/scripts/hooks.ts" <sessao|escrita|formato|fim>`; `.githooks/commit-msg` runs `scripts/hooks.ts commit-msg` and is mode `100755` in the index (door 1, door 2)
Proof: run unit | ✓ tests/hooks-config.test.ts > .claude/settings.json > wires the four events to scripts/hooks.ts
Proof: run unit | ✓ tests/hooks-config.test.ts > .githooks > runs commit-msg through scripts/hooks.ts as an executable

**C26** - A `Stop` input with a non-empty `background_tasks` or `session_crons` ends the turn without running the gates or opening a plan PR (assumption "Fim de turno com tarefa em segundo plano")
Proof: run unit | ✓ tests/hooks-io.test.ts > fim > lets the turn end without gates while background work is pending

### Appended after the Verifier

**C27** - Only a line matching the implementador's approval pattern, `**Approved**: YYYY-MM-DD - user: "<words>"`, counts as newly approved: the tlc-plan template line, `**Approved**: pending`, an empty quote and a date alone open no PR and leave the clone as it was (AC 19, AC 21; Verifier finding 1)
Proof: run unit | ✓ tests/hooks.test.ts > newlyApproved > finds nothing for a template or pending Approved line
Proof: run unit | ✓ tests/hooks-io.test.ts > plano > opens no PR for a template or pending Approved line

**C28** - `.ENV`, `.Env.local`, `app/.ENV.production`, `MARCA/logo.svg` and `public/Marca/cores.json` are protected, `.ENV.EXAMPLE` and `app/Marca.ts` are not; the `escrita` hook on `.ENV` denies with `bloqueado: .ENV é protegido - ...` (AC 4; Verifier finding 3)
Proof: run unit | ✓ tests/hooks.test.ts > isProtected > protects .env and marca in any case
Proof: run unit | ✓ tests/hooks-io.test.ts > escrita > denies .ENV in upper case

**C29** - A message given with `-m` is linted as written, `#` lines included: `feat: x` with a `# ` body line of 112 characters and `#wip` before `feat: x` are refused by the hook and by `scripts/commits.ts`, `feat: x` with a short `# nota curta` body accepted by both; a message from the editor has git's comment block dropped and `feat: editor` is created (AC 8; Verifier finding 2)
Proof: run unit | ✓ tests/hooks.test.ts > cleanCommitMessage > keeps # lines of a message given with -m
Proof: run unit | ✓ tests/hooks.test.ts > cleanCommitMessage > drops git's comment block from the editor
Proof: run unit | ✓ tests/hooks-io.test.ts > commit-msg > gives the same verdict as pnpm commits for messages with # lines

**C30** - The edges the diff decides (Verifier finding 5): the `escrita` hook judges a path outside the project as given (`<outside>/marca/a.ts` denied, `<outside>/a.ts` allowed); `formato` leaves a file outside the project untouched with exit `0`; the `Stop` work outside a git work tree ends the turn with no gates; `LEAFEN_HOOKS_TRACE` is a proof-only mode - set, a hook writes its event and does nothing else; unset, the guard denies `.env`
Proof: run unit | ✓ tests/hooks-io.test.ts > escrita > judges a path outside the project as given
Proof: run unit | ✓ tests/hooks-io.test.ts > formato > leaves a file outside the project untouched
Proof: run unit | ✓ tests/hooks-io.test.ts > fim > lets the turn end outside a git work tree
Proof: run unit | ✓ tests/hooks-io.test.ts > escrita > only traces when LEAFEN_HOOKS_TRACE is set and guards when it is not

## Coverage

| Set (size) | Member -> proof | Unproven |
| --- | --- | --- |
| `Landing` one-way doors (3) | 1 `.githooks` + `prepare` C6 C7 C25 · 2 `.claude/settings.json` C25 C14 C15 · 3 `disableAllHooks` C17 | - |
| hook events (5) | `SessionStart` C15 C16 · `PreToolUse` C4 C5 · `PostToolUse` C1 C2 C3 · `Stop` C10-C13 C19-C24 C26 · git `commit-msg` C7-C9 | - |
| write tools in the guard (4) | `Write` C4 · `Edit` C25 · `MultiEdit` C25 · `NotebookEdit` C4 (`notebook_path`) | - |
| denied paths, AC 4 (7) | `.env` C4 · `.env.local` C4 · `app/.env.production` C4 · `marca/logo.svg` C4 · `public/marca/cores.json` C4 · `e2e/fixtures/foto.JPG` C4 · `x.Cr3` C4 | - |
| case of `.env` and `marca` (5) | `.ENV` C28 · `.Env.local` C28 · `app/.ENV.production` C28 · `MARCA/` C28 · `Marca/` C28 | - |
| approval lines (5) | dated with words C19 · template C27 · `pending` C27 · empty quote C27 · date alone C27 | - |
| `STATE.md` size, AC 15 (4) | 9 999 chars whole C15 · 10 000 chars compact C15 · large, all active fit C15 · more than fit, newest kept C15 |
| commit message sources (2) | `-m` with `#` lines C29 · editor with git's comment block C29 | - |
| photo extensions (14) | C4, table-driven over all 14 in lower and upper case | - |
| allowed paths, AC 4 (9) | `.env.example` C5 · `env.ts` C5 · `docs/env.md` C5 · `app/marca.ts` C5 · `marcador/a.ts` C5 · `public/icon.svg` C5 · `public/favicon.ico` C5 · `e2e/fixtures/a.avif` C5 · `foto.jpg.md` C5 | - |
| files Biome does not process, AC 3 (3 examples) | `*.md` C3 · `.specs/**/*.py` C3 · unknown extension C3 | - |
| rejected messages, AC 7 (4) | `atualiza coisas` C7 C8 · `Revert "feat: x"` C7 C8 · `fixup! feat: x` C7 C8 · 101-char header C7 C8 | - |
| `Stop` runs the gates, AC 10 (5) | `.tsx` changed C10 · untracked `.ts` C10 · `.md` + `.tsx` C10 · `.specs` `.py` C10 · no green state C10 | - |
| `Stop` skips the gates, AC 11 (5) | no change C11 · only `plan.md` C11 · green content committed C11 · reverted to green C11 · ignored file C11 | - |
| plan branch names, AC 19 (3) | `f0-hooks` C19 · `f2-conta` C19 · `retencao` C19 | - |
| plan PR refusals, AC 22-23 (6) | change outside C22 · HEAD ahead C22 · branch local C22 · branch on `origin` C22 · push fails C23 · `gh` fails C23 | - |
| plan commit paths, AC 19 (4) | `.specs/features/<f>/` C19 · `.specs/STATE.md` C19 · `.design/` C19 · `docs/` C19 | - |
| `claude-code-action` steps (3) | `implementador` `issue` C17 · `implementador` `rodada` C17 · `revisor` `revisao` C17 | - |
| places `pnpm install` turns on `commit-msg` (3) | owner's clone C6 · `issue` job C18 · `rodada` job C18 | - |

## Swept

- validation: C4 C5 - the protected-path rule over both lists; C7 - commit messages; C3 - files Biome does not take
- failure modes: C23 - push and `gh` failures leave the commit and say why; C12 C20 - red gates; C22 - a dirty or diverged clone is left as it was
- idempotency: C21 C23 - a plan whose `**Approved**` line is at HEAD is never sent again; C13 - a green state is not re-run
- authorization: C24 - the hook never merges, creates issues or labels; C17 - cloud agents run no Claude Code hook, so a PR's `.claude/settings.json` does not run in the Revisor's checkout
- concurrency: C26 - background tasks pending end the turn without gates; existing - the clone's single working tree, one Claude Code turn at a time
- data lifecycle: C13 C11 - the green state lives in the clone's git dir, a clone without it runs the gates once
- dependency failure: C23 - `origin` or `gh` unreachable; C6 - no git at install (Railway)
- state transitions: C10-C13 - the green-state diagram's edges
- observability: C17 - `LEAFEN_HOOKS_TRACE` records each hook event that ran; C12 - the block reason carries the gate lines and output

## Handoff

- **Settled mid-build:** go-ahead to push `feature/f0-hooks` and open its PR into `develop` - user: "Pode". The Revisor's F1 on PR #26 (STATE.md over Claude Code's 10 000-character hook cap): criterion 15 amended to print the full file under 10 000 characters, otherwise the active decisions (ID + Decision) with a pointer, newest first that fit, AD-032 - user: "Compact when large (Recommended)"
- **Dispatched:** Verifier at `cecbcdc` (range `828e4fc..cecbcdc`, `proofs.md` 47 pass 0 fail); no screens sub-agent - no criterion cites a capture - returned (FAIL, 5 findings), all closed at `6cd48ac` with C27-C30 appended and a second C12 proof. Same Verifier resumed at `f6895dc` for the rows of C27-C30 and the second C12 proof only - returned (PASS, no new finding)
- **Boundary:** C1-C26 closed at `52e1eac` (`pnpm gates` green; the hook refused `atualiza coisas` in this clone)
- **Abandoned:** deciding in TypeScript which files Biome skips: the `formato` hook passes `--files-ignore-unknown=true --no-errors-on-unmatched` and lets `biome.json` decide (AC 3), and `--error-on-warnings` so a warning such as `noUnusedVariables` counts as a diagnostic left (AC 2)
