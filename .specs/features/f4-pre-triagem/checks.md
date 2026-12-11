# F4 Pré-triagem - checks

Build: `pnpm exec biome ci`; `pnpm exec tsc --noEmit`
Run unit: `pnpm exec vitest run tests/f4- --reporter=verbose`
Run e2e: `CI=1 WT_SESSION=1 pnpm exec playwright test e2e/f3- e2e/f4- --reporter=list`
Run adr: `node .specs/features/f4-pre-triagem/verify-f4.ts adr`
Run captures: `node .specs/features/f4-pre-triagem/verify-f4.ts captures`
Run homologacao: `node .specs/features/f4-pre-triagem/verify-f4.ts homologacao`
Plan: `.specs/features/f4-pre-triagem/plan.md`

47 checks in 5 slices · 6 one-way doors · 2 open, of which 1 blocks (C5 and C8 wait for the written zero-retention guarantee of AD-045; with C8 red the build stops after the ADR, AC 6) and 1 blocks go-live (C45 waits for `TRIAGE_ENGINE` and the key on the `leafen` service in `homologacao`)

The spike runs first: AC 3 measures the engines through the app's engine boundary (door 2) on the
previews of F3, so the boundary and its substitute (C9 to C12, C16 to C18) are built before the ADR,
and nothing of S3 to S5 is built until C8 is green (AC 6). The spike's rule and runner live in
`scripts/triage-spike-lib.ts` and `scripts/triage-spike.ts`; the photos of the set are downloaded to
`.specs/features/f4-pre-triagem/spike/`, never versioned (the `.gitignore` photo block covers them);
the confirmed labels go to `spike/labels.json` and every engine answer to `spike/results.json`, both
versioned. `verify-f4.ts adr` recomputes each number of the ADR from those two files and the rule.

The rules live in TypeScript modules under `lib/` and are proven by `vitest` (`tests/f4-*.test.ts`)
against PGlite with the migrations of `drizzle/`, the S3 substitute of F3 and the engine substitute
of door 4, both started in process. The page, the gestures and the HTTP contract are proven by
`playwright` (`e2e/f4-*.spec.ts`, and the `e2e/f3-*` tests that must stay green under criterion 26)
against `next start` with the substitutes started by the `webServer` of `playwright.config.ts`.
The captures of AC 33 are the build's own (no Stitch screen, `Out of scope`): there is no binding
capture, so no picture is judged against one; the owner approves them in their words.

## Checks

### S1 - o spike decide o motor padrão, com números

**C1** - `docs/adr/001-motor-pre-triagem.md` lists the spike set as a table of 25 to 35 photos of people ("about 30"), each with an `https` source URL, a licence among CC0, CC BY, CC BY-SA, Unsplash or Pexels, and labels from `desfocada`, `olhos fechados`, `fundo desfocado de propósito` and `boa` (`desfocada` and `olhos fechados` may go together), with at least 8 `desfocada`, 8 `olhos fechados` and 5 `fundo desfocado de propósito`; the table equals `spike/labels.json`; `git ls-files` lists no image under `.specs/features/f4-pre-triagem/spike/` (AC 1)
Proof: run adr | PASS C1 the spike set has 25 to 35 photos with source, licence and labels, at least 8 8 5
Proof: run adr | PASS C1 no photo of the spike set is versioned

**C2** - The ADR quotes the owner's confirmation of the labels in their words, and every correction they made; the commit that adds `spike/labels.json` precedes, in `git log`, the commit that adds `spike/results.json`, so no label came from an engine answer (AC 2)
Proof: run adr | PASS C2 the owner's confirmation of the labels is quoted
Proof: run adr | PASS C2 the labels were committed before any engine result

**C3** - The ADR has, for `jev` and `vision_llm` (`claude-haiku-5-5`), each of `blurry` and `eyes_closed`, with and without the watermark: the share of bad photos flagged, the share of flags that are false, the p95 time per photo and the cost per photo in R$ with the exchange rate and its date; and for `blurry` the two shares of `sharp` `stats().sharpness`; each value equals the one `verify-f4.ts` recomputes from `spike/results.json` and `spike/labels.json` at the ADR's thresholds (AC 3)
Proof: run adr | PASS C3 every share, p95 and cost of the ADR matches spike/results.json and spike/labels.json

**C4** - The spike runner sends each photo's F3 preview, made by `makePreview` with the watermark and without it, through the engine boundary of door 2, and stores each answer and its time in `results.json`; against the substitute of door 4 the bytes it receives for a photo are the two previews of that photo (AC 3)
Proof: run unit | ✓ tests/f4-spike.test.ts > spike > manda ao motor a prévia da F3 com e sem marca d'água pela fronteira

**C5** - The ADR records, for Anthropic and for TypeSafe, whether a written guarantee says the provider neither trains on the images nor keeps them past the response, each with a link or the name and date of the agreement (AC 4, AD-045)
Proof: run adr | PASS C5 each provider has a recorded guarantee answer with its link or agreement

**C6** - The decision rule of AC 5: an engine passes a signal at a recall of at least 80% with at most 1 in 4 flags false, p95 at most 5 s, at most R$ 0,017 per photo and the guarantee of C5; if both pass, the cheaper is the default; criterion 34 applies when the watermark takes more than 10 points off a signal's recall (11 → applies, 10 → does not) and criterion 35 when `sharp` passes `blurry` (80% with 1 in 4 false → applies); recall 79,9% fails, 25% false passes, 25,1% fails, R$ 0,0171 fails (AC 5)
Proof: run unit | ✓ tests/f4-spike.test.ts > regra > um motor passa um sinal com 80% de acerto, 1 em 4 falsos, p95 de 5 s e R$ 0,017
Proof: run unit | ✓ tests/f4-spike.test.ts > regra > o mais barato que passa é o padrão e só com a garantia
Proof: run unit | ✓ tests/f4-spike.test.ts > regra > critério 34 com 11 pontos e não com 10, critério 35 quando o sharp passa

**C7** - The ADR names the default engine, the threshold of each engine for each signal and which of criteria 34, 35 and 36 apply, each equal to what the rule of C6 gives on the ADR's numbers; `lib/triage-thresholds.ts` holds exactly the ADR's thresholds per engine and signal (AC 5, door 2)
Proof: run adr | PASS C7 the default engine, the thresholds and the verdicts on 34 35 36 follow the rule
Proof: run adr | PASS C7 lib/triage-thresholds.ts holds the ADR thresholds

**C8** - The ADR shows at least one engine that passes at least one signal and has the guarantee of C5; while it does not, the branch has no code of S3 to S5 and the owner holds the decision (AC 6)
Proof: run adr | PASS C8 an engine with the guarantee passes at least one signal

### S2 - o motor responde atrás de uma fronteira, e os gates rodam sem provedor

**C9** - With `TRIAGE_ENGINE=vision_llm` and a key, the boundary sends exactly one `POST /v1/messages` carrying the key as the SDK sends it (`Authorization: Bearer <key>` in `@anthropic-ai/sdk` 1.19), `model` `claude-haiku-5-5`, one image block `base64` `image/jpeg` whose data decodes to the bytes given, and `output_config.format` a JSON schema with the number fields `blurry` and `eyesClosed`; the substitute's answer `{blurry: 0.42, eyesClosed: 0.91}` comes back as `blurry` 0.42 and `eyesClosed` 0.91 (AC 7, door 2, door 3)
Proof: run unit | ✓ tests/f4-engine.test.ts > vision_llm > uma chamada com claude-haiku-5-5, a imagem em base64 e a saída estruturada

**C10** - With `TRIAGE_ENGINE=jev` and a key, the boundary sends exactly one `POST /v1/systemone` with `Authorization: Bearer <key>`, the image in the shape the ADR records and two `noul` questions; `answers.<name>.noul` of 0.42 and 0.91 come back as `blurry` 0.42 and `eyesClosed` 0.91 (AC 8, door 2)
Proof: run unit | ✓ tests/f4-engine.test.ts > jev > uma chamada com Bearer, a imagem e duas perguntas noul

**C11** - For each engine, the boundary returns no result after exactly one call when the substitute answers `500`, the connection is refused, the answer arrives at 21 s (the boundary gives up at 20 s), the answer is not JSON, lacks `eyesClosed` (`{blurry: 0.4}`), or carries `eyesClosed` 1.2 or `blurry` -0.1; `blurry` 0 with `eyesClosed` 1 is accepted (AC 9)
Proof: run unit | ✓ tests/f4-engine.test.ts > falhas > erro, conexão recusada, 21 s e fora do formato dão nada com uma chamada só
Proof: run unit | ✓ tests/f4-engine.test.ts > falhas > 0 e 1 são aceitos

**C12** - When the boundary returns no result, the triage module answers `200` `{triaged: false}` and the photo's four triage columns stay null; through the page the card of that photo shows "Sem triagem" (AC 9, AC 20)
Proof: run unit | ✓ tests/f4-triage.test.ts > triagem > motor sem resultado responde triaged false e não grava nada
Proof: run e2e | ✓ triagem › motor que falha deixa o cartão em Sem triagem

**C13** - The image the engine receives is byte for byte the photo's `preview.jpg` in the bucket (or its `triage.jpg` where C42 applies): for a 6000×4000 original with GPS, the substitute receives a 1600×1067 JPEG with no EXIF and no GPS, and never the original's bytes (AC 10)
Proof: run unit | ✓ tests/f4-triage.test.ts > triagem > o motor recebe a prévia byte a byte e nunca o original

**C14** - The environment has no engine when `TRIAGE_ENGINE` is absent, `claude` or empty, when it is `vision_llm` with `ANTHROPIC_API_KEY` absent or empty, or `jev` with `TYPESAFE_API_KEY` absent or empty; `next start` with no `TRIAGE_ENGINE`, with `TRIAGE_ENGINE=vision_llm` and no key, and with `TRIAGE_ENGINE=claude` serves `/api/saude` with `200` (AC 11)
Proof: run unit | ✓ tests/f4-engine.test.ts > ambiente > sem motor quando TRIAGE_ENGINE falta, é outro valor ou a chave dele falta ou é vazia
Proof: run e2e | ✓ motor na partida › next start sem motor configurado serve

**C15** - `pnpm gates` exits `0` with no provider variable in the environment (AC 12)
Proof: `env -u ANTHROPIC_API_KEY -u TYPESAFE_API_KEY -u TRIAGE_ENGINE -u TRIAGE_ENDPOINT pnpm gates`

**C16** - The substitute of door 4 answers `POST /v1/systemone` and `POST /v1/messages` in each provider's format, chooses by the received image's content between flagging, not flagging, answering after 21 s, answering out of format and `500`, and keeps the bytes of each image it received (door 4)
Proof: run unit | ✓ tests/f4-engine.test.ts > substituto > responde os dois provedores e escolhe o resultado pela imagem
Proof: run unit | ✓ tests/f4-engine.test.ts > substituto > guarda os bytes de cada imagem recebida

**C17** - `package.json` has `@anthropic-ai/sdk` in `dependencies` and no Jev package; `playwright.config.ts` starts the engine substitute beside the PGlite and the S3 substitute and gives `next start` `TRIAGE_ENGINE`, a test key and `TRIAGE_ENDPOINT` pointing at it (door 3, door 4)
Proof: run unit | ✓ tests/f4-config.test.ts > repositório > dependência do door 3
Proof: run unit | ✓ tests/f4-config.test.ts > repositório > o playwright sobe o substituto do motor e passa TRIAGE_ENDPOINT ao app

**C18** - With `TRIAGE_ENDPOINT` the boundary of both engines calls that base; without it, `vision_llm` calls `https://api.anthropic.com` and `jev` the base the ADR records; `triage_engine` records the value of `TRIAGE_ENGINE` (door 2)
Proof: run unit | ✓ tests/f4-engine.test.ts > ambiente > TRIAGE_ENDPOINT troca a base dos dois motores e sem ela vale a do provedor

### S3 - a fotógrafa pede a triagem e cada foto ganha o resultado

**C19** - In an environment with an engine, the job page shows "Fazer pré-triagem" with 3 `ready` photos of which 1 is triaged; not with every photo triaged; not with only `uploading` and `failed` photos (AC 13)
Proof: run e2e | ✓ botão › aparece com foto pronta sem resultado e some quando todas têm ou nenhuma está pronta

**C20** - "Fazer pré-triagem" opens the box "Fazer pré-triagem de <n> fotos?" ("Fazer pré-triagem de 1 foto?" for one) with "As prévias com marca d'água, nunca os originais, são enviadas a um serviço de IA externo, que não as guarda nem treina com elas.", "Cancelar" and "Fazer pré-triagem"; "Cancelar" closes it with no request to a triage route (AC 14)
Proof: run unit | ✓ tests/f4-filter.test.ts > textos > caixa de pré-triagem com 1 foto e com 5 fotos
Proof: run e2e | ✓ botão › abre a caixa com o número de fotos e o aviso e Cancelar não pede nada

**C21** - With no engine, the page of a job with `ready` photos without a result shows "Pré-triagem indisponível neste ambiente" and no "Fazer pré-triagem", and sends no triage request (AC 15)
Proof: run e2e | ✓ motor na partida › sem motor a página mostra Pré-triagem indisponível neste ambiente e não pede nada

**C22** - Confirming with 5 `ready` photos without a result requests the triage route once for each of the 5, never more than 3 in flight (with the substitute holding answers), shows "Triando" on each card until its answer and "Pré-triagem: <feitos> de 5" while it runs (AC 16)
Proof: run e2e | ✓ triagem › confirmar pede uma triagem por foto pronta sem resultado com no máximo 3 em voo

**C23** - While a run lasts, leaving the page asks for confirmation (`beforeunload`), and after it ends it does not; a photo of an upload batch that becomes `ready` after the confirmation gets no request, and at the end "Fazer pré-triagem" is back (AC 16)
Proof: run e2e | ✓ triagem › sair durante a triagem pede confirmação e depois não
Proof: run e2e | ✓ triagem › foto que fica pronta depois da confirmação não é triada e o botão volta

**C24** - For a `ready` photo without a result in an environment with an engine, the triage module calls the engine once, records `blurry_probability`, `eyes_closed_probability`, `triage_engine` equal to `TRIAGE_ENGINE` and `triaged_at`, and answers `200` `{triaged: true, blurry, eyesClosed}` by that engine's threshold: with a threshold of 0.7, 0.7 → `true` and 0.69 → `false`; with no engine it answers `200` `{triaged: false}` and calls nothing (AC 17)
Proof: run unit | ✓ tests/f4-triage.test.ts > triagem > grava as quatro colunas e responde os sinais pelo limiar do motor
Proof: run unit | ✓ tests/f4-triage.test.ts > limiares > 0,7 sinaliza e 0,69 não com limiar de 0,7
Proof: run unit | ✓ tests/f4-triage.test.ts > triagem > sem motor responde triaged false sem chamar nada

**C25** - For a photo that already has a result, the module calls no engine, writes nothing and answers from the stored probabilities by the thresholds of the stored `triage_engine`, also when the environment's engine is the other one (AC 18)
Proof: run unit | ✓ tests/f4-triage.test.ts > triagem > foto já triada responde o gravado pelo limiar do motor gravado sem chamar o motor

**C26** - Two requests for the same photo without a result at once, the engine answering 0.9 to one and 0.1 to the other: the row holds the values of the first write, the second write changes no row, and both answers are the stored result (AC 19, door 1)
Proof: run unit | ✓ tests/f4-triage.test.ts > concorrência > duas triagens da mesma foto gravam uma vez e as duas respondem o gravado

**C27** - A photo in `uploading` or `failed` answers `409` `{error: "photo_not_ready"}` and the engine gets no call (AC 21)
Proof: run unit | ✓ tests/f4-triage.test.ts > triagem > foto uploading ou failed responde 409 photo_not_ready sem chamar o motor
Proof: run e2e | ✓ api › triagem de foto que não está pronta responde 409 photo_not_ready

**C28** - `POST /dashboard/jobs/<id>/photos/<photoId>/triage` answers `404` with no image read and no engine call for a job of another photographer, a uuid with no job, a job id that is not a uuid, her job with `status` `in_selection` written in the database, a `photoId` that is not a uuid, one with no photo, and a photo of her job B asked through her job A; with no valid session it answers `303` to `/login` (AC 22)
Proof: run unit | ✓ tests/f4-triage.test.ts > posse > foto de outro trabalho ou inexistente responde 404 sem ler imagem nem chamar o motor
Proof: run e2e | ✓ api › triagem responde 404 para trabalho alheio, inexistente, fora de draft e ids que não são uuid
Proof: run e2e | ✓ api › triagem sem sessão responde 303 para o login

**C29** - No probability leaves the server: the triage route's JSON has only the keys `triaged`, `blurry` and `eyesClosed`, booleans; the job page's HTML, with and without `filter`, does not hold the stored probabilities `0.6512` and `0.3488` (AC 23)
Proof: run e2e | ✓ api › a triagem e a página não levam probabilidade

**C30** - A photo stored with `blurry_probability` 0.65 is not flagged at a threshold of 0.7 and is "Desfocada" at 0.6 on the next read, with no engine call and no row written (AC 24)
Proof: run unit | ✓ tests/f4-triage.test.ts > limiares > trocar o limiar muda o sinal na próxima leitura sem chamar o motor nem gravar

**C31** - When the page closes in the middle of a run, the photos not yet answered stay without a result, and on the next visit "Fazer pré-triagem" counts only them and triages only them (AC 25)
Proof: run e2e | ✓ triagem › fechar a página no meio deixa as não respondidas sem resultado e a próxima triagem pega só elas

### S4 - os sinais e o filtro na grade

**C32** - With no photo triaged and no run, the job page has no filter, no "Desfocada", "Olhos fechados", "Sem triagem" or "Triando", and the grid of F3 (AC 26)
Proof: run e2e | ✓ filtro › sem foto triada a página é a grade da F3 sem filtro nem rótulo

**C33** - The filter module counts 10 photos - 1 `uploading`, 1 `failed`, 5 triaged (2 only blurry, 1 only eyes closed, 1 both, 1 none) and 3 `ready` without a result - as Todas 10, Sinalizadas 4, Desfocadas 3, Olhos fechados 2, Sem triagem 3; through the page the filter reads "Todas (10)", "Sinalizadas (4)", "Desfocadas (3)", "Olhos fechados (2)" and "Sem triagem (3)", also while a run is going with no photo triaged yet (AC 27)
Proof: run unit | ✓ tests/f4-filter.test.ts > contagens > 10 fotos dão Todas 10, Sinalizadas 4, Desfocadas 3, Olhos fechados 2 e Sem triagem 3
Proof: run e2e | ✓ filtro › mostra as cinco contagens depois da primeira triagem

**C34** - Choosing each filter shows `/dashboard/jobs/<id>?filter=flagged`, `blurry`, `eyes_closed` and `untriaged` with only its photos in the natural order of F3, and writes no row; "Todas" shows the page with no `filter` (AC 28)
Proof: run unit | ✓ tests/f4-filter.test.ts > filtros > cada filtro tem só as fotos dele na ordem natural
Proof: run e2e | ✓ filtro › escolher cada filtro mostra a URL e só as fotos dele

**C35** - "Apagar foto" inside `?filter=flagged` answers `303` to `/dashboard/jobs/<id>?filter=flagged`, where the card is gone and Todas, Sinalizadas and each signal count that held it drop by one; with no `filter` it answers `303` to `/dashboard/jobs/<id>` (AC 28, Surface)
Proof: run e2e | ✓ filtro › Apagar foto dentro do filtro volta ao mesmo filtro com as contagens menores

**C36** - `filter` `FLAGGED`, empty and `foo` answer `200` with every photo, as "Todas" (AC 29)
Proof: run unit | ✓ tests/f4-filter.test.ts > filtros > valor desconhecido ou vazio vale como Todas
Proof: run e2e | ✓ filtro › filter desconhecido responde 200 com todas as fotos

**C37** - A filter with no photo shows "Nenhuma foto neste filtro." in the grid (AC 30)
Proof: run e2e | ✓ filtro › filtro sem foto mostra Nenhuma foto neste filtro.

**C38** - With the filter shown, a card reads "Desfocada", "Olhos fechados" or both when flagged, no triage label when triaged with no signal, "Triando" while its request runs and "Sem triagem" when `ready` with no result; `uploading` and `failed` cards keep the F3 states and appear only under "Todas" (AC 31)
Proof: run unit | ✓ tests/f4-filter.test.ts > cartões > rótulo de cada estado e uploading e failed só em Todas
Proof: run e2e | ✓ filtro › cada cartão mostra o rótulo do seu estado

**C39** - While a run goes, each answer changes its card's label and every count with no page load (the page's navigation count stays the same) (AC 32)
Proof: run e2e | ✓ triagem › cada resposta muda o cartão e as contagens sem recarregar

**C40** - `.specs/features/f4-pre-triagem/captures/` holds, at 1280 and at 360 px, the job page with the button, the confirmation box, a run in progress, the filter with signals, an empty filter and "Pré-triagem indisponível neste ambiente" (12 PNGs), and the Handoff section of this file records the owner's approval of them in their words (AC 33)
Proof: run captures | PASS C40 twelve captures, six states at 1280 and 360 px
Proof: run captures | PASS C40 the owner's approval is recorded in their words

**C41** - At 360 px, the job page with the button, with the box open, during a run, with the filter and signals, with an empty filter and with "Pré-triagem indisponível neste ambiente" has no horizontal scroll (AC 33)
Proof: run e2e | ✓ 360 px › página do trabalho com botão, caixa, triagem, filtro e filtro vazio cabe sem rolar na horizontal
Proof: run e2e | ✓ motor na partida › a 360 px Pré-triagem indisponível cabe sem rolar na horizontal

### S5 - o que o ADR escolher vale, e a prova em homologação

**C42** - The ADR's verdict on criterion 34 holds: where it applies, the preview step also writes `.../photos/<photo_id>/triage.jpg` with the preview's size, no watermark and no EXIF, the engine receives its bytes instead of `preview.jpg`, "Apagar foto" leaves neither object, and no response of the register, preview or triage routes nor the job page holds `triage.jpg`; where it does not apply, no `triage.jpg` is written and the engine receives `preview.jpg` (AC 34, door 5)
Proof: run unit | ✓ tests/f4-triage.test.ts > ADR > critério 34 segue o veredito do ADR
Proof: run e2e | ✓ api › nenhuma resposta nem a página leva triage.jpg

**C43** - The ADR's verdict on criterion 35 holds: where it applies, `blurry_probability` comes from `sharp` `stats().sharpness` by the mapping and threshold the ADR records, and the engine is asked only `eyesClosed`; where it does not, the engine answers both (AC 35)
Proof: run unit | ✓ tests/f4-triage.test.ts > ADR > critério 35 segue o veredito do ADR

**C44** - Every signal the ADR keeps in v1 has a threshold per engine in `lib/triage-thresholds.ts`, its column in the migration and its label and filter in the page; a signal the ADR drops has none of the four, and the commit that applies the ADR amends `plan.md` (AC 36)
Proof: run adr | PASS C44 the signals the ADR keeps are in the code and the dropped ones are not

**C45** - In `homologacao`, with the ADR's engine and its key, a job of 50 free-licence photos with owner-confirmed labels, after "Fazer pré-triagem", has under "Sinalizadas" at least 80% of those labelled `desfocada` and at least 80% of those labelled `olhos fechados`, and deleting one from that filter removes its card and drops the counts by one, as `homologacao.md` records it from the walk (AC 37)
Proof: run homologacao | PASS C45 Sinalizadas holds at least 80 percent of each bad label in homologacao
Proof: run homologacao | PASS C45 deleting from Sinalizadas removed the card and dropped the counts by one

### Found while sweeping

**C46** - The migrated schema refuses a `photo` with some but not all four triage columns, a `triage_engine` other than `jev` or `vision_llm`, and a probability of -0.01 or 1.01; accepts 0 and 1 (door 1)
Proof: run unit | ✓ tests/f4-schema.test.ts > banco > as quatro colunas juntas, o motor na lista e as probabilidades de 0 a 1

**C47** - A `photo` that exists before the new migration reads as having no result after it, with its four columns null (door 1, Changes underneath)
Proof: run unit | ✓ tests/f4-schema.test.ts > banco > foto anterior à migração fica sem triagem

## Coverage

| Set (size) | Member -> proof | Unproven |
| --- | --- | --- |
| one-way doors in `Landing` (6) | 1 schema C26, C24, C47 · 2 engine by environment C9, C10, C14, C18, C7 · 3 dependency C17 · 4 gate substitute C16, C17 · 5 copy without watermark C42 · 6 ADR C1-C8 | - |
| door 1 constraints (3) | `photo_triage_all_or_none` C46 · `photo_triage_engine_known` C46 · `photo_triage_probability_range` C46 | - |
| stored shape: `photo` columns (4) | `blurry_probability` C24 · `eyes_closed_probability` C24 · `triage_engine` C24, C18 · `triaged_at` C24, C26 | - |
| stored shape: objects (1) | `triage.jpg` C42 (only where the ADR applies criterion 34) | - |
| triage states (7) | → `sem_triagem` C32, C38 · `sem_triagem` → `triando` C22 · `triando` → `triada` C24 · `triando` → `sem_triagem` on failure, 20 s, format C11, C12 · on page close C31 · `triada` → `triada` C25 · → deleted C35 (Apagar foto; "Apagar trabalho" of F3 deletes the row with its columns) | - |
| `POST .../photos/<photoId>/triage` statuses (5) | 200 triaged true C24 · 200 triaged false C12, C24 · 409 C27 · 404 C28 · 303 login C28 | - |
| `GET /dashboard/jobs/<id>` with `filter` (6 values) | none C34 · `flagged` C34 · `blurry` C34 · `eyes_closed` C34 · `untriaged` C34 · other C36; 404 and 303 unchanged from F3 | - |
| Server Action "Apagar foto" outcomes (2) | 303 with `filter` C35 · 303 without C35; strip and 404 unchanged from F3 | - |
| AC 5 rule examples (6) | 11 points C6 · 10 points C6 · `sharp` 80%/25% C6 · recall 79,9% C6 · 25,1% false C6 · R$ 0,0171 C6 | - |
| AC 9 examples (8) | `500` C11 · connection refused C11 · 21 s C11 · not JSON C11 · no `eyesClosed` C11 · 1.2 C11 · -0.1 C11 · 0 and 1 accepted C11 - one table-driven test per engine | - |
| AC 11 cases (6) | no `TRIAGE_ENGINE` C14 · empty C14 · `claude` C14 · `vision_llm` no key C14 · `vision_llm` empty key C14 · `jev` no key C14 - one table-driven test | - |
| AC 13 examples (3) | 1 of 3 triaged C19 · all triaged C19 · only `uploading` and `failed` C19 | - |
| AC 14 texts (2) | 1 foto C20 · 5 fotos C20 | - |
| AC 17 threshold examples (2) | 0.7 C24 · 0.69 C24 | - |
| AC 22 cases (8) | other photographer C28 · no job C28 · job not uuid C28 · `in_selection` C28 · photo not uuid C28 · no photo C28 · photo of job B C28 · no session C28 | - |
| AC 27 counts (5) | Todas C33 · Sinalizadas C33 · Desfocadas C33 · Olhos fechados C33 · Sem triagem C33 | - |
| AC 29 examples (3) | `FLAGGED` C36 · empty C36 · `foo` C36 | - |
| AC 31 card states (6) | blurry C38 · eyes closed C38 · both C38 · triaged no signal C38 · "Triando" C38, C22 · "Sem triagem" C38 | - |
| AC 33 states at 360 px (6) | button C41 · box C41 · run C41 · filter with signals C41 · empty filter C41 · unavailable C41 | - |
| plan Assumptions the page builds (3) | 3 in flight C22 · leave mid-run C23 · 20 s one attempt C11 | - |
| startup config: engine variables (3 places) | `next start` C14, C21 · e2e server (`playwright.config.ts`) C17 · vitest substitute in process C16 | - |

## Swept

- validation: C11 (every engine answer is checked for both numbers in 0 to 1), C28 (ids that are not uuids), C36 (unknown `filter`), C46 (the database refuses a partial or out-of-range result)
- failure modes: C11, C12 (a failed call records nothing and the photo stays triable), C31 (a run cut by the page closing)
- idempotency: C25 (a photo with a result never calls the engine again)
- authorization: C28 (ownership, `draft` and session on the triage route), C29 (no probability leaves the server), C42 (no URL to `triage.jpg`); throttling is `Out of scope`
- concurrency: C26 (two writes at once keep the first), C22 (at most 3 in flight)
- data lifecycle: C30 (stored probabilities re-read by the current threshold), C35, C42 (deleting a photo leaves no triage object), C47 (photos that exist before the migration read "sem triagem")
- dependency failure: C11, C12 (engine), C14 (no engine configured), C8 (no engine passes: the build stops)
- state transitions: Coverage row `triage states`, C27 (only `ready` is triable), C28 (only `draft`)
- observability: n/a - the plan asks for no logging, metric or trace in this feature

## Handoff

- **Settled mid-build:** asked "Posso montar agora o conjunto de ~30 fotos de licença livre e trazer os rótulos para você confirmar, enquanto você providencia as chaves e pede a retenção zero?", user: "Sim" - the builder assembles the spike set from free-licence sources and proposes the labels; the keys and the zero-retention requests are the owner's; shown the 33 proposed labels (revisao-1 to revisao-3, `spike/labels.json`: 11 desfocada, 10 olhos fechados, 6 fundo desfocado de propósito, 6 boa), user: "confirmo" - every label stands as proposed, no correction (C2); a sonda do Jev voltou 400 `max_tokens_exceeded` (lê a imagem como texto: ADR, Resultados), so the spike runs `vision_llm` only; user wrote "REMOVER ESSA FUNCIONALIDADE DE TRIAGEM, PELO custo nao vale a pena", interrupted it, then wrote "creditos colocados, usa o login" - the later message stands: the spike signs in with the `ant auth login` profile (`EngineConfig.profile`, set only by `scripts/triage-spike.ts`; `triageEngineConfig` still reads only the key, C9 to C11 unchanged), and the cost the spike measures (AC 5) is the input to that removal question; shown the spike (R$ 0,0016 por foto, blurry 81,8%, eyes_closed 90%, 0% falso alarme) and asked "você ainda quer remover a pré-triagem, ou sigo pedindo a retenção zero?", user: "seguir mesmo assim, essa feature ficará só para o trabalho, não deixarei no produto" - the build goes on without the written guarantee; this departs from AD-045 and from AC 4/AC 6 (C5, C8), so the amendment to the plan, the checks and AD-045 waits for the owner's approval before S3 starts; asked where the F4 code lives and which photos may go to Anthropic without the guarantee, user chose "Branch própria" (F4 stays on `feature/f4-pre-triagem`, PR open, never merged into `develop`) and "Qualquer foto de teste" (also the owner's or test photos that are not clients'; client photos stay forbidden); shown the amendment (AD-048, AC 4/6/33/37, C5/C8/C45, a profile check), user: "o motor roda em homologacao tambem e vai pra anthropic todas as fotos, só usarei no trabalho e depois arranco essa feature fora" - supersedes "Branch própria" and "Qualquer foto de teste": the engine also runs in `homologacao`, every photo there may go to Anthropic, and the feature is removed after the work; how the code reaches `homologacao` (it deploys from `develop`) and whether `producao` may carry it switched off go back to the owner; asked how F4 reaches `homologacao` without staying in the product, user chose "Develop, desligada em produção (Recomendado)" - F4 merges into `develop`, the engine variables go only to `homologacao`, `producao` carries the code switched off ("Pré-triagem indisponível neste ambiente"), and a later PR removes the feature; shown the amendment for `homologacao` (AD-048, AC 4/6, C5/C8), user: "remover a feature de pre triagem", then chose "Tirar do produto todo (Recomendado)" and "Guardar no GitHub (Recomendado)" - F4 is dropped before S3: the plan is not amended, no check of S3 to S5 is built, PR #37 closes without merge, this branch goes to GitHub without a PR as an archive, and a PR to `develop` takes pre-triage out of the PRD, the ROADMAP (F1 and F4), the design and the active decisions (AD-048 supersedes AD-044 to AD-046)
- **Dispatched:** none
- **Boundary:** proofs green at `ffb0982`: C4, C6, C9, C10, C11, C16, C18 and the unit half of C14; nothing of S3 to S5 built (AC 6: waits for C8)
- **Abandoned:** C9 as first written named the header `x-api-key`; `@anthropic-ai/sdk` 1.19.0 sends the key as `Authorization: Bearer <key>`, so C9 and its test name that header (the claim, one call carrying the key, unchanged) - to confirm with the owner
- **Walked:** none
