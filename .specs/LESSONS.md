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

### L-010 - Set queue: max on a concurrency group whose pending runs must all run; the default single queue cancels a pending run silently
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `github-actions` · harmful: 0
- features: f0-implementador
- evidence: verification.md finding 1 (C23) (github-actions)
- last seen: 2026-12-06T15:12:39Z

### L-011 - Dedupe work per commit with a marker the workflow writes, since a re-run or a reopened PR fires the same completed event again
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `github-actions` · harmful: 0
- features: f0-implementador
- evidence: verification.md finding 2 (C16) (github-actions)
- last seen: 2026-12-06T15:12:39Z

### L-012 - Count a PR's CI failures from the runs linked to the PR since it was created, not from its current commits, which a force-push rewrites
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `github-actions` · harmful: 0
- features: f0-implementador
- evidence: verification.md finding 3 (C15) (github-actions)
- last seen: 2026-12-06T15:12:39Z

### L-013 - Serialize every agent that pushes to the same branch under one lock, not one lock per trigger
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `github-actions` · harmful: 0
- features: f0-implementador
- evidence: verification.md finding 4 (C25) (github-actions)
- last seen: 2026-12-06T15:12:40Z

### L-014 - Assert a workflow expression as the exact string, not by substrings it contains
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `github-actions` · harmful: 0
- features: f0-implementador
- evidence: verification.md finding 5 (C23) (github-actions)
- last seen: 2026-12-06T15:12:40Z

### L-015 - Keep every rule a workflow CLI applies in the tested pure module; the CLI only reads, calls and writes
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `github-actions` · harmful: 0
- features: f0-implementador
- evidence: verification.md finding 6 (C8 C22) (github-actions)
- last seen: 2026-12-06T15:12:40Z

### L-016 - Judge only the first marker line of a document, so a quoted example cannot satisfy it
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `specs` · harmful: 0
- features: f0-implementador
- evidence: verification.md finding 7 (C1) (specs)
- last seen: 2026-12-06T15:12:40Z

### L-017 - Assert that the decision returns the marker it relies on and that the workflow step posts it
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `github-actions` · harmful: 0
- features: f0-implementador
- evidence: verification.md round 2 finding 1 (C30) (github-actions)
- last seen: 2026-12-06T15:12:40Z

### L-018 - Write a state marker only after every step that can fail before the work it marks
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `github-actions` · harmful: 0
- features: f0-implementador
- evidence: verification.md round 2 finding 3 (C30) (github-actions)
- last seen: 2026-12-06T15:12:40Z

### L-019 - A history proof that passes on an empty set must say so and lean on the setting that enforces the rule, or observe one real case
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `verify-scripts` · harmful: 0
- features: f0-railway
- evidence: verification.md finding 1 (C5) (verify-scripts)
- last seen: 2026-12-06T21:50:15Z

### L-020 - Assert the platform setting that disables per-PR environments, not only that no environment exists for PRs opened before the project
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `railway` · harmful: 0
- features: f0-railway
- evidence: verification.md finding 2 (C17) (railway)
- last seen: 2026-12-06T21:50:15Z

### L-021 - Detect a CLI call in workflows by npx, dlx, path and command-position forms and by job-level uses, not by one bare-word pattern
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `github-actions` · harmful: 0
- features: f0-railway
- evidence: verification.md finding 3 (C16) (github-actions)
- last seen: 2026-12-06T21:50:15Z

### L-022 - Match a forbidden tracked file by base name in every folder, not by its root path
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `git` · harmful: 0
- features: f0-railway
- evidence: verification.md finding 4 (C8) (git)
- last seen: 2026-12-06T21:50:15Z

### L-023 - Time a healthcheck failure from the deployment's first DEPLOYING status and read the timeout the deployment itself carries
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `railway` · harmful: 0
- features: f0-railway
- evidence: verification.md finding 5 (C10) (railway)
- last seen: 2026-12-06T21:50:15Z

### L-024 - Detect plan approval with the same dated pattern the implementador uses, never with a line prefix: the tlc-plan template line starts with the same prefix
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `hooks` · harmful: 0
- features: f0-hooks
- evidence: verification.md finding 1; scripts/hooks-lib.ts newlyApproved (hooks)
- last seen: 2026-12-07T03:26:02Z

### L-025 - Lint a commit message as git will store it: strip comment lines only when git's editor template or scissors line is present, since -m keeps them
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `hooks` · harmful: 0
- features: f0-hooks
- evidence: verification.md finding 2; scripts/hooks-lib.ts cleanCommitMessage (hooks)
- last seen: 2026-12-07T03:26:02Z

### L-026 - Match protected file and directory names case-insensitively: on Windows and macOS disks .ENV and MARCA are .env and marca
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `hooks` · harmful: 0
- features: f0-hooks
- evidence: verification.md finding 3; scripts/hooks-lib.ts isProtected (hooks)
- last seen: 2026-12-07T03:26:02Z

### L-027 - When output keeps a tail plus filtered lines, put the filtered lines outside the tail in the test, or the filter is never exercised
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `hooks` · harmful: 0
- features: f0-hooks
- evidence: verification.md finding 4; tests/hooks.test.ts blockReason (hooks)
- last seen: 2026-12-07T03:26:02Z

### L-028 - Name in a check every edge a hook decides silently: paths outside the project, missing tools, no git repository, and any proof-only environment switch
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `hooks` · harmful: 0
- features: f0-hooks
- evidence: verification.md finding 5; scripts/hooks.ts (hooks)
- last seen: 2026-12-07T03:26:02Z

## Quarantined (failed when applied - ignore)

A confirmed lesson that recurred alongside failure. Kept for the maintainer to review.

_none_
