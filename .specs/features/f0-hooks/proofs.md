# f0-hooks proofs

**HEAD**: 894bbae
**Tree**: clean
**Shell**: C:/Program Files/Git\bin\bash.exe
**Result**: 64 pass, 0 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run unit / ✓ tests/hooks-io.test.ts > formato > leaves a tsx with 4 spaces exactly as biome check --write does` | pass |
| C1 | `run unit / ✓ tests/hooks-io.test.ts > formato > sorts the imports of a ts file` | pass |
| C2 | `run unit / ✓ tests/hooks-io.test.ts > formato > exits 2 naming noUnusedVariables and the file` | pass |
| C2 | `run unit / ✓ tests/hooks-io.test.ts > formato > exits 0 with empty stderr on a clean file` | pass |
| C3 | `run unit / ✓ tests/hooks-io.test.ts > formato > leaves a markdown a .specs python and an unknown extension unt` | pass |
| C4 | `run unit / ✓ tests/hooks.test.ts > isProtected > protects every path the plan denies` | pass |
| C4 | `run unit / ✓ tests/hooks-io.test.ts > escrita > denies a protected path with the exact reason` | pass |
| C4 | `run unit / ✓ tests/hooks-io.test.ts > escrita > reads notebook_path for NotebookEdit` | pass |
| C5 | `run unit / ✓ tests/hooks.test.ts > isProtected > allows every path the plan allows` | pass |
| C5 | `run unit / ✓ tests/hooks-io.test.ts > escrita > prints nothing and exits 0 for an allowed path` | pass |
| C6 | `run unit / ✓ tests/hooks-config.test.ts > package.json > runs the hooks prepare on install even when node_modu` | pass |
| C6 | `run unit / ✓ tests/hooks-io.test.ts > prepare > sets core.hooksPath to .githooks in a git repository` | pass |
| C6 | `run unit / ✓ tests/hooks-io.test.ts > prepare > exits 0 and creates nothing without git` | pass |
| C6 | `git config --unset core.hooksPath; pnpm install --frozen-lockfile && test "$(git config --get core.hooksPath)"` | pass |
| C7 | `run unit / ✓ tests/hooks-io.test.ts > commit-msg > refuses every message commitlint rejects and leaves HEAD un` | pass |
| C7 | `run unit / ✓ tests/hooks-io.test.ts > commit-msg > creates a commit with a conventional message` | pass |
| C8 | `run unit / ✓ tests/hooks-io.test.ts > commit-msg > gives the same verdict as pnpm commits for every message` | pass |
| C9 | `run unit / ✓ tests/hooks-io.test.ts > commit-msg > lets a merge commit with git's default message through` | pass |
| C10 | `run unit / ✓ tests/hooks-io.test.ts > fim > runs the gates for each change outside md` | pass |
| C10 | `run unit / ✓ tests/hooks-io.test.ts > fim > runs the gates with no green state recorded` | pass |
| C11 | `run unit / ✓ tests/hooks-io.test.ts > fim > skips the gates when only md changed or the content is the green o` | pass |
| C12 | `run unit / ✓ tests/hooks.test.ts > blockReason > holds every gate line and the last 80 lines` | pass |
| C12 | `run unit / ✓ tests/hooks.test.ts > blockReason > keeps gate lines that fall before the last 80 lines` | pass |
| C12 | `run unit / ✓ tests/hooks-io.test.ts > fim > blocks again while the gates stay red with stop_hook_active` | pass |
| C13 | `run unit / ✓ tests/hooks-io.test.ts > fim > records the green state and skips the gates on the next turn` | pass |
| C14 | `run unit / ✓ tests/hooks-config.test.ts > .claude/settings.json > gives the Stop hook a 900 second timeout` | pass |
| C15 | `run unit / ✓ tests/hooks-config.test.ts > .claude/settings.json > loads the session hook on startup resume cle` | pass |
| C15 | `run unit / ✓ tests/hooks-io.test.ts > sessao > prints STATE.md exactly` | pass |
| C15 | `run unit / ✓ tests/hooks.test.ts > sessionContext > prints the whole file under 10000 characters` | pass |
| C15 | `run unit / ✓ tests/hooks.test.ts > sessionContext > keeps only active decisions with ID and Decision when the ` | pass |
| C15 | `run unit / ✓ tests/hooks.test.ts > sessionContext > compacts a file of exactly 10000 characters` | pass |
| C15 | `run unit / ✓ tests/hooks.test.ts > sessionContext > keeps the newest active decisions that fit and counts the ` | pass |
| C15 | `run unit / ✓ tests/hooks-io.test.ts > sessao > puts every active decision of the repository's STATE.md under t` | pass |
| C16 | `run unit / ✓ tests/hooks-io.test.ts > sessao > prints nothing without STATE.md` | pass |
| C17 | `run unit / ✓ tests/hooks-config.test.ts > workflows > passes disableAllHooks to every claude-code-action step` | pass |
| C17 | `python .specs/features/f0-hooks/verify_hooks.py claude` | pass |
| C18 | `run unit / ✓ tests/hooks-config.test.ts > workflows > installs before the agent so commit-msg is on in the age` | pass |
| C19 | `run unit / ✓ tests/hooks.test.ts > planBranch > names the plan branch with and without an fN prefix` | pass |
| C19 | `run unit / ✓ tests/hooks.test.ts > newlyApproved > finds an Approved line missing at HEAD or a plan not at HEA` | pass |
| C19 | `run unit / ✓ tests/hooks-io.test.ts > plano > opens the plan PR from the fetched origin/develop with the plan ` | pass |
| C20 | `run unit / ✓ tests/hooks-io.test.ts > plano > creates nothing while the gates are red` | pass |
| C21 | `run unit / ✓ tests/hooks-io.test.ts > plano > does nothing when the Approved line is already at HEAD` | pass |
| C22 | `run unit / ✓ tests/hooks-io.test.ts > plano > does not open with a change outside the plan paths` | pass |
| C22 | `run unit / ✓ tests/hooks-io.test.ts > plano > does not open with HEAD ahead of origin/develop` | pass |
| C22 | `run unit / ✓ tests/hooks-io.test.ts > plano > does not open when the branch exists locally or on origin` | pass |
| C23 | `run unit / ✓ tests/hooks-io.test.ts > plano > keeps the commit and reports when the push fails` | pass |
| C23 | `run unit / ✓ tests/hooks-io.test.ts > plano > reports when gh fails and does not retry` | pass |
| C24 | `run unit / ✓ tests/hooks-io.test.ts > plano > commits as the clone's user with a conventional message and only` | pass |
| C25 | `run unit / ✓ tests/hooks-config.test.ts > .claude/settings.json > wires the four events to scripts/hooks.ts` | pass |
| C25 | `run unit / ✓ tests/hooks-config.test.ts > .githooks > runs commit-msg through scripts/hooks.ts as an executabl` | pass |
| C26 | `run unit / ✓ tests/hooks-io.test.ts > fim > lets the turn end without gates while background work is pending` | pass |
| C27 | `run unit / ✓ tests/hooks.test.ts > newlyApproved > finds nothing for a template or pending Approved line` | pass |
| C27 | `run unit / ✓ tests/hooks-io.test.ts > plano > opens no PR for a template or pending Approved line` | pass |
| C28 | `run unit / ✓ tests/hooks.test.ts > isProtected > protects .env and marca in any case` | pass |
| C28 | `run unit / ✓ tests/hooks-io.test.ts > escrita > denies .ENV in upper case` | pass |
| C29 | `run unit / ✓ tests/hooks.test.ts > cleanCommitMessage > keeps # lines of a message given with -m` | pass |
| C29 | `run unit / ✓ tests/hooks.test.ts > cleanCommitMessage > drops git's comment block from the editor` | pass |
| C29 | `run unit / ✓ tests/hooks-io.test.ts > commit-msg > gives the same verdict as pnpm commits for messages with # ` | pass |
| C30 | `run unit / ✓ tests/hooks-io.test.ts > escrita > judges a path outside the project as given` | pass |
| C30 | `run unit / ✓ tests/hooks-io.test.ts > formato > leaves a file outside the project untouched` | pass |
| C30 | `run unit / ✓ tests/hooks-io.test.ts > fim > lets the turn end outside a git work tree` | pass |
| C30 | `run unit / ✓ tests/hooks-io.test.ts > escrita > only traces when LEAFEN_HOOKS_TRACE is set and guards when it ` | pass |
| Build | `pnpm exec biome ci` | pass |
| Build | `pnpm exec tsc --noEmit` | pass |

## Output

`Run unit` - exit 0

```
warning: You appear to have cloned an empty repository.
warning: You appear to have cloned an empty repository.
warning: You appear to have cloned an empty repository.
warning: You appear to have cloned an empty repository.
warning: You appear to have cloned an empty repository.
warning: You appear to have cloned an empty repository.
warning: You appear to have cloned an empty repository.
warning: You appear to have cloned an empty repository.
warning: You appear to have cloned an empty repository.
warning: You appear to have cloned an empty repository.
warning: You appear to have cloned an empty repository.
warning: You appear to have cloned an empty repository.
warning: You appear to have cloned an empty repository.
(node:39704) [DEP0190] DeprecationWarning: Passing args to a child process with shell option true can lead to security vulnerabilities, as the arguments are not escaped, only concatenated.
(Use `node --trace-deprecation ...` to show where the warning was created)
```

`git config --unset core.hooksPath; pnpm install --frozen-lockfile && test "$(git config --get core.hooksPath)"` - exit 0

```
✓ Lockfile passes supply-chain policies
✓ 1 project script ran: . prepare
· Lockfile is up to date, resolution step is skipped

Done in 188ms using pnpm v12.26.0

✓ Lockfile passes supply-chain policies
✓ 1 project script ran: . prepare
· Lockfile is up to date, resolution step is skipped

Done in 183ms using pnpm v12.26.0
```

`python .specs/features/f0-hooks/verify_hooks.py claude` - exit 0

```
PASS C17 claude -p with disableAllHooks runs no hook (trace: [])
PASS C17 claude -p without the flag runs the SessionStart hook (trace: ['sessao', 'fim'])
```
