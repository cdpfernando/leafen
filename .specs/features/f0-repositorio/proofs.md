# f0-repositorio proofs

**HEAD**: 324bb96
**Tree**: clean
**Shell**: C:/Program Files/Git\bin\bash.exe
**Result**: 35 pass, 0 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run repo / PASS C1 visibility PUBLIC` | pass |
| C2 | `run repo / PASS C2 every commit e-mail on every remote branch and pull ref is allowlisted` | pass |
| C3 | `run repo / PASS C3 oldest two commits on master keep subject and tree` | pass |
| C4 | `run repo / PASS C4 local user.email is the noreply` | pass |
| C5 | `run repo / PASS C5 renamed files tracked on master and develop and clean` | pass |
| C6 | `run repo / PASS C6 18 SKILL.md with references and scripts and the skill lock tracked` | pass |
| C7 | `run repo / PASS C7 STATE.md and plan.md tracked` | pass |
| C8 | `run repo / PASS C8 AGENTS.md CLAUDE.md .gitignore lose no line since the rename` | pass |
| C9 | `run repo / PASS C9 every commit subject on the remote is Conventional or a GitHub PR merge` | pass |
| C10 | `run repo / PASS C10 no precisa-humano in PRD and the F0 design, revisao-humano instead` | pass |
| C11 | `run repo / PASS C11 the F0 design tracked` | pass |
| C12 | `run repo / PASS C12 *.backup ignores the skill lock backup` | pass |
| C13 | `run repo / PASS C13 develop and master exist, develop from master, default develop` | pass |
| C14 | `run repo / PASS C14 direct push to develop rejected and tip unchanged` | pass |
| C14 | `run repo / PASS C14 direct push to master rejected and tip unchanged` | pass |
| C15 | `run repo / PASS C15 release-guard passes on the develop PR into master` | pass |
| C15 | `run repo / PASS C15 release-guard script accepts develop from this repository` | pass |
| C16 | `run repo / PASS C16 release-guard fails and merge blocked on the feature/x PR into master` | pass |
| C16 | `run repo / PASS C16 release-guard fails and merge blocked on the develop-hotfix PR into master` | pass |
| C16 | `run repo / PASS C16 release-guard script rejects feature/x` | pass |
| C16 | `run repo / PASS C16 release-guard script rejects develop-hotfix` | pass |
| C16 | `run repo / PASS C16 release-guard script rejects Develop` | pass |
| C16 | `run repo / PASS C16 release-guard script rejects develop from a fork` | pass |
| C16 | `run repo / PASS C16 release-guard script rejects empty head` | pass |
| C17 | `run repo / PASS C17 only merge commit in the repository and in both rulesets` | pass |
| C18 | `run repo / PASS C18 0 approving reviews required in both rulesets` | pass |
| C19 | `run repo / PASS C19 cdpfernando is the only collaborator with write triage or admin` | pass |
| C20 | `run repo / PASS C20 both rulesets active with no bypass, no force-push, no deletion` | pass |
| C21 | `run repo / PASS C21 labels ia and revisao-humano, no precisa-humano` | pass |
| C22 | `run repo / PASS C22 fork PR workflows need approval for all external contributors` | pass |
| C23 | `run repo / PASS C23 release-guard on develop runs on pull_request_target with no PR checkout` | pass |
| C23 | `run repo / PASS C23 a PR into master that rewrites the guard to pass still fails and is blocked` | pass |
| C24 | `run repo / PASS C24 an active Actions policy allows only pull_request_target for release-guard.yml` | pass |
| Build | `bash -n .github/scripts/release-guard.sh` | pass |
| Build | `python -m py_compile .specs/features/f0-repositorio/verify_repo.py` | pass |

## Output

`Run repo` - exit 0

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
