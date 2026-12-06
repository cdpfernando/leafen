# F0 Fundação - Implementador - checks

Build: `pnpm exec biome ci`; `pnpm exec tsc --noEmit`
Run unit: `pnpm exec vitest run --reporter=verbose`
Run github: `python .specs/features/f0-implementador/verify_implementador.py github`
Plan: `.specs/features/f0-implementador/plan.md`

35 checks in 4 slices · 6 one-way doors · 2 open, of which 2 block go-live (app + secret, the proof plan)

The rules live in `scripts/implementador-lib.ts` (pure, no I/O) and are proven by
`tests/implementador.test.ts`; `scripts/implementador.ts` is the thin CLI the workflow calls, which
reads GitHub and acts on the decision. `tests/implementador-workflow.test.ts` parses
`.github/workflows/*.yml` as YAML (L-005) and asserts the doors. `verify_implementador.py github`
reads the live repository through `gh` once this slice is merged into `develop` (the `issues`,
`workflow_run` and `workflow_dispatch` triggers only fire from the default branch) and the proof
issue has run, and prints `PASS Cn <claim>` or `FAIL Cn <claim>`.

## Checks

### S1 - Issue com `ia` vira PR de `claude[bot]`

**C1** - The approval rule matches a line of the plan against `^\*\*Approved\*\*: \d{4}-\d{2}-\d{2} - user: ".+"$`: `**Approved**: 2026-12-04 - user: "plan aprovado"` → accepted; `**Approved**: pending` → refused; the template line `**Approved**: <written when the user approves - YYYY-MM-DD - user: "their words">` → refused; an approved line among others in a CRLF file → accepted (AC 2)
Proof: run unit | ✓ tests/implementador.test.ts > isApproved > accepts a dated approval line with the user's words
Proof: run unit | ✓ tests/implementador.test.ts > isApproved > refuses Approved pending
Proof: run unit | ✓ tests/implementador.test.ts > isApproved > refuses the template approval line
Proof: run unit | ✓ tests/implementador.test.ts > isApproved > finds the approval line among other lines with CRLF endings

**C2** - The entry decision reads the plan only from `develop`: an approved plan on `develop` → `run`; the same plan approved only on a `feature/*` branch and absent from `develop` → `refuse` (AC 1, AC 2, door 3)
Proof: run unit | ✓ tests/implementador.test.ts > decideEntry > runs on an approved plan read from develop
Proof: run unit | ✓ tests/implementador.test.ts > decideEntry > refuses a plan approved only on a feature branch

**C3** - The issue body must cite exactly one distinct path matching `\.specs/features/[a-z0-9][a-z0-9-]*/plan\.md`: `.specs/features/f2-conta/plan.md` cited twice → one path; `f2-conta` and `f3-upload` → two; no path → none; a folder with an uppercase letter or a leading `-` → none. No path, two paths, a path missing on `develop` or a plan with no approval line → `refuse` with exactly the comment `Esta issue precisa citar exatamente um .specs/features/<feature>/plan.md que exista em develop com a linha **Approved**.` (AC 3)
Proof: run unit | ✓ tests/implementador.test.ts > planPaths > returns one path when the body cites it twice
Proof: run unit | ✓ tests/implementador.test.ts > planPaths > returns two paths for f2-conta and f3-upload
Proof: run unit | ✓ tests/implementador.test.ts > planPaths > returns none for a body with no plan path
Proof: run unit | ✓ tests/implementador.test.ts > planPaths > ignores paths whose folder breaks the pattern
Proof: run unit | ✓ tests/implementador.test.ts > decideEntry > refuses with the exact comment when the body cites no path
Proof: run unit | ✓ tests/implementador.test.ts > decideEntry > refuses with the exact comment when the body cites two paths
Proof: run unit | ✓ tests/implementador.test.ts > decideEntry > refuses with the exact comment when the plan is missing on develop
Proof: run unit | ✓ tests/implementador.test.ts > decideEntry > refuses with the exact comment when the plan has no approval line

**C4** - `implementador.yml` triggers on `issues` with types exactly `[labeled]`, and the job that handles it has an `if:` requiring `github.event.label.name == 'ia'` and `github.event.sender.login == 'cdpfernando'`, so no step of it runs for another label or another sender; the round job's `if:` excludes the `issues` event (AC 4, door 5)
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > triggers on issues labeled workflow_run of gates and commits and workflow_dispatch only
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > starts the issue job only for ia applied by cdpfernando

**C5** - With an open PR whose head is `feature/issue-<N>`, the entry decision is `pr-open` with a comment carrying that PR's URL, and the agent step runs only on `run` (AC 5)
Proof: run unit | ✓ tests/implementador.test.ts > decideEntry > comments the open PR link and runs no agent
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > runs the issue agent only when the entry decision is run

**C6** - When `feature/issue-<N>` exists with no open PR the decision is `run` with `deleteBranch` true; when it does not exist, `deleteBranch` is false; the issue job checks out `develop` and creates `feature/issue-<N>` from it after the delete step and before the agent (AC 10, AC 1, door 4)
Proof: run unit | ✓ tests/implementador.test.ts > decideEntry > deletes a branch with no open PR before running
Proof: run unit | ✓ tests/implementador.test.ts > decideEntry > keeps nothing to delete when the branch does not exist
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > checks out develop for the issue and the PR branch for a round without persisted credentials
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > creates feature/issue-N from develop after deleting the old branch and before the agent

**C7** - The issue prompt names the plan path, the branch `feature/issue-<N>`, the skill tlc-implement, the command `gh pr create --base develop --head feature/issue-<N>` with a body containing the plan path and `Closes #<N>`, Conventional Commits, and the AD-015 rule (ask by comment on the PR or else the issue, apply `revisao-humano`, end with no further commit; `ia` is the go-ahead to push and open the PR); it carries the issue title and body and takes no issue comment (AC 1, AC 6, AC 12, assumption on issue text)
Proof: run unit | ✓ tests/implementador.test.ts > issuePrompt > names the plan the branch tlc-implement and the PR command with Closes
Proof: run unit | ✓ tests/implementador.test.ts > issuePrompt > tells the agent to ask by comment and apply revisao-humano
Proof: run unit | ✓ tests/implementador.test.ts > issuePrompt > carries the title and body and no issue comment

**C8** - After the issue agent: success with an open PR from `feature/issue-<N>` → one comment on the issue with the PR URL; failure, timeout, or success with no open PR → label `revisao-humano` on the issue and a comment with the run URL `https://github.com/<repo>/actions/runs/<id>`; the step that applies it runs `if: always()` after the agent, the agent step has `timeout-minutes: 60`, and no workflow step runs `gh pr create` or calls the pulls create API (AC 9, AC 11)
Proof: run unit | ✓ tests/implementador.test.ts > afterIssueRun > comments the PR link when the agent opened the PR
Proof: run unit | ✓ tests/implementador.test.ts > afterIssueRun > labels and links the run when the agent failed
Proof: run unit | ✓ tests/implementador.test.ts > afterIssueRun > labels and links the run when the agent timed out
Proof: run unit | ✓ tests/implementador.test.ts > afterIssueRun > labels and links the run when no PR is open
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > handles the agent result in a step that always runs
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > limits the issue agent to 60 minutes and the round agent to 30
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > opens no PR from a workflow step

**C9** - Issue runs are serialized per issue and parallel across issues: the issue job's `concurrency.group` is `implementador-issue-${{ github.event.issue.number }}` with `cancel-in-progress: false` (AC 13)
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > queues issue runs per issue without cancelling

**C10** - Both agent steps pass `--model claude-opus-5-5` in `claude_args` and `claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}`; no file under `.github/workflows/` contains `anthropic_api_key` in any case (AC 14, door 2)
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > runs the agent with claude-opus-5-5 the oauth secret and the claude[bot] identity
Proof: run unit | ✓ tests/implementador-workflow.test.ts > workflows > no workflow references anthropic_api_key

**C11** - Both agent steps use `anthropics/claude-code-action@v1` with `bot_id: "209825114"`, `bot_name: "claude[bot]"` and no `github_token` input; their jobs have `id-token: write`; every checkout in `implementador.yml` sets `persist-credentials: false`, so git pushes with the app's token and not the `GITHUB_TOKEN` header (AC 7, AC 8, door 1)
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > runs the agent with claude-opus-5-5 the oauth secret and the claude[bot] identity
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > checks out develop for the issue and the PR branch for a round without persisted credentials

**C12** - On the proof issue (body cites `.specs/features/f0-saude/plan.md`, label `ia` applied by cdpfernando): an `implementador` run from `issues` concluded `success`; exactly one PR has head `feature/issue-<N>`, base `develop`, `user.login` `claude[bot]`, a body citing the plan path and `Closes #<N>`; its first commit's parent is the `develop` head the run started on; the issue has a comment with the PR URL; `gates` and `commits` ran on the PR head from `pull_request` on attempt 1 and concluded `success`; the PR is merged into `develop` and the issue is closed (AC 1, AC 6, AC 8, AC 9, AC 15)
Proof: run github | PASS C12 the proof issue run concluded success
Proof: run github | PASS C12 one PR from feature/issue-N into develop by claude[bot] citing the plan and Closes
Proof: run github | PASS C12 the PR branch starts at the develop head of the run
Proof: run github | PASS C12 the issue has a comment with the PR link
Proof: run github | PASS C12 gates and commits passed on the PR head without a re-run
Proof: run github | PASS C12 the PR was merged into develop and closed the issue

**C13** - Every commit of the proof PR has author and committer name `claude[bot]` and e-mail `209825114+claude[bot]@users.noreply.github.com`, and the API reports `author.login` `claude[bot]` (AC 7)
Proof: run github | PASS C13 every commit of the proof PR is by claude[bot] with the 209825114 e-mail

**C14** - The entry decision removes `revisao-humano` from the issue when it runs and the issue has it; it removes nothing otherwise (assumption: `ia` applied again is the owner's decision to retry)
Proof: run unit | ✓ tests/implementador.test.ts > decideEntry > removes revisao-humano from the issue when it runs

### S2 - CI vermelho volta para o agente até 3 vezes

**C15** - The failure count is the number of distinct PR commits with a `gates` or `commits` run from `pull_request` concluded `failure`: A with both failing → 1; A, B, C red → 3 and D → 4; A's `gates` `cancelled` → 0; a `push` run failing on A → 0 (AC 17, AD-016)
Proof: run unit | ✓ tests/implementador.test.ts > failureCount > counts a commit with gates and commits failing as one
Proof: run unit | ✓ tests/implementador.test.ts > failureCount > counts A B and C red as three and D as four
Proof: run unit | ✓ tests/implementador.test.ts > failureCount > does not count a cancelled run
Proof: run unit | ✓ tests/implementador.test.ts > failureCount > counts only runs triggered by pull_request

**C16** - The CI round decision runs one round per commit only once both checks completed and the commit is still the head: A with both failing → exactly one of the two failure events yields `round`; `gates` failed while `commits` still runs → `wait`; `commits` failed and `gates` passed later → `round`; A, B, C each red → a round each; a failure event for A after the head moved to B → `skip` (AC 16, AC 17)
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > runs one round for A when both checks failed
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > waits while the other check on the head still runs
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > runs a round when commits failed and gates passed later
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > runs one round for each of A B and C
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > runs no round for A once the head moved to B

**C17** - On the 4th failure the decision is `revisao-humano` with exactly the comment `Laço encerrado: 4ª falha de CI. Precisa de revisão humana.` and no agent (AC 18)
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > applies revisao-humano with the exact comment on the fourth failure

**C18** - A PR with any commit whose `author.login` is not `claude[bot]` gets no round: an owner commit → `skip`; an owner commit followed by a failing `claude[bot]` commit → `skip`; a commit GitHub attributes to `github-actions[bot]` (e-mail `41898282+claude[bot]@...`) → `skip`; a commit with no GitHub user → `skip` (AC 19, AC 7 example)
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > runs no round after a commit by another author
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > runs no round when the owner committed before a failing claude commit
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > runs no round for a commit GitHub attributes to github-actions[bot]

**C19** - A PR with the label `revisao-humano`, or a closed PR, gets no round (AC 20)
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > runs no round on a PR labelled revisao-humano
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > runs no round on a closed PR

**C20** - A failing PR whose author is not `claude[bot]` gets `skip` with no comment and no label (AC 21)
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > runs no round and posts nothing on a PR not by claude[bot]

**C21** - `implementador.yml` triggers on `workflow_run` with `workflows` exactly `[gates, commits]` and `types` exactly `[completed]`; the CI round job runs only when `github.event.workflow_run.conclusion == 'failure'` and `github.event.workflow_run.event == 'pull_request'`; it decides with the script copied from `develop` before checking out the PR branch; the round prompt points the agent at the failed runs' logs on the PR branch; the round agent step has `timeout-minutes: 30` (AC 16, AC 27, door 6)
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > triggers on issues labeled workflow_run of gates and commits and workflow_dispatch only
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > runs workflow_run rounds only on failure of pull_request runs
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > decides with develop's script before checking out the PR branch
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > limits the issue agent to 60 minutes and the round agent to 30
Proof: run unit | ✓ tests/implementador.test.ts > roundPrompt > points the agent at the failed logs on the PR branch

**C22** - After a round's agent (CI or review): failure or timeout → label `revisao-humano` on the PR and a comment with the run URL; success → nothing (AC 22)
Proof: run unit | ✓ tests/implementador.test.ts > afterRound > labels the PR and links the run when the agent failed or timed out
Proof: run unit | ✓ tests/implementador.test.ts > afterRound > does nothing when the agent succeeded

**C23** - Rounds are serialized per PR and none is dropped: the round job's `concurrency.group` is exactly `implementador-pr-${{ inputs.pr || github.event.workflow_run.pull_requests[0].number || github.event.workflow_run.head_branch }}`, with `cancel-in-progress: false` and `queue: max`, and the decision runs inside that job (AC 25; group and queue tightened after Verifier findings 1, 5 and 6c)
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > queues rounds per PR without cancelling

**C24** - `gates.yml` declares `name: gates` and `commits.yml` declares `name: commits`; on `develop`, `implementador` ran from `workflow_run` for the proof PR's head commit (AC 27, door 6)
Proof: run unit | ✓ tests/implementador-workflow.test.ts > workflows > gates.yml is named gates and commits.yml is named commits
Proof: run github | PASS C24 implementador ran from workflow_run on the proof PR head

### S3 - Rodada despachada pelo Revisor

**C25** - The review round decision: PR by `claude[bot]`, open, all commits by `claude[bot]`, no `revisao-humano`, review belonging to that PR and submitted by `github-actions[bot]` → `round`; the round prompt carries the review body and every inline comment's path, line and body; the guards of C18, C19 and C20 apply (AC 23)
Proof: run unit | ✓ tests/implementador.test.ts > decideReviewRound > runs a round for a review of the PR by github-actions[bot]
Proof: run unit | ✓ tests/implementador.test.ts > decideReviewRound > applies the guards of criteria 19 20 and 21
Proof: run unit | ✓ tests/implementador.test.ts > roundPrompt > carries the review body and every inline comment

**C26** - A refused dispatch runs no agent and logs the refused input: a review not on that PR → `review_id <id> não pertence ao PR #<pr>`; a review by another user → names `review_id` and the user; a non-numeric `pr` or `review_id` → names that input; on `develop`, a dispatch with a `review_id` that is not on the proof PR concluded `success` and its log names `review_id` (AC 24, Surface)
Proof: run unit | ✓ tests/implementador.test.ts > decideReviewRound > refuses a review that does not belong to the PR naming review_id
Proof: run unit | ✓ tests/implementador.test.ts > decideReviewRound > refuses a review by another user naming review_id
Proof: run unit | ✓ tests/implementador.test.ts > decideReviewRound > refuses a non-numeric input naming it
Proof: run github | PASS C26 a dispatch with a foreign review_id concluded success and named review_id

**C27** - `.github/workflows/implementador.yml` has `name: implementador` and a `workflow_dispatch` with exactly the inputs `pr` and `review_id`, both `required: true` and `type: string`; on `develop` the workflow is active (AC 23, door 5, Surface)
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > declares workflow_dispatch inputs pr and review_id as required strings
Proof: run github | PASS C27 implementador is active on develop with workflow_dispatch

### S4 - As regras cobertas pelos gates

**C28** - The rules of criteria 2, 3, 5, 10, 17, 18, 19, 20, 21 and 24 live in `scripts/implementador-lib.ts`, the tests above are under `tests/` where the `vitest` gate runs them, no `run:` script in `implementador.yml` interpolates `github.event.*` text or `inputs.*` (they reach the script through `env` or the event file), and `pnpm gates` exits 0 (AC 26)
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > interpolates no event text or input into a run script
Proof: `pnpm gates`

**C29** - Only the round agent step sets `allowed_bots: "claude[bot]"`: on `workflow_run` the action checks the actor of the upstream CI run, which on the agent's PR is `claude[bot]`, and refuses bots by default; the issue agent step has no `allowed_bots` (AC 16, door 1; appended while building - found in the action's `docs/security.md`, read via Context7 on 06/12/2026)
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > lets only the round agent act on runs started by claude[bot]

**C30** - A round runs once per commit even when its checks run again: in a step of its own right before the agent, after the decision has written its outputs, the round job comments on the PR the marker `Rodada de CI em <sha>.` (a failed post skips the agent and the after step labels the PR); a failure event for a head whose marker exists in a `github-actions[bot]` comment (a re-run of the failed check, or the PR closed and reopened) → `skip`; the same marker text in a comment by anyone else is ignored (AC 17, AD-016; appended after Verifier finding 2)
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > runs no second round for a commit whose round already ran
Proof: run unit | ✓ tests/implementador.test.ts > roundsDone > reads round markers only from github-actions[bot] comments
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > carries the marker of the commit on a round
Proof: run unit | ✓ tests/implementador-workflow.test.ts > implementador.yml > marks the round on the PR right before the round agent

**C31** - The failure count also counts red heads a force-push removed from the PR (runs whose `pull_requests` include the PR): A, B, C red, the PR rewritten to D alone and D red → count 4, `revisao-humano`; the round prompt forbids force-push and rebase; runs created before the PR (an earlier PR of a reused `feature/issue-<N>` branch) count nothing (AC 17, AC 18, AC 10; appended after Verifier finding 3, narrowed after the round-2 finding 2)
Proof: run unit | ✓ tests/implementador.test.ts > failureCount > counts red heads a force-push removed from the PR
Proof: run unit | ✓ tests/implementador.test.ts > roundPrompt > tells the round agent not to rewrite the branch
Proof: run unit | ✓ tests/implementador.test.ts > failureCount > ignores red runs of an earlier PR on the same branch

**C32** - While an `implementador` run from `issues` for the PR's issue is still in progress, a CI failure on the PR → `wait`, so the issue agent and a round agent never work on `feature/issue-<N>` at once (AC 25; appended after Verifier finding 4)
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > waits while the issue agent still runs on the PR branch

**C33** - When the round decision has waited its limit and a check or the issue run is still not done, the decision is `revisao-humano` with a comment saying so, never a silent skip (AC 16; appended after Verifier finding 6a)
Proof: run unit | ✓ tests/implementador.test.ts > decideCiRound > applies revisao-humano when the wait runs out

**C34** - The run URL in every `revisao-humano` comment is `<server>/<owner>/<repo>/actions/runs/<id>`: `https://github.com`, `cdpfernando/leafen`, `42` → `https://github.com/cdpfernando/leafen/actions/runs/42` (AC 11, AC 22; appended after Verifier finding 6b)
Proof: run unit | ✓ tests/implementador.test.ts > runUrl > builds the link of the workflow run

**C35** - Only the first line of the plan that starts with `**Approved**:` decides: `**Approved**: pending` followed later by an approved line inside a fenced example → refused (AC 2; appended after Verifier finding 7)
Proof: run unit | ✓ tests/implementador.test.ts > isApproved > judges only the first Approved line

## Coverage

| Set (size) | Member -> proof | Unproven |
| --- | --- | --- |
| `Landing` one-way doors (6) | 1 identity C11 C13 · 2 AI account C10 · 3 issue → plan C1 C2 C3 · 4 agent branch C6 · 5 dispatch contract C27 · 6 `workflow_run` trigger C21 C24 | - |
| `workflow_dispatch implementador` statuses and outcomes (3) | `204` and active C27 · `success` on a round or a refusal C26 · `failure` when the agent fails C22 | - |
| approval line, AC 2 (4 examples) | accepted line C1 · `pending` C1 · template line C1 · only on a `feature/*` branch C2 | - |
| issue body citation, AC 3 (6) | same path twice C3 · two paths C3 · no path C3 · folder off-pattern C3 · missing on `develop` C3 · no approval line C3 | - |
| entry outcomes (4) | `refuse` C3 · `pr-open` C5 · `run` with branch delete C6 · `run` fresh C6 | - |
| after the issue agent (4) | success with PR C8 · failure C8 · timeout C8 · success with no PR C8 | - |
| failure count, AC 17 (5) | A both red C15 C16 · A B C red, D C15 C16 C17 · `cancelled` C15 · head moved C16 · `push` run C15 | - |
| CI round decision outcomes (4) | `round` C16 · `wait` C16 · `skip` C16 C18 C19 C20 · `revisao-humano` C17 | - |
| round guards (5) | other author C18 · `github-actions[bot]` attribution C18 · `revisao-humano` C19 · closed PR C19 · PR not by `claude[bot]` C20 | - |
| dispatch refusals, AC 24 (3) | foreign review C26 · other submitter C26 · non-numeric input C26 | - |
| events the workflow takes (3) | `issues` `labeled` C4 · `workflow_run` `gates`/`commits` `completed` C21 C24 · `workflow_dispatch` C27 C26 | - |
| agent steps, issue and round (2) | model, secret, identity C10 C11 · timeout 60 C8 · timeout 30 C21 | - |
| concurrency groups (2) | per issue C9 · per PR C23 | - |

- AC 16 and AC 23 are proven at the decision and the workflow wiring, plus the live trigger (C24,
  C26): a live CI round needs a `claude[bot]` PR that goes red, and a live review round needs a
  review submitted by `github-actions[bot]`, which only the Revisor slice produces.
- `403`/`404` for a dispatcher without write access is GitHub's own answer: the workflow adds no
  check of its own, so nothing here can break it.
- AC 12 is proven by the prompt the agent receives (C7): what a model does with it is not a test.

## Swept

- validation: C1 C3 - the plan pointer; C26 - dispatch inputs; C28 - no event text interpolated into a shell
- failure modes: C8 - agent failure, timeout or no PR on the issue; C22 - on a round
- idempotency: C5 - a second `ia` with a PR open runs no agent; C6 - a stale branch is deleted, never reused; C16 - one round per commit
- authorization: C4 - only `ia` from cdpfernando; C26 - review only from `github-actions[bot]`; `workflow_dispatch` needs repository write (GitHub's own); C20 - rounds only on `claude[bot]` PRs
- concurrency: C9 - one run per issue at a time, issues in parallel; C23 - one round per PR at a time, with the decision taken inside the PR's lock
- data lifecycle: C14 - `revisao-humano` cleared on a retry; C6 - the old branch deleted
- dependency failure: C8 C22 - a failed or timed-out agent (Claude API, app token) ends in `revisao-humano` with the run link
- state transitions: C15-C20 - the PR state diagram's CI edges and the `Humano`/`PrecisaHumano` stops
- observability: C26 - the refused input in the run log; C8 C22 - the run URL in the comment; every decision prints `implementador: <action> - <reason>`

## Handoff

- **Settled mid-build:** go-ahead for GitHub: push `feature/f0-implementador`, open its PR into `develop`, after the owner's merge create the proof issue citing `.specs/features/f0-saude/plan.md`, apply `ia` with the owner's `gh`, and dispatch a round with a foreign `review_id`; merges stay with the owner - user: "Tudo (Recommended)". Claude GitHub app is installed on the repository - user: "Sim, instalado"
- **Dispatched:** Verifier at `01c1218` (range `b67a24b..01c1218`, `proofs.md` 85 pass 0 fail) - returned (FAIL, 7 findings); all 7 closed at `d7d1f97` with C30-C35 appended and C23 tightened; same Verifier resumed at `584be49` for C30-C35 - returned (7 fixes confirmed, 3 new findings); the 3 closed at `ccad141`. No third Verifier round
- **Boundary:** C1-C11, C14-C23, C25, C28, C29 built and green locally at `e73ef19` (`pnpm gates` 4 ok); PR #14 `feature/f0-implementador` → `develop` open with `gates` and `commits` green, merged into `develop` at `78273d2` - user: "Merge feito". Proof issue #15 (body cites only `.specs/features/f0-saude/plan.md`; a first draft also cited the Implementador plan and was edited before `ia`), `ia` applied with the owner's `gh`: implementador run 47660621106 decided `run`; the agent step failed in 2 s with `is_error: true`, 1 turn, empty `modelUsage` (before any model call), and the after step labelled #15 `revisao-humano` with the run link (C8's failure path, live). Attempt 2 (debug rerun) failed the same way; the action hides the message without `show_full_output`. Diagnostic on a throwaway branch `diag/agente-auth` (runs 47661541127, 47661603902; branch deleted) - user: "Rodada diagnostico": `401 OAuth access token is invalid` with `claude-opus-5-5` and with the default model, so the secret `CLAUDE_CODE_OAUTH_TOKEN` is invalid, not the model or the workflow. The owner re-set it at 14:41:56Z - user: "regravou"; `ia` reapplied on #15 (run 47662434547): the agent opened PR #16 `feature/issue-15` → `develop` as `claude[bot]` (3 commits, `gates` and `commits` green) and the issue got the PR link. Dispatch `pr=16 review_id=1` (run 47663092101) refused with `review_id 1 não pertence ao PR #16`. `verify_implementador.py github`: 9 PASS, 1 FAIL - only C12's merge line, waiting for the owner to merge #16. The owner merged #16 (`ce4f880`) - user: "feito o merge"; #15 closed `COMPLETED` by PR #16. C12's merge proof read `commit_id` on the REST close event, which GitHub leaves null for a PR merge: the proof now reads the `ClosedEvent.closer` through GraphQL - same claim. 10 PASS
- **Abandoned:** diagnosing through the app (OIDC) on a branch: the action refuses the app token when the workflow differs from `develop` ("must exist and have identical content to the version on the repository's default branch"), so the diagnostic used `github_token` instead
