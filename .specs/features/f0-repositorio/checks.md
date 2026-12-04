# F0 Fundação - Repositório - checks

Build: `bash -n .github/scripts/release-guard.sh`; `python -m py_compile .specs/features/f0-repositorio/verify_repo.py`
Run repo: `python .specs/features/f0-repositorio/verify_repo.py`
Plan: `.specs/features/f0-repositorio/plan.md`

24 checks in 2 slices · 8 one-way doors · 0 open, of which 0 block

Every proof is a line `verify_repo.py` prints. It reads git (`origin`, fetched at the start) and
the GitHub API through `gh`, and prints `PASS Cn <claim>` or `FAIL Cn <claim>`. Commit e-mails
are checked against an allowlist and never printed, so no personal address reaches `proofs.md`.

## Checks

### S1 - Repositório público com o histórico e as skills

**C1** - `cdpfernando/leafen` has `visibility` `PUBLIC` (AC 1)
Proof: run repo | PASS C1 visibility PUBLIC

**C2** - Every author and committer e-mail of every commit reachable from every branch and every `refs/pull/*` ref of `origin` is `19779796+cdpfernando@users.noreply.github.com` or `noreply@github.com` (AC 2)
Proof: run repo | PASS C2 every commit e-mail on every remote branch and pull ref is allowlisted

**C3** - The two oldest commits on `origin/master` are, in order, `chore: esqueleto do repositório` with tree `83413b0` and `docs: PRD e roadmap da versão 1` with tree `8477bcc`, and master has one root (AC 3)
Proof: run repo | PASS C3 oldest two commits on master keep subject and tree

**C4** - `git config --local user.email` is `19779796+cdpfernando@users.noreply.github.com` (AC 4)
Proof: run repo | PASS C4 local user.email is the noreply

**C5** - `AGENTS.md`, `README.md`, `docs/PRD.md` and `docs/ROADMAP.md` on `origin/master` and `origin/develop` equal the working tree, none contains `galeria-entrega`, the first three have `leafen` in their title, and `git status --porcelain` is empty for the four (AC 5)
Proof: run repo | PASS C5 renamed files tracked on master and develop and clean

**C6** - `origin/master` and `origin/develop` hold exactly the 18 `SKILL.md` (6 skills × `.claude`, `.cursor`, `.windsurf`), every local file under those skill dirs and `.agents` (their `references/` and `scripts/` included), and `.agents/.skill-lock.json`; nothing there is untracked (AC 6)
Proof: run repo | PASS C6 18 SKILL.md with references and scripts and the skill lock tracked

**C7** - `.specs/STATE.md` and `.specs/features/f0-repositorio/plan.md` are on both branches (AC 7)
Proof: run repo | PASS C7 STATE.md and plan.md tracked

**C8** - From the commit `docs: renomeia o projeto para leafen` to the tip of each branch, `AGENTS.md`, `CLAUDE.md` and `.gitignore` have zero removed lines, counted by `git diff --numstat` (AC 8)
Proof: run repo | PASS C8 AGENTS.md CLAUDE.md .gitignore lose no line since the rename

**C9** - Every commit subject on every branch of `origin` matches `type(scope)?!?: description`, or is exactly GitHub's PR merge subject `Merge pull request #N from cdpfernando/<branch>` (AC 9)
Proof: run repo | PASS C9 every commit subject on the remote is Conventional or a GitHub PR merge

**C10** - `docs/PRD.md` and `.design/f0-fundacao.md` on both branches contain `revisao-humano` and no `precisa-humano` (AC 10)
Proof: run repo | PASS C10 no precisa-humano in PRD and the F0 design, revisao-humano instead

**C11** - `.design/f0-fundacao.md` is on both branches (AC 11)
Proof: run repo | PASS C11 the F0 design tracked

**C12** - `.gitignore` on master has the line `*.backup`, `git check-ignore` matches `.agents/.skill-lock.json.backup`, and `git status --porcelain` does not list it (AC 12)
Proof: run repo | PASS C12 *.backup ignores the skill lock backup

### S2 - `develop` e `master` protegidas

**C13** - `master` and `develop` exist on `origin`, every commit on master that develop lacks is a merge whose second parent is on develop, and `default_branch` is `develop` (AC 13)
Proof: run repo | PASS C13 develop and master exist, develop from master, default develop

**C14** - A direct push by the owner of a new commit to `develop` and to `master` exits non-zero with a repository rule violation and leaves the remote tip unchanged (AC 14)
Proof: run repo | PASS C14 direct push to develop rejected and tip unchanged
Proof: run repo | PASS C14 direct push to master rejected and tip unchanged

**C15** - On the PR `develop` → `master` the check `release-guard` concludes `SUCCESS` and, while open, `mergeStateStatus` is `CLEAN`; the guard script exits 0 for head `develop` from this repository (AC 15)
Proof: run repo | PASS C15 release-guard passes on the develop PR into master
Proof: run repo | PASS C15 release-guard script accepts develop from this repository

**C16** - On open PRs into `master` from `feature/x` and from `develop-hotfix` the check `release-guard` concludes `FAILURE` and `mergeStateStatus` is `BLOCKED`; the guard script exits 1 for `feature/x`, `develop-hotfix`, `Develop`, an empty head and `develop` from a fork (AC 16)
Proof: run repo | PASS C16 release-guard fails and merge blocked on the feature/x PR into master
Proof: run repo | PASS C16 release-guard fails and merge blocked on the develop-hotfix PR into master
Proof: run repo | PASS C16 release-guard script rejects feature/x
Proof: run repo | PASS C16 release-guard script rejects develop-hotfix
Proof: run repo | PASS C16 release-guard script rejects Develop
Proof: run repo | PASS C16 release-guard script rejects develop from a fork
Proof: run repo | PASS C16 release-guard script rejects empty head

**C17** - The repository has `allow_merge_commit` true, `allow_squash_merge` false, `allow_rebase_merge` false, and both rulesets' `pull_request` rule has `allowed_merge_methods` `["merge"]` (AC 17)
Proof: run repo | PASS C17 only merge commit in the repository and in both rulesets

**C18** - Both rulesets' `pull_request` rule has `required_approving_review_count` 0 (AC 18)
Proof: run repo | PASS C18 0 approving reviews required in both rulesets

**C19** - The only collaborator with admin, maintain, push or triage is `cdpfernando`, and there is no pending invitation (AC 19)
Proof: run repo | PASS C19 cdpfernando is the only collaborator with write triage or admin

**C20** - Rulesets `develop` and `master` target `refs/heads/<name>` only, are `active`, have `bypass_actors` `[]` and `current_user_can_bypass` `never`, carry `pull_request`, `non_fast_forward` and `deletion`, and `master` requires exactly the check `release-guard` from the GitHub Actions app (`integration_id` 15368) (AC 14, 16, 20)
Proof: run repo | PASS C20 both rulesets active with no bypass, no force-push, no deletion

**C21** - The labels GitHub does not flag `default` are exactly `ia` and `revisao-humano`; there is no `precisa-humano` (AC 21)
Proof: run repo | PASS C21 labels ia and revisao-humano, no precisa-humano

**C22** - The fork-PR workflow approval policy is `all_external_contributors` (AC 22)
Proof: run repo | PASS C22 fork PR workflows need approval for all external contributors

**C23** - `release-guard` runs the copy on the default branch: the workflow on `develop`, parsed as YAML, has exactly the trigger `pull_request_target`, no step with `with.ref` or `with.repository`, and no `run` that reads `pull_request.head`; an open PR into `master` from `guard-bypass`, whose `release-guard.sh` is rewritten to `exit 0` and which adds its own `pull_request` workflow with a job named `release-guard` that reports `SUCCESS` after the real one, keeps the real `release-guard` at `FAILURE` and is `BLOCKED` (AC 16, AD-007)
Proof: run repo | PASS C23 release-guard on develop runs on pull_request_target with no PR checkout
Proof: run repo | PASS C23 a PR into master that rewrites the guard to pass still fails and is blocked

**C24** - The repository has exactly one Actions policy of its own: `active`, `workflow_path` include `[".github/workflows/release-guard.yml"]` exclude `[]`, one rule `restrict_action_events` with `allowed_events` `["pull_request_target"]` (AC 15, 16, AD-008)
Proof: run repo | PASS C24 an active Actions policy allows only pull_request_target for release-guard.yml

## Coverage

| Set (size) | Member -> proof | Unproven |
| --- | --- | --- |
| `Landing` one-way doors (8) | identity C2 C4 · visibility C1 · default branch C13 · merge method C17 · labels C21 · `release-guard` C15 C16 · rulesets C14 C18 C20 · Actions policy C24 | - |
| protected branches (2) | `develop` C14 C17 C18 C20 · `master` C14 C17 C18 C20 | - |
| PR heads into `master`, AC 16 (7) | `develop` same repo C15 · `feature/x` C16 (live PR and script) · `develop-hotfix` C16 (live PR and script) · `Develop` C16 · empty C16 · `develop` from a fork C16 (script only: one account cannot open a fork PR) · `guard-bypass` rewriting the guard C23 | - |
| rejected ref updates, AC 14 and 20 (3 per branch) | direct push C14 (live) · force-push C20 (`non_fast_forward`, no bypass) · deletion C20 (`deletion`, no bypass) | - |
| merge methods (3) | merge allowed C17 · squash refused C17 · rebase refused C17 | - |
| files to track (6 groups) | 4 renamed docs C5 · 18 skills with references/scripts C6 · skill lock C6 · STATE and plan C7 · F0 design C11 · `.gitignore` C8 C12 | - |
| commit e-mail fields (2) | author C2 · committer C2 | - |
| refs GitHub serves with commits (2 kinds) | branches C2 · `refs/pull/*` head and merge C2 | - |
| skill dirs × skills (18) | C6, table-driven over all 18 | - |

- No other check claims more than its proof exercises. The live force-push and deletion are not attempted: a failure would rewrite or delete a published branch, and `develop` cannot be deleted as default branch, so the attempt would not isolate the rule.

## Swept

- validation: C16 - exact comparison of the head ref, case and empty included
- failure modes: C14 - a rejected push leaves the tip unchanged
- idempotency: n/a - every setting is a single PUT/PATCH; reapplying converges on the same state that C17-C22 read
- authorization: C14, C19, C20, C22, C23, C24
- concurrency: n/a - no concurrent writer: the owner is the only collaborator (C19)
- data lifecycle: C3 - the rewritten history keeps both trees; C8 - no line lost
- dependency failure: C15 - `mergeStateStatus` `CLEAN` shows the required check is matched; a check that never reports keeps the merge blocked (C16); GitHub's default block of `pull_request_target` in public repos is lifted for this one workflow only (C24)
- state transitions: C13 - master only advances by merges from develop
- observability: n/a - no logging requirement in this slice; the GitHub Actions run log is the record

## Handoff

- **Settled mid-build:** AC 2 rewritten as an allowlist, with the personal address in no tracked file - user: "Allowlist, no address (Recommended)". GitHub private e-mail setting - user: "I'll turn it on now". Go-ahead for GitHub actions - user: "Yes, all of it" (create, push, configure, open the test PRs; the `develop` → `master` merge stays with the owner). Private e-mail setting before the first merge into `develop` - user: "Yes, it's on". C21 read GitHub's `default` flag instead of a list of 9 defaults (GitHub now also creates `accessibility`) - user: "Read GitHub's flag (Recommended)". Verifier finding 2: `release-guard` moves to `pull_request_target`, Landing row 6 and AD-007 - user: "pull_request_target (Recommended)". GitHub blocks `pull_request_target` by default in public repos since 2026-12-02: a repository Actions policy allows it for `release-guard.yml` only (Landing row 8, AD-008) - user: "Allow it for release-guard (Recommended)". PR #5 merged by the owner with GitHub's default subject: C9 accepts `Merge pull request #N from cdpfernando/<branch>` - user: "Exempt GitHub merges (Recommended)".
- **Dispatched:** Verifier at `e03456b` (range `ea79e1b..e03456b`) - returned; same Verifier resumed at `8aa9ef1` for the appended C23 and C24 rows - returned (2 findings, closed at `324bb96`)
- **Boundary:** C1-C24 closed at `324bb96` (35 proofs pass, gate 0). Live evidence kept open on purpose: PRs #1 `feature/x`, #2 `develop-hotfix` and #6 `guard-bypass` into `master` (blocked), #4 `develop` → `master` (clean, the owner's merge). Rulesets 28720302 (`develop`), 28720304 (`master`); Actions policy 22684
- **Abandoned:** `release-guard` on `pull_request` (Verifier finding 2: the PR decided its own result); the first `pull_request_target` run ended in `startup_failure` under GitHub's default block until policy 22684
