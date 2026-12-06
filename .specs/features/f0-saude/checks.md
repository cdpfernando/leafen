# F0 Fundação - Saúde - checks

Build: `pnpm exec biome ci`; `pnpm exec tsc --noEmit`
Run e2e: `CI=1 pnpm exec playwright test e2e/saude.spec.ts --reporter=list`
Plan: `.specs/features/f0-saude/plan.md`

7 checks in 1 slice · 1 one-way door · 0 open, of which 0 block

The proofs are `e2e/saude.spec.ts`, in the gate `playwright`: its `webServer` runs
`next build && next start`, so the tests talk to the production server and read the
`.next/prerender-manifest.json` that build wrote.

## Checks

### S1 - `GET /api/saude` responde que o servidor está no ar

**C1** - `GET /api/saude` answers `200`, `Content-Type` starting with `application/json`, and a body whose JSON is strictly `{"status":"ok"}` (AC 1)
Proof: run e2e | ✓ GET /api/saude › responde 200 com exatamente {status: ok} em JSON

**C2** - `GET /api/saude?x=1` from a context with no cookie and no `Authorization` answers `200` with strictly `{"status":"ok"}` (AC 1)
Proof: run e2e | ✓ GET /api/saude › ignora a query e não pede autenticação

**C3** - The `Cache-Control` header of `GET /api/saude` contains `no-store` (AC 2)
Proof: run e2e | ✓ GET /api/saude › manda Cache-Control com no-store

**C4** - After `next build`, `.next/prerender-manifest.json` has a non-empty `routes` and `/api/saude` is not among its keys (AC 3)
Proof: run e2e | ✓ GET /api/saude › não é pré-renderizada no build

**C5** - `POST`, `PUT`, `PATCH` and `DELETE` to `/api/saude`, each with body `{}`, answer `405` (AC 4)
Proof: run e2e | ✓ GET /api/saude › responde 405 a POST
Proof: run e2e | ✓ GET /api/saude › responde 405 a PUT
Proof: run e2e | ✓ GET /api/saude › responde 405 a PATCH
Proof: run e2e | ✓ GET /api/saude › responde 405 a DELETE

**C6** - `HEAD /api/saude` answers `200` with an empty body (AC 4)
Proof: run e2e | ✓ GET /api/saude › responde HEAD com 200 sem corpo

**C7** - `pnpm gates` exits `0`, its `playwright` gate running `e2e/saude.spec.ts` (AC 5)
Proof: `pnpm gates`

## Coverage

| Set (size) | Member -> proof | Unproven |
| --- | --- | --- |
| `GET /api/saude` statuses (2) | 200 C1 · 405 C5 | - |
| methods without handler (4) | `POST` C5 · `PUT` C5 · `PATCH` C5 · `DELETE` C5 | - |
| framework-provided method named by AC 4 (1) | `HEAD` C6 | - |
| AC 1 examples (3) | no cookie/auth C2 · `?x=1` C2 · extra key `versao` C1 (`toStrictEqual`) | - |
| one-way doors in `Landing` (1) | path and body `{"status":"ok"}` C1 | - |
| AC 5 mutant (1) | body `{"status":"OK"}` makes C1 fail and `pnpm gates` exit `1` (run by hand while building) | - |

## Swept

- validation: n/a - the route reads no input; query and headers are ignored (C2)
- failure modes: n/a - nothing to save or roll back; the answer is constant
- idempotency: C1 - GET is constant and stores nothing
- authorization: C2 - anyone, no authentication (plan assumption)
- concurrency: n/a - no shared state
- data lifecycle: n/a - nothing persists
- dependency failure: n/a - no dependency yet (database and storage are out of scope)
- state transitions: n/a - no state
- observability: n/a - no logging requirement in the plan
- caching: C3, C4 - generated per request, `no-store`

## Handoff

- **Settled mid-build:** none
- **Dispatched:** Verifier at `d7f95c1` - returned (PASS)
- **Boundary:** C1-C7 closed at `d7f95c1`
- **Abandoned:** none
- **Walked:** n/a - no screen
