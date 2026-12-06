# F0 Fundação - Railway verification

**Verdict**: FAIL
**Proofs**: `proofs.md` at c0138af (findings closed there; judged at 8e21362)
**Verifier**: independent sub-agent (author != verifier)

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | `verify_railway.py` `check_railway` C1 lambda (`sorted(envs) == ["homologacao","producao"]`, no `isEphemeral`) and `one_service` (`services == ["leafen"]`, `source.repo == cdpfernando/leafen` per env) | yes - own example: the live project now lists `prova-healthcheck` (non-ephemeral, named by neither plan nor checks) and the lambda FAILs; `Homologacao`, one env, `staging` extra and an ephemeral `producao` all FAIL |
| C2 | `check_railway` `trigger` (`source.branch == develop/master` and `source.checkSuites is True` from `railway environment config --json`) | yes - live config shows `branch` and `checkSuites: true` per env |
| C3 | `check_railway` `saude_ok(homologacao)`, `all_runs_green(develop)`, `develop_live` | yes - exact JSON equality and status `200`; every run on the SHA must be `completed` and in success/skipped/neutral, and the run list must be non-empty |
| C4 | `check_railway` `no_develop_in_prod` | yes - fails when heads are equal; asserts no producao deployment of the develop head (one commit, the head; C2 holds the trigger) |
| C5 | `check_railway` `no_live_red_commit` | no - passes on an empty set: `gates.yml` push runs with `status=failure` on `develop` and `master` total `0`, so no red commit and no `SKIPPED` deployment is ever observed |
| C6 | `check_railway` `home_ok(homologacao)` | yes - `200`, `text/html`, `<html lang="pt-BR"`, h1 list exactly `["leafen"]` |
| C7 | `check_railway` `has_domain` (`sorted(serviceDomains) == [domain]`) | yes |
| C8 | `check_railway` `service_healthcheck` and `no_config_file` | no - `no_config_file` compares the whole path to `railway.json`/`railway.toml`, so `infra/railway.json` or `apps/web/railway.toml` passes; the claim forbids any tracked one (the service healthcheck half holds) |
| C9 | `check_railway` `healthcheck` (newest `SUCCESS`/`SLEEPING` of the first 20, `meta.serviceManifest.deploy`) | yes - live order is newest first; latest live is `415cea9` (homologacao) and `330f391` (producao), both `/api/saude` `300` |
| C10 | `verify_railway.py healthcheck` (`check_healthcheck`) | yes - the claim as written; see the finding on the 300 s bound |
| C11 | `pnpm gates` | yes - exit code is the proof |
| C12 | `check_railway` `all_runs_green(master)`, `master_serves`, `master_live` | yes |
| C13 | `check_railway` `no_master_in_homolog` | yes - fails when heads are equal |
| C14 | `check_railway` `sleeps` (`deploy.sleepApplication is True`, service variable `NEXT_TELEMETRY_DISABLED.value == "1"`) | yes |
| C16 | `check_railway` `no_secret` and `no_token_in_files` (`railway_steps`) | no - the `run:` regex `(^\|[\s;&\|(])railway(\s\|$)` misses `npx @railway/cli up`, `pnpm dlx @railway/cli@latest up`, `bunx @railway/cli up` and `./railway up`; job-level `uses:` (a reusable workflow) is not read |
| C17 | `check_railway` `no_pr_environment` | no - the only open PRs into `develop` are #9 and #10, created 2026-12-04, before the Railway project existed (2026-12-06T20:22Z); Railway makes a PR environment when a PR is opened, so the test passes with PR environments on |
| C18 | `check_railway` `loop_ran_nothing` | yes - live: push `gates` ended 20:47:33, the next `implementador` (47699824103) and `revisor` (47699824073) concluded `skipped` with every job `skipped` |

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| C5 passes on an empty set: no push `gates` has ever failed on `develop` or `master`, so the Wait for CI `failure` → `SKIPPED` rule (AC 5, Coverage rows `failure` and `SKIPPED`) is not observed by any proof; only C2's `checkSuites` flag holds it | `gh api .../workflows/gates.yml/runs?event=push&branch=develop&status=failure` and `branch=master` both `total_count: 0`; `no_live_red_commit` returns `not live` on `red = set()` | make C5 fail (or not PASS) when `red` is empty, as C4/C13/C17 do for "nothing to observe", and either observe one `SKIPPED` deployment of a red commit (e.g. in a throwaway environment triggered by a branch whose push workflow fails) or reword C5 and the Coverage rows so `failure`/`SKIPPED` rest on C2's config | `c0138af` - C5 reworded on C2's Wait for CI with the owner (Settled); proof `PASS C5 Wait for CI is on in both environments` and prints the red count |
| C17 passes with PR environments on: the PRs it observes were opened before the project existed, and Railway makes a PR environment only when a PR is opened | `gh pr list --base develop --state open`: #9 (2026-12-04T23:46:04Z), #10 (2026-12-04T23:46:09Z); project `createdAt` 2026-12-06T20:22:06Z; Railway docs "PR environments... are created when a Pull Request is opened" | also assert door 1's literal setting: `project(id){prDeploys botPrEnvironments}` both `false` (both are `false` live now), or require an open PR into `develop` created after the project | `c0138af` - C17 also asserts `prDeploys` and `botPrEnvironments` `false`; `PASS C17 an open PR has no Railway environment` |
| C16's workflow scan misses the usual ways to call the Railway CLI from a step | throwaway run of the exact regex: `npx @railway/cli up`, `pnpm dlx @railway/cli@latest up`, `bunx @railway/cli up`, `./railway up` all MISSED; `railway_steps` reads `def.steps` only, not a job's `uses:` | match `@railway/cli` and a `railway` token after `/` in `run:`, and also check job-level `uses:` for `railway` | `c0138af` - `railway_steps` matches `@railway/cli`, `/railway`, a command-position `railway` and job-level `uses:`; `PASS C16 no Railway token in a tracked file and no workflow calls Railway` |
| C8's tracked-file test only looks at the repository root | throwaway run of `no_config_file`'s comprehension: `infra/railway.json` and `apps/web/railway.toml` PASS, `railway.json` and `Railway.TOML` FAIL | compare `os.path.basename(p).lower()` instead of the whole path | `c0138af` - compares the base name in any folder; `PASS C8 no railway.json or railway.toml is tracked` |
| C10's "no sooner than 300 s" is measured from the deploy request, build included, so a shorter healthcheck timeout plus a 3-4 min build still passes; the broken deployment's own healthcheck values are not read | `check_healthcheck`: `started = time.time()` right after `serviceInstanceDeployV2`, then `elapsed >= HEALTHCHECK_TIMEOUT` at `FAILED` | assert the broken deployment's `meta.serviceManifest.deploy` has `healthcheckPath` `/api/saude` and `healthcheckTimeout` `300` (as C9 does), and/or start the clock at the first `DEPLOYING` observation | `c0138af` - clock from the first `DEPLOYING`, and the broken deployment's manifest must carry `/api/saude` and `300`; `PASS C10 a redeploy answering 503 ends FAILED no sooner than 300 s` |
