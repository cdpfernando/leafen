# F3 Trabalho e upload - checks

Build: `pnpm exec biome ci`; `pnpm exec tsc --noEmit`
Run unit: `pnpm exec vitest run tests/f3- --reporter=verbose`
Run e2e: `CI=1 WT_SESSION=1 pnpm exec playwright test e2e/f2- e2e/f3- --reporter=list`
Run r2: `node .specs/features/f3-trabalho-e-upload/verify-f3-live.ts r2 homologacao`
Run railway: `node .specs/features/f3-trabalho-e-upload/verify-f3-live.ts railway homologacao`
Run homologacao: `node .specs/features/f3-trabalho-e-upload/verify-f3-live.ts homologacao`
Run previews: `node .specs/features/f3-trabalho-e-upload/verify-f3-live.ts previews`
Plan: `.specs/features/f3-trabalho-e-upload/plan.md`

72 checks in 5 slices · 5 one-way doors · 1 open, which blocks go-live (C1, C4, C5, C7, C67 and C68 wait for the owner's `wrangler` login, the `homologacao` key and the walk in homologacao) · C3 and the `producao` half of C1, C2, C4 and C5 moved to DT-002 by AD-043, so there is no C3

The rules live in TypeScript modules under `lib/` and are proven by `vitest` (`tests/f3-*.test.ts`)
against PGlite with the migrations of `drizzle/` and against the S3 substitute of door 5, started in
process. The screens, the gestures and the HTTP contract are proven by `playwright`
(`e2e/f3-*.spec.ts`, and the `e2e/f2-*` tests criterion 22 changes) at 360 px against `next start`
on a PGlite served by socket and the substitute, both started by the `webServer` of
`playwright.config.ts`. The live R2 and Railway claims are read by `verify-f3-live.ts`: `r2` needs
the owner's buckets and both environments' keys, `railway` the variables on the `leafen` service;
both stay red until the go-live question closes.

## Checks

### S1 - o R2 existe nos dois ambientes, e os gates rodam sem ele

**C1** - The Cloudflare account has `leafen-homologacao` with no `r2.dev` URL and no custom domain, and a CORS policy equal to door 1 with only `https://leafen-homologacao.up.railway.app`, as `wrangler r2 bucket cors list` and `wrangler r2 bucket dev-url get` read it (AC 1, door 1; `leafen-producao` is DT-002, AD-043)
Proof: run r2 | PASS C1 leafen-homologacao has no public URL and the CORS of door 1 for https://leafen-homologacao.up.railway.app

**C2** - The service `leafen` in `homologacao` has `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_BUCKET` (`leafen-homologacao`) non-empty and no `R2_ENDPOINT`, as the Railway CLI reads them (AC 2, door 1; `producao` is DT-002, AD-043)
Proof: run railway | PASS C2 homologacao has the four R2 variables, R2_BUCKET leafen-homologacao and no R2_ENDPOINT

**C4** - An unsigned `GET` of an existing `preview.jpg` answers `400` with `<Code>InvalidArgument</Code>` and not the object's bytes, and a read URL signed for 1 s used after 2 s answers `403` with `<Code>ExpiredRequest</Code>`, in `leafen-homologacao` (AC 4, door 1; `leafen-producao` is DT-002, AD-043)
Proof: run r2 | PASS C4 leafen-homologacao refuses an unsigned GET and an expired read URL

**C5** - The CORS preflight of a `PUT` to a signed upload URL of `leafen-homologacao` with `Origin: https://exemplo.invalid` carries no `Access-Control-Allow-Origin`; with `https://leafen-homologacao.up.railway.app` it carries that origin (AC 5, door 1; `leafen-producao` is DT-002, AD-043)
Proof: run r2 | PASS C5 leafen-homologacao answers the preflight only for its own origin

**C6** - `next start` with `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` or `R2_BUCKET` absent or empty does not serve and prints a message naming the missing variable and no other R2 variable; with the four and no `R2_ENDPOINT` it serves (AC 6)
Proof: run unit | ✓ tests/f3-storage.test.ts > variáveis do R2 > cada uma das quatro ausente ou vazia é nomeada sozinha na mensagem
Proof: run e2e | ✓ R2 na partida › next start sem R2_BUCKET ou com R2_BUCKET vazia não serve e cita a variável
Proof: run e2e | ✓ R2 na partida › next start com as quatro variáveis e sem R2_ENDPOINT serve

**C7** - In the live bucket, an upload URL signed for `image/jpeg` answers `403` to a `PUT` with `image/png` and stores nothing, and `200` with `image/jpeg`; an upload URL signed 3601 s ago answers `403` (AC 7, door 1)
Proof: run r2 | PASS C7 leafen-homologacao refuses a PUT with another Content-Type and accepts the signed one
Proof: run r2 | PASS C7 leafen-homologacao refuses an upload URL past 3600 s

**C8** - `pnpm gates` exits `0` with no `R2_*` variable in the environment (AC 8)
Proof: `env -u R2_ACCOUNT_ID -u R2_ACCESS_KEY_ID -u R2_SECRET_ACCESS_KEY -u R2_BUCKET -u R2_ENDPOINT pnpm gates`

**C9** - The substitute of door 5, through the app's S3 client, stores and returns an object by `PUT` and `GET`, answers `HEAD` with the size and `404` for a missing key, lists by prefix across more than one page, deletes one and many keys, refuses a signed URL past its expiry and a `PUT` with a `Content-Type` other than the signed one with `403`, and answers a CORS preflight only for its configured origin (AC 8, door 5)
Proof: run unit | ✓ tests/f3-storage.test.ts > substituto > guarda e devolve um objeto por PUT e GET e HEAD dá o tamanho
Proof: run unit | ✓ tests/f3-storage.test.ts > substituto > lista por prefixo em mais de uma página e apaga em lote
Proof: run unit | ✓ tests/f3-storage.test.ts > substituto > recusa URL vencida e PUT com outro Content-Type com 403
Proof: run unit | ✓ tests/f3-storage.test.ts > substituto > responde o preflight só para a origem configurada

**C10** - `playwright.config.ts` starts the substitute beside the PGlite and gives `next start` `R2_ENDPOINT` pointing at it and test values in the four R2 variables; `package.json` has `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` and `sharp` in `dependencies` (AC 8, door 4, door 5)
Proof: run unit | ✓ tests/f3-config.test.ts > repositório > o playwright sobe o substituto do R2 e passa R2_ENDPOINT ao app
Proof: run unit | ✓ tests/f3-config.test.ts > repositório > dependências do door 4

**C11** - The storage boundary talks to `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com` with path-style addressing and region `auto` when `R2_ENDPOINT` is absent, and to `R2_ENDPOINT` when it exists (door 1)
Proof: run unit | ✓ tests/f3-storage.test.ts > fronteira > sem R2_ENDPOINT assina para a conta do R2 com endereço por caminho

**C12** - The migrated schema has `job` and `photo` with the columns, defaults, foreign keys and constraints of door 3: `client_email` not normalized, a `status` outside the list and a second `photo` with the same `(job_id, file_name)` are refused; deleting a `job` deletes its `photo` rows; deleting a `photographer` with a `job` fails (door 3)
Proof: run unit | ✓ tests/f3-schema.test.ts > banco > job e photo têm as colunas e as restrições do door 3
Proof: run unit | ✓ tests/f3-schema.test.ts > banco > recusa e-mail não normalizado, status fora da lista e nome repetido no trabalho
Proof: run unit | ✓ tests/f3-schema.test.ts > banco > apagar o trabalho apaga as fotos e apagar a fotógrafa com trabalho falha

### S2 - a fotógrafa cria, lista, edita e apaga um trabalho

**C13** - `/dashboard` with no job, at 1280 px, matches `.specs/features/f3-trabalho-e-upload/captures/jobs-empty-desktop.png`, minus the header of AD-041 (AC 9)
Proof: browser - reach the state, save `captures/jobs-empty-desktop.running.png`

**C14** - `/dashboard` with no job shows "Nenhum trabalho ainda" with "Criar trabalho" and "Trabalhos" as `aria-current="page"` (AC 9)
Proof: run e2e | ✓ lista › sem trabalho mostra Nenhum trabalho ainda com Trabalhos marcado

**C15** - `/dashboard` with jobs, at 1280 px, matches `captures/jobs-desktop.png`, minus the header of AD-041 (AC 10)
Proof: browser - reach the state, save `captures/jobs-desktop.running.png`

**C16** - The job list of a photographer has each of her jobs and none of another's, newest first, with the count of her job's photos in any status; `created_at` `2026-12-07T02:30:00Z` reads "06 dez 2026"; 1 photo reads "1 foto", package 1 reads "Pacote: 1 foto", one `uploading` and one `failed` read "2 fotos" (AC 10)
Proof: run unit | ✓ tests/f3-jobs.test.ts > lista > só os trabalhos dela, o mais novo primeiro, com as fotos em qualquer estado
Proof: run unit | ✓ tests/f3-upload-rules.test.ts > textos > data em DD mmm AAAA no fuso de São Paulo
Proof: run unit | ✓ tests/f3-upload-rules.test.ts > textos > singular de foto e de pacote

**C17** - Each row of `/dashboard` shows `client_name`, "Rascunho", "Pacote: <n> fotos", "<n> fotos" and the date, the 10:01 job above the 10:00 one, another photographer's job absent, and clicking the row opens `/dashboard/jobs/<id>` (AC 10)
Proof: run e2e | ✓ lista › cada linha mostra nome, Rascunho, pacote, fotos e data e abre o trabalho

**C18** - `/dashboard/jobs/new` at 1280 px matches `captures/job-new-desktop.png`, minus the header of AD-041 (AC 11)
Proof: browser - reach the state, save `captures/job-new-desktop.running.png`

**C19** - "Criar trabalho" in the list header and in the empty state each open `/dashboard/jobs/new`, whose form sends "Nome do cliente", "E-mail do cliente" and "Tamanho do pacote (fotos incluídas)" as `clientName`, `clientEmail` and `packageSize` (AC 11)
Proof: run e2e | ✓ novo trabalho › Criar trabalho no cabeçalho e no vazio abre o formulário que envia clientName, clientEmail e packageSize

**C20** - Creating a job stores one `job` of hers in `draft` with `"  Clara Mendes "` as "Clara Mendes", `" Clara@Email.com.br"` as `clara@email.com.br` and `packageSize` as the integer; packages `1` and `1000` are accepted (AC 12)
Proof: run unit | ✓ tests/f3-jobs.test.ts > criar > grava em draft com nome e e-mail aparados e o e-mail em minúsculas
Proof: run unit | ✓ tests/f3-jobs.test.ts > criar > pacote 1 e 1000 são aceitos

**C21** - Through the page, "Criar trabalho" with valid fields answers `303` to `/dashboard/jobs/<id>` of the new job, which shows its name and "Pacote: <n> fotos" (AC 12)
Proof: run e2e | ✓ novo trabalho › campos válidos respondem 303 para a página do trabalho

**C22** - `/dashboard/jobs/<id>` of a job with no photo, at 1280 px, matches `captures/job-empty-desktop.png`, minus the header of AD-041 (AC 12)
Proof: browser - reach the state, save `captures/job-empty-desktop.running.png`

**C23** - `packageSize` `0`, `1001`, `30.5`, `abc` and empty record nothing and answer "Informe um número de 1 a 1000."; `30` is accepted (AC 13)
Proof: run unit | ✓ tests/f3-jobs.test.ts > criar > pacote fora de 1 a 1000 ou que não é inteiro não grava nada

**C24** - `/dashboard/jobs/new` after a refused package, at 1280 px, matches `captures/job-new-error-desktop.png`, minus the header of AD-041 (AC 13)
Proof: browser - reach the state, save `captures/job-new-error-desktop.running.png`

**C25** - Through the page, a refused package shows "Informe um número de 1 a 1000." under the package field and the name and e-mail keep what she typed (AC 13)
Proof: run e2e | ✓ novo trabalho › pacote recusado mostra a mensagem sob o campo e mantém os outros campos

**C26** - A name of 80 characters and `clara.mendes@email.com.br` are accepted; a name of 81, `"   "`, `clara@email` and `clara mendes@email.com.br` record nothing and answer "Informe o nome do cliente, com até 80 caracteres." or "Informe um e-mail válido.", both at once when both are refused (AC 14)
Proof: run unit | ✓ tests/f3-jobs.test.ts > criar > limites do nome do cliente e formato do e-mail
Proof: run e2e | ✓ novo trabalho › nome e e-mail recusados mostram as duas mensagens de uma vez

**C27** - "Cancelar" and "Voltar para trabalhos" on `/dashboard/jobs/new` open `/dashboard` with no `job` recorded; "Voltar para trabalhos" on the job page opens `/dashboard` (AC 15)
Proof: run e2e | ✓ novo trabalho › Cancelar e Voltar para trabalhos levam à lista sem gravar nada

**C28** - `/dashboard/jobs/<id>/edit` at 1280 px matches `captures/job-edit-desktop.png`, minus the header of AD-041 (AC 16)
Proof: browser - reach the state, save `captures/job-edit-desktop.running.png`

**C29** - Saving a job applies the rules of C20, C23 and C26 to that job only, and a refusal changes nothing (AC 16)
Proof: run unit | ✓ tests/f3-jobs.test.ts > editar > salva com as regras de criar e a recusa não muda nada

**C30** - "Editar" on the job page opens `/dashboard/jobs/<id>/edit` with the three fields holding the job's values; "Salvar" answers `303` to `/dashboard/jobs/<id>`, which shows the new values; a refusal shows the field message and changes nothing; "Cancelar" opens the job page and "Voltar para trabalhos" the list, nothing changed (AC 16)
Proof: run e2e | ✓ editar › Editar abre os campos preenchidos e Salvar responde 303 com os valores novos
Proof: run e2e | ✓ editar › recusa mostra a mensagem e Cancelar e Voltar não mudam nada

**C31** - "Apagar trabalho" on the edit page opens the box "Apagar o trabalho de <client_name>?" with "As <n> fotos serão apagadas. Isso não pode ser desfeito."; with 0 photos only "Isso não pode ser desfeito.", with 1 "A foto será apagada. Isso não pode ser desfeito."; "Cancelar" closes it with nothing changed (AC 17)
Proof: run unit | ✓ tests/f3-upload-rules.test.ts > textos > caixa de apagar o trabalho com 0, 1 e 48 fotos
Proof: run e2e | ✓ apagar trabalho › Apagar trabalho abre a caixa com o nome e as fotos e Cancelar não muda nada

**C32** - The job-delete box on the edit page, at 1280 px, matches the right-hand box of `captures/job-confirm-desktop.png`, minus the header of AD-041 (AC 17)
Proof: browser - reach the state, save `captures/job-confirm-job-desktop.running.png`

**C33** - Deleting a job with one `ready`, one `failed` and one `uploading` photo whose original arrived leaves no object under `photographers/<photographer_id>/jobs/<job_id>/` and no `job` or `photo` row, and another job's objects stay; through the page, confirming answers `303` to `/dashboard`, where the job is gone (AC 18, door 2)
Proof: run unit | ✓ tests/f3-jobs.test.ts > apagar > apaga os objetos do prefixo e depois as linhas e deixa os de outro trabalho
Proof: run e2e | ✓ apagar trabalho › confirmar apaga os objetos e as linhas e responde 303 para a lista

**C34** - When the storage refuses the 2nd of 3 objects while deleting a job, the 3 photos and the job stay and the page keeps the box open with "Não foi possível apagar agora. Tente de novo." above it; confirming again with the storage back deletes everything (AC 19)
Proof: run unit | ✓ tests/f3-jobs.test.ts > apagar > falha do armazenamento no 2º objeto não apaga linha e a nova tentativa apaga tudo
Proof: run e2e | ✓ apagar trabalho › falha do armazenamento mantém a caixa com a faixa e a nova tentativa apaga

**C35** - Every route under `/dashboard/jobs/<id>` of `## Surface` (open, edit page, save, delete job, register, preview, delete photo) answers `404` and changes nothing for a job of another photographer, a uuid with no job, an id that is not a uuid and her own job in `in_selection`; the preview and photo-delete routes also for a `photoId` of another job and one that is not a uuid (AC 20)
Proof: run unit | ✓ tests/f3-jobs.test.ts > posse > só a dona acha o trabalho em draft
Proof: run e2e | ✓ posse › toda rota do trabalho responde 404 para outra fotógrafa, id inexistente, id que não é uuid e fora de draft

**C36** - Every page under `/dashboard` shows "Trabalhos", "Marca", "Senha" and "Sair", with "Trabalhos" as `aria-current="page"` on `/dashboard`, `/dashboard/jobs/new`, `/dashboard/jobs/<id>` and `/dashboard/jobs/<id>/edit`; "Trabalhos" and the Leafen mark open `/dashboard`; the right side shows the `business_name` and the logo only when there is one (AC 21, AD-041)
Proof: run e2e | ✓ cabeçalho › Trabalhos fica marcado nas páginas de trabalho e leva à lista com a marca Leafen
Proof: run e2e | ✓ cabeçalho › mostra o nome comercial, o logo só quando existe e Marca, Senha e Sair

**C37** - Logged in, `GET /dashboard` answers `200` with the job list and no redirect; "Acessar estúdio", sign-up and reset land on `/dashboard` (AC 22, replaces criterion 25 of `f2-conta-e-marca`)
Proof: run e2e | ✓ sessão › /dashboard abre a lista de trabalhos
Proof: run e2e | ✓ entrar › e-mail com maiúsculas e espaços entra com cookie de 30 dias e 303 para /dashboard
Proof: run e2e | ✓ cadastro › convite válido grava leafen_session e responde 303 para /dashboard
Proof: run e2e | ✓ redefinir › entra no painel e derruba a outra sessão

### S3 - a fotógrafa sobe as fotos, e um lote interrompido retoma

**C38** - "Selecionar fotos" opens a file chooser of several files whose input accepts `image/jpeg` and `image/png`; "Selecionar pasta" opens a folder chooser; files dropped on "Arraste as fotos ou selecione a pasta" are sent as if selected; a dropped folder's entries are read down its subfolders (AC 23)
Proof: run e2e | ✓ envio › Selecionar fotos abre a escolha de vários JPEG e PNG e Selecionar pasta a de pasta
Proof: run e2e | ✓ envio › arquivos soltos na área são enviados como selecionados
Proof: run unit | ✓ tests/f3-upload-rules.test.ts > arquivo no navegador > pasta solta é lida com as subpastas

**C39** - Selecting 3 new JPEGs registers 3 `photo` rows in `uploading` that end `ready`, each original in the bucket under its key, and the bar ends at "3 de 3" (AC 24)
Proof: run e2e | ✓ envio › 3 JPEGs novos viram 3 fotos ready e a barra termina em 3 de 3

**C40** - While a batch runs, at 1280 px, the job page matches `captures/job-uploading-desktop.png`, minus the header of AD-041 (AC 24, AC 31)
Proof: browser - reach the state, save `captures/job-uploading-desktop.running.png`

**C41** - While a batch runs the page shows "Mantenha esta página aberta até terminar", "<feitos> de <total>", "<n> já estavam no trabalho" when n ≥ 1, and an "Enviando" card for each file not yet `ready` or `failed` (AC 24)
Proof: run e2e | ✓ envio › durante o lote mostra o aviso, a barra e Enviando nos cartões

**C42** - In the browser, a file is accepted when its first bytes are `FF D8 FF` or `89 50 4E 47 0D 0A 1A 0A` and it has 1 to 52428800 bytes: "IMG_0412.HEIC" and a text named ".jpg" read "Exporte em JPEG", a JPEG named ".png" is accepted as `image/jpeg`, 52428800 bytes is accepted and 52428801 reads "Maior que 50 MB"; names starting with `.`, `Thumbs.db` and `desktop.ini` are ignored (AC 25)
Proof: run unit | ✓ tests/f3-upload-rules.test.ts > arquivo no navegador > tipo pelos primeiros bytes e tamanho de 1 a 52428800

**C43** - Through the page, a HEIC, a text named ".jpg" and a file of 52428801 bytes in a batch are neither registered nor sent, the rest of the batch is sent, and "Não enviados (3)" lists "<nome> — Exporte em JPEG" and "<nome> — Maior que 50 MB" (AC 25)
Proof: run e2e | ✓ envio › arquivos que não servem ficam em Não enviados e o resto do lote segue

**C44** - `POST /dashboard/jobs/<id>/photos` answers `422` `unsupported_type` to `image/heic`, `too_large` to `byteSize` 0, -1, 52428801 and 1e20, `invalid_name` to an empty name, one of 256 characters and names with `/` or `\`, and `400` `invalid_request` to a body that is not that JSON, recording nothing; `byteSize` 52428800 and a name of 255 characters are accepted (AC 26)
Proof: run unit | ✓ tests/f3-photos.test.ts > registro > recusa tipo, tamanho e nome fora da regra sem gravar nada
Proof: run e2e | ✓ api › registro recusa corpo que não é o JSON com 400 e campos fora da regra com 422

**C45** - Registering a name and size equal to a `ready` or `failed` photo answers `200` `{skipped: true}` and changes nothing; equal to an `uploading` one answers `201` with the same `photoId` and a new `uploadUrl`; a batch of 300 after 120 `ready` and 1 `uploading` skips 120, registers 180 with no duplicate and leaves 300 photos (AC 27, AD-040)
Proof: run unit | ✓ tests/f3-photos.test.ts > registro > nome e tamanho de foto ready ou failed é pulado e de uploading devolve a mesma foto
Proof: run unit | ✓ tests/f3-photos.test.ts > registro > lote de 300 retomado com 120 ready e 1 uploading não duplica

**C46** - Through the page, selecting again a folder whose files are partly `ready` and partly `uploading` shows "<n> já estavam no trabalho", sends the rest on the same `photo` rows and ends with every photo `ready` and none duplicated (AC 27, AC 31)
Proof: run e2e | ✓ envio › selecionar a pasta de novo pula as prontas e termina as que não terminaram

**C47** - Registering a name equal to a photo of the job with another size answers `409` `name_taken` and records nothing; "IMG_0001.JPG" and "img_0001.jpg" are both registered; through the page the file is listed "<nome> — Outra foto com este nome já está no trabalho" (AC 28, AD-040)
Proof: run unit | ✓ tests/f3-photos.test.ts > registro > mesmo nome com outro tamanho é recusado e nomes que só diferem na caixa são dois
Proof: run e2e | ✓ envio › mesmo nome com outro tamanho fica em Não enviados

**C48** - With 999 photos, two registrations at once give exactly one `201` and one `422` `too_many_photos`; with 1000 a registration answers `422` and records nothing; after one is deleted the next is accepted; through the page the file is listed "<nome> — Limite de 1000 fotos por trabalho" (AC 29)
Proof: run unit | ✓ tests/f3-photos.test.ts > registro > teto de 1000 fotos vale com dois registros ao mesmo tempo
Proof: run unit | ✓ tests/f3-photos.test.ts > registro > o registro trava a linha do trabalho antes de contar as fotos
Proof: run e2e | ✓ envio › trabalho com 1000 fotos lista Limite de 1000 fotos por trabalho

**C49** - When the `PUT` of a file answers `500` and when it fails on the network, its `photo` stays `uploading`, "Não enviados" lists "<nome> — Falha de rede", and the bar counts it as done (AC 30)
Proof: run e2e | ✓ envio › PUT que falha deixa a foto em uploading e lista Falha de rede

**C50** - A job with a photo in `uploading` that the page is not sending shows its card "Envio não terminou — selecione a pasta de novo" with "Apagar" (AC 31)
Proof: run e2e | ✓ página do trabalho › foto em uploading mostra Envio não terminou com Apagar

**C51** - The `uploadUrl` is a `PUT` URL for `<bucket>/photographers/<photographer_id>/jobs/<job_id>/photos/<photo_id>/original` with `X-Amz-Expires=3600` and `content-type` among the signed headers, and no key holds the file name or the client's name or e-mail (AC 32, door 2)
Proof: run unit | ✓ tests/f3-photos.test.ts > registro > a URL de envio aponta para a chave do original com 3600 s e o tipo assinado

**C52** - "Apagar" on a `ready`, a "Prévia falhou" and an "Envio não terminou" card opens "Apagar esta foto?" with "A foto e a prévia serão apagadas."; "Cancelar" changes nothing; "Apagar foto" deletes the photo's `original` and `preview.jpg`, then its row, answers `303` to `/dashboard/jobs/<id>`, the card is gone and "· <n> enviadas" drops by one (AC 33)
Proof: run unit | ✓ tests/f3-photos.test.ts > apagar > apaga original e prévia e depois a linha
Proof: run e2e | ✓ apagar foto › Apagar em cada cartão abre a caixa e Apagar foto tira o cartão e os objetos

**C53** - The photo-delete box with the error strip, at 1280 px, matches the left-hand box and the strip of `captures/job-confirm-desktop.png`, minus the header of AD-041 (AC 33, AC 34, AC 19)
Proof: browser - reach the state, save `captures/job-confirm-desktop.running.png`

**C54** - When the storage fails while deleting a photo, its row stays and the page keeps the box open with "Não foi possível apagar agora. Tente de novo." above it (AC 34)
Proof: run unit | ✓ tests/f3-photos.test.ts > apagar > falha do armazenamento mantém a linha
Proof: run e2e | ✓ apagar foto › falha do armazenamento mantém a caixa com a faixa

**C55** - The grid orders by `file_name` in natural order ignoring case: "IMG_2.JPG" before "IMG_10.JPG", "IMG_0408.JPG" before "IMG_0409.JPG", "img_3.jpg" between them; through the page, on load and as cards appear in a batch (AC 35)
Proof: run unit | ✓ tests/f3-upload-rules.test.ts > ordem natural > IMG_2 antes de IMG_10 e img_3 entre eles sem diferenciar caixa
Proof: run e2e | ✓ página do trabalho › a grade segue a ordem natural ao carregar e durante o lote

**C56** - With at least 1 photo and no batch running the line under the badge reads "Pacote: <package_size> fotos · <n> enviadas" (1 photo "· 1 enviada"), as in `captures/job-confirm-desktop.png`; with no photo or during a batch, "Pacote: <package_size> fotos" alone (AC 36)
Proof: run e2e | ✓ página do trabalho › linha do pacote conta as enviadas fora do lote
Proof: browser - reach the state, save `captures/job-confirm-desktop.running.png`

**C57** - With at least 1 photo, "Selecionar fotos" and "Selecionar pasta" stay in a compact strip above the grid and send as in C38 (AC 37)
Proof: run e2e | ✓ página do trabalho › com fotos a faixa compacta mantém Selecionar fotos e Selecionar pasta

**C58** - When every file of a batch is `ready`, `failed` or under "Não enviados", "Mantenha esta página aberta até terminar" is gone, the bar stays at "<total> de <total>" and "Não enviados" stays (AC 38)
Proof: run e2e | ✓ envio › no fim do lote some o aviso e ficam a barra cheia e Não enviados

### S4 - cada foto ganha a prévia com a marca dela

**C59** - The preview of a `photo` in `uploading` with a decodable JPEG or PNG original of up to 52428800 bytes is a JPEG whose longest side is min(1600, original's): 6000×4000 → 1600×1067, 1000×800 → 1000×800, a 4000×3000 JPEG with EXIF orientation 6 and GPS → 1200×1600 with no orientation tag, no EXIF and no XMP, a 2000×1000 PNG with transparency → a 1600×800 JPEG; the original stays byte for byte; the photo is `ready` and the answer is `{status: "ready", previewUrl}` with a read URL of 3600 s for `preview.jpg` (AC 39)
Proof: run unit | ✓ tests/f3-preview.test.ts > prévia > lado maior de até 1600 px sem ampliar
Proof: run unit | ✓ tests/f3-preview.test.ts > prévia > orientação EXIF aplicada nos pixels e nenhum metadado na prévia
Proof: run unit | ✓ tests/f3-preview.test.ts > prévia > PNG com transparência vira JPEG e o original fica como chegou

**C60** - An original that does not start with the JPEG or PNG bytes (a HEIC), a JPEG cut in half and an object of 52428801 bytes mark the `photo` `failed`, keep the original, write no preview and answer `{status: "failed"}`; through the page the card shows "Prévia falhou" with "Apagar" (AC 40)
Proof: run unit | ✓ tests/f3-preview.test.ts > prévia > HEIC, JPEG cortado e objeto acima do limite falham sem prévia
Proof: run e2e | ✓ página do trabalho › prévia que falha mostra Prévia falhou com Apagar

**C61** - Requesting the preview with no original in the bucket answers `409` `original_missing` and the `photo` stays `uploading` (AC 41)
Proof: run unit | ✓ tests/f3-preview.test.ts > prévia > sem o original responde original_missing e a foto fica em uploading
Proof: run e2e | ✓ api › prévia sem o original responde 409 original_missing

**C62** - The watermark is the logo when she has one and her `business_name` in text when she has none, centred, 32% to 38% of the preview's width - or smaller, never cropped, when that would make it taller than 80% of the preview: a 100×400 logo on 1600×1000 is 800 px tall and 200 px wide (settled mid-build) - at 40% opacity (a solid logo changes a mid-grey pixel by 51 ± 4); "Beatriz & Lucas" and `<b>Estúdio</b>` are drawn as typed (AC 42)
Proof: run unit | ✓ tests/f3-preview.test.ts > marca d'água > logo centrado com 35% da largura e 40% de opacidade
Proof: run unit | ✓ tests/f3-preview.test.ts > marca d'água > logo alto encolhe até caber em 80% da altura sem cortar
Proof: run unit | ✓ tests/f3-preview.test.ts > marca d'água > sem logo o nome comercial centrado com 35% da largura e 40% de opacidade
Proof: run unit | ✓ tests/f3-preview.test.ts > marca d'água > nome com & e marcação é desenhado como digitado

**C63** - After the logo or the `business_name` changes, an existing `preview.jpg` stays byte for byte, and the next preview carries the new brand (AC 43)
Proof: run unit | ✓ tests/f3-preview.test.ts > prévia > trocar a marca não refaz a prévia pronta e a próxima usa a marca nova

**C64** - Requesting the preview again for a `ready` or `failed` photo writes nothing and answers the same status, with a new `previewUrl` when `ready` (AC 44)
Proof: run unit | ✓ tests/f3-preview.test.ts > prévia > pedir de novo não refaz e devolve o mesmo estado

**C65** - The job page shows each `ready` card through a read URL of `preview.jpg` with `X-Amz-Expires=3600`, and neither the page's HTML nor the JSON of the register and preview routes holds a URL to an `original` key other than the upload URL (AC 45)
Proof: run e2e | ✓ página do trabalho › cartões ready usam a URL de leitura da prévia e nada aponta para o original

**C66** - `.specs/features/f3-trabalho-e-upload/previews/` holds 3 previews generated by the code from free-licence photos, one with a logo and two without, with each source's licence noted, and `checks.md` records the owner's approval of them in their words (AC 46)
Proof: run previews | PASS C66 three previews, one with a logo and two without, with their sources
Proof: run previews | PASS C66 the owner's approval is recorded in their words

### S5 - o lote real passa em homologação

**C67** - In `homologacao`, 50 free-licence JPEGs, some with EXIF orientation 6 and 8, uploaded from a phone browser at 360 px, and 50 from a desktop browser at 1280 px, all end `ready` with an upright preview carrying the watermark, and no `photo` of those jobs is `uploading` at the end (AC 47)
Proof: run homologacao | PASS C67 100 photos ready in homologacao, upright with the watermark, none uploading

**C68** - In `homologacao`, the preview request of a 15 MB JPEG answers within 5 s, measured once (AC 48)
Proof: run homologacao | PASS C68 the preview of a 15 MB JPEG answered within 5 s in homologacao

**C69** - At 360 px, `/dashboard` with and without jobs, `/dashboard/jobs/new` with and without the error, `/dashboard/jobs/<id>/edit`, `/dashboard/jobs/<id>` empty, during a batch and with each confirmation open have no horizontal scroll and show every label, field, message and action of their 1280 px capture in one column (AC 49)
Proof: run e2e | ✓ 360 px › lista, novo trabalho e editar cabem sem rolar na horizontal
Proof: run e2e | ✓ 360 px › página do trabalho vazia, no lote e com as caixas cabe sem rolar na horizontal

### Found by the Verifier

**C70** - A batch has at most 3 files between register, send and preview at once: with every `PUT` held, 5 selected files give 3 registrations, the other 2 wait, and all 5 end `ready` once released (plan, Assumptions "Arquivos em voo")
Proof: run e2e | ✓ regras do lote › no máximo 3 arquivos ficam em voo ao mesmo tempo

**C71** - While a batch runs, leaving the page asks for confirmation (`beforeunload`); once it ends, the page closes with no question (plan, Assumptions "Sair da página no meio do lote")
Proof: run e2e | ✓ regras do lote › sair no meio do lote pede confirmação e depois do lote não

**C72** - When the session is no longer valid in the middle of a batch, the page goes to `/login` and records nothing (plan, Assumptions "Sessão vencida no meio do lote")
Proof: run e2e | ✓ regras do lote › sessão vencida no meio do lote leva ao login

**C73** - A folder that brings the same name twice follows AD-040 against the first: the same size counts in "<n> já estavam no trabalho", another size is listed "<nome> — Outra foto com este nome já está no trabalho", and each name is one `photo` (plan, Assumptions "Nomes repetidos no mesmo lote")
Proof: run e2e | ✓ regras do lote › o mesmo nome duas vezes no lote segue a AD-040 contra o primeiro

## Coverage

| Set (size) | Member -> proof | Unproven |
| --- | --- | --- |
| one-way doors in `Landing` (5) | 1 C1, C2, C4, C5, C7, C11 (`producao` and the cross-key isolation of AC 3: DT-002, AD-043) · 2 C51, C33 · 3 C12 · 4 C10 · 5 C9, C10 | - |
| stored shape: tables (2) | `job` C12 · `photo` C12 | - |
| stored shape: relations (2) | `photographer` → `job` no cascade C12 · `job` → `photo` cascade C12 | - |
| stored shape: objects (2) | `original` C51, C39 · `preview.jpg` C59, C65 | - |
| `photo.status` transitions (7) | → `uploading` C39 · `uploading` → `uploading` C45, C46 · → `ready` C59 · → `failed` C60 · `uploading` → deleted C52 · `ready` → deleted C52 · `failed` → deleted C52 | - |
| `GET /dashboard` statuses (2) | 200 C37, C14 · 303 login - the proxy rule of F2 C30, unchanged | - |
| `GET /dashboard/jobs/new` statuses (2) | 200 C19 · 303 login C35 (no-session row of the e2e) | - |
| `POST /dashboard/jobs/new` outcomes (3) | 303 job C21 · refusal page C25, C26 · 303 login C35 | - |
| `GET /dashboard/jobs/<id>` statuses (3) | 200 C21 · 404 C35 · 303 login C35 | - |
| `GET /dashboard/jobs/<id>/edit` statuses (3) | 200 C30 · 404 C35 · 303 login C35 | - |
| `POST /dashboard/jobs/<id>/edit` outcomes (3) | 303 C30 · refusal page C30 · 404 C35 | - |
| Server Action "Apagar trabalho" outcomes (3) | 303 `/dashboard` C33 · strip C34 · 404 C35 | - |
| `POST /dashboard/jobs/<id>/photos` statuses (7) | 201 C39, C45 · 200 skipped C45 · 409 C47 · 422 C44, C48 · 400 C44 · 404 C35 · 303 login C35 | - |
| `POST .../photos/<photoId>/preview` statuses (4) | 200 C59, C60 · 409 C61 · 404 C35 · 303 login C35 | - |
| Server Action "Apagar foto" outcomes (3) | 303 C52 · strip C54 · 404 C35 | - |
| AC 6 cases: 4 variables, absent and empty (8) | `R2_ACCOUNT_ID` C6 · `R2_ACCESS_KEY_ID` C6 · `R2_SECRET_ACCESS_KEY` C6 · `R2_BUCKET` C6 - one table-driven test over the 8 cases; `next start` C6 for `R2_BUCKET` | - |
| AC 10 examples (6) | date C16 · 10:00 and 10:01 C16, C17 · "1 foto" C16 · "Pacote: 1 foto" C16 · `uploading` + `failed` C16 · another's C16, C17 | - |
| AC 12 examples (4) | name trimmed C20 · e-mail lower C20 · 1 C20 · 1000 C20 | - |
| AC 13 examples (6) | `0` C23 · `1001` C23 · `30.5` C23 · `abc` C23 · empty C23 · `30` C23 - one table-driven test | - |
| AC 14 examples (6) | 80 C26 · 81 C26 · `"   "` C26 · `clara@email` C26 · `clara mendes@…` C26 · `clara.mendes@…` C26 - one table-driven test | - |
| AC 17 examples (3) | 0 C31 · 1 C31 · 48 C31 | - |
| AC 20 cases (4) | other photographer C35 · no job C35 · not uuid C35 · `in_selection` C35 - one e2e over the 7 routes, plus the 2 `photoId` cases on 2 routes | - |
| AC 25 examples (5) | HEIC C42, C43 · JPEG as `.png` C42 · text as `.jpg` C42, C43 · 52428800 C42 · 52428801 C42, C43 | - |
| AC 26 refusals (4) | `unsupported_type` C44 · `too_large` C44 · `invalid_name` C44 · `invalid_request` C44 | - |
| AC 27 example (1) | 300 with 120 `ready` and 1 `uploading` C45 (unit, full size); C46 (page, 5 files) | - |
| AC 28 examples (2) | other size C47 · case only C47 | - |
| AC 29 examples (3) | 999 and two at once C48 · 1000 C48 · after a delete C48 | - |
| AC 30 failures (2) | status 500 C49 · network error C49 | - |
| AC 33 cards (3) | `ready` C52 · "Prévia falhou" C52 · "Envio não terminou" C52 | - |
| AC 35 examples (3) | 2 before 10 C55 · 0408 before 0409 C55 · `img_3` between C55 | - |
| AC 39 examples (5) | 6000×4000 C59 · 1000×800 C59 · EXIF 6 + GPS C59 · PNG alpha C59 · original unchanged C59 | - |
| AC 40 examples (3) | HEIC C60 · cut JPEG C60 · 52428801 C60 | - |
| AC 42 examples (3) | logo C62 · "Beatriz & Lucas" C62 · `<b>Estúdio</b>` C62 | - |
| page messages under "Não enviados" (5) | "Exporte em JPEG" C42, C43 · "Maior que 50 MB" C42, C43 · "Outra foto com este nome já está no trabalho" C47 · "Limite de 1000 fotos por trabalho" C48 · "Falha de rede" C49 | - |
| source controls: `jobs-empty-desktop` (5) | Leafen mark C36 · "Trabalhos" C36 · "Marca", "Senha", "Sair" C36 · "Criar trabalho" (header) C19 · "Criar trabalho" (empty state) C19 | - |
| source controls: `jobs-desktop` (2) | "Criar trabalho" C19 · each row C17 | - |
| source controls: `job-new-desktop` and `-error` (6) | "Voltar para trabalhos" C27 · "Nome do cliente" C19 · "E-mail do cliente" C19 · "Tamanho do pacote (fotos incluídas)" C19 · "Criar trabalho" C21 · "Cancelar" C27 | - |
| source controls: `job-edit-desktop` (7) | "Voltar para trabalhos" C30 · "Nome do cliente" C30 · "E-mail do cliente" C30 · "Tamanho do pacote (fotos incluídas)" C30 · "Salvar" C30 · "Cancelar" C30 · "Apagar trabalho" C31 | - |
| source controls: `job-empty-desktop` (5) | "Voltar para trabalhos" C27 · "Editar" C30 · drop area C38 · "Selecionar fotos" C38 · "Selecionar pasta" C38 | - |
| source controls: `job-uploading-desktop` (4) | "Apagar" on "Prévia falhou" C52, C60 · "Apagar" on "Envio não terminou" C52, C50 · "Não enviados" toggle C43 · "Editar" C30 | - |
| source controls: `job-confirm-desktop` (4) | "Cancelar" (photo) C52 · "Apagar foto" C52 · "Cancelar" (job) C31 · "Apagar trabalho" C33 | - |
| screens at 360 px, AC 49 (9) | list empty C69 · list C69 · new C69 · new error C69 · edit C69 · job empty C69 · batch C69 · photo box C69 · job box C69 - two tests | - |
| plan Assumptions the page builds (4) | files in flight C70 · leaving mid-batch C71 · session ended mid-batch C72 · a name twice in a batch C73 | - |
| AC 42 logo shapes (2) | wide C62 · tall C62 | - |
| startup config: R2 variables (3 places) | `next start` C6 · e2e server (`playwright.config.ts`) C10 · vitest substitute in process C9 | - |

## Swept

- validation: C23, C26, C42, C44 - the server rereads every field and every file; nothing lives only in the browser's check
- failure modes: C34, C54 (storage refusing a delete keeps every row), C49 (a failed `PUT` leaves the photo resumable), C60 (an original that does not decode is `failed`, never a crash)
- idempotency: C45, C46 (a reselected folder never duplicates), C64 (a repeated preview request writes nothing)
- authorization: C35 (ownership and `draft` on every route), C4 (nothing in the bucket is public; no key reaching the other environment's bucket is AC 3, DT-002 by AD-043), C65 (no URL to an original leaves the app)
- concurrency: C48 (two registrations at the 1000 cap lock the job row)
- data lifecycle: C33 (objects before rows), C63 (an existing preview is never rewritten), C29 (a saved job comes back as saved)
- dependency failure: C34, C54 (storage), C61 (original absent), C49 (network)
- state transitions: Coverage row `photo.status transitions`, and C35 (`in_selection` is not editable)
- observability: n/a - the plan asks for no logging, metric or trace in this feature

## Handoff

- **Settled mid-build:** asked about the 3 example previews of AC 46 (white text at 40% nearly vanishes on the light paper of the rings photo), user: "Aprovo como está" - the previews are approved as generated (C66); asked how they enter the PR past the `.gitignore`, user: "Exceção no .gitignore (Recommended)" - `!.specs/features/*/previews/*.jpg` with the origin noted and a `SOURCES.md`; asked what to do with `pnpm gates` red on the hooks test (active decisions past the 10000 characters of the SessionStart hook after AD-040 and AD-041), user: "Encurtar a AD-041 (Recommended)" - only AD-041's Decision text is rewritten, same meaning; asked whether to record the two approved departures from the F3 captures (the compact strip with "Selecionar fotos" and "Selecionar pasta" above the grid, and "Apagar" on every card), user: "Registrar como decisão (Recommended)" - a new AD and two rows in the plan's `## Differences from the source`; with AD-041 shortened and the new AD, the active decisions were still 275 characters past the hook; asked, user: "Encurtar as mais longas (Recommended)" - the Decision text of the longest active decisions is rewritten, same meaning, Rationale untouched; the Verifier found a tall logo drawn at 12.5% of the width (AC 42: 35% of a 1600 px preview would be taller than the photo); asked, user: "35% ou o que couber (Recommended)" - the mark is 35% of the preview's width unless that makes it taller than 80% of the preview, and then it shrinks until it fits, never cropped (AC 42 and C62 carry the qualification); asked at the end for push and PR, user: "Push e pr" - `feature/f3-trabalho-e-upload` pushed and PR #33 opened against `develop`, nothing changed on R2 or Railway; asked after the PR #33 review fix (F1, `e823099`) whether to push, user: "Push" - pushed to `feature/f3-trabalho-e-upload`; asked whether the screens round 2 at `6d641c2` stands after `113d42c` (test only) and `e823099` (one line of `job-workspace.tsx`: a biome suppression with its reason in place of `void serverCards;`, same effect, nothing drawn changes), user: "Aceitar a rodada 2" - the 9 pictures and `screens.md` stand, no third round; the gate's screens line is this decision; asked why `producao` must be proven now (F3 only runs in `homologacao`; `producao` deploys from `master`, which has no F3), options "keep" or "split", user: "Opção 2, separar" - AD-043 and DT-002: AC 1, 2, 4 and 5 and C1, C2, C4 and C5 cover `homologacao` only, AC 3 and C3 move to DT-002 (proven before F3 goes to `master`), `verify-f3-live.ts` takes the environment (`r2 producao` and `railway producao` are DT-002's proofs); AD-043 left 28 characters past the SessionStart hook, so, as the owner settled for the same limit before ("Encurtar as mais longas"), AD-043's Decision is terse and AD-026 and AD-027 drop words another decision already says (the healthcheck values of AD-023; the list of tools after "qualquer ferramenta"), same meaning, Rationale untouched; the live run of C4 got `400` `InvalidArgument` (`Authorization`) for an unsigned `GET` of an existing object and of a missing one, and `403` `ExpiredRequest` for the expired URL - R2 refuses a request with no `Authorization` before reading the object; asked, options "R2's real values", "any 4xx without the object" or "keep `403`", user: "1" - AC 4 and C4 fix `400` `InvalidArgument` with no object bytes for unsigned and `403` `ExpiredRequest` for expired; asked at the end to push (PR #33 already merged), user: "ok pode subir" - `feature/f3-trabalho-e-upload` pushed with PR #34 to `develop`, and the F4 design (`.design/f4-pre-triagem.md`, untracked here) committed on `feature/f4-desenho-pre-triagem` from `origin/develop` and pushed with PR #35, as the owner asked ("versione o .design/f4-pre-triagem.md em outra branch")
- **Dispatched:** Verifier round 1 at `695e994` (proofs at `134d6a3`, the commits after only touch `checks.md` and `proofs.md`), returned: FAIL, 7 findings; screens sub-agent round 1 at `695e994` (pictures taken at `80c6371`, no code changed since), returned: 4 of 9 diverge, 1 row each (`folder_open` icon; `Não enviados` cut off in the batch picture; both boxes dim the whole window where the capture dims only the grid); screens sub-agent round 2 (resumed) at `6d641c2`, pictures re-saved at `ae1f97f`, returned: all 9 match
- **Boundary:** C6, C8-C66, C69 and C70-C72 closed at `ae1f97f` (first at `413a718`), C73 at `113d42c`; `113d42c` changes only `e2e/f3-upload.spec.ts` after the screens round 2 at `6d641c2` - no app code, the pictures stand; `e823099` (PR #33 review, F1) swaps `void serverCards;` in `job-workspace.tsx` for a biome suppression with the reason - same effect, same dependencies, nothing drawn changes, the pictures stand, and the gate hands it to the user (C8 after the active decisions were shortened, C66 after the owner approved the previews); C1, C4, C5, C7, C67 and C68 wait for go-live in homologacao (the owner's `wrangler` login and the `homologacao` key; C67 and C68 prove from `homologacao.md`, written by the walk in homologacao); C2 passes live since the split of AD-043; C3 and the `producao` half of C1, C2, C4 and C5 are DT-002
- **Abandoned:** `Run e2e` without `WT_SESSION=1`: on Windows outside a UTF-8 terminal Playwright prints `ok` for `✓` and every e2e proof read `no test ran` though all passed (the variable only tells it the terminal speaks UTF-8; no effect on Linux). `@aws-sdk/client-s3` 3.1186.0, the plan's npm reading: pnpm refused it under the minimum release age and offered an exclusion; 3.1185.0 is taken instead, with no exclusion. `notFound()` in the job pages for AC 20: with the layout streaming first it answered `200`; the 404 moved to `proxy.ts`, which already reads the database (plan path, step 1, updated)
- **Walked:** at `ae1f97f` (round 2, after the fix pass; first at `80c6371`), `next start` on a PGlite by socket with the substitute of door 5 at 127.0.0.1:9100, Chromium at 1280×1024 (the uploading state full page at 1280 wide, 1199 tall like its capture), mouse off the controls, logged in as "Helena Viana Fotografia" with no logo: `/dashboard` empty; `/dashboard` with five jobs as in the capture (photos as `failed` rows to give the counts); `/dashboard/jobs/new` empty and after "Criar trabalho" with package `0`; a new job page (empty); its edit page; a job page in a batch, kept to one row of cards so the whole state fits the capture's 1280×1199 window under the compact strip of AD-042 - one `ready` preview made by `makePreview` from a CC0 photo and selected again (`1 já estavam no trabalho`), one `failed`, two `PUT`s held (`Enviando`), one `PUT` aborted (`Falha de rede`, then its card `Envio não terminou`), a HEIC and a file of 52428801 bytes refused in the browser; a job "Ana Souza" with 48 photos, the photo box after the storage refused the delete (strip above it); its edit page with the job box after the same refusal. `job-confirm-desktop.png` draws both boxes and the strip at once over the job page, a sheet of states: the product opens one box at a time, the photo box over the job page and the job box over the edit page (AC 17, Surface), so the capture gets two pictures, `job-confirm-desktop.running.png` (photo box) and `job-confirm-job-desktop.running.png` (job box). How she reaches each state: the list from "Trabalhos" or the Leafen mark; "Criar trabalho" from the list; the job page from its row; "Editar" from the job page; a batch with "Selecionar fotos", "Selecionar pasta" or a drop on the area; the photo box with "Apagar" on a card; the job box with "Apagar trabalho" on the edit page. Pictures: `captures/*.running.png`
