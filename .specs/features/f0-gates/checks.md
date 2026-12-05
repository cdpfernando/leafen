# F0 Fundação - Gates - checks

Build: `python -m py_compile .specs/features/f0-repositorio/verify_repo.py`
Run unit: `pnpm exec vitest run --reporter=verbose`
Run e2e: `pnpm exec playwright test --reporter=list`
Run clone: `python .specs/features/f0-gates/verify_gates.py local`
Run github: `python .specs/features/f0-gates/verify_gates.py github`
Plan: `.specs/features/f0-gates/plan.md`

23 checks in 3 slices · 5 one-way doors · 0 open, of which 0 block

The repo had no build before this slice, so `Build:` names the one script it already compiles; the
whole new build (Biome, `tsc`, `next build`) runs inside `pnpm gates`, which C4 and C10 run on a
clean clone. `verify_gates.py local` clones `HEAD` into a temp folder, runs
`pnpm install --frozen-lockfile`, `pnpm exec playwright install chromium` and `pnpm gates` there -
once clean and once per planted fault - and prints `PASS Cn <claim>` or `FAIL Cn <claim>`.
`verify_gates.py github` reads the workflows at `HEAD`, the rulesets, the check runs and their logs
through `gh`, the same way.

## Checks

### S1 - O app e o comando de gates nesta máquina

**C1** - `package.json` at the root has `packageManager` matching `pnpm@<x.y.z>`, `engines.node` accepting 24.0.0 and 24.16.0 and refusing 23.11.0 and 25.0.0, `next` in `dependencies`; `pnpm-lock.yaml` is tracked; `.nvmrc` reads `24`; the app is App Router (`app/layout.tsx` and `app/page.tsx`, no `pages/`) (AC 1)
Proof: run unit | ✓ tests/repo.test.ts > package.json > pins pnpm through packageManager
Proof: run unit | ✓ tests/repo.test.ts > package.json > engines.node accepts Node 24 only
Proof: run unit | ✓ tests/repo.test.ts > package.json > has next as a dependency
Proof: run unit | ✓ tests/repo.test.ts > repository > tracks pnpm-lock.yaml
Proof: run unit | ✓ tests/repo.test.ts > repository > .nvmrc reads 24
Proof: run unit | ✓ tests/repo.test.ts > repository > uses the App Router only

**C2** - `GET /` answers 200 with `<html lang="pt-BR">`, exactly one `h1` reading `leafen`, the text `Galeria de seleção e entrega de fotos`, zero `img` and zero `a` (AC 2)
Proof: run e2e | ✓ [chromium] › página inicial › responde 200 com lang pt-BR
Proof: run e2e | ✓ [chromium] › página inicial › tem um só h1 leafen e a linha da galeria
Proof: run e2e | ✓ [chromium] › página inicial › não tem img nem a

**C3** - At a 360 px viewport `document.documentElement.scrollWidth` on `/` is ≤ 360 (AC 3)
Proof: run e2e | ✓ [chromium] › página inicial › não rola na horizontal a 360 px

**C4** - On a clean clone of `HEAD`, after `pnpm install --frozen-lockfile` and `pnpm exec playwright install chromium`, `pnpm gates` prints `biome: ok`, `tsc: ok`, `vitest: ok`, `playwright: ok` as four consecutive lines in that order and exits 0; the runner's gate list is exactly `biome`/`biome ci`, `tsc`/`tsc --noEmit`, `vitest`/`vitest run`, `playwright`/`playwright test`, in that order (AC 4)
Proof: run clone | PASS C4 clean clone prints the four gates ok in order and exits 0
Proof: run unit | ✓ tests/gates.test.ts > GATES > lists biome tsc vitest playwright in order with their commands

**C5** - When a gate fails, every later gate still runs, the failed one prints `<gate>: falhou`, the rest `<gate>: ok`, and the exit code is 1: only `biome` fails → the other three run and exit 1; only `playwright` (last) fails → exit 1; `tsc` fails and the three others pass → exit 1 (AC 5)
Proof: run unit | ✓ tests/gates.test.ts > runGates > runs every gate in order even after a failure
Proof: run unit | ✓ tests/gates.test.ts > summarize > only biome fails exits 1
Proof: run unit | ✓ tests/gates.test.ts > summarize > only playwright fails exits 1
Proof: run unit | ✓ tests/gates.test.ts > summarize > tsc fails and the next three pass exits 1
Proof: run clone | PASS C5 only biome fails: tsc vitest playwright still ok and exit 1
Proof: run clone | PASS C5 only playwright fails: exit 1
Proof: run clone | PASS C5 only tsc fails: biome vitest playwright ok and exit 1

**C6** - The rule turning four gate results into the summary and the exit code is a Vitest test under `tests/`, which the `vitest` gate runs: all ok → four `ok` lines and 0; any `falhou` → 1; no result → 1 (AC 6)
Proof: run unit | ✓ tests/gates.test.ts > summarize > all four ok prints four ok lines and exits 0
Proof: run unit | ✓ tests/gates.test.ts > summarize > every gate failing exits 1
Proof: run unit | ✓ tests/gates.test.ts > summarize > no result exits 1

**C7** - The `playwright` gate starts its server with `next build` then `next start` (never `next dev`), with one project in Chromium at viewport width 360; the page it opens has no Next.js dev overlay (AC 7)
Proof: run unit | ✓ tests/config.test.ts > playwright.config > serves next build then next start, never next dev
Proof: run unit | ✓ tests/config.test.ts > playwright.config > has one chromium project 360 px wide
Proof: run e2e | ✓ [chromium] › página inicial › roda no Chromium a 360 px contra o servidor de produção

**C8** - Each gate fails on its fault, each on a clean clone: a Vitest test with `expect(1).toBe(2)` → `vitest: falhou`; `const n: number = "a"` in a `.ts` file → `tsc: falhou`; the page's `h1` changed → `playwright: falhou`; an unformatted `.ts` file → `biome: falhou`; a formatted file with `debugger` → `biome: falhou` (AC 8)
Proof: run clone | PASS C8 a failing Vitest test fails the vitest gate
Proof: run clone | PASS C8 a type error in a ts file fails the tsc gate
Proof: run clone | PASS C8 a changed h1 fails the playwright gate
Proof: run clone | PASS C8 an unformatted file fails the biome gate
Proof: run clone | PASS C8 a lint rule broken fails the biome gate

**C9** - The `biome` gate reads nothing under `.claude/`, `.cursor/`, `.windsurf/`, `.agents/`, `.specs/`: with `.specs/lessons.json` and `.agents/.skill-lock.json` as committed, and with an unformatted `.json` and a `debugger` `.js` planted in each of the five folders, `biome: ok` (AC 9)
Proof: run clone | PASS C4 clean clone prints the four gates ok in order and exits 0
Proof: run clone | PASS C9 faults planted in the five agent and spec folders leave biome ok

**C10** - `pnpm gates` exits 0 on this machine (Windows) on a clean clone of `HEAD`, and the check `gates` on GitHub's Ubuntu runner concluded `success` on the same tree (a push run on `HEAD`, or a PR run on `HEAD` whose base is an ancestor of `HEAD`) (AC 10)
Proof: run clone | PASS C10 pnpm gates exits 0 on Windows on a clean clone of HEAD
Proof: run github | PASS C10 gates concluded success on ubuntu on the tree of HEAD

**C11** - After `pnpm gates` on the clean clone, `git status --porcelain` is empty (AC 11)
Proof: run clone | PASS C11 git status is clean after pnpm gates

**C12** - `git diff --numstat f604578 HEAD -- .gitignore` shows 0 removed lines (AC 12)
Proof: run clone | PASS C12 .gitignore lost no line since develop before this slice

### S2 - Os gates no CI bloqueiam o merge

**C13** - `.github/workflows/gates.yml` at `HEAD` triggers on `pull_request` with no branch filter and the types `opened`, `synchronize`, `reopened` (default), has one job whose check name is `gates` and runs `pnpm gates` after `pnpm install --frozen-lockfile` and `playwright install chromium` on Node from `.nvmrc`; on the PR `feature/f0-gates` → `develop` the check `gates` concluded `success` and its log carries `biome: ok`, `tsc: ok`, `vitest: ok`, `playwright: ok` in order (AC 13)
Proof: run github | PASS C13 gates workflow runs pnpm gates on every pull_request
Proof: run github | PASS C13 gates check on the slice PR passed and its log has the four lines

**C14** - `gates.yml` triggers on `push` to exactly `develop` and `master`; the check `gates` ran on the tip of `origin/develop` from a `push` event and concluded `success` (AC 14)
Proof: run github | PASS C14 gates workflow runs on push to develop and master
Proof: run github | PASS C14 gates passed on the develop tip from a push

**C15** - On the open PR `prova/gates-vermelho` → `develop`, whose head adds a Vitest test that fails, the check `gates` concluded `failure` with `vitest: falhou` and the three others `ok` in its log, `commits` concluded `success`, and `mergeStateStatus` is `BLOCKED`; the PR `feature/f0-gates` → `develop` has `gates` and `commits` `success` and is `MERGED` (AC 15)
Proof: run github | PASS C15 a failing Vitest test fails gates and blocks the PR into develop
Proof: run github | PASS C15 the slice PR with gates and commits green was merged

**C16** - Ruleset `develop` requires exactly `gates` and `commits`, ruleset `master` exactly `release-guard`, `gates` and `commits`, each with `integration_id` 15368; every other field of both rulesets equals the snapshot `.specs/features/f0-gates/rulesets-antes.json` taken before the change (`updated_at` aside) (AC 16)
Proof: run github | PASS C16 develop requires gates and commits from GitHub Actions
Proof: run github | PASS C16 master requires release-guard gates and commits from GitHub Actions
Proof: run github | PASS C16 every other ruleset field equals the snapshot

**C17** - The `required_status_checks` rule of both rulesets has `strict_required_status_checks_policy` `false` (AC 17)
Proof: run github | PASS C17 neither ruleset requires the branch to be up to date

**C22** - `gates.yml` has `concurrency` grouped per PR number (per ref on push) with `cancel-in-progress` true only for `pull_request` events (plan assumption: a new push to a PR cancels the running `gates`)
Proof: run github | PASS C22 a new push to a PR cancels its running gates and pushes never cancel

### S3 - Conventional Commits conferido em todo PR

**C18** - `.github/workflows/commits.yml` at `HEAD` triggers on `pull_request` with no branch filter and the default types, has one job whose check name is `commits`, checks out with `fetch-depth: 0` and runs `pnpm commits` with the PR's `base.sha` and `head.sha`; the script lints, with `commitlint.config.js` (which extends `@commitlint/config-conventional`), exactly the commits of `git rev-list --no-merges base..head`; on the PR `feature/f0-gates` → `develop` the check `commits` concluded `success` (AC 18)
Proof: run github | PASS C18 commits workflow lints base..head on every pull_request
Proof: run github | PASS C18 commits check on the slice PR passed
Proof: run unit | ✓ tests/config.test.ts > commitlint.config > extends @commitlint/config-conventional
Proof: run unit | ✓ tests/commits.test.ts > commitsToLint > lists the single-parent commits of base..head oldest first

**C19** - A commit that breaks a rule fails `commits` and its log names that SHA and the rule: `feat: adiciona galeria` and `fix(ci)!: troca o runner` pass; `adiciona galeria` → `type-empty`, `feature: adiciona galeria` → `type-enum`, `feat: Adiciona galeria` → `subject-case`, a 101-character header → `header-max-length`, `Update file` → fails; 3 commits with only the middle one invalid → only the middle SHA is named; `Merge branch 'develop' into feature/x`, `Merge pull request #N from cdpfernando/develop` and an `Update file` with two parents are not linted; on the open PR `prova/commits-invalido` → `develop` (3 commits, middle `feat: Adiciona galeria`) `commits` concluded `failure` naming the middle SHA with `subject-case` and neither other SHA, `gates` concluded `success`, and `mergeStateStatus` is `BLOCKED` (AC 19)
Proof: run unit | ✓ tests/commits.test.ts > config-conventional > passes and fails the plan's messages with their rules
Proof: run unit | ✓ tests/commits.test.ts > lintRange > names only the invalid middle commit of three
Proof: run unit | ✓ tests/commits.test.ts > lintRange > skips commits with two parents whatever their message
Proof: run unit | ✓ tests/commits.test.ts > report > names each failing sha and rule and exits 1
Proof: run github | PASS C19 an invalid middle commit fails commits naming only its sha and rule and blocks the PR

**C20** - `verify_repo.py` C20 expects `master` to require exactly `release-guard`, `gates` and `commits` from `integration_id` 15368, and the script exits 0 (AC 20)
Proof: run github | PASS C20 verify_repo.py C20 expects release-guard gates and commits on master
Proof: `python .specs/features/f0-repositorio/verify_repo.py`

**C21** - On the PR `develop` → `master` opened after this slice merged into `develop`, `release-guard`, `gates` and `commits` concluded `success` on its head; PRs #1 (`feature/x`), #2 (`develop-hotfix`) and #6 (`guard-bypass`) into `master` are open and `BLOCKED` (AC 21)
Proof: run github | PASS C21 the release PR into master passed release-guard gates and commits
Proof: run github | PASS C21 PRs 1 2 and 6 into master stay blocked

**C23** - Every one-parent commit is linted whatever its header: `commitlint.config.js` sets `defaultIgnores` `false`, and one-parent commits `Merge branch 'develop' into feature/x`, `Merge pull request #12 from cdpfernando/develop`, `Revert "feat: adiciona galeria"`, `fixup! feat: adiciona galeria` and `Automatic merge of develop` each fail (AC 18, AD-012; appended after Verifier finding 1)
Proof: run unit | ✓ tests/config.test.ts > commitlint.config > turns commitlint's default ignores off
Proof: run unit | ✓ tests/commits.test.ts > lintRange without commitlint's default ignores > fails one-parent commits whose header commitlint would ignore

## Coverage

| Set (size) | Member -> proof | Unproven |
| --- | --- | --- |
| `Landing` one-way doors (5) | app stack C1 C2 C7 · `pnpm gates` C4 C5 C6 · check `gates` C13 C14 C15 C22 · check `commits` C18 C19 · required checks C16 C17 | - |
| gates, name and command (4) | `biome` C4 C8 C9 · `tsc` C4 C8 · `vitest` C4 C8 · `playwright` C4 C7 C8 | - |
| summary rule, AC 5 and 6 (6 examples) | all ok C6 · only `biome` fails C5 · only `playwright` fails C5 · `tsc` fails then three pass C5 · all fail C6 · no result C6 | - |
| faults each gate must catch, AC 8 (5) | Vitest `expect(1).toBe(2)` C8 · `const n: number = "a"` C8 · `h1` changed C8 · unformatted file C8 · lint rule broken C8 | - |
| folders Biome must not read, AC 9 (5) | `.claude` C9 · `.cursor` C9 · `.windsurf` C9 · `.agents` C9 · `.specs` C9 | - |
| machines, AC 10 (2) | Windows here C10 · Ubuntu runner C10 | - |
| `gates` triggers (2 events) | `pull_request` any branch C13 · `push` `develop` `master` C14 (live on `develop`; `master` by the workflow only - its first push run comes when the owner merges the release PR) | - |
| commitlint messages, AC 19 (9) | `feat: adiciona galeria` · `fix(ci)!: troca o runner` · `adiciona galeria` · `feature: adiciona galeria` · `feat: Adiciona galeria` · 101-char header · `Update file` · `Merge branch 'develop' into feature/x` · `Merge pull request #N from cdpfernando/develop` - C19, table-driven over all 9 against the repo's config | - |
| commit range selection (4 shapes) | 3 commits middle invalid C19 · two-parent commits skipped C19 · oldest first C18 · one-parent headers commitlint would ignore C23 | - |
| rulesets (2) | `develop` C16 C17 · `master` C16 C17 C20 | - |
| PRs into `master` that stay blocked, AC 21 (3) | #1 C21 · #2 C21 · #6 C21 | - |
| page `/` content, AC 2 (5) | status 200 C2 · `lang` C2 · one `h1` C2 · the line C2 · no `img`/`a` C2 | - |

- AC 15's example "the same PR with the test fixed → `success`, merge allowed" is split across two
  PRs: the red one stays open and blocked as evidence, and the slice's own PR shows green checks
  being merged. Fixing the red PR would leave a mergeable PR of test junk into `develop`.

## Swept

- validation: C19 - every commit message, any author; C9 - what Biome reads
- failure modes: C5 - a failing gate never stops the next; C15 C19 - a red check blocks the merge
- idempotency: n/a - `pnpm gates` writes only ignored output (C11) and the rulesets are set with one PUT each
- authorization: C16 - only GitHub Actions (15368) can satisfy the required checks; who may edit the gates is out of scope (plan)
- concurrency: C22 - a new push to a PR cancels its running `gates`; push runs on `develop` and `master` are never cancelled
- data lifecycle: C11 C12 - the clone stays clean and `.gitignore` loses no line
- dependency failure: existing - a failed install or Chromium download fails its step and the job, so the required check is not `success` and the merge stays blocked (C15's mechanism)
- state transitions: C17 - a PR behind its base is mergeable once its checks pass; C21 - the PRs blocked before stay blocked
- observability: C13 - the `gates` log carries the per-gate summary; C19 - the `commits` log names each failing SHA and rule

## Handoff

- **Settled mid-build:** go-ahead for GitHub: push `feature/f0-gates`, open its PR into `develop`, edit rulesets `develop` and `master`, open the proof PRs `prova/gates-vermelho` and `prova/commits-invalido`; merges stay with the owner - user: "Yes, all of it (Recommended)". Verification branch not pushed yet - user: "Don't push yet"; then push `feature/f0-gates-verificacao` and open its PR into `develop` - user: "OK". Verifier finding 1: commitlint's default ignores off, every one-parent commit linted (C23, AD-012) - user: "Turn ignores off (Recommended)"
- **Dispatched:** Verifier at `611e65d` (range `f604578..611e65d`) - returned (3 findings); same Verifier resumed at `4ef5603` for the appended C23 - returned (C23 holds, no finding)
- **Boundary:** C1-C23 built; #8 merged into `develop` (`d9b9e70`), release PR #11 `develop` → `master` green and open, proof PRs #9 (`gates` red) and #10 (`commits` red) open and blocked. Verifier findings closed at `0a451f2` and `9a5d3c5` on `feature/f0-gates-verificacao` (pushed, PR into `develop`). At `4ef5603`: 62 proofs pass, 2 fail - C10's Ubuntu row and its `Run github` exit, waiting on a `gates` run on `HEAD`, i.e. the push of `feature/f0-gates-verificacao` and its PR into `develop`
- **Abandoned:** `next build` type-checking (Next default): a type error failed `playwright` as well as `tsc` (C5, C8 red on the first clone run); `typescript.ignoreBuildErrors` leaves types to the `tsc` gate
