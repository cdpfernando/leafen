# F0 Fundação - Saúde verification

**Verdict**: PASS
**Proofs**: `proofs.md` at d7f95c1
**Verifier**: independent sub-agent (author != verifier)

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | `e2e/saude.spec.ts` `responde 200 com exatamente {status: ok} em JSON` | yes - status `toBe(200)`, `content-type` `toMatch(/^application\/json/)`, body `toStrictEqual({ status: "ok" })` fails on `OK` or an extra key such as `versao` |
| C2 | `e2e/saude.spec.ts` `ignora a query e não pede autenticação` | yes - fresh context with empty `storageState` and no `Authorization`, `?x=1`, status `200` and `toStrictEqual({ status: "ok" })` |
| C3 | `e2e/saude.spec.ts` `manda Cache-Control com no-store` | yes - `cache-control` `toContain("no-store")`, the value AC 2 fixes |
| C4 | `e2e/saude.spec.ts` `não é pré-renderizada no build` | yes - mutant without `await connection()` built at HEAD in a throwaway copy lists `/api/saude` in `routes` (`['/', '/_global-error', '/_not-found', '/api/saude']`), so `not.toContain` fails; the non-empty guard stops a vacuous pass |
| C5 | `e2e/saude.spec.ts` `responde 405 a POST` / `PUT` / `PATCH` / `DELETE` | yes - one test per method, body `{}`, status `toBe(405)` |
| C6 | `e2e/saude.spec.ts` `responde HEAD com 200 sem corpo` | yes - status `toBe(200)`; the empty-body assertion is guaranteed by HTTP for `HEAD`, so status is what it really holds |
| C7 | `pnpm gates` (`scripts/gates-lib.ts` gate `playwright`: `playwright test`, `testDir: ./e2e`, so it includes `e2e/saude.spec.ts`) | yes |

## Findings

None - probed at HEAD with `next build && next start` on 127.0.0.1:3101: `GET` with `Authorization: Bearer junk`, a cookie and `?status=OK&x=%00&y=<4000 chars>` -> `200` `{"status":"ok"}`, `content-type: application/json`, `cache-control: no-store`; `POST` with no body and with a JSON body -> `405`; `OPTIONS` -> `204` `allow: GET, HEAD, OPTIONS` (plan assumption); `HEAD` -> `200` with `cache-control: no-store`; two consecutive `GET`s identical; `/api/saude/` -> `308` to `/api/saude`; unknown method `FOO` -> `400` (framework, outside the plan); C4 mutant (handler without `connection()`) is prerendered and listed in `routes`.
