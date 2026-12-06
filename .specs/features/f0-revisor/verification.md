# F0 Fundação - Revisor verification

**Verdict**: FAIL
**Proofs**: `proofs.md` at 4184221
**Verifier**: independent sub-agent (author != verifier)

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | `revisor.test.ts` `decideReview > reviews the head when gates and commits both succeeded`, `posts nothing while the other check still runs`, `reviews once when both checks finish in the same minute` | yes |
| C2 | `revisor.test.ts` `decideReview > posts nothing when gates or commits failed on the head`, `posts nothing when a check on the head was cancelled`, `posts nothing for a commit that is no longer the head` | yes |
| C3 | `revisor.test.ts` `decideReview > posts no second review on a head the Revisor already reviewed`, `ignores a review on the head by another user` | yes |
| C4 | `revisor.test.ts` `choosePlan > reads the one cited plan from develop` and the three `returns no plan` tests | yes |
| C5 | `revisor.test.ts` `reviewPrompt > ...` (4 tests) | yes |
| C6 | `revisor.test.ts` `reviewPayload > ends the summary with the plan it was judged against`, `ends the summary saying it was judged only against AGENTS.md` | yes |
| C7 | `revisor.test.ts` `implementadorActive > ...`, `decideReview > waits while the implementador runs on the PR`, `posts nothing when the head moved during the wait`, `waits > re-reads every 30 seconds for at most 70 minutes`; `revisor-workflow.test.ts` `implementador.yml > names each run ...` | partly - the 30 s cadence and the 70 min deadline are asserted as constants; the CLI loop that uses them (`revisor.ts:220-247`) is not tested |
| C8 | `revisor.test.ts` `decideReview > applies revisao-humano with the exact comment after 70 minutes of waiting` | yes for the decision; the CLI acting on it is untested |
| C9 | `revisor-workflow.test.ts` `runs the agent with claude-opus-5-5 the oauth secret and 30 minutes`, `references no anthropic api key` | yes |
| C10 | `revisor.test.ts` `decidePublish > hands off ...` (4 tests), `handoffComment > writes the exact handoff comment with the run link`; `revisor-workflow.test.ts` `publishes in a job that always runs after the agent job` | yes |
| C11 | `verify_revisor.py github` C11 (workflow permissions, rulesets) | yes |
| C12 | `revisor.test.ts` `afterReview > dispatches a round for a COMMENT on review 1`, `... REQUEST_CHANGES on review 2`, `dispatchRequest > ...` | yes |
| C13 | `revisor.test.ts` `reviewCount > counts reviews of github-actions[bot] in every state and no one else's` | partly - "read after posting so the new one counts" lives in `revisor.ts:404` and no test exercises it |
| C14 | `revisor.test.ts` `afterReview > closes the loop on review 3 without approval` | yes |
| C15 | `revisor.test.ts` `reviewPayload > posts the verdict as the event in mode laço`, `afterReview > does nothing after an APPROVE` | yes |
| C16 | `revisor.test.ts` `decideReview > posts nothing on a PR with 3 reviews in either mode` | yes |
| C17 | `revisor.test.ts` `decideReview > posts nothing on a claude PR labelled revisao-humano with only claude commits` | yes |
| C18 | `revisor.test.ts` `reviewMode > ...` (2 tests), `reviewPayload > posts COMMENT with the verdict token in the summary in mode comentário`, `afterReview > does nothing after a review in mode comentário` | yes |
| C19 | `revisor-workflow.test.ts` `runs the decision only for successful pull_request runs of this repository`, `runs the agent and the publication only on a review decision`; `revisor.test.ts` `decideReview > posts nothing for a fork a base other than develop or another author` | yes |
| C20 | `revisor.test.ts` `decideReview > posts nothing on a closed or merged PR`, `decidePublish > posts nothing when the PR closed or the head moved during the review` | yes |
| C21 | `revisor-workflow.test.ts` `interpolates nothing into a run script`; `pnpm gates` | yes |
| C22 | `revisor-workflow.test.ts` `triggers only on workflow_run of gates and commits completed`, `runs develop's scripts copied before any checkout of the PR`; `implementador-workflow.test.ts` `gates.yml is named gates and commits.yml is named commits` | yes |
| C23 | `verify_revisor.py github` C23 (3 claims) | no - the Portuguese claim passes on an English review, because the Revisor's own footer always carries a diacritic; the dispatch claim matches a run title, not the `review_id` |
| C24 | `revisor-workflow.test.ts` `gives the agent a read-only GITHUB_TOKEN and no app identity`, `writes to the PR only from the publication job` | yes |
| C25 | `revisor-workflow.test.ts` `queues runs per PR without cancelling` | yes |
| C26 | `revisor.test.ts` `reviewPayload > pins the review to the head and anchors findings with a line`, `foldComments > folds the inline comments into the body keeping the event` | partly - the 422 retry (`revisor.ts:346-351`) is untested; only the fold is |
| C27 | `revisor.test.ts` `logLine > prints the action and its reason` | yes |
| C28 | `verify_revisor.py github` C28 | yes |

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| C23's Portuguese probe passes on a review written in English | `verify_revisor.py:22,151` checks `TL;DR` plus any diacritic in the whole body; `revisor-lib.ts:377-381` always appends `... como estão em develop.` or `Julgado só contra ... não cita ...`, and the-judge's gate requires `TL;DR` in every language. A throwaway test at HEAD showed an English summary passing both checks with and without a plan | judge only the-judge's summary (the body before the last `\n\n---\n\n`), and require Portuguese text in its TL;DR, e.g. a diacritic plus Portuguese words (`não`, `é`, `que`) outside code spans | |
| C23's dispatch probe does not tie the round to the review (AC 21: "dispatched with that PR and that review id") and assumes mode `laço` | `verify_revisor.py:154-165` matches only `display_title == "rodada de revisão no PR #<n>"` created after the review; a PR in mode `comentário` (a human commit) correctly gets no dispatch and would fail the probe | read the `review_id` of the dispatched run (from its `decisão de rodada` log line, `review <id> de github-actions[bot] no PR #<n>`) and compare it with the review's id; demand the dispatch only when every commit of the PR is by `claude[bot]` | |
| The 70-minute wait goes past the `GITHUB_TOKEN` rate limit, so AC 6's comment and label can be skipped | Each 30 s pass makes about 10 requests: the PR and its commits, the runs, the reviews, five `implementador.yml/runs?status=` queries and the issue (`revisor.ts:221-243`, `171-191`, `193-198`). That is about 1,200 per hour, and the documented `GITHUB_TOKEN` limit is 1,000 requests per hour per repository, shared with the other jobs. `request` throws on 403/429 (`revisor.ts:83-87`), so `decisao` fails with no `revisao-humano` and no comment | make one `implementador.yml/runs?per_page=100` request per pass and filter the statuses in code, fetch the issue title once before the loop, and read commits, reviews and CI runs only once the Implementador is idle. Also catch API errors after the deadline so the handoff still posts. Add a test that counts the requests per pass through an injected reader | |
| The agent is pointed at files outside its working directory without `--add-dir` | The prompt places the-judge's `SKILL.md`, `AGENTS.md`, the plan copy and `findings.json` under `$RUNNER_TEMP/revisor` (`revisor.ts:280-299`), while `claude_args` has only `--model` and `--allowedTools` (`revisor.yml:110-112`). Claude Code gives file access only to the launch directory and the `--add-dir` directories. With `allowed_bots` set, the action keeps the earlier permission defaults instead of auto mode (claude-code-action `docs/usage.md`). If Read and Write are refused there, every review ends in the `falhou` handoff | add `--add-dir ${{ runner.temp }}/revisor` to `claude_args`, and assert it in `revisor-workflow.test.ts` | |
| A review round that pushes no commit stops the loop, and nothing labels the PR | The review-round prompt allows "se discordar de um, explique por quê num comentário no PR" (`implementador-lib.ts` `roundPrompt`), and `afterRound` returns `null` on `success`. With the head unchanged, `gates` and `commits` do not run again, so the Revisor never runs: the PR keeps a `COMMENT`/`REQUEST_CHANGES` review with no `revisao-humano`, against "até a 3ª revisão sem aprovação encerrar com `revisao-humano`". No check names this case | have the owner decide. One option: after a review round that ends `success` with the PR head unchanged, comment and apply `revisao-humano` (the `depois-da-rodada` step), with a check for it | |
| An agent that succeeds right at the step limit is reported as `estourou 30 minutos` and its approved findings are thrown away | `decidePublish` checks `agentSeconds >= 1800` before the outcome (`revisor-lib.ts:333-341`). `seconds` runs from `inicio` to the start of `resultado` (`revisor.yml:95-118`, `revisor.ts:311-317`), so it includes the step changeover. A throwaway test at HEAD: `success`, 1800 s, valid findings, gate 0 → `handoff estourou 30 minutos` | report `estourou 30 minutos` only when the outcome is not `success`; post a successful run whose findings pass the gate. Add the `success` + 1800 s case to the C10 test | |
| The approved plan was rewritten after approval and kept its `**Approved**` line | Commit 4184221 changes Shape steps 3-4 and the `post_review.py` readers row: the-judge no longer posts, and a new `publicacao` job runs the gate and posts. The `**Approved**: 2026-12-06 - user: "aprovado"` line is unchanged (`git diff 9de3eeb..4184221 -- .specs/features/f0-revisor/plan.md`) | have the owner approve the changed Shape (and re-date the line), or list the change under `## Differences from the source` with `Confirmed: y` | |
