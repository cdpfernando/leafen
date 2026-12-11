# F4 Pré-triagem

**Approved**: 2026-12-10 - user: "Aprovado o plano da F4"

> Build this with **tlc-implement**. Every criterion becomes a check with a proof; nothing under
> the open questions is settled while building.

## Problem

O PRD promete que a IA faz a pré-triagem antes de o cliente ver as fotos (§2, objetivo 2) e que a
fotógrafa filtra as sinalizadas antes de publicar (§10, item 2). Hoje a página de um trabalho da F3
mostra as prévias na ordem do nome e nada mais: num trabalho de até 300 fotos, achar as desfocadas e
as de olhos fechados é olhar foto por foto. A F5 desenha a publicação sem o filtro que vem logo
antes dela, e a F9 não tem o custo por foto que o PRD §8 manda tirar do spike F1, que estava previsto
para os dias 1 e 2 e não rodou. Nada foi lançado, então não há número medido; o volume vem da F3 (até
300 fotos por trabalho, o critério de aceite usa 50), e como a primeira fotógrafa descarta fotos hoje
também não foi medido (PRD §11). Hoje é 09/12, o dia 7 da janela; o roadmap dava à F4 o dia 6.

Quando isto sair, a fotógrafa usa "Fazer pré-triagem" num trabalho em rascunho, confirma, e cada
prévia pronta ainda sem resultado vai, com a página aberta, a um motor de IA que responde se ela está
desfocada e se alguém está de olhos fechados. Os cartões ganham "Desfocada" e "Olhos fechados", e um
filtro com contagens leva às "Sinalizadas", de onde ela apaga o que não quer publicar. Nada é
escondido nem apagado pela IA, e o cliente nunca vê sinal nenhum. O ADR do spike F1 diz qual motor é
o padrão, com que limiar e a que custo por foto.

## Shape

Reusa a página do trabalho da F3 (`job-workspace.tsx`, o limite de envios simultâneos, o "Apagar" da
AD-042), a porta do `proxy.ts` para toda rota sob `/dashboard/jobs/<id>` (sessão, posse, `draft`), a
fronteira de armazenamento (`lib/storage.ts`) para ler a prévia, o padrão de substituto HTTP fora do
app do door 5 da F3 (AD-044), e o Postgres com Drizzle e migração nova (AD-033). As regras que mudam
um resultado - conferir foto pronta e sem resultado, validar a resposta do motor, gravar só uma vez,
aplicar o limiar de cada motor, decidir em que filtro cada foto entra e contar cada filtro - vivem em
módulos TypeScript sem React, chamados pela rota, pela página e pelo componente, e testados no gate
`vitest` contra PGlite e contra o substituto do motor (door 4); o gate `playwright` sobe `next start`
com o substituto e percorre a página a 1280 px e a 360 px.

1. página do trabalho (exists) - "Fazer pré-triagem" abre a caixa de confirmação com o número de
   fotos `ready` sem resultado; confirmada, pede `POST /dashboard/jobs/<id>/photos/<photoId>/triage`
   (new) de cada uma, no máximo 3 por vez; antes, `proxy.ts` (exists) confere a sessão e que o
   trabalho é da sessão e está em `draft`, ou responde `404`
2. módulo de triagem (new) - confere que a foto é desse trabalho (`404`) e está `ready` (`409`); se a
   foto já tem resultado, responde o gravado sem chamar o motor; se o ambiente não tem motor,
   responde `{triaged: false}`
3. fronteira de armazenamento (exists) - lê a `preview.jpg` da foto (ou a `triage.jpg` do door 5,
   onde o ADR pedir)
4. fronteira do motor (new, door 2) - manda a imagem ao motor do `TRIAGE_ENGINE` do ambiente: o Jev
   por `fetch` ou o Claude Haiku 5.5 pelo SDK da Anthropic (door 3), ou ao substituto dos gates
   (door 4); uma tentativa, até 20 s; devolve duas probabilidades de 0 a 1 ou nada
5. módulo de triagem (new) - grava as quatro colunas só se a foto ainda não tem resultado (door 1),
   relê o gravado, aplica o limiar de cada sinal do motor gravado (módulo de limiares, new) e
   responde `{triaged: true, blurry, eyesClosed}`
6. página do trabalho (exists) - troca "Triando" pelos sinais ou por "Sem triagem"; o módulo de
   filtro (new) decide em que filtro cada cartão entra e conta cada um, no render do servidor de
   `GET /dashboard/jobs/<id>?filter=` e no navegador enquanto as respostas chegam
7. out: as colunas de triagem em `photo`, que a F5 não lê; os sinais e o filtro, só no painel; o
   custo por foto no ADR, que a F9 lê

```mermaid
sequenceDiagram
    participant B as página do trabalho (exists)
    participant P as proxy.ts (exists)
    participant T as módulo de triagem (new)
    participant DB as Postgres (door 1)
    participant S as fronteira de armazenamento (exists)
    participant M as fronteira do motor (door 2)
    participant E as Jev, Claude ou substituto (doors 3 e 4)
    B->>P: 1. POST .../photos/<photoId>/triage
    alt trabalho não é dela, não existe ou não está em draft
        P-->>B: 1. 404
    end
    P->>T: 1. sessão válida e trabalho dela em draft
    T->>DB: 2. a foto é desse trabalho, está ready, já tem resultado?
    alt não é desse trabalho
        T-->>B: 2. 404
    else não está ready
        T-->>B: 2. 409 photo_not_ready
    else já tem resultado
        T-->>B: 2. o resultado gravado
    else ambiente sem motor
        T-->>B: 2. triaged false
    end
    T->>S: 3. lê preview.jpg
    T->>M: 4. triagem da imagem
    M->>E: 4. uma chamada, até 20 s
    alt erro, tempo esgotado ou fora do formato
        M-->>T: 4. nada
        T-->>B: 4. triaged false, nada gravado
    else duas probabilidades de 0 a 1
        T->>DB: 5. grava se triaged_at ainda é nulo, relê
        T-->>B: 5. triaged true, blurry e eyesClosed pelo limiar
    end
    B->>B: 6. sinais, contagens e filtro
```

**Changes underneath**

| Front | What changes |
| --- | --- |
| domain | nasce a Pré-triagem (`triage`) de uma `photo`: duas probabilidades, o motor e o momento, gravados uma vez. `photo.status` não muda de sentido: uma foto sem triagem segue "pronta", e a F5 não lê nada de triagem |
| stored data | nada a migrar: `photo` ganha quatro colunas nulas numa migração nova, e as fotos que já existem ficam "sem triagem" |
| readers | a página do trabalho ganha o botão, os rótulos dos cartões e o filtro (critérios 16 a 31); a Server Action "Apagar foto" passa a voltar com o filtro (critério 28); o `playwright.config.ts` e o `vitest` sobem o substituto do motor (door 4); `next.config.ts` não passa a exigir variável de motor (critério 11); `GET /api/saude` não muda; a F5 e a F9 entram em `Out of scope` |

```mermaid
erDiagram
    photographer ||--o{ job : "é dona de"
    job ||--o{ photo : "contém"
```

New: nenhuma entidade nem relação; quatro colunas em `photo` (door 1) e, onde o ADR pedir, o objeto
`triage.jpg` de cada foto no R2 (door 5). One-way constraints: as quatro colunas nulas juntas ou
preenchidas juntas, as probabilidades de 0 a 1 e `triage_engine` preso à lista (door 1).

```mermaid
stateDiagram-v2
    [*] --> sem_triagem : a foto fica ready
    sem_triagem --> triando : Fazer pré-triagem confirmado
    triando --> triada : o motor responde e o resultado é gravado
    triando --> sem_triagem : o motor falha, estoura 20 s, responde fora do formato, ou a página fecha
    triada --> triada : novo pedido devolve o gravado, sem motor
    sem_triagem --> [*] : Apagar foto ou Apagar trabalho
    triada --> [*] : Apagar foto ou Apagar trabalho
```

## Surface

| Route | In | Out | Status | Who |
| --- | --- | --- | --- | --- |
| `POST /dashboard/jobs/<id>/photos/<photoId>/triage` (route handler, JSON) | nada | `{triaged: true, blurry, eyesClosed}` (booleanos, o limiar já aplicado) ou `{triaged: false}`; erro `{error: "<code>"}` | `200`; `409` `photo_not_ready`; `404` para trabalho de outra fotógrafa, inexistente, fora de `draft` ou id que não é uuid (`proxy.ts`), e para `photoId` que não é uuid, não existe ou não é desse trabalho; `303` `/login` sem sessão válida | a dona do trabalho |
| `GET /dashboard/jobs/<id>` | cookie; `filter` opcional: `flagged`, `blurry`, `eyes_closed` ou `untriaged` | a página do trabalho, com a grade filtrada; sem `filter` ou com outro valor, todas | `200`; `404` e `303` `/login` como na F3 | a dona do trabalho |
| Server Action "Apagar foto" (na página do trabalho) | os ids do trabalho e da foto, e o `filter` da página | nada | `303` `/dashboard/jobs/<id>?filter=<o mesmo>`, ou sem `filter` quando a página não tinha um; o resto como na F3 | a dona do trabalho |

## Landing

| One-way door | Literal shape | Alternative rejected |
| --- | --- | --- |
| 1. schema | numa migração nova em `drizzle/`, `photo` ganha `blurry_probability` real null, `eyes_closed_probability` real null, `triage_engine` text null e `triaged_at` timestamptz null, com CHECK `photo_triage_all_or_none`: as quatro nulas ou as quatro preenchidas; CHECK `photo_triage_engine_known`: `triage_engine in ('jev', 'vision_llm')`; CHECK `photo_triage_probability_range`: cada probabilidade `between 0 and 1`. O resultado grava com `update photo set ... where id = $1 and triaged_at is null` e é relido em seguida | guardar só os booleanos - mudar o limiar ou o motor depois exigiria chamar o motor de novo e pagar outra vez (Key decision 2 do desenho); tabela `photo_triage` à parte - uma linha por foto no máximo, e a F3 já apaga `photo` com cascata; `photographer.auto_triage` - a AD-046 tirou a configuração da conta |
| 2. motor por ambiente | `TRIAGE_ENGINE` = `jev` ou `vision_llm`; `jev` lê `TYPESAFE_API_KEY` e fala com `POST <base>/v1/systemone` com `Authorization: Bearer`, a base e o cabeçalho de imagem experimental registrados no ADR; `vision_llm` lê `ANTHROPIC_API_KEY` e chama a Messages API com o modelo `claude-haiku-5-5`, a imagem em base64 e a saída por `output_config.format` com `{blurry: number, eyesClosed: number}`; `TRIAGE_ENDPOINT`, quando existe, troca a base dos dois (só nos gates, door 4); `triage_engine` grava o valor de `TRIAGE_ENGINE`; os limiares ficam num módulo do código, por motor e por sinal, com os valores do ADR | escolher o motor por conta ou por trabalho - a fotógrafa não tem como avaliar motores, e o PRD §5.3 põe a escolha no spike; um motor só no app - o PRD §5.3 compromete as duas implementações |
| 3. dependência | `@anthropic-ai/sdk` em `dependencies`; o Jev por `fetch`, sem dependência | o cliente HTTP à mão para a Anthropic - o SDK é o caminho oficial e já traz tempo esgotado, erros tipados e saída estruturada; um SDK do Jev - não há um oficial em TypeScript nos resultados consultados |
| 4. substituto dos gates (AD-044) | um servidor HTTP de teste no repositório, como o substituto do R2, que responde `POST /v1/systemone` e `POST /v1/messages` no formato de cada provedor; decide o resultado pelo conteúdo da imagem recebida, para os gates escolherem por foto entre sinalizar, não sinalizar, responder depois de 20 s, responder fora do formato ou `500`; guarda os bytes de cada imagem recebida para os testes conferirem; o `webServer` do Playwright o sobe com o PGlite e o do R2, e passa ao app `TRIAGE_ENGINE`, uma chave de teste e `TRIAGE_ENDPOINT`; o `vitest` o sobe em processo | substituto em processo dentro do app, como o desenho pedia - código de teste no caminho de produção, e o cliente HTTP real só seria provado em homologação (AD-044) |
| 5. cópia sem marca d'água (só onde o ADR pedir, critério 34) | a etapa da prévia da F3 também grava `photographers/<photographer_id>/jobs/<job_id>/photos/<photo_id>/triage.jpg`, do mesmo tamanho da prévia, sem marca d'água e sem metadados; o motor recebe essa cópia; nenhuma URL dela sai do servidor | mandar o original - passa de 1600 px e leva metadados (Key decision 4 do desenho); gerar a cópia na hora da triagem - leria o original de até 50 MB de novo a cada foto |
| 6. ADR do spike | `docs/adr/001-motor-pre-triagem.md`, com o conjunto, os números por motor, sinal e imagem, os limiares, o custo por foto em R$ e a prova de retenção zero de cada provedor (critérios 1 a 5); a F9 lê dele o custo por foto | anotar os números no PR - a F9 e a próxima troca de motor não acham um PR fechado |

- Nothing else in this change is hard to reverse

## Criteria

### S1: o spike decide o motor padrão, com números (P1)

O ADR existe com o motor padrão, o limiar de cada sinal e o custo por foto, medidos num conjunto de
fotos livres rotuladas à mão.

**Acceptance Criteria**

1. The repository SHALL have `docs/adr/001-motor-pre-triagem.md` listing the spike set: about 30 free-licence photos of people, each with its source URL, licence and label (`desfocada`, `olhos fechados`, `fundo desfocado de propósito` or `boa`; a photo may carry both bad labels), with at least 8 `desfocada`, 8 `olhos fechados` and 5 `fundo desfocado de propósito`, and no photo of the set versioned in the repository
2. The ADR SHALL carry the owner's confirmation of every label in the owner's own words; the builder proposes each label by looking at the photo, and no label SHALL come from either engine under test (user: "Builder propõe, você confirma (Recommended)")
3. The ADR SHALL report, for each engine (`jev`, `vision_llm` with `claude-haiku-5-5`) and each signal, run through the app's engine boundary (door 2) on each photo's F3 preview with and without the watermark: the share of bad photos flagged, the share of flags that are false, the p95 time per photo, and the cost per photo in R$ with the exchange rate and its date; and, for `blurry`, the same shares for `sharp` `stats().sharpness` as the local baseline
4. The ADR SHALL record, for each provider, whether it guarantees in writing that it neither trains on the images nor keeps them past the response, with the link or agreement that shows it (AD-045)
5. The ADR SHALL name the default engine and the threshold of each engine for each signal by the rule of the design: an engine passes a signal when it flags at least 80% of the bad photos with at most 1 in 4 flags false, at p95 up to 5 s and up to R$ 0,017 per photo, and passes only with the guarantee of criterion 4; if both pass, the cheaper wins; and SHALL say which of criteria 34 to 36 applies
   - watermark tira 11 pontos do acerto de `eyes_closed` → critério 34 vale; tira 10 → não vale; `sharp` sinaliza 80% das desfocadas com 1 em 4 falsas → critério 35 vale
6. IF no engine passes any signal, or no engine that passes has the guarantee of criterion 4 THEN the builder SHALL stop after the ADR and bring the decision to the owner, building none of S2 to S5

### S2: o motor responde atrás de uma fronteira, e os gates rodam sem provedor (P1)

As duas implementações e o substituto dos gates; a falha do motor nunca grava nada.

**Acceptance Criteria**

7. WHERE `TRIAGE_ENGINE` is `vision_llm` and `ANTHROPIC_API_KEY` has a value, the engine boundary SHALL send one Messages API request with model `claude-haiku-5-5`, the image as a base64 JPEG and the structured output `{blurry, eyesClosed}`, and SHALL return both numbers as the probabilities
8. WHERE `TRIAGE_ENGINE` is `jev` and `TYPESAFE_API_KEY` has a value, the engine boundary SHALL send one `POST /v1/systemone` with `Authorization: Bearer <key>`, the image as the ADR records, and two `noul` questions, and SHALL return `answers.<name>.noul` of each as the probability
9. IF the engine answers outside 2xx, the connection fails, no answer arrives within 20 s, or the answer lacks a probability or carries one outside 0 to 1 THEN the boundary SHALL return no result after that one attempt, with no retry, and nothing SHALL be recorded
   - `500` → nada gravado, uma chamada só; resposta aos 21 s → nada gravado; `{blurry: 0.4}` sem `eyesClosed` → nada; `eyesClosed: 1.2` → nada; `blurry: 0` e `eyesClosed: 1` → aceito
10. The image the engine receives SHALL be byte for byte the photo's "preview.jpg" (or its "triage.jpg" where criterion 34 applies), never the `original`
    - foto de 6000×4000 com GPS → o motor recebe 1600×1067 sem EXIF nem GPS
11. IF `TRIAGE_ENGINE` is absent or not `jev` nor `vision_llm`, or the key of the engine it names is absent or empty THEN `next start` SHALL serve normally and the environment SHALL count as having no engine (criteria 15 and 17)
    - sem `TRIAGE_ENGINE` → serve, sem motor; `TRIAGE_ENGINE=vision_llm` sem `ANTHROPIC_API_KEY` → serve, sem motor; `TRIAGE_ENGINE=claude` → serve, sem motor
12. The repository SHALL have `pnpm gates` exit `0` on a clone with no provider key, with the criteria of S2, S3 and S4 exercised through the substitute of door 4 over HTTP

### S3: a fotógrafa pede a triagem e cada foto ganha o resultado (P1)

"Fazer pré-triagem" tria as fotos prontas sem resultado, uma requisição por foto, com a página
aberta; o resultado é gravado uma vez.

**Acceptance Criteria**

13. WHEN the photographer opens a job in `draft` that has at least one `ready` photo without a result, in an environment with an engine, and no triage is running on the page THEN the page SHALL show "Fazer pré-triagem"
    - 3 fotos `ready`, 1 já triada → o botão aparece; todas triadas → não aparece; só fotos `uploading` e `failed` → não aparece
14. WHEN she uses "Fazer pré-triagem" THEN the page SHALL show the box "Fazer pré-triagem de <n> fotos?", `n` the `ready` photos of the job without a result, with "As prévias com marca d'água, nunca os originais, são enviadas a um serviço de IA externo, que não as guarda nem treina com elas.", "Cancelar" and "Fazer pré-triagem"; "Cancelar" SHALL close it with no request sent (user: "Caixa de confirmação (Recommended)")
    - 1 foto → "Fazer pré-triagem de 1 foto?"
15. WHILE the environment has no engine (criterion 11), the page of a job with `ready` photos without a result SHALL show "Pré-triagem indisponível neste ambiente" in place of the button, and send no triage request
16. WHEN she confirms THEN the page SHALL request `POST /dashboard/jobs/<id>/photos/<photoId>/triage` once for each `ready` photo of the job without a result at that moment, at most 3 at a time, show "Triando" on each card until its answer, show "Pré-triagem: <feitos> de <total>" while it runs, ask the browser to confirm before leaving while it runs, and SHALL not triage a photo that becomes `ready` after the confirmation (user: "Prontas sem resultado; novas pedem botão de novo (Recommended)")
    - 5 prontas sem resultado e um lote de envio em curso → 5 pedidos; a 6ª foto que fica pronta depois → sem pedido, e o botão volta ao fim com "Fazer pré-triagem"
17. WHEN the route receives a request for a `ready` photo of the job without a result, in an environment with an engine THEN it SHALL call the engine once, record `blurry_probability`, `eyes_closed_probability`, `triage_engine` (the value of `TRIAGE_ENGINE`) and `triaged_at`, and answer `200` `{triaged: true, blurry, eyesClosed}`, each `true` when its probability is equal to or above that engine's threshold for that signal; in an environment with no engine it SHALL answer `200` `{triaged: false}` and call nothing
    - limiar 0,7: 0,7 → `true`; 0,69 → `false`
18. WHEN the route receives a request for a photo that already has a result THEN it SHALL not call the engine and SHALL answer `200` `{triaged: true, blurry, eyesClosed}` from the stored probabilities and the thresholds of the stored `triage_engine`
19. IF two requests for the same photo without a result run at the same time THEN the stored result SHALL be the one written first, the second write SHALL change nothing, and both SHALL answer the stored result (door 1: `update ... where triaged_at is null`, then a read)
    - duas abas, o motor responde 0,9 a uma e 0,1 à outra → as duas respostas e a linha com o 0,9 que gravou primeiro
20. IF the engine returns no result (criterion 9) THEN the route SHALL answer `200` `{triaged: false}`, record nothing, and the card SHALL show "Sem triagem"
21. IF the photo is `uploading` or `failed` THEN the route SHALL answer `409` `{error: "photo_not_ready"}` and call nothing
22. IF the request names a job of another photographer, a job or photo that does not exist, an id that is not a uuid, a photo of another job, or a job not in `draft` THEN the route SHALL answer `404`, read no image and call nothing
    - foto do trabalho B pedida pelo trabalho A da mesma fotógrafa → `404`; trabalho com `status` `in_selection` gravado direto no banco → `404`
23. The route and every page of this feature SHALL carry no probability: only the booleans of criterion 17 leave the server
24. WHEN a threshold changes in the thresholds module THEN the next read SHALL flag every stored photo by the new threshold, with no engine call and no row written
    - foto gravada com 0,65 e limiar de 0,7 para 0,6 → passa a "Desfocada" na próxima carga
25. IF the page closes during a run THEN the photos not yet answered SHALL stay without a result, and "Fazer pré-triagem" on the next visit SHALL count and triage only them

### S4: os sinais e o filtro na grade (P1)

A fotógrafa vê os sinais nos cartões, filtra e apaga de dentro do filtro.

**Acceptance Criteria**

26. WHILE no photo of the job has a result and no triage runs on the page, the job page SHALL show the grid of F3 with no filter, no triage label and no change (user: "Depois da primeira triagem (Recommended)")
27. WHILE at least one photo of the job has a result, or a triage runs on the page, the page SHALL show the filter "Todas (<n>)", "Sinalizadas (<n>)", "Desfocadas (<n>)", "Olhos fechados (<n>)" and "Sem triagem (<n>)": Todas counts every photo of the job in any status; Sinalizadas, every photo with a result and at least one signal, once; Desfocadas and Olhos fechados, every photo with that signal; Sem triagem, every `ready` photo with no result (user: "Só fotos prontas sem resultado (Recommended)")
    - 10 fotos: 1 `uploading`, 1 `failed`, 5 triadas (2 só desfocadas, 1 só olhos fechados, 1 com os dois, 1 sem sinal) e 3 prontas sem resultado → Todas 10, Sinalizadas 4, Desfocadas 3, Olhos fechados 2, Sem triagem 3
28. WHEN she chooses a filter THEN the page SHALL show `/dashboard/jobs/<id>?filter=flagged|blurry|eyes_closed|untriaged` with only those photos in the natural order of F3 and record nothing; "Todas" SHALL show the page with no `filter`; "Apagar foto" used inside a filter SHALL answer `303` to the same filter, where the card is gone and every count that held it drops by one
29. IF `filter` has any other value THEN the page SHALL answer `200` with every photo, as "Todas"
    - `?filter=FLAGGED` → todas; `?filter=` → todas
30. WHILE the chosen filter has no photo, the grid SHALL show "Nenhuma foto neste filtro."
31. WHILE the page shows the filter, each card SHALL show "Desfocada", "Olhos fechados" or both when flagged, nothing more when triaged without signal, "Triando" while its request runs, and "Sem triagem" when `ready` without a result and not running; `uploading` and `failed` cards SHALL keep their F3 states and appear only in "Todas"
32. WHEN an answer arrives during a run THEN the card's label and every count SHALL change on the page with no reload
33. WHEN the PR of this feature is ready to merge into `develop` THEN it SHALL carry captures of the job page at 1280 px and at 360 px with the button, the confirmation box, a run in progress, the filter with signals, an empty filter and "Pré-triagem indisponível neste ambiente", saved under `.specs/features/f4-pre-triagem/captures/` (AD-035), with the owner's approval in the owner's own words; at 360 px no page of this feature SHALL scroll sideways

### S5: o que o ADR escolher vale, e a prova em homologação (P1)

Os ramos que o desenho já decide, aplicados conforme o ADR, e o lote real.

**Acceptance Criteria**

34. WHERE the ADR finds that the watermark takes more than 10 points off the hit rate of a signal, the preview step of F3 SHALL also write "triage.jpg" under the photo's prefix (door 5), with the preview's size, no watermark and no metadata, the engine SHALL receive it instead of "preview.jpg", "Apagar foto" SHALL delete it with the photo's other objects, and no response SHALL carry a URL to it
35. WHERE the ADR finds that `sharp` `stats().sharpness` passes `blurry`, the system SHALL compute `blurry_probability` locally with the mapping and threshold the ADR records, and the engine SHALL be asked only `eyes_closed`
36. WHERE the ADR drops a signal from v1, the commit that applies the ADR SHALL remove its label, its filter, its column and its criteria, and amend this plan in the same commit (AD-033 allows rewriting the migration)
37. WHEN in `homologacao`, with the ADR's engine and its key, the photographer uploads a job of 50 free-licence photos whose labels the owner confirmed, and uses "Fazer pré-triagem" THEN "Sinalizadas" SHALL hold at least 80% of the photos labelled `desfocada` and at least 80% of those labelled `olhos fechados`, and she SHALL delete one of them from that filter, the card gone and the counts down by one

## Out of scope

| Excluded | Why |
| --- | --- |
| O cliente ver sinais; a F5 ler as colunas de triagem | Key decision 1 do desenho; para a F5, uma foto triada e uma sem triagem são iguais |
| Esconder uma foto do cliente sem apagá-la | o dono decidiu que excluir é o "Apagar" da F3 |
| Sinais além de desfocada e olhos fechados | PRD §5.3 |
| Mostrar a probabilidade na tela | Boundary do desenho; só os booleanos saem do servidor (critério 23) |
| Triar fora de `draft` | Boundary do desenho; o `proxy.ts` responde `404` |
| Triar de novo uma foto que já tem resultado | Key decision 3 do desenho; cada chamada custa |
| Triagem automática ao abrir o trabalho ou ao terminar a prévia; a configuração `auto_triage` | AD-046 |
| Fila ou processo em segundo plano | a F3 decidiu que a página fica aberta (AD-024) |
| Telas novas no Stitch | o dono aprova capturas do build (critério 33) |
| Trocar o modelo do `vision_llm` sem trocar o valor do motor | o limiar vale para o modelo medido; outro modelo pede um valor novo em `triage_engine` e um ADR |
| `GET /api/saude` consultar o motor | `Unchanged` do desenho |
| Limite de requisições na rota de triagem | só a dona chama, logada, e cada foto paga uma vez (critério 18) |
| As variáveis do motor em `producao` | entram com a promoção para `master`, com a garantia da AD-045 em vigor (open questions) |
| O custo por foto na F9 | a F9 lê do ADR (door 6) |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Corte da F4 em planos | um plano só, o spike como S1 e os ramos que o desenho decide escritos como critérios condicionais (34 a 36) | user: "Um plano, spike como S1 (Recommended)" | y |
| LLM de visão do spike e da implementação `vision_llm` | Claude Haiku 5.5 (`claude-haiku-5-5`) pela API da Anthropic, saída estruturada | user: "Claude Haiku 5.5 (Recommended)" | y |
| Rótulos do conjunto do spike e do lote de homologação | o builder propõe olhando cada foto, o dono confirma ou corrige; nenhum rótulo vem dos motores testados | user: "Builder propõe, você confirma (Recommended)" | y |
| Substituto dos gates | servidor HTTP fora do app, como a F3 (door 4) | user: "Servidor HTTP, como a F3 (Recommended)" (AD-044) | y |
| Termos do provedor | só com garantia escrita de retenção zero e sem treino (AD-045) | user: "Como escrito: só com ZDR" | y |
| O que entra em "Sem triagem" | só as fotos `ready` sem resultado | user: "Só fotos prontas sem resultado (Recommended)" | y |
| Como a triagem começa | só por "Fazer pré-triagem" na página do trabalho; não há `auto_triage` | user: "Mudar o fluxo para fazer a triagem apenas se o usuario escolher através de um botao..." e "Sai: só o botão (Recommended)" (AD-046) | y |
| Confirmação antes de triar | a caixa do critério 14, com o aviso de que as prévias vão a um serviço de IA externo | user: "Caixa de confirmação (Recommended)"; o aviso substitui o da seção da Marca, user: "Sim, com o que sai (Recommended)" | y |
| O que o botão tria | as fotos `ready` sem resultado no momento da confirmação; as que ficam prontas depois pedem o botão de novo | user: "Prontas sem resultado; novas pedem botão de novo (Recommended)" | y |
| Quando a grade mostra sinais e filtro | depois da primeira foto triada ou durante uma triagem | user: "Depois da primeira triagem (Recommended)" | y |
| Ambiente sem motor | o app sobe e serve; no lugar do botão, "Pré-triagem indisponível neste ambiente" | era o default tomado no desenho para a seção da Marca, trazido para o botão | n |
| Tempo esgotado e nova tentativa | 20 s por chamada, uma tentativa, sem retry; a próxima "Fazer pré-triagem" pede de novo | o spike aceita até 5 s de p95; repetir uma chamada que o provedor talvez tenha processado paga duas vezes | n |
| Triagens simultâneas | no máximo 3 pedidos de triagem por vez na página, à parte dos 3 envios da F3 | mesmo limite da F3; a triagem lê só a prévia | n |
| Códigos de erro da rota | `409` `photo_not_ready`; `404` sem corpo novo, como a F3 | o desenho só dá os status; segue a forma `{error: "<code>"}` da F3 | n |
| Textos sem captura | "Fazer pré-triagem", "Fazer pré-triagem de <n> fotos?", "Pré-triagem: <feitos> de <total>", "Triando", "Sem triagem", "Desfocada", "Olhos fechados", "Nenhuma foto neste filtro.", "Pré-triagem indisponível neste ambiente" e o aviso do critério 14 | o desenho dá os rótulos dos cartões e dos filtros; o resto segue a voz das telas da F3 | n |
| Sair da página durante a triagem | o navegador pede confirmação antes de sair, como no lote de envio da F3 | uma triagem interrompida deixa fotos sem resultado (critério 25) | n |
| Composição do conjunto do spike | cerca de 30 fotos, pelo menos 8 desfocadas, 8 de olhos fechados e 5 retratos com fundo desfocado de propósito | o desenho pede "cerca de 30" com as três categorias; 8 dão passo de 12,5 pontos no acerto | n |
| Lugar do ADR | `docs/adr/001-motor-pre-triagem.md` | `AGENTS.md` põe os ADRs em `docs/`; é o primeiro | n |
| Rota de triagem e filtro sob a porta da F3 | a rota fica sob `/dashboard/jobs/<id>`, e o `404` de posse e de `draft` vem do `proxy.ts` | é o que a F3 faz para envio e prévia | n |

**Open questions:**

- `blocks` - critério 6: a F4 só segue depois do ADR se algum motor que passa tiver a garantia escrita de retenção zero (AD-045). Pedir a retenção zero à Anthropic (e ao TypeSafe, se o Jev passar) é passo do dono, e pode levar mais que o dia
- `blocks go-live` - criar as contas e pôr `TRIAGE_ENGINE` e a chave do motor escolhido no serviço `leafen` de `homologacao` é passo do dono, como o R2; sem isso o critério 37 não se prova. Em `producao`, só com a promoção para `master`

## Differences from the source

| Source shows | Product shows | Confirmed |
| --- | --- | --- |
| Desenho F4, Key decision 5: "Nos gates, um substituto em processo responde sem rede" | um servidor HTTP de teste fora do app, que o app alcança por `TRIAGE_ENDPOINT` só nos gates (door 4) | y - AD-044 |
| Desenho F4, fatia `auto_triage`: a coluna `photographer.auto_triage`, a seção "Pré-triagem" na página Marca e `POST /dashboard/brand/triage` | nenhuma configuração na conta e nada na página Marca; o aviso de que as prévias vão a um serviço externo fica na caixa do critério 14 | y - AD-046 |
| Desenho F4, Key decision 6 e fatia triage: a página aberta pede a triagem de cada foto `ready` sem resultado, e de cada prévia que fica pronta, com `auto_triage` ligado; `409` com `auto_triage` desligado | a triagem só começa por "Fazer pré-triagem" confirmado, e só das fotos prontas naquele momento; a rota não tem o `409` de `auto_triage` | y - AD-046 |
| Desenho F4, fatia Filtro: "Sem triagem" no cartão com `auto_triage` ligado; grade da F3 com `auto_triage` desligado e nenhuma foto triada | "Sem triagem" e o filtro aparecem depois da primeira foto triada ou durante uma triagem (critérios 26 e 27) | y - AD-046 |

## Sources

- `.design/f4-pre-triagem.md` (confirmado por cdpfernando em 08/12/2026) - binding - problema, sucesso, Key decisions 1 a 6, estados e rotas de Motor, triage e Filtro, colunas de `photo`; as partes da fatia `auto_triage` e da Key decision 6 que a AD-046 substitui
- `docs/PRD.md` §2, §4, §5.3, §6, §8, §10 e §11 - objetivo, os dois sinais, as duas implementações, LGPD, custo por foto da F1 para a F9, critério de aceite 2
- `.specs/features/f3-trabalho-e-upload/plan.md` e o código da F3 (`proxy.ts`, `lib/photos.ts`, `lib/preview.ts`, `lib/storage.ts`, `app/(studio)/dashboard/jobs/[id]/`, `app/(studio)/job-actions.ts`, `scripts/s3-substitute.ts`) - porta de posse e `draft`, prévia sem metadados de até 1600 px, chave dos objetos, limite de 3 em voo, "Apagar" com `303`, substituto HTTP dos gates
- `.specs/STATE.md` - AD-009, AD-024, AD-033, AD-035, AD-042, AD-044, AD-045, AD-046
- `docs/ROADMAP.md` - F1 nos dias 1 e 2 (não rodou) e F4 no dia 6; a F4 nunca sai na ordem de corte
- TypeSafe System One via Context7 (`/maful/jev`, `/brainwires/jevwire`) em 09/12/2026 - `POST /v1/systemone`, `Authorization: Bearer`, `TYPESAFE_API_KEY`, perguntas `noul` com probabilidade de 0 a 1; um documento de pesquisa do `jevwire` diz que o Jev é só texto e JSON, o que contradiz a entrada de imagem experimental desde a 1.14 citada no desenho: é o risco que o spike resolve
- Claude API (skill `claude-api`, tabela de modelos de 03/11/2026) em 09/12/2026 - `claude-haiku-5-5` a US$ 0,10 por milhão de tokens de entrada e US$ 0,50 de saída, imagem em base64, saída estruturada por `output_config.format`; retenção de 30 dias por padrão e retenção zero só por acordo
