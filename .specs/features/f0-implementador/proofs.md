# f0-implementador proofs

**HEAD**: c1d82ac
**Tree**: clean
**Shell**: C:/Program Files/Git\bin\bash.exe
**Result**: 96 pass, 0 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run unit / ✓ tests/implementador.test.ts > isApproved > accepts a dated approval line with the user's words` | pass |
| C1 | `run unit / ✓ tests/implementador.test.ts > isApproved > refuses Approved pending` | pass |
| C1 | `run unit / ✓ tests/implementador.test.ts > isApproved > refuses the template approval line` | pass |
| C1 | `run unit / ✓ tests/implementador.test.ts > isApproved > finds the approval line among other lines with CRLF en` | pass |
| C2 | `run unit / ✓ tests/implementador.test.ts > decideEntry > runs on an approved plan read from develop` | pass |
| C2 | `run unit / ✓ tests/implementador.test.ts > decideEntry > refuses a plan approved only on a feature branch` | pass |
| C3 | `run unit / ✓ tests/implementador.test.ts > planPaths > returns one path when the body cites it twice` | pass |
| C3 | `run unit / ✓ tests/implementador.test.ts > planPaths > returns two paths for f2-conta and f3-upload` | pass |
| C3 | `run unit / ✓ tests/implementador.test.ts > planPaths > returns none for a body with no plan path` | pass |
| C3 | `run unit / ✓ tests/implementador.test.ts > planPaths > ignores paths whose folder breaks the pattern` | pass |
| C3 | `run unit / ✓ tests/implementador.test.ts > decideEntry > refuses with the exact comment when the body cites no` | pass |
| C3 | `run unit / ✓ tests/implementador.test.ts > decideEntry > refuses with the exact comment when the body cites tw` | pass |
| C3 | `run unit / ✓ tests/implementador.test.ts > decideEntry > refuses with the exact comment when the plan is missi` | pass |
| C3 | `run unit / ✓ tests/implementador.test.ts > decideEntry > refuses with the exact comment when the plan has no a` | pass |
| C4 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > triggers on issues labeled workflow_ru` | pass |
| C4 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > starts the issue job only for ia appli` | pass |
| C5 | `run unit / ✓ tests/implementador.test.ts > decideEntry > comments the open PR link and runs no agent` | pass |
| C5 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > runs the issue agent only when the ent` | pass |
| C6 | `run unit / ✓ tests/implementador.test.ts > decideEntry > deletes a branch with no open PR before running` | pass |
| C6 | `run unit / ✓ tests/implementador.test.ts > decideEntry > keeps nothing to delete when the branch does not exis` | pass |
| C6 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > checks out develop for the issue and t` | pass |
| C6 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > creates feature/issue-N from develop a` | pass |
| C7 | `run unit / ✓ tests/implementador.test.ts > issuePrompt > names the plan the branch tlc-implement and the PR co` | pass |
| C7 | `run unit / ✓ tests/implementador.test.ts > issuePrompt > tells the agent to ask by comment and apply revisao-h` | pass |
| C7 | `run unit / ✓ tests/implementador.test.ts > issuePrompt > carries the title and body and no issue comment` | pass |
| C8 | `run unit / ✓ tests/implementador.test.ts > afterIssueRun > comments the PR link when the agent opened the PR` | pass |
| C8 | `run unit / ✓ tests/implementador.test.ts > afterIssueRun > labels and links the run when the agent failed` | pass |
| C8 | `run unit / ✓ tests/implementador.test.ts > afterIssueRun > labels and links the run when the agent timed out` | pass |
| C8 | `run unit / ✓ tests/implementador.test.ts > afterIssueRun > labels and links the run when no PR is open` | pass |
| C8 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > handles the agent result in a step tha` | pass |
| C8 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > limits the issue agent to 60 minutes a` | pass |
| C8 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > opens no PR from a workflow step` | pass |
| C9 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > queues issue runs per issue without ca` | pass |
| C10 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > runs the agent with claude-opus-5-5 th` | pass |
| C10 | `run unit / ✓ tests/implementador-workflow.test.ts > workflows > no workflow references anthropic_api_key` | pass |
| C11 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > runs the agent with claude-opus-5-5 th` | pass |
| C11 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > checks out develop for the issue and t` | pass |
| C12 | `run github / PASS C12 the proof issue run concluded success` | pass |
| C12 | `run github / PASS C12 one PR from feature/issue-N into develop by claude[bot] citing the plan and Closes` | pass |
| C12 | `run github / PASS C12 the PR branch starts at the develop head of the run` | pass |
| C12 | `run github / PASS C12 the issue has a comment with the PR link` | pass |
| C12 | `run github / PASS C12 gates and commits passed on the PR head without a re-run` | pass |
| C12 | `run github / PASS C12 the PR was merged into develop and closed the issue` | pass |
| C13 | `run github / PASS C13 every commit of the proof PR is by claude[bot] with the 209825114 e-mail` | pass |
| C14 | `run unit / ✓ tests/implementador.test.ts > decideEntry > removes revisao-humano from the issue when it runs` | pass |
| C15 | `run unit / ✓ tests/implementador.test.ts > failureCount > counts a commit with gates and commits failing as on` | pass |
| C15 | `run unit / ✓ tests/implementador.test.ts > failureCount > counts A B and C red as three and D as four` | pass |
| C15 | `run unit / ✓ tests/implementador.test.ts > failureCount > does not count a cancelled run` | pass |
| C15 | `run unit / ✓ tests/implementador.test.ts > failureCount > counts only runs triggered by pull_request` | pass |
| C16 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > runs one round for A when both checks failed` | pass |
| C16 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > waits while the other check on the head still runs` | pass |
| C16 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > runs a round when commits failed and gates passed l` | pass |
| C16 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > runs one round for each of A B and C` | pass |
| C16 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > runs no round for A once the head moved to B` | pass |
| C17 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > applies revisao-humano with the exact comment on th` | pass |
| C18 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > runs no round after a commit by another author` | pass |
| C18 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > runs no round when the owner committed before a fai` | pass |
| C18 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > runs no round for a commit GitHub attributes to git` | pass |
| C19 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > runs no round on a PR labelled revisao-humano` | pass |
| C19 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > runs no round on a closed PR` | pass |
| C20 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > runs no round and posts nothing on a PR not by clau` | pass |
| C21 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > triggers on issues labeled workflow_ru` | pass |
| C21 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > runs workflow_run rounds only on failu` | pass |
| C21 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > decides with develop's script before c` | pass |
| C21 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > limits the issue agent to 60 minutes a` | pass |
| C21 | `run unit / ✓ tests/implementador.test.ts > roundPrompt > points the agent at the failed logs on the PR branch` | pass |
| C22 | `run unit / ✓ tests/implementador.test.ts > afterRound > labels the PR and links the run when the agent failed ` | pass |
| C22 | `run unit / ✓ tests/implementador.test.ts > afterRound > does nothing when the agent succeeded` | pass |
| C23 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > queues rounds per PR without cancellin` | pass |
| C24 | `run unit / ✓ tests/implementador-workflow.test.ts > workflows > gates.yml is named gates and commits.yml is na` | pass |
| C24 | `run github / PASS C24 implementador ran from workflow_run on the proof PR head` | pass |
| C25 | `run unit / ✓ tests/implementador.test.ts > decideReviewRound > runs a round for a review of the PR by github-a` | pass |
| C25 | `run unit / ✓ tests/implementador.test.ts > decideReviewRound > applies the guards of criteria 19 20 and 21` | pass |
| C25 | `run unit / ✓ tests/implementador.test.ts > roundPrompt > carries the review body and every inline comment` | pass |
| C26 | `run unit / ✓ tests/implementador.test.ts > decideReviewRound > refuses a review that does not belong to the PR` | pass |
| C26 | `run unit / ✓ tests/implementador.test.ts > decideReviewRound > refuses a review by another user naming review_` | pass |
| C26 | `run unit / ✓ tests/implementador.test.ts > decideReviewRound > refuses a non-numeric input naming it` | pass |
| C26 | `run github / PASS C26 a dispatch with a foreign review_id concluded success and named review_id` | pass |
| C27 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > declares workflow_dispatch inputs pr a` | pass |
| C27 | `run github / PASS C27 implementador is active on develop with workflow_dispatch` | pass |
| C28 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > interpolates no event text or input in` | pass |
| C28 | `pnpm gates` | pass |
| C29 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > lets only the round agent act on runs ` | pass |
| C30 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > runs no second round for a commit whose round alrea` | pass |
| C30 | `run unit / ✓ tests/implementador.test.ts > roundsDone > reads round markers only from github-actions[bot] comm` | pass |
| C30 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > carries the marker of the commit on a round` | pass |
| C30 | `run unit / ✓ tests/implementador-workflow.test.ts > implementador.yml > marks the round on the PR right before` | pass |
| C31 | `run unit / ✓ tests/implementador.test.ts > failureCount > counts red heads a force-push removed from the PR` | pass |
| C31 | `run unit / ✓ tests/implementador.test.ts > roundPrompt > tells the round agent not to rewrite the branch` | pass |
| C31 | `run unit / ✓ tests/implementador.test.ts > failureCount > ignores red runs of an earlier PR on the same branch` | pass |
| C32 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > waits while the issue agent still runs on the PR br` | pass |
| C33 | `run unit / ✓ tests/implementador.test.ts > decideCiRound > applies revisao-humano when the wait runs out` | pass |
| C34 | `run unit / ✓ tests/implementador.test.ts > runUrl > builds the link of the workflow run` | pass |
| C35 | `run unit / ✓ tests/implementador.test.ts > isApproved > judges only the first Approved line` | pass |
| Build | `pnpm exec biome ci` | pass |
| Build | `pnpm exec tsc --noEmit` | pass |

## Output

`Run unit` - exit 0

```
 ✓ tests/config.test.ts > playwright.config > serves next build then next start, never next dev 2ms
 ✓ tests/config.test.ts > playwright.config > has one chromium project 360 px wide 1ms
 ✓ tests/config.test.ts > commitlint.config > extends @commitlint/config-conventional 1ms
 ✓ tests/config.test.ts > commitlint.config > turns commitlint's default ignores off 0ms
 ✓ tests/commits.test.ts > config-conventional > passes and fails the plan's messages with their rules 161ms
 ✓ tests/commits.test.ts > commitsToLint > lists the single-parent commits of base..head oldest first 257ms
 ✓ tests/commits.test.ts > lintRange > names only the invalid middle commit of three 402ms
 ✓ tests/commits.test.ts > lintRange > skips commits with two parents whatever their message 458ms
 ✓ tests/commits.test.ts > lintRange without commitlint's default ignores > fails one-parent commits whose header commitlint would ignore 594ms
 ✓ tests/commits.test.ts > report > names each failing sha and rule and exits 1 35ms

 Test Files  6 passed (6)
      Tests  103 passed (103)
   Start at  12:12:05
   Duration  2.64s (tests 66%, import 32%, transform 1%, worker 1%)
```

`Run github` - exit 0

```
PASS C12 the proof issue run concluded success
PASS C12 one PR from feature/issue-N into develop by claude[bot] citing the plan and Closes
PASS C12 the PR branch starts at the develop head of the run
PASS C12 the issue has a comment with the PR link
PASS C12 gates and commits passed on the PR head without a re-run
PASS C12 the PR was merged into develop and closed the issue
PASS C13 every commit of the proof PR is by claude[bot] with the 209825114 e-mail
PASS C24 implementador ran from workflow_run on the proof PR head
PASS C26 a dispatch with a foreign review_id concluded success and named review_id
PASS C27 implementador is active on develop with workflow_dispatch
```

`pnpm gates` - exit 0

```
  
  i Template literals are easier to read than a chain of + operators and quotes, and they avoid mistakes with spaces and escaped quotes.
  
  i Unsafe fix: Use a template literal.
  
     92  92 │     it("queues issue runs per issue without cancelling", () => {
     93  93 │       expect(issueJob.concurrency).toEqual({
     94     │ - ······group:·"implementador-issue-"·+·expr("github.event.issue.number"),
         94 │ + ······group:·`implementador-issue-${expr("github.event.issue.number")}`,
     95  95 │         "cancel-in-progress": false,
     96  96 │       });
  

Checked 28 files in 17ms. No fixes applied.
Found 1 info.
```
