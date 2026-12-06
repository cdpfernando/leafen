# f0-railway proofs

**HEAD**: c0138af
**Tree**: clean
**Shell**: C:/Program Files/Git\bin\bash.exe
**Result**: 32 pass, 0 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run railway / PASS C1 the project leafen has exactly the environments homologacao and producao` | pass |
| C1 | `run railway / PASS C1 the project has one service sourced from cdpfernando/leafen in both environments` | pass |
| C2 | `run railway / PASS C2 homologacao deploys develop with Wait for CI` | pass |
| C2 | `run railway / PASS C2 producao deploys master with Wait for CI` | pass |
| C3 | `run railway / PASS C3 every workflow run on the develop head concluded success skipped or neutral` | pass |
| C3 | `run railway / PASS C3 homologacao has a SUCCESS deployment of the develop head` | pass |
| C3 | `run railway / PASS C3 homologacao answers /api/saude with 200 {"status":"ok"}` | pass |
| C4 | `run railway / PASS C4 producao has no deployment of the develop head` | pass |
| C5 | `run railway / PASS C5 Wait for CI is on in both environments` | pass |
| C5 | `run railway / PASS C5 no SUCCESS deployment of a commit whose push gates failed` | pass |
| C6 | `run railway / PASS C6 homologacao serves the home page` | pass |
| C7 | `run railway / PASS C7 homologacao has the domain leafen-homologacao.up.railway.app` | pass |
| C7 | `run railway / PASS C7 producao has the domain leafen.up.railway.app` | pass |
| C8 | `run railway / PASS C8 homologacao has the healthcheck /api/saude and 300 s in the service` | pass |
| C8 | `run railway / PASS C8 producao has the healthcheck /api/saude and 300 s in the service` | pass |
| C8 | `run railway / PASS C8 no railway.json or railway.toml is tracked` | pass |
| C9 | `run railway / PASS C9 homologacao deploys with the healthcheck /api/saude and 300 s` | pass |
| C9 | `run railway / PASS C9 producao deploys with the healthcheck /api/saude and 300 s` | pass |
| C10 | `python .specs/features/f0-railway/verify_railway.py healthcheck` | pass |
| C11 | `pnpm gates` | pass |
| C12 | `run railway / PASS C12 every workflow run on the master head concluded success skipped or neutral` | pass |
| C12 | `run railway / PASS C12 producao has a SUCCESS deployment of the master head` | pass |
| C12 | `run railway / PASS C12 producao answers /api/saude with 200 {"status":"ok"} and serves the home page` | pass |
| C13 | `run railway / PASS C13 homologacao has no deployment of the master head` | pass |
| C14 | `run railway / PASS C14 homologacao sleeps when idle with Next telemetry off` | pass |
| C14 | `run railway / PASS C14 producao sleeps when idle with Next telemetry off` | pass |
| C16 | `run railway / PASS C16 no Railway secret or variable in the repository` | pass |
| C16 | `run railway / PASS C16 no Railway token in a tracked file and no workflow calls Railway` | pass |
| C17 | `run railway / PASS C17 an open PR has no Railway environment` | pass |
| C18 | `run railway / PASS C18 implementador and revisor on the develop head ran no job` | pass |
| Build | `pnpm exec biome ci` | pass |
| Build | `pnpm exec tsc --noEmit` | pass |

## Output

`Run railway` - exit 0

```
PASS C8 homologacao has the healthcheck /api/saude and 300 s in the service
PASS C8 producao has the healthcheck /api/saude and 300 s in the service
PASS C8 no railway.json or railway.toml is tracked
PASS C9 homologacao deploys with the healthcheck /api/saude and 300 s
PASS C9 producao deploys with the healthcheck /api/saude and 300 s
PASS C12 every workflow run on the master head concluded success skipped or neutral
PASS C12 producao answers /api/saude with 200 {"status":"ok"} and serves the home page
PASS C12 producao has a SUCCESS deployment of the master head
PASS C13 homologacao has no deployment of the master head
PASS C14 homologacao sleeps when idle with Next telemetry off
PASS C14 producao sleeps when idle with Next telemetry off
PASS C16 no Railway secret or variable in the repository
PASS C16 no Railway token in a tracked file and no workflow calls Railway
PASS C17 an open PR has no Railway environment
PASS C18 implementador and revisor on the develop head ran no job
```

`python .specs/features/f0-railway/verify_railway.py healthcheck` - exit 0

```
PASS C10 the first deployment of the throwaway environment reaches SUCCESS
PASS C10 a redeploy answering 503 ends FAILED no sooner than 300 s
PASS C10 the domain kept answering /api/saude 200 during and after the failed deploy
PASS C10 the throwaway environment is deleted and the project is back to two environments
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
  

Checked 35 files in 24ms. No fixes applied.
Found 1 info.
```
