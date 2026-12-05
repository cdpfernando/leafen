# LESSONS - auto-maintained by scripts/lessons.py

> Machine-owned. Do NOT hand-edit. Changes are overwritten on the next `lessons.py` write.
> Canonical state lives in `.specs/lessons.json`. Edit lessons only via the script.
> promote_threshold=2 distinct features · window_days=45 · quarantine_threshold=2

## Confirmed (load these at Plan/Checks)

Corroborated across multiple features. Safe to apply as guidance.

_none_

## Candidates (under observation - do NOT load as guidance yet)

Seen once or not yet corroborated. Tracked, not trusted.

### L-001 - Check commit e-mails on every ref GitHub serves, refs/pull/* merge refs included, not only on branches
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `github` · harmful: 0
- features: f0-repositorio
- evidence: verification.md finding 1 (C2) (github)
- last seen: 2026-12-04T09:45:14Z

### L-002 - A required check that runs on pull_request is decided by the PR's own workflow file; a guard over PR origin must run from the protected default branch
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `github-actions` · harmful: 0
- features: f0-repositorio
- evidence: verification.md finding 2 (C16) (github-actions)
- last seen: 2026-12-04T09:45:14Z

### L-003 - Assert the integration_id that binds a required status check to its app, not only the check name
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `github` · harmful: 0
- features: f0-repositorio
- evidence: verification.md finding 3 (C20) (github)
- last seen: 2026-12-04T09:45:14Z

### L-004 - Count removed lines with git diff --numstat instead of filtering diff text by a leading minus
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `git` · harmful: 0
- features: f0-repositorio
- evidence: verification.md finding 4 (C8) (git)
- last seen: 2026-12-04T09:45:14Z

### L-005 - Parse a workflow as YAML to assert its triggers and checkout inputs; line regexes miss flow and commented forms
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `github-actions` · harmful: 0
- features: f0-repositorio
- evidence: verification.md finding 5 (C23) (github-actions)
- last seen: 2026-12-04T09:45:15Z

### L-006 - Prove a same-name decoy check cannot unblock a merge with the decoy finishing after the real check
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `github-actions` · harmful: 0
- features: f0-repositorio
- evidence: verification.md finding 6 (C23) (github-actions)
- last seen: 2026-12-04T09:45:15Z

### L-007 - Set commitlint defaultIgnores false and test one-parent Merge, Revert and fixup! headers, or they pass the commits check unlinted
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `commits` · harmful: 0
- features: f0-gates
- evidence: commitlint.config.js; C23 (commits)
- last seen: 2026-12-05T03:25:47Z

### L-008 - When a criterion names a shell, run the proof through that shell and assert it, not just the OS
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `verify-scripts` · harmful: 0
- features: f0-gates
- evidence: .specs/features/f0-gates/verify_gates.py:100; C10 (verify-scripts)
- last seen: 2026-12-05T03:25:47Z

### L-009 - Proofs that read a GitHub run on HEAD's tree pass only once HEAD is pushed to a PR, so ask the push go-ahead before check_proofs
- signal: `gate_fail` · recurrence: 1 feature(s) · scope: `github` · harmful: 0
- features: f0-gates
- evidence: verification.md finding 3; C10, C21 (github)
- last seen: 2026-12-05T03:25:47Z

## Quarantined (failed when applied - ignore)

A confirmed lesson that recurred alongside failure. Kept for the maintainer to review.

_none_
