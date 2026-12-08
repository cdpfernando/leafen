# F3 Trabalho e upload verification

**Verdict**: FAIL
**Proofs**: `proofs.md` at 134d6a3 (HEAD 695e994 only changes `checks.md` and `proofs.md`)
**Verifier**: independent sub-agent (author != verifier)

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | `verify-f3-live.ts r2` `C1 <bucket> has no public URL and the CORS of door 1` | yes, as written - dev-url must read "disabled", no custom domain, exactly one origin equal to the environment's, PUT/GET/Content-Type/ETag/3600 present and no other method; not run yet (no R2 account) |
| C2 | `verify-f3-live.ts railway` `C2 <env> has the four R2 variables` | yes, as written - each of the four non-empty, `R2_BUCKET` equal to the bucket, `R2_ENDPOINT` absent; not run yet |
| C3 | `verify-f3-live.ts r2` `C3 the homologacao key cannot write to leafen-producao` / `C3 the producao key cannot read leafen-homologacao` | yes, as written - asserts `403` and reads the key back with the producao key to prove nothing was stored; not run yet |
| C4 | `verify-f3-live.ts r2` `C4 <bucket> refuses an unsigned GET and an expired read URL` | yes, as written - writes a `preview.jpg`, asserts `403` bare and `403` after 2 s on a 1 s URL, in both buckets; not run yet |
| C5 | `verify-f3-live.ts r2` `C5 <bucket> answers the preflight only for its own origin` | yes, as written - no header for `https://exemplo.invalid`, the own origin echoed; not run yet |
| C6 | `f3-storage.test.ts` `cada uma das quatro ausente ou vazia é nomeada sozinha na mensagem`; `f3-startup.spec.ts` `next start sem R2_BUCKET ...` / `next start com as quatro variáveis ...` | yes - 8 cases each name only their variable; `next start` exits non-zero naming `R2_BUCKET`, and serves `200` with the four and no endpoint |
| C7 | `verify-f3-live.ts r2` `C7 leafen-homologacao refuses a PUT with another Content-Type ...` / `... past 3600 s` | yes, as written - `403` for `image/png` and the object absent, `200` for `image/jpeg`, `403` and absent for a URL signed 3601 s ago; not run yet |
| C8 | `env -u R2_* pnpm gates` | yes - exit 0 with every `R2_*` unset |
| C9 | `f3-storage.test.ts` `substituto` (4 tests) | yes - PUT/GET/HEAD size and missing key, prefix list over 3 pages with `pageSize: 2`, batch delete, `403` with `Request has expired` and `SignatureDoesNotMatch`, preflight only for the configured origin; the substitute recomputes SigV4 |
| C10 | `f3-config.test.ts` `o playwright sobe o substituto do R2 ...` / `dependências do door 4` | yes |
| C11 | `f3-storage.test.ts` `sem R2_ENDPOINT assina para a conta do R2 com endereço por caminho` | yes - origin, path-style pathname, `auto` in the credential scope, and `R2_ENDPOINT` override |
| C12 | `f3-schema.test.ts` `banco` (3 tests) | yes - exact column list with defaults, FK text without `ON DELETE` for `photographer`, cascade for `photo`, UNIQUE, index, and the CHECKs exercised by refused inserts |
| C13 | browser - `captures/jobs-empty-desktop.running.png` | n/a here - judged by `screens.md` |
| C14 | `f3-jobs.spec.ts` `lista › sem trabalho mostra Nenhum trabalho ainda com Trabalhos marcado` | yes |
| C15 | browser - `captures/jobs-desktop.running.png` | n/a here - judged by `screens.md` |
| C16 | `f3-jobs.test.ts` `lista › só os trabalhos dela ...`; `f3-upload-rules.test.ts` `data em DD mmm AAAA ...` / `singular de foto e de pacote` | yes - order 10:01 before 10:00, counts 2 (uploading + failed) and 1, B's jobs absent, `06 dez 2026`, `1 foto`, `Pacote: 1 foto` |
| C17 | `f3-jobs.spec.ts` `lista › cada linha mostra nome, Rascunho, pacote, fotos e data e abre o trabalho` | yes |
| C18 | browser - `captures/job-new-desktop.running.png` | n/a here - judged by `screens.md` |
| C19 | `f3-jobs.spec.ts` `novo trabalho › Criar trabalho no cabeçalho e no vazio abre o formulário ...` | yes - both links, and the multipart body carries the three names |
| C20 | `f3-jobs.test.ts` `criar › grava em draft ...` / `pacote 1 e 1000 são aceitos` | yes |
| C21 | `f3-jobs.spec.ts` `novo trabalho › campos válidos respondem 303 para a página do trabalho` | yes |
| C22 | browser - `captures/job-empty-desktop.running.png` | n/a here - judged by `screens.md` |
| C23 | `f3-jobs.test.ts` `criar › pacote fora de 1 a 1000 ou que não é inteiro não grava nada` | yes - all five refusals with the exact message, no row, `30` accepted |
| C24 | browser - `captures/job-new-error-desktop.running.png` | n/a here - judged by `screens.md` |
| C25 | `f3-jobs.spec.ts` `novo trabalho › pacote recusado mostra a mensagem sob o campo ...` | yes |
| C26 | `f3-jobs.test.ts` `criar › limites do nome do cliente e formato do e-mail`; `f3-jobs.spec.ts` `nome e e-mail recusados ...` | yes |
| C27 | `f3-jobs.spec.ts` `novo trabalho › Cancelar e Voltar para trabalhos ...` | yes |
| C28 | browser - `captures/job-edit-desktop.running.png` | n/a here - judged by `screens.md` |
| C29 | `f3-jobs.test.ts` `editar › salva com as regras de criar e a recusa não muda nada` | yes - trims and lowers, the other job untouched, a refused package changes nothing |
| C30 | `f3-jobs.spec.ts` `editar` (2 tests) | yes |
| C31 | `f3-upload-rules.test.ts` `caixa de apagar o trabalho com 0, 1 e 48 fotos`; `f3-jobs.spec.ts` `apagar trabalho › Apagar trabalho abre a caixa ...` | yes |
| C32 | browser - `captures/job-confirm-job-desktop.running.png` | n/a here - judged by `screens.md` |
| C33 | `f3-jobs.test.ts` `apagar › apaga os objetos do prefixo ...`; `f3-jobs.spec.ts` `apagar trabalho › confirmar apaga ...` | yes - ready, failed and uploading-with-original under the prefix all gone, another job's objects and rows kept, `303` to `/dashboard` |
| C34 | `f3-jobs.test.ts` `apagar › falha do armazenamento no 2º objeto ...`; `f3-jobs.spec.ts` `apagar trabalho › falha do armazenamento mantém a caixa ...` | yes |
| C35 | `f3-jobs.test.ts` `posse › só a dona acha o trabalho em draft`; `f3-jobs.spec.ts` `posse › toda rota do trabalho responde 404 ...` | yes - four cases on open, edit, both action posts, register and preview, the two `photoId` cases, and the delete-photo action replayed with another session |
| C36 | `f3-jobs.spec.ts` `cabeçalho › Trabalhos fica marcado ...`; `f2-brand.spec.ts` `cabeçalho › mostra o nome comercial, o logo só quando existe ...` | yes |
| C37 | `f2-account.spec.ts` `sessão › /dashboard abre a lista de trabalhos`, `entrar › ...`, `cadastro › ...`, `redefinir › ...` | yes - `200`, `redirectedFrom()` null, heading "Trabalhos"; the three flows land on `/dashboard` |
| C38 | `f3-upload.spec.ts` `envio › Selecionar fotos abre ...` / `arquivos soltos na área ...`; `f3-upload-rules.test.ts` `pasta solta é lida com as subpastas` | yes |
| C39 | `f3-upload.spec.ts` `envio › 3 JPEGs novos viram 3 fotos ready ...` | yes |
| C40 | browser - `captures/job-uploading-desktop.running.png` | n/a here - judged by `screens.md` |
| C41 | `f3-upload.spec.ts` `envio › durante o lote mostra o aviso, a barra e Enviando nos cartões` | yes |
| C42 | `f3-upload-rules.test.ts` `tipo pelos primeiros bytes e tamanho de 1 a 52428800` | yes |
| C43 | `f3-upload.spec.ts` `envio › arquivos que não servem ficam em Não enviados ...` | yes |
| C44 | `f3-photos.test.ts` `registro › recusa tipo, tamanho e nome fora da regra ...`; `f3-upload.spec.ts` `api › registro recusa ...` | yes on the named values; see the finding on a `byteSize` above the limit that is not a safe integer |
| C45 | `f3-photos.test.ts` `registro › nome e tamanho de foto ready ou failed ...` / `lote de 300 retomado ...` | yes |
| C46 | `f3-upload.spec.ts` `envio › selecionar a pasta de novo ...` | yes |
| C47 | `f3-photos.test.ts` `registro › mesmo nome com outro tamanho ...`; `f3-upload.spec.ts` `envio › mesmo nome com outro tamanho fica em Não enviados` | yes |
| C48 | `f3-photos.test.ts` `registro › teto de 1000 fotos vale com dois registros ao mesmo tempo`; `f3-upload.spec.ts` `envio › trabalho com 1000 fotos ...` | no - the "two at once" half passes with the row lock removed: PGlite serializes transactions |
| C49 | `f3-upload.spec.ts` `envio › PUT que falha deixa a foto em uploading ...` | yes - one `500`, one aborted, both `uploading`, both listed, bar "2 de 2" |
| C50 | `f3-upload.spec.ts` `página do trabalho › foto em uploading mostra Envio não terminou com Apagar` | yes |
| C51 | `f3-photos.test.ts` `registro › a URL de envio aponta para a chave do original ...` | yes |
| C52 | `f3-photos.test.ts` `apagar › apaga original e prévia e depois a linha`; `f3-upload.spec.ts` `apagar foto › Apagar em cada cartão ...` | yes |
| C53 | browser - `captures/job-confirm-desktop.running.png` | n/a here - judged by `screens.md` |
| C54 | `f3-photos.test.ts` `apagar › falha do armazenamento mantém a linha`; `f3-upload.spec.ts` `apagar foto › falha do armazenamento mantém a caixa com a faixa` | yes |
| C55 | `f3-upload-rules.test.ts` `IMG_2 antes de IMG_10 ...`; `f3-upload.spec.ts` `página do trabalho › a grade segue a ordem natural ...` | yes |
| C56 | `f3-upload.spec.ts` `página do trabalho › linha do pacote conta as enviadas fora do lote`; browser `job-confirm-desktop.running.png` | yes - 0 photos, during a batch, "· 1 enviada", "· 3 enviadas" with failed and uploading |
| C57 | `f3-upload.spec.ts` `página do trabalho › com fotos a faixa compacta ...` | yes |
| C58 | `f3-upload.spec.ts` `envio › no fim do lote some o aviso ...` | yes |
| C59 | `f3-preview.test.ts` `prévia › lado maior de até 1600 px ...` / `orientação EXIF ...` / `PNG com transparência ...` | yes - exact sizes, the red band on top after orientation 6, no orientation/EXIF/XMP, white for transparency, original byte-equal, `X-Amz-Expires=3600` |
| C60 | `f3-preview.test.ts` `prévia › HEIC, JPEG cortado e objeto acima do limite ...`; `f3-upload.spec.ts` `página do trabalho › prévia que falha ...` | yes |
| C61 | `f3-preview.test.ts` `prévia › sem o original responde original_missing ...`; `f3-upload.spec.ts` `api › prévia sem o original ...` | yes |
| C62 | `f3-preview.test.ts` `marca d'água` (3 tests) | yes on the logo and text shapes tested (wide 300×120 logo, one-line text); see the finding on a tall logo |
| C63 | `f3-preview.test.ts` `prévia › trocar a marca não refaz a prévia pronta ...` | partly - the existing preview is byte-equal, but the next preview is only checked for the new logo; a `business_name`-only change is not tested |
| C64 | `f3-preview.test.ts` `prévia › pedir de novo não refaz e devolve o mesmo estado` | yes |
| C65 | `f3-upload.spec.ts` `página do trabalho › cartões ready usam a URL de leitura da prévia ...` | yes |
| C66 | `verify-f3-live.ts previews` `C66 three previews ...` / `C66 the owner's approval ...` | yes - 3 JPEGs, each named in `SOURCES.md`, one "com logo", a licence (CC0 on each row), a quoted approval on the AC 46 line |
| C67 | walk - homologacao, 50 + 50 JPEGs | no - `proofs.md` marks it `pass (Walked)` though the walk needs homologacao with R2, which does not exist yet |
| C68 | walk - homologacao, 15 MB JPEG preview within 5 s | no - same as C67 |
| C69 | `f3-mobile.spec.ts` `360 px` (2 tests) | partly - no horizontal scroll is held on all 9 states, but "every label ... of its 1280 px capture" is a sample |
| C70 | `f3-upload.spec.ts` `regras do lote › no máximo 3 arquivos ficam em voo ao mesmo tempo` | yes - with every PUT held, 3 held and 3 registrations still after 800 ms (a limit of 4 or more registers and holds more, a limit of 2 never reaches 3), then "5 de 5" and 5 registrations once released |
| C71 | `f3-upload.spec.ts` `regras do lote › sair no meio do lote pede confirmação e depois do lote não` | yes - `close({runBeforeUnload: true})` mid-batch raises one `beforeunload` (none armed fails); after "1 de 1" a second close shuts the page with no new dialog (a listener left armed keeps it open and fails `isClosed`) |
| C72 | `f3-upload.spec.ts` `regras do lote › sessão vencida no meio do lote leva ao login` | yes - `session_version` bumped, the register's 303 lands the page on `/login` (without `toLogin` the followed 200 reads as skipped and the page stays), and no `photo` row; the session ends before the first file, so a redirect at the preview step is not exercised |
| C73 | `f3-upload.spec.ts` `regras do lote › o mesmo nome duas vezes no lote segue a AD-040 contra o primeiro` | partly - "2 de 2", "1 já estavam no trabalho", the `IMG_0002.JPG` message and one `ready` row per name are held (no client-side rule gives "3 de 3"); which `IMG_0002.JPG` is kept is not asserted, so comparing against the last file would also pass |

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| C48's "two registrations at once" passes without the job row lock, so it cannot catch losing the lock | Throwaway at HEAD: `lib/photos.ts` copied with `.for("update")` removed, 999 photos, `Promise.all` of two registrations → `[201, 422]` and 1000 rows. PGlite runs one transaction at a time (`drizzle-orm/pglite/session.js` `client.transaction`) | prove the lock some other way: assert the `FOR UPDATE` in the SQL drizzle emits, or run the race against a real Postgres or the socket PGlite with two connections | `ae1f97f` - C48, new proof `o registro trava a linha do trabalho antes de contar as fotos` (the job row is selected `FOR UPDATE` before the count and the insert; fails with the lock removed) |
| A tall logo is drawn at 12.5% of the preview's width, not about 35% (AC 42) | Throwaway at HEAD: `makePreview` on a 1600×1000 grey with a black 100×400 logo → mark 0.125 of the width (300×120 and 400×400 → 0.350). `lib/preview.ts` `watermark` fits inside `height * 0.8`, so a portrait logo is limited by height | settle with the owner whether 35% of the width holds for portrait logos, then either size by width alone or write the height cap into AC 42 and C62, with a test on a portrait logo | `ae1f97f` - owner settled "35% ou o que couber (Recommended)": AC 42 and C62 carry the 80% height cap; new proof `logo alto encolhe até caber em 80% da altura sem cortar` |
| `byteSize` above 52428800 gets `400 invalid_request` instead of `422 too_large` when it is not a safe integer (AC 26) | Throwaway at HEAD: `registerPhoto` with `byteSize` `1e20` and `2**53` → `{status: 400, error: "invalid_request"}`; `-1` → `422 too_large`. `readRegistration` rejects any non-safe integer before the size rule | treat any finite number outside 1..52428800 as `too_large`, keeping `400` for non-numbers and fractions, and add `1e20` to C44 | `ae1f97f` - C44: any integer outside 1..52428800 is `too_large` (1e20 and -1 in the test) |
| C67 and C68 read `pass (Walked)` in `proofs.md` though their homologacao walks have not happened | `proofs.md` lines 120-121; `checks.md` line 11 says C67 and C68 wait for the owner's R2 account and DT-001; the plan's open question blocks go-live on S5. `check_proofs.py` passes any `walk` proof once a `**Walked:**` line exists, and that line records a local walk against the substitute | keep C67 and C68 red or pending until a homologacao walk is recorded, so the gate cannot close them early | `ae1f97f` - C67 and C68 now prove by `run homologacao`, which fails until `homologacao.md` records the walk in homologacao |
| C69 checks only some labels per 360 px state, not "every label, field, message and action of its 1280 px capture" (AC 49) | `e2e/f3-mobile.spec.ts`: the list with jobs skips the date and the header "Criar trabalho"; edit skips "Voltar para trabalhos", "E-mail do cliente" and "Tamanho do pacote (fotos incluídas)"; the confirm states skip the strip "Não foi possível apagar agora. Tente de novo." and the photo box's "Cancelar"; the batch skips "Editar" and "Voltar para trabalhos" | list every text of each capture's HTML (the strings in `captures/*.html` minus the AD-041 header) in `shows()` for its state, and reach the error-strip state at 360 px | `ae1f97f` - C69: every text of each capture at 360 px, the error strip reached for both boxes |
| C63 does not prove that a `business_name` change reaches the next preview | `tests/f3-preview.test.ts` `trocar a marca ...` sets a logo and renames in one step, and checks only that the next preview is darkened by the logo. With a logo the name is never drawn, so a stale name would pass | add a case with no logo: rename, make a new preview, and assert it differs from one made with the old name while the earlier preview stays byte-equal | `ae1f97f` - C63: rename with no logo, the next preview is drawn with the new, longer name (flatter at the same width) and the earlier one stays byte-equal |
| Four plan rules the page implements have no test | Assumptions "Arquivos em voo" (`IN_FLIGHT = 3`), "Sair da página no meio do lote" (`beforeunload`), "Sessão vencida no meio do lote" (`toLogin`) and "Nomes repetidos no mesmo lote" (`take`'s `seen` map) in `app/(studio)/dashboard/jobs/[id]/job-workspace.tsx`; no check or test names them | add e2e tests: at most 3 PUTs held at once, `beforeunload` armed only while the batch runs, a cleared session sends the page to `/login`, and a folder with the same name twice (same size counted as skipped, another size under "Não enviados") | `ae1f97f` - C70 (3 in flight), C71 (`beforeunload` only mid-batch), C72 (session ended goes to `/login`), C73 (a name twice in a batch) |
| C73 does not prove that the repeated name is judged against the first file | `e2e/f3-upload.spec.ts` `o mesmo nome duas vezes no lote ...` checks the message for `IMG_0002.JPG` and that one `IMG_0002.JPG` row is `ready`, but not its size; keeping `d/` (640×480) and refusing `c/` (64×48) would pass the same assertions | assert the stored `byte_size` of `IMG_0002.JPG` equals the `c/` file's length (the first in the folder's order), and that `d/`'s size is not stored | `113d42c` - C73: the files go in a known order and the test asserts the stored `byte_size` is the first `IMG_0002.JPG`'s, not the second's |

Own examples run at HEAD as throwaway tests, then deleted: the date across the year (`2026-01-01T02:59:59Z` → "31 dez 2025", `03:00:00Z` → "01 jan 2026") held; the package field (`"030"`, `" 30 "`, `"0001000"` accepted; `"+30"`, `"1e3"`, full-width digits refused) and e-mail (254 characters accepted, 255 refused, `clara@.com`, `a@@b.com`, trailing dot refused) held; the natural order with accents and leading zeros held. The captures and criteria agree on every label checked; the only departures from the captures are the four `Confirmed: y` rows.
