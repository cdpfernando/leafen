# f0-saude proofs

**HEAD**: d7f95c1
**Tree**: clean
**Shell**: /bin/sh
**Result**: 12 pass, 0 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run e2e / ✓ GET /api/saude › responde 200 com exatamente {status: ok} em JSON` | pass |
| C2 | `run e2e / ✓ GET /api/saude › ignora a query e não pede autenticação` | pass |
| C3 | `run e2e / ✓ GET /api/saude › manda Cache-Control com no-store` | pass |
| C4 | `run e2e / ✓ GET /api/saude › não é pré-renderizada no build` | pass |
| C5 | `run e2e / ✓ GET /api/saude › responde 405 a POST` | pass |
| C5 | `run e2e / ✓ GET /api/saude › responde 405 a PUT` | pass |
| C5 | `run e2e / ✓ GET /api/saude › responde 405 a PATCH` | pass |
| C5 | `run e2e / ✓ GET /api/saude › responde 405 a DELETE` | pass |
| C6 | `run e2e / ✓ GET /api/saude › responde HEAD com 200 sem corpo` | pass |
| C7 | `pnpm gates` | pass |
| Build | `pnpm exec biome ci` | pass |
| Build | `pnpm exec tsc --noEmit` | pass |

## Output

`Run e2e` - exit 0

```
Running 9 tests using 1 worker

  ✓  1 [chromium] › e2e/saude.spec.ts:5:3 › GET /api/saude › responde 200 com exatamente {status: ok} em JSON (58ms)
  ✓  2 [chromium] › e2e/saude.spec.ts:14:3 › GET /api/saude › ignora a query e não pede autenticação (17ms)
  ✓  3 [chromium] › e2e/saude.spec.ts:25:3 › GET /api/saude › manda Cache-Control com no-store (10ms)
  ✓  4 [chromium] › e2e/saude.spec.ts:30:3 › GET /api/saude › não é pré-renderizada no build (2ms)
  ✓  5 [chromium] › e2e/saude.spec.ts:39:5 › GET /api/saude › responde 405 a POST (17ms)
  ✓  6 [chromium] › e2e/saude.spec.ts:39:5 › GET /api/saude › responde 405 a PUT (9ms)
  ✓  7 [chromium] › e2e/saude.spec.ts:39:5 › GET /api/saude › responde 405 a PATCH (17ms)
  ✓  8 [chromium] › e2e/saude.spec.ts:39:5 › GET /api/saude › responde 405 a DELETE (8ms)
  ✓  9 [chromium] › e2e/saude.spec.ts:48:3 › GET /api/saude › responde HEAD com 200 sem corpo (9ms)

  9 passed (2.7s)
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
  

Checked 30 files in 50ms. No fixes applied.
Found 1 info.
```
