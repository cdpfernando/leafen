# f0-gates proofs

**HEAD**: 4ef5603
**Tree**: clean
**Shell**: C:/Program Files/Git\bin\bash.exe
**Result**: 62 pass, 2 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run unit / ✓ tests/repo.test.ts > package.json > pins pnpm through packageManager` | pass |
| C1 | `run unit / ✓ tests/repo.test.ts > package.json > engines.node accepts Node 24 only` | pass |
| C1 | `run unit / ✓ tests/repo.test.ts > package.json > has next as a dependency` | pass |
| C1 | `run unit / ✓ tests/repo.test.ts > repository > tracks pnpm-lock.yaml` | pass |
| C1 | `run unit / ✓ tests/repo.test.ts > repository > .nvmrc reads 24` | pass |
| C1 | `run unit / ✓ tests/repo.test.ts > repository > uses the App Router only` | pass |
| C2 | `run e2e / ✓ [chromium] › página inicial › responde 200 com lang pt-BR` | pass |
| C2 | `run e2e / ✓ [chromium] › página inicial › tem um só h1 leafen e a linha da galeria` | pass |
| C2 | `run e2e / ✓ [chromium] › página inicial › não tem img nem a` | pass |
| C3 | `run e2e / ✓ [chromium] › página inicial › não rola na horizontal a 360 px` | pass |
| C4 | `run clone / PASS C4 clean clone prints the four gates ok in order and exits 0` | pass |
| C4 | `run unit / ✓ tests/gates.test.ts > GATES > lists biome tsc vitest playwright in order with their commands` | pass |
| C5 | `run unit / ✓ tests/gates.test.ts > runGates > runs every gate in order even after a failure` | pass |
| C5 | `run unit / ✓ tests/gates.test.ts > summarize > only biome fails exits 1` | pass |
| C5 | `run unit / ✓ tests/gates.test.ts > summarize > only playwright fails exits 1` | pass |
| C5 | `run unit / ✓ tests/gates.test.ts > summarize > tsc fails and the next three pass exits 1` | pass |
| C5 | `run clone / PASS C5 only biome fails: tsc vitest playwright still ok and exit 1` | pass |
| C5 | `run clone / PASS C5 only playwright fails: exit 1` | pass |
| C5 | `run clone / PASS C5 only tsc fails: biome vitest playwright ok and exit 1` | pass |
| C6 | `run unit / ✓ tests/gates.test.ts > summarize > all four ok prints four ok lines and exits 0` | pass |
| C6 | `run unit / ✓ tests/gates.test.ts > summarize > every gate failing exits 1` | pass |
| C6 | `run unit / ✓ tests/gates.test.ts > summarize > no result exits 1` | pass |
| C7 | `run unit / ✓ tests/config.test.ts > playwright.config > serves next build then next start, never next dev` | pass |
| C7 | `run unit / ✓ tests/config.test.ts > playwright.config > has one chromium project 360 px wide` | pass |
| C7 | `run e2e / ✓ [chromium] › página inicial › roda no Chromium a 360 px contra o servidor de produção` | pass |
| C8 | `run clone / PASS C8 a failing Vitest test fails the vitest gate` | pass |
| C8 | `run clone / PASS C8 a type error in a ts file fails the tsc gate` | pass |
| C8 | `run clone / PASS C8 a changed h1 fails the playwright gate` | pass |
| C8 | `run clone / PASS C8 an unformatted file fails the biome gate` | pass |
| C8 | `run clone / PASS C8 a lint rule broken fails the biome gate` | pass |
| C9 | `run clone / PASS C4 clean clone prints the four gates ok in order and exits 0` | pass |
| C9 | `run clone / PASS C9 faults planted in the five agent and spec folders leave biome ok` | pass |
| C10 | `run clone / PASS C10 pnpm gates exits 0 on Windows on a clean clone of HEAD` | pass |
| C10 | `run github / PASS C10 gates concluded success on ubuntu on the tree of HEAD` | **fail** |
| C11 | `run clone / PASS C11 git status is clean after pnpm gates` | pass |
| C12 | `run clone / PASS C12 .gitignore lost no line since develop before this slice` | pass |
| C13 | `run github / PASS C13 gates workflow runs pnpm gates on every pull_request` | pass |
| C13 | `run github / PASS C13 gates check on the slice PR passed and its log has the four lines` | pass |
| C14 | `run github / PASS C14 gates workflow runs on push to develop and master` | pass |
| C14 | `run github / PASS C14 gates passed on the develop tip from a push` | pass |
| C15 | `run github / PASS C15 a failing Vitest test fails gates and blocks the PR into develop` | pass |
| C15 | `run github / PASS C15 the slice PR with gates and commits green was merged` | pass |
| C16 | `run github / PASS C16 develop requires gates and commits from GitHub Actions` | pass |
| C16 | `run github / PASS C16 master requires release-guard gates and commits from GitHub Actions` | pass |
| C16 | `run github / PASS C16 every other ruleset field equals the snapshot` | pass |
| C17 | `run github / PASS C17 neither ruleset requires the branch to be up to date` | pass |
| C22 | `run github / PASS C22 a new push to a PR cancels its running gates and pushes never cancel` | pass |
| C18 | `run github / PASS C18 commits workflow lints base..head on every pull_request` | pass |
| C18 | `run github / PASS C18 commits check on the slice PR passed` | pass |
| C18 | `run unit / ✓ tests/config.test.ts > commitlint.config > extends @commitlint/config-conventional` | pass |
| C18 | `run unit / ✓ tests/commits.test.ts > commitsToLint > lists the single-parent commits of base..head oldest firs` | pass |
| C19 | `run unit / ✓ tests/commits.test.ts > config-conventional > passes and fails the plan's messages with their rul` | pass |
| C19 | `run unit / ✓ tests/commits.test.ts > lintRange > names only the invalid middle commit of three` | pass |
| C19 | `run unit / ✓ tests/commits.test.ts > lintRange > skips commits with two parents whatever their message` | pass |
| C19 | `run unit / ✓ tests/commits.test.ts > report > names each failing sha and rule and exits 1` | pass |
| C19 | `run github / PASS C19 an invalid middle commit fails commits naming only its sha and rule and blocks the PR` | pass |
| C20 | `run github / PASS C20 verify_repo.py C20 expects release-guard gates and commits on master` | pass |
| C20 | `python .specs/features/f0-repositorio/verify_repo.py` | pass |
| C21 | `run github / PASS C21 the release PR into master passed release-guard gates and commits` | pass |
| C21 | `run github / PASS C21 PRs 1 2 and 6 into master stay blocked` | pass |
| C23 | `run unit / ✓ tests/config.test.ts > commitlint.config > turns commitlint's default ignores off` | pass |
| C23 | `run unit / ✓ tests/commits.test.ts > lintRange without commitlint's default ignores > fails one-parent commits` | pass |
| Run github | `python .specs/features/f0-gates/verify_gates.py github` | **fail** - exit 1 |
| Build | `python -m py_compile .specs/features/f0-repositorio/verify_repo.py` | pass |

## Output

`Run unit` - exit 0

```
 ✓ tests/config.test.ts > playwright.config > serves next build then next start, never next dev 2ms
 ✓ tests/config.test.ts > playwright.config > has one chromium project 360 px wide 1ms
 ✓ tests/config.test.ts > commitlint.config > extends @commitlint/config-conventional 1ms
 ✓ tests/config.test.ts > commitlint.config > turns commitlint's default ignores off 0ms
 ✓ tests/commits.test.ts > config-conventional > passes and fails the plan's messages with their rules 161ms
 ✓ tests/commits.test.ts > commitsToLint > lists the single-parent commits of base..head oldest first 240ms
 ✓ tests/commits.test.ts > lintRange > names only the invalid middle commit of three 378ms
 ✓ tests/commits.test.ts > lintRange > skips commits with two parents whatever their message 427ms
 ✓ tests/commits.test.ts > lintRange without commitlint's default ignores > fails one-parent commits whose header commitlint would ignore 553ms
 ✓ tests/commits.test.ts > report > names each failing sha and rule and exits 1 32ms

 Test Files  4 passed (4)
      Tests  24 passed (24)
   Start at  21:02:21
   Duration  2.47s (tests 67%, import 31%, transform 1%, worker 1%)
```

`Run e2e` - exit 0

```
Running 5 tests using 1 worker

  ✓  1 [chromium] › e2e\home.spec.ts:4:3 › página inicial › responde 200 com lang pt-BR (144ms)
  ✓  2 [chromium] › e2e\home.spec.ts:10:3 › página inicial › tem um só h1 leafen e a linha da galeria (121ms)
  ✓  3 [chromium] › e2e\home.spec.ts:19:3 › página inicial › não tem img nem a (134ms)
  ✓  4 [chromium] › e2e\home.spec.ts:25:3 › página inicial › não rola na horizontal a 360 px (97ms)
  ✓  5 [chromium] › e2e\home.spec.ts:35:3 › página inicial › roda no Chromium a 360 px contra o servidor de produção (113ms)

  5 passed (4.3s)
```

`Run clone` - exit 0

```
PASS C4 clean clone prints the four gates ok in order and exits 0
PASS C10 pnpm gates exits 0 on Windows on a clean clone of HEAD
PASS C11 git status is clean after pnpm gates
PASS C5 only biome fails: tsc vitest playwright still ok and exit 1
PASS C5 only playwright fails: exit 1
PASS C5 only tsc fails: biome vitest playwright ok and exit 1
PASS C8 a failing Vitest test fails the vitest gate
PASS C8 a type error in a ts file fails the tsc gate
PASS C8 a changed h1 fails the playwright gate
PASS C8 an unformatted file fails the biome gate
PASS C8 a lint rule broken fails the biome gate
PASS C9 faults planted in the five agent and spec folders leave biome ok
PASS C12 .gitignore lost no line since develop before this slice
```

`Run github` - exit 1

```
PASS C14 gates passed on the develop tip from a push
PASS C15 a failing Vitest test fails gates and blocks the PR into develop
PASS C15 the slice PR with gates and commits green was merged
PASS C16 develop requires gates and commits from GitHub Actions
PASS C16 master requires release-guard gates and commits from GitHub Actions
PASS C16 every other ruleset field equals the snapshot
PASS C17 neither ruleset requires the branch to be up to date
PASS C22 a new push to a PR cancels its running gates and pushes never cancel
PASS C18 commits workflow lints base..head on every pull_request
PASS C18 commits check on the slice PR passed
PASS C19 an invalid middle commit fails commits naming only its sha and rule and blocks the PR
PASS C20 verify_repo.py C20 expects release-guard gates and commits on master
PASS C21 the release PR into master passed release-guard gates and commits
PASS C21 PRs 1 2 and 6 into master stay blocked
FAIL C10 gates concluded success on ubuntu on the tree of HEAD [4ef5603: []]
```

`python .specs/features/f0-repositorio/verify_repo.py` - exit 0

```
PASS C16 release-guard fails and merge blocked on the develop-hotfix PR into master
PASS C16 release-guard script rejects feature/x
PASS C16 release-guard script rejects develop-hotfix
PASS C16 release-guard script rejects Develop
PASS C16 release-guard script rejects develop from a fork
PASS C16 release-guard script rejects empty head
PASS C23 release-guard on develop runs on pull_request_target with no PR checkout
PASS C23 a PR into master that rewrites the guard to pass still fails and is blocked
PASS C24 an active Actions policy allows only pull_request_target for release-guard.yml
PASS C17 only merge commit in the repository and in both rulesets
PASS C18 0 approving reviews required in both rulesets
PASS C19 cdpfernando is the only collaborator with write triage or admin
PASS C20 both rulesets active with no bypass, no force-push, no deletion
PASS C21 labels ia and revisao-humano, no precisa-humano
PASS C22 fork PR workflows need approval for all external contributors
```
