# F0 Fundação - Saúde

**Approved**: 2026-12-06 - user: "Aprovado"

> Build this with **tlc-implement**. Every criterion becomes a check with a proof; nothing under
> the open questions is settled while building.

## Problem

O app não tem nenhuma rota de API: quem quer saber se um servidor do leafen está no ar e executando
código só tem a página inicial, que é HTML para gente e não diz nada a uma máquina. E o laço do
Implementador (`.specs/features/f0-implementador/plan.md`, critério 15) não tem uma issue de prova:
sem um plano aprovado pequeno o bastante para o agente construir sozinho, ninguém vê o ciclo
issue → PR de `claude[bot]` → `gates` e `commits` verdes → merge acontecer uma vez de ponta a ponta.
A fonte não traz número a medir.

Quando isto sair, `GET /api/saude` num servidor do leafen responde `200` com `{"status":"ok"}`,
gerado na hora pela requisição, e o PR que o traz é o primeiro escrito só por `claude[bot]`.

## Shape

Reusa o App Router do Next.js como vem: o roteamento, o `405` para métodos sem handler e o `HEAD` e
`OPTIONS` automáticos são do framework, sem código próprio. Não há regra que mude um resultado - a
resposta é constante -; o que a prova é um teste dentro de `pnpm gates`, no gate `playwright`, que
fala com o servidor que `next build && next start` sobe (`playwright.config.ts`).

1. `GET /api/saude` -> App Router do Next.js (exists) - roteia para o handler de `app/api/saude`
2. handler de `/api/saude` (new) - espera a requisição (`await connection()`, para o build não
   pré-renderizar a rota) e monta a resposta
3. out: `200`, corpo `{"status":"ok"}`, `Cache-Control` com `no-store`; nada persiste

```mermaid
sequenceDiagram
    participant C as Cliente
    participant N as App Router (exists)
    participant H as handler /api/saude (new)
    C->>N: 1. GET /api/saude
    N->>H: 2. roda o handler na requisição
    H-->>C: 3. 200 {"status":"ok"}, Cache-Control: no-store
```

**Changes underneath**

| Front | What changes |
| --- | --- |
| domain | nada - nenhum termo muda de sentido |
| stored data | nada a migrar |
| readers | a issue de prova do Implementador cita este plano (critério 15 de `f0-implementador`); nenhum outro leitor hoje |

Data: none - a rota não lê nem grava nada; o app ainda não tem banco nem armazenamento.

## Surface

| Route | In | Out | Status | Who |
| --- | --- | --- | --- | --- |
| `GET /api/saude` | nada (query e cabeçalhos ignorados) | `{"status":"ok"}`, `Content-Type: application/json`, `Cache-Control` com `no-store` | `200`; `405` para métodos sem handler (`POST`, `PUT`, `PATCH`, `DELETE`) | anyone - sem autenticação |

## Landing

| One-way door | Literal shape | Alternative rejected |
| --- | --- | --- |
| 1. caminho e corpo da rota | `GET /api/saude` → `200` `{"status":"ok"}`; um monitor ou o healthcheck de uma plataforma que aponte para cá passa a depender do caminho e do corpo | `/api/health` ou `/healthz` - o dono escolheu `GET /api/saude` no plano do Implementador ("Rota GET /api/saude (Recommended)") |

- Nothing else in this change is hard to reverse

## Criteria

### S1: `GET /api/saude` responde que o servidor está no ar (P1)

Uma requisição a `/api/saude` num servidor `next start` recebe `200` com `{"status":"ok"}`, gerado na hora.

**Acceptance Criteria**

1. WHEN anyone sends `GET /api/saude` THEN the system SHALL answer status `200` with a body whose JSON is exactly `{"status":"ok"}` - one key, `status`, with the string `ok` - and a `Content-Type` header that starts with `application/json`
   - sem cookie nem `Authorization` → `200` `{"status":"ok"}`; `GET /api/saude?x=1` → o mesmo `200` e o mesmo corpo
   - um corpo `{"status":"ok","versao":"0.1.0"}` → falha: nenhuma chave além de `status`
2. The response to `GET /api/saude` SHALL carry a `Cache-Control` header whose value contains `no-store`
3. The route SHALL run its handler on every request and SHALL NOT be prerendered at build: after `next build`, `/api/saude` SHALL be absent from the `routes` of `.next/prerender-manifest.json`
   - um handler que só devolve `Response.json({ status: "ok" })`, sem `await connection()` → falha: com `cacheComponents: true` o build pré-renderiza a rota e ela aparece no manifesto
4. IF a request to `/api/saude` uses `POST`, `PUT`, `PATCH` or `DELETE` THEN the system SHALL answer `405`
   - `POST /api/saude` com corpo `{}` → `405`; `HEAD /api/saude` → `200` sem corpo (o framework responde `HEAD` com o `GET`)
5. The repository SHALL have a test inside `pnpm gates` that requests `/api/saude` from the server that `next build && next start` serves and fails if criteria 1, 2 or 4 stop holding, and `pnpm gates` SHALL exit `0`
   - o handler trocado para responder `{"status":"OK"}` → o teste falha e `pnpm gates` sai `1`

## Out of scope

| Excluded | Why |
| --- | --- |
| Apontar o healthcheck do Railway para `/api/saude` | fatia Railway; ela decide se usa esta rota |
| Conferir banco, armazenamento ou outro serviço antes de responder `ok` | não existem ainda (Postgres entra na F2); quem os criar decide se a saúde passa a olhar para eles |
| Versão, commit ou horário no corpo | o corpo combinado é `{"status":"ok"}` (assumption do plano do Implementador, confirmada pelo dono) |
| Limite de taxa | o app não tem nenhum; a rota é constante e não toca em nada |
| Link ou menção à rota na página inicial | a home segue como está (`e2e/home.spec.ts` exige zero `a`) |
| Construir este plano fora do laço (sessão local, commit do dono) | é a issue de prova do critério 15 de `f0-implementador`: o PR precisa ter só commits de `claude[bot]` |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Pré-renderizada no build ou gerada a cada requisição | a cada requisição (`await connection()`), com `Cache-Control` contendo `no-store` | user: "A cada requisição (Recommended)" | y |
| Quem pode chamar | qualquer um, sem autenticação | a resposta não carrega dado nenhum, e um healthcheck de plataforma não se autentica | n |
| Métodos além de `GET` | o comportamento do Next.js: `405` para `POST`, `PUT`, `PATCH` e `DELETE`; `HEAD` responde com o `GET`; `OPTIONS` responde `204` com `Allow` | é o que o App Router já faz sem código; nenhum outro método tem uso aqui | n |
| Onde fica o teste da rota | no gate `playwright`, contra `next start` | é o gate que fala com o servidor de produção; um teste do handler isolado no Vitest não prova o roteamento nem a não pré-renderização | n |

**Open questions:** none - all resolved or logged above.

## Differences from the source

None - the product matches the source

## Sources

- `.specs/features/f0-implementador/plan.md`, critério 15 e a assumption "O que a issue de prova pede" (user: "Rota GET /api/saude (Recommended)") - binding - rota `GET /api/saude`, status `200`, corpo `{"status":"ok"}`, plano próprio aprovado pelo dono e construído pelo agente
- `next.config.ts` (`cacheComponents: true`) e `playwright.config.ts` (`next build && next start`, porta 3100) - o que faz a rota ser pré-renderizada sem `connection()` e onde o teste a alcança
- Next.js, docs de Route Handlers e `connection()` (`vercel/next.js` canary), lidos via Context7 em 06/12/2026 - com Cache Components um `GET` sem dado de requisição é pré-renderizado no build; `connection()` o leva para a requisição; `405` para método sem handler, `HEAD` pelo `GET`, `OPTIONS` automático
