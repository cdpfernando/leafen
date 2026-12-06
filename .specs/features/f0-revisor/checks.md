# F0 Fundação - Revisor - checks

Build: `pnpm exec biome ci`; `pnpm exec tsc --noEmit`
Run unit: `pnpm exec vitest run --reporter=verbose`
Run github: `python .specs/features/f0-revisor/verify_revisor.py github`
Plan: `.specs/features/f0-revisor/plan.md`

31 checks in 5 slices · 4 one-way doors · 2 open, of which 2 block go-live (the repository setting, the first `claude[bot]` PR)

The rules live in `scripts/revisor-lib.ts` (pure, no I/O) and are proven by `tests/revisor.test.ts`;
`scripts/revisor.ts` is the thin CLI the workflow calls, which reads GitHub and acts on the decision.
`tests/revisor-workflow.test.ts` parses `.github/workflows/*.yml` as YAML (L-005) and asserts the
doors with exact strings (L-014). The workflow has three jobs: `decisao` (reads, waits, decides),
`revisao` (the agent, with a read-only `GITHUB_TOKEN`: it writes `findings.json` and posts
nothing), `publicacao` (the only job that writes: it runs the-judge's gate, posts the review, and
dispatches or labels). `verify_revisor.py github` reads the live repository through `gh` and prints
`PASS Cn <claim>` or `FAIL Cn <claim>`; its claims pass only after the owner's go-ahead on door 2
and the first `claude[bot]` PR after this slice is merged.

## Checks

### S1 - PR de `claude[bot]` verde recebe a review de `github-actions[bot]`

**C1** - The review decision, for an open PR into `develop` from `cdpfernando/leafen` by `claude[bot]` whose commits are all by `claude[bot]`: the latest `gates` and `commits` runs (event `pull_request`) on the head both `completed`/`success` → `review` in mode `laço` for that head SHA and review number 1; `gates` `success` with `commits` `in_progress` → `skip`, and the later `commits` `success` event → `review`; both concluded in the same minute → exactly one of the two events yields `review` (AC 1)
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > reviews the head when gates and commits both succeeded
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > posts nothing while the other check still runs
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > reviews once when both checks finish in the same minute

**C2** - `gates` or `commits` on the head concluded `failure` or `cancelled` → `skip`; a success event for a commit that is no longer the PR head → `skip` (AC 2)
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > posts nothing when gates or commits failed on the head
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > posts nothing when a check on the head was cancelled
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > posts nothing for a commit that is no longer the head

**C3** - A review by `github-actions[bot]` whose `commit_id` is the head → `skip`, also when the event is a re-run of `gates` on that head; a review on the head by another user does not block (AC 3)
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > posts no second review on a head the Revisor already reviewed
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > ignores a review on the head by another user

**C4** - The plan of a review is read from `develop`: a body citing `.specs/features/f2-conta/plan.md` once or twice, present on `develop` → that path and `develop`'s content (a different version on the PR branch is never read); two distinct paths, no path, or a path missing on `develop` → no plan (AC 4)
Proof: run unit | ✓ tests/revisor.test.ts > choosePlan > reads the one cited plan from develop
Proof: run unit | ✓ tests/revisor.test.ts > choosePlan > returns no plan for a body with two plans
Proof: run unit | ✓ tests/revisor.test.ts > choosePlan > returns no plan for a body with no plan
Proof: run unit | ✓ tests/revisor.test.ts > choosePlan > returns no plan when the cited plan is missing on develop

**C5** - The review prompt names the PR number, the head SHA, the review number, the-judge's `SKILL.md`, `AGENTS.md` and the plan as copied from `develop` (or, with no plan, says to judge only against `AGENTS.md` and say so in the summary), asks for Brazilian Portuguese with diacritics and the tokens `APPROVE`, `COMMENT`, `REQUEST_CHANGES`, identifiers and tool output literal, tells the agent to stop after the gate (Step 6) with `findings.json` at the given path, and forbids posting, commenting, labelling, committing and pushing (AC 4)
Proof: run unit | ✓ tests/revisor.test.ts > reviewPrompt > names the PR head the-judge AGENTS.md and the plan from develop
Proof: run unit | ✓ tests/revisor.test.ts > reviewPrompt > asks for Portuguese with literal verdict tokens
Proof: run unit | ✓ tests/revisor.test.ts > reviewPrompt > says to judge only against AGENTS.md when there is no plan
Proof: run unit | ✓ tests/revisor.test.ts > reviewPrompt > tells the agent to write findings.json and post nothing

**C6** - The posted summary ends with what it was judged against: with a plan, `Julgado contra o AGENTS.md e <path>, como estão em develop.`; with none, `Julgado só contra o AGENTS.md: o corpo do PR não cita exatamente um .specs/features/<feature>/plan.md que exista em develop.` (AC 4)
Proof: run unit | ✓ tests/revisor.test.ts > reviewPayload > ends the summary with the plan it was judged against
Proof: run unit | ✓ tests/revisor.test.ts > reviewPayload > ends the summary saying it was judged only against AGENTS.md

**C7** - An `implementador` run `queued`, `in_progress`, `waiting`, `pending` or `requested` titled with the issue title of `feature/issue-<N>`, `rodada de revisão no PR #<pr>` or `rodada de CI em <head branch>` is active for the PR; a `completed` one, or one for another PR, is not; while one is active the decision is `wait`, the CLI re-reads every 30 000 ms, and once it ends with the head moved the decision is `skip`; `implementador.yml` declares `run-name` exactly as the expression that yields those titles (AC 5)
Proof: run unit | ✓ tests/revisor.test.ts > implementadorActive > finds a run for the issue the review round or the CI round of the PR
Proof: run unit | ✓ tests/revisor.test.ts > implementadorActive > ignores completed runs and runs of another PR
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > waits while the implementador runs on the PR
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > posts nothing when the head moved during the wait
Proof: run unit | ✓ tests/revisor.test.ts > waits > re-reads every 30 seconds for at most 70 minutes
Proof: run unit | ✓ tests/revisor-workflow.test.ts > implementador.yml > names each run after its issue review round or CI round

**C8** - When the wait has passed 70 minutes with the `implementador` still active the decision is `revisao-humano` with exactly the comment `A revisão esperou 70 minutos sem que o Implementador terminasse neste PR. Precisa de revisão humana.` and no review (AC 6)
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > applies revisao-humano with the exact comment after 70 minutes of waiting

**C9** - The agent step of `revisor.yml` uses `anthropics/claude-code-action@v1` with `claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}`, `--model claude-opus-5-5` in `claude_args`, `timeout-minutes: 30`, and `revisor.yml` contains neither `anthropic_api_key` nor `ANTHROPIC_API_KEY` (AC 7)
Proof: run unit | ✓ tests/revisor-workflow.test.ts > revisor.yml > runs the agent with claude-opus-5-5 the oauth secret and 30 minutes
Proof: run unit | ✓ tests/revisor-workflow.test.ts > revisor.yml > references no anthropic api key

**C10** - The publish decision: agent `failure` or `cancelled` → handoff `falhou`, or `estourou 30 minutos` when the agent step ran 1 800 s or more; a `success` at or past 1 800 s whose findings pass the gate is posted (tightened after Verifier finding 6); `success` with no `findings.json`, unparsable JSON, a verdict outside the three tokens, or the-judge's gate exiting non-zero → `falhou`; the handoff comment is exactly `O Revisor falhou ao revisar <sha>: <motivo>. Execução: <run url>. Precisa de revisão humana.`, with `revisao-humano` and no dispatch; the publish job runs `if: always()` after the agent job, so a failed attempt posts no review and counts nothing (AC 8)
Proof: run unit | ✓ tests/revisor.test.ts > decidePublish > hands off with falhou when the agent failed
Proof: run unit | ✓ tests/revisor.test.ts > decidePublish > hands off with estourou 30 minutos when the agent ran out of time
Proof: run unit | ✓ tests/revisor.test.ts > decidePublish > hands off with falhou when findings are missing or invalid
Proof: run unit | ✓ tests/revisor.test.ts > decidePublish > hands off with falhou when the-judge's gate refused the findings
Proof: run unit | ✓ tests/revisor.test.ts > handoffComment > writes the exact handoff comment with the run link
Proof: run unit | ✓ tests/revisor-workflow.test.ts > revisor.yml > publishes in a job that always runs after the agent job

**C11** - `GET /repos/cdpfernando/leafen/actions/permissions/workflow` returns `can_approve_pull_request_reviews: true` and `default_workflow_permissions: read`; the rulesets `develop` and `master` have `required_approving_review_count` `0` (AC 9, door 2)
Proof: run github | PASS C11 the GITHUB_TOKEN can approve and workflow permissions stay read
Proof: run github | PASS C11 the develop and master rulesets require no approving review

### S2 - Pedido de mudanças volta para o Implementador, até 3 revisões

**C12** - After the review in mode `laço`: verdict `COMMENT` on review 1 → dispatch; `REQUEST_CHANGES` on review 2 → dispatch; the dispatch is `POST /repos/<repo>/actions/workflows/implementador.yml/dispatches` with `{"ref":"develop","inputs":{"pr":"<n>","review_id":"<id>"}}`, and only status `204` is accepted (AC 10)
Proof: run unit | ✓ tests/revisor.test.ts > afterReview > dispatches a round for a COMMENT on review 1
Proof: run unit | ✓ tests/revisor.test.ts > afterReview > dispatches a round for a REQUEST_CHANGES on review 2
Proof: run unit | ✓ tests/revisor.test.ts > dispatchRequest > builds the dispatch of implementador with pr and review_id
Proof: run unit | ✓ tests/revisor.test.ts > dispatchRequest > accepts only 204

**C13** - The review number counts the reviews of `github-actions[bot]` on the PR in every state (`APPROVED`, `CHANGES_REQUESTED`, `COMMENTED`, `DISMISSED`) and none of another user, read after posting so the new one counts (AC 11)
Proof: run unit | ✓ tests/revisor.test.ts > reviewCount > counts reviews of github-actions[bot] in every state and no one else's

**C14** - Review 3 in mode `laço` with a verdict other than `APPROVE` → no dispatch, `revisao-humano` and exactly the comment `Laço encerrado: 3ª revisão sem aprovação. Precisa de revisão humana.` (AC 12)
Proof: run unit | ✓ tests/revisor.test.ts > afterReview > closes the loop on review 3 without approval

**C15** - Verdict `APPROVE` in mode `laço` → the review event is `APPROVE` and after it nothing is dispatched or labelled, on review 1, 2 or 3 (AC 13)
Proof: run unit | ✓ tests/revisor.test.ts > reviewPayload > posts the verdict as the event in mode laço
Proof: run unit | ✓ tests/revisor.test.ts > afterReview > does nothing after an APPROVE

**C16** - A PR with 3 reviews of `github-actions[bot]` → `skip` in mode `laço` and in mode `comentário` (AC 14)
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > posts nothing on a PR with 3 reviews in either mode

**C17** - A PR by `claude[bot]` with `revisao-humano` and every commit by `claude[bot]` → `skip` (AC 15)
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > posts nothing on a claude PR labelled revisao-humano with only claude commits

### S3 - PRs do dono, e de `claude[bot]` com commit humano, recebem comentário

**C18** - Mode `comentário` for a PR by `cdpfernando` (with or without `revisao-humano`) and for a PR by `claude[bot]` with a commit by another author or by no GitHub user (with or without `revisao-humano`); in it the review event is always `COMMENT`, the summary carries `Veredito da the-judge: **<token>**.` with the-judge's token, and after it nothing is dispatched or labelled (AC 16)
Proof: run unit | ✓ tests/revisor.test.ts > reviewMode > reviews an owner PR as a comment
Proof: run unit | ✓ tests/revisor.test.ts > reviewMode > reviews a claude PR with a human commit as a comment even with revisao-humano
Proof: run unit | ✓ tests/revisor.test.ts > reviewPayload > posts COMMENT with the verdict token in the summary in mode comentário
Proof: run unit | ✓ tests/revisor.test.ts > afterReview > does nothing after a review in mode comentário

### S4 - Quem não é revisado

**C19** - Every job of `revisor.yml` hangs off `decisao`, whose `if:` is exactly `github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'pull_request' && github.event.workflow_run.head_repository.full_name == github.repository`; `decisao` checks out only `develop`; `revisao` and `publicacao` run only when the decision is `review`; the decision is `skip` for a head repository other than `cdpfernando/leafen`, a base other than `develop` and an author other than `claude[bot]` or `cdpfernando` (AC 17)
Proof: run unit | ✓ tests/revisor-workflow.test.ts > revisor.yml > runs the decision only for successful pull_request runs of this repository
Proof: run unit | ✓ tests/revisor-workflow.test.ts > revisor.yml > runs the agent and the publication only on a review decision
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > posts nothing for a fork a base other than develop or another author

**C20** - A closed or merged PR → `skip` at the decision, and the publication posts nothing when the PR closed or its head moved while the agent ran (AC 18, AC 1)
Proof: run unit | ✓ tests/revisor.test.ts > decideReview > posts nothing on a closed or merged PR
Proof: run unit | ✓ tests/revisor.test.ts > decidePublish > posts nothing when the PR closed or the head moved during the review

### S5 - As regras cobertas pelos gates

**C21** - The rules of AC 1-6 and 10-18 live in `scripts/revisor-lib.ts`, their tests are under `tests/` where the `vitest` gate runs them, no `run:` script in `revisor.yml` interpolates `${{ }}`, and `pnpm gates` exits 0 (AC 19)
Proof: run unit | ✓ tests/revisor-workflow.test.ts > revisor.yml > interpolates nothing into a run script
Proof: `pnpm gates`

**C22** - `revisor.yml` is named `revisor`, its only trigger is `workflow_run` with `workflows` exactly `[gates, commits]` and `types` exactly `[completed]`; `decisao` copies `scripts/revisor-lib.ts`, `scripts/revisor.ts` and `scripts/implementador-lib.ts` from `develop` to `$RUNNER_TEMP` and runs them from there, and `revisao` copies the-judge and `AGENTS.md` before it checks out the PR; `gates.yml` and `commits.yml` keep `name: gates` and `name: commits` (AC 20, door 4)
Proof: run unit | ✓ tests/revisor-workflow.test.ts > revisor.yml > triggers only on workflow_run of gates and commits completed
Proof: run unit | ✓ tests/revisor-workflow.test.ts > revisor.yml > runs develop's scripts copied before any checkout of the PR
Proof: run unit | ✓ tests/implementador-workflow.test.ts > workflows > gates.yml is named gates and commits.yml is named commits

**C23** - The first PR by `claude[bot]` into `develop` created after this slice's merge has, on a head where `gates` and `commits` concluded `success`, a review by `github-actions[bot]` with that `commit_id` written in Portuguese (its body has a TL;DR and Portuguese diacritics), with the-judge's TL;DR (the summary before the Revisor's footer, code spans left out) carrying Portuguese diacritics and words, and, when that review is not `APPROVED` and every commit up to it is by `claude[bot]`, an `implementador` run from `workflow_dispatch` titled `rodada de revisão no PR #<n>`, created after it, whose log names `review <id> de github-actions[bot] no PR #<n>` for that review (AC 21; tightened after Verifier findings 1 and 2)
Proof: run github | PASS C23 the first claude PR after the slice has a review of github-actions[bot] on a green head
Proof: run github | PASS C23 the review is written in Portuguese
Proof: run github | PASS C23 a review without APPROVE dispatched a round of implementador

**C24** - Door 1: the agent job `revisao` has exactly `permissions: {contents: read, pull-requests: read}` and passes `github_token: ${{ github.token }}` and `allowed_bots: "claude[bot]"`; no job of `revisor.yml` has `id-token`; only `publicacao` has `pull-requests: write` and `actions: write`, and besides it only `decisao` has `issues: write`, for the 70-minute handoff of C8; the reviews, comments and labels go through `GITHUB_TOKEN` (door 1; wording fixed while building: C8's handoff runs in `decisao`)
Proof: run unit | ✓ tests/revisor-workflow.test.ts > revisor.yml > gives the agent a read-only GITHUB_TOKEN and no app identity
Proof: run unit | ✓ tests/revisor-workflow.test.ts > revisor.yml > writes to the PR only from the publication job

**C25** - Revisor runs are serialized per PR and none is dropped: workflow-level `concurrency.group` is exactly `revisor-pr-${{ github.event.workflow_run.pull_requests[0].number || github.event.workflow_run.head_branch }}`, `cancel-in-progress: false`, `queue: max` (AC 1 same-minute example, AC 3)
Proof: run unit | ✓ tests/revisor-workflow.test.ts > revisor.yml > queues runs per PR without cancelling

**C26** - The review payload has `commit_id` the reviewed head SHA, the summary as body, and one inline comment `{path, line, side: "RIGHT", body}` per finding with a `line` that is not `pre-existing`; when GitHub refuses the anchors with `422`, the retry posts the same verdict with no inline comment and each one folded into the body as `<path>:<line>` and its text (AC 1, AC 4)
Proof: run unit | ✓ tests/revisor.test.ts > reviewPayload > pins the review to the head and anchors findings with a line
Proof: run unit | ✓ tests/revisor.test.ts > foldComments > folds the inline comments into the body keeping the event

**C27** - Every decision the CLI acts on is logged as `revisor: <action> - <reason>` (observability)
Proof: run unit | ✓ tests/revisor.test.ts > logLine > prints the action and its reason

**C28** - `revisor.yml` is active on `develop` and has a run from `workflow_run` (door 4)
Proof: run github | PASS C28 revisor is active on develop and ran from workflow_run

**C29** - The decision's wait (AC 5, AC 6) reads the issue title once and, while the `implementador` runs, re-reads only its runs every 30 000 ms, asking the API for the statuses `queued`, `in_progress` and `pending` (three requests a pass, 420 in 70 minutes, under the `GITHUB_TOKEN`'s hourly limit, with no page an older active run can fall off); it reads the PR, the reviews and the CI runs before the wait and again once it ends, and acts on those (a review posted on the head meanwhile → `skip`); still active past 70 minutes → `revisao-humano` with C8's comment, decided no later than 70.5 minutes in (appended after Verifier finding 3, tightened after round-2 finding 3)
Proof: run unit | ✓ tests/revisor.test.ts > waitForDecision > re-reads every 30 seconds and reviews once the implementador ends
Proof: run unit | ✓ tests/revisor.test.ts > waitForDecision > reads only the implementador runs while it waits
Proof: run unit | ✓ tests/revisor.test.ts > waitForDecision > asks the API only for runs still queued pending or in progress
Proof: run unit | ✓ tests/revisor.test.ts > waitForDecision > reads reviews again before acting
Proof: run unit | ✓ tests/revisor.test.ts > waitForDecision > applies revisao-humano when the implementador still runs after 70 minutes

**C30** - The agent can read the-judge, `AGENTS.md` and the plan copied to `$RUNNER_TEMP/revisor` and write `findings.json` there: its `claude_args` carry `--add-dir ${{ runner.temp }}/revisor` (AC 4, AC 8; appended after Verifier finding 4)
Proof: run unit | ✓ tests/revisor-workflow.test.ts > revisor.yml > lets the agent read and write its files in the runner temp folder

**C31** - A review round of the `implementador` that ends `success` with the PR head unchanged applies `revisao-humano` and comments exactly `A rodada de revisão terminou sem commit novo. Precisa de revisão humana.`; one that pushed a commit does nothing; the decision step outputs the PR head read before the agent as `head`, the round job passes it as `HEAD_BEFORE` with the branch as `BRANCH`, and the head after the agent is read from the branch ref, which changes on the push, never from the PR; a CI round reads no head (AC 10, AC 12 - the loop never stalls without a label; appended after Verifier finding 5, settled by the owner; tightened after round-2 findings 1 and 2)
Proof: run unit | ✓ tests/implementador.test.ts > afterRound > labels the PR when a review round ends with no new commit
Proof: run unit | ✓ tests/implementador.test.ts > afterRound > does nothing when a review round pushed a commit
Proof: run unit | ✓ tests/implementador.test.ts > afterRound > reads the head after the agent from the branch ref
Proof: run unit | ✓ tests/implementador.test.ts > afterRound > reads no branch head on a CI round
Proof: run unit | ✓ tests/implementador.test.ts > afterRound > passes the PR head read before the agent as head
Proof: run unit | ✓ tests/revisor-workflow.test.ts > implementador.yml > passes the PR head before a review round to the step after it

## Coverage

| Set (size) | Member -> proof | Unproven |
| --- | --- | --- |
| `Landing` one-way doors (4) | 1 identity C24 C9 · 2 approve setting C11 · 3 review count C13 C12 C14 · 4 `workflow_run` trigger C22 C19 C28 | - |
| check states on the head, AC 1-2 (6) | both `success` C1 · one `in_progress` C1 · same minute C1 · `failure` C2 · `cancelled` C2 · head moved C2 | - |
| review mode by author, commits, label (6) | `claude[bot]` only-claude no label → `laço` C1 · only-claude `revisao-humano` → skip C17 · human commit → `comentário` C18 · human commit + `revisao-humano` → `comentário` C18 · `cdpfernando` → `comentário` C18 · other author → skip C19 | - |
| decision outcomes (5) | `skip` C2 C3 C16 C17 C19 C20 · `wait` C7 · `revisao-humano` C8 · `review` `laço` C1 · `review` `comentário` C18 | - |
| after-review table, AC 10-16 (6) | `COMMENT` review 1 C12 · `REQUEST_CHANGES` review 2 C12 · not `APPROVE` review 3 C14 · `APPROVE` C15 · mode `comentário` C18 · cap of 3 C16 | - |
| review states counted, AC 11 (4) | `APPROVED` C13 · `CHANGES_REQUESTED` C13 · `COMMENTED` C13 · `DISMISSED` C13 | - |
| plan citation, AC 4 (5) | one path C4 · same path twice C4 · two paths C4 · no path C4 · missing on `develop` C4 | - |
| agent attempt outcomes, AC 8 (7) | `success` with valid findings C10 C26 · `success` at 30 min C10 · `failure` C10 · `cancelled` C10 · 30 min C10 · missing or invalid findings C10 · gate refused C10 | - |
| review round outcomes (3) | pushed a commit C31 · no new commit C31 · failed or timed out existing - `afterRound` C22 of f0-implementador | - |
| `implementador` run titles, AC 5 (3) | issue title C7 · `rodada de revisão no PR #<n>` C7 · `rodada de CI em <branch>` C7 | - |
| jobs of `revisor.yml` (3) | `decisao` C19 C22 · `revisao` C24 C9 · `publicacao` C10 C24 | - |
| `POST .../implementador.yml/dispatches` statuses (2) | `204` accepted C12 · any other refused C12 | - |

- AC 9 and AC 21 are live claims: C11 passes once the owner's go-ahead turns on
  `can_approve_pull_request_reviews`, and C23 once the first `claude[bot]` PR after the merge has
  run; until then `verify_revisor.py github` prints `FAIL` for them and the gate is red.
- The language of a review is proven by the prompt (C5) and on the first live review (C23): what a
  model writes is not a unit test.

## Swept

- validation: C4 - the plan pointer; C10 - findings JSON, verdict token and the-judge's gate; C21 - no event text interpolated into a shell
- failure modes: C10 - agent failure, timeout, missing findings, refused gate; C8 C29 - the wait runs out; C12 - a dispatch other than `204` fails the job; C31 - a review round with no commit
- idempotency: C3 - one review per head; C1 C25 - two events of the same commit post one review
- authorization: C19 - forks, other bases and other authors; C24 - the agent's token is read-only, only `publicacao` writes
- concurrency: C25 - one Revisor run per PR at a time, none dropped; C7 - waits for the Implementador on the PR; C20 - the head moved during the review
- data lifecycle: n/a - no application data; the loop's state is what GitHub records (D4)
- dependency failure: C10 - the Claude API or the agent failing ends in the handoff comment; C12 - a refused dispatch; C29 - the GitHub API rate limit during the wait
- state transitions: C1 C12 C14 C15 C16 C18 - the PR state diagram's edges; C8 C10 - `PrecisaHumano`
- observability: C27 - every decision logged; C10 - the run link in the handoff comment

## Handoff

- **Settled mid-build:** go-ahead to push `feature/f0-revisor` and open its PR into `develop` after the Verifier's findings are closed; the merge stays with the owner - user: "Push e PR (Recommended)". A review round that ends with success and no new commit on the PR comments `A rodada de revisão terminou sem commit novo. Precisa de revisão humana.` and applies `revisao-humano` (Verifier finding 5) - user: "revisao-humano (Recommended)". The Shape revised after approval (the-judge writes, `publicacao` posts; the `run-name`; the empty review round) - user: "Confirmo (Recommended)"
- **Dispatched:** Verifier at `4184221` (range `9de3eeb..4184221`, `proofs.md` 67 pass 5 fail - the live C23 and C28 only) - returned (FAIL, 7 findings); findings 1-6 closed at `42358dd` with C29-C31 appended and C10, C23 tightened, finding 7 declined (rule 4). Same Verifier resumed at `4fef361` for the rows of C29-C31 only - returned (3 new findings), closed at `f433859` with C29 and C31 tightened; finding 7 closed by the owner's confirmation at `f433859`
- **Boundary:** C1-C10, C12-C22, C24-C27, C29-C31 closed (`b959727`, fixes at `42358dd`; unit proofs green at `4d6c07d`); pushed and PR #19 opened into `develop`; C11 passes live (the owner already turned on `can_approve_pull_request_reviews`); C23 and C28 wait for the merge into `develop` and the first `claude[bot]` PR after it
- **Abandoned:** posting with the-judge's `post_review.py` from the agent: it calls `gh api user`, a user-token route, and an agent holding a writing token could post more than one review; the agent's token is read-only and `publicacao` posts. C24 wording fixed while building: `decisao` keeps `issues: write` for C8's 70-minute handoff
