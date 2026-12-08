# f3-trabalho-e-upload proofs

**HEAD**: bcd465f
**Tree**: clean
**Shell**: C:/Program Files/Git\bin\bash.exe
**Result**: 103 pass, 22 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run r2 / PASS C1 leafen-homologacao has no public URL and the CORS of door 1 for https://leafen-homologacao.up` | **fail** |
| C1 | `run r2 / PASS C1 leafen-producao has no public URL and the CORS of door 1 for https://leafen.up.railway.app` | **fail** |
| C2 | `run railway / PASS C2 homologacao has the four R2 variables, R2_BUCKET leafen-homologacao and no R2_ENDPOINT` | **fail** |
| C2 | `run railway / PASS C2 producao has the four R2 variables, R2_BUCKET leafen-producao and no R2_ENDPOINT` | **fail** |
| C3 | `run r2 / PASS C3 the homologacao key cannot write to leafen-producao` | **fail** |
| C3 | `run r2 / PASS C3 the producao key cannot read leafen-homologacao` | **fail** |
| C4 | `run r2 / PASS C4 leafen-homologacao refuses an unsigned GET and an expired read URL` | **fail** |
| C4 | `run r2 / PASS C4 leafen-producao refuses an unsigned GET and an expired read URL` | **fail** |
| C5 | `run r2 / PASS C5 leafen-homologacao answers the preflight only for its own origin` | **fail** |
| C5 | `run r2 / PASS C5 leafen-producao answers the preflight only for its own origin` | **fail** |
| C6 | `run unit / ✓ tests/f3-storage.test.ts > variáveis do R2 > cada uma das quatro ausente ou vazia é nomeada sozin` | pass |
| C6 | `run e2e / ✓ R2 na partida › next start sem R2_BUCKET ou com R2_BUCKET vazia não serve e cita a variável` | pass |
| C6 | `run e2e / ✓ R2 na partida › next start com as quatro variáveis e sem R2_ENDPOINT serve` | pass |
| C7 | `run r2 / PASS C7 leafen-homologacao refuses a PUT with another Content-Type and accepts the signed one` | **fail** |
| C7 | `run r2 / PASS C7 leafen-homologacao refuses an upload URL past 3600 s` | **fail** |
| C8 | `env -u R2_ACCOUNT_ID -u R2_ACCESS_KEY_ID -u R2_SECRET_ACCESS_KEY -u R2_BUCKET -u R2_ENDPOINT pnpm gates` | pass |
| C9 | `run unit / ✓ tests/f3-storage.test.ts > substituto > guarda e devolve um objeto por PUT e GET e HEAD dá o tama` | pass |
| C9 | `run unit / ✓ tests/f3-storage.test.ts > substituto > lista por prefixo em mais de uma página e apaga em lote` | pass |
| C9 | `run unit / ✓ tests/f3-storage.test.ts > substituto > recusa URL vencida e PUT com outro Content-Type com 403` | pass |
| C9 | `run unit / ✓ tests/f3-storage.test.ts > substituto > responde o preflight só para a origem configurada` | pass |
| C10 | `run unit / ✓ tests/f3-config.test.ts > repositório > o playwright sobe o substituto do R2 e passa R2_ENDPOINT ` | pass |
| C10 | `run unit / ✓ tests/f3-config.test.ts > repositório > dependências do door 4` | pass |
| C11 | `run unit / ✓ tests/f3-storage.test.ts > fronteira > sem R2_ENDPOINT assina para a conta do R2 com endereço por` | pass |
| C12 | `run unit / ✓ tests/f3-schema.test.ts > banco > job e photo têm as colunas e as restrições do door 3` | pass |
| C12 | `run unit / ✓ tests/f3-schema.test.ts > banco > recusa e-mail não normalizado, status fora da lista e nome repe` | pass |
| C12 | `run unit / ✓ tests/f3-schema.test.ts > banco > apagar o trabalho apaga as fotos e apagar a fotógrafa com traba` | pass |
| C13 | `browser - reach the state, save captures/jobs-empty-desktop.running.png` | pass |
| C14 | `run e2e / ✓ lista › sem trabalho mostra Nenhum trabalho ainda com Trabalhos marcado` | pass |
| C15 | `browser - reach the state, save captures/jobs-desktop.running.png` | pass |
| C16 | `run unit / ✓ tests/f3-jobs.test.ts > lista > só os trabalhos dela, o mais novo primeiro, com as fotos em qualq` | pass |
| C16 | `run unit / ✓ tests/f3-upload-rules.test.ts > textos > data em DD mmm AAAA no fuso de São Paulo` | pass |
| C16 | `run unit / ✓ tests/f3-upload-rules.test.ts > textos > singular de foto e de pacote` | pass |
| C17 | `run e2e / ✓ lista › cada linha mostra nome, Rascunho, pacote, fotos e data e abre o trabalho` | pass |
| C18 | `browser - reach the state, save captures/job-new-desktop.running.png` | pass |
| C19 | `run e2e / ✓ novo trabalho › Criar trabalho no cabeçalho e no vazio abre o formulário que envia clientName, cli` | pass |
| C20 | `run unit / ✓ tests/f3-jobs.test.ts > criar > grava em draft com nome e e-mail aparados e o e-mail em minúscula` | pass |
| C20 | `run unit / ✓ tests/f3-jobs.test.ts > criar > pacote 1 e 1000 são aceitos` | pass |
| C21 | `run e2e / ✓ novo trabalho › campos válidos respondem 303 para a página do trabalho` | pass |
| C22 | `browser - reach the state, save captures/job-empty-desktop.running.png` | **diverges** (screens.md) |
| C23 | `run unit / ✓ tests/f3-jobs.test.ts > criar > pacote fora de 1 a 1000 ou que não é inteiro não grava nada` | pass |
| C24 | `browser - reach the state, save captures/job-new-error-desktop.running.png` | pass |
| C25 | `run e2e / ✓ novo trabalho › pacote recusado mostra a mensagem sob o campo e mantém os outros campos` | pass |
| C26 | `run unit / ✓ tests/f3-jobs.test.ts > criar > limites do nome do cliente e formato do e-mail` | pass |
| C26 | `run e2e / ✓ novo trabalho › nome e e-mail recusados mostram as duas mensagens de uma vez` | pass |
| C27 | `run e2e / ✓ novo trabalho › Cancelar e Voltar para trabalhos levam à lista sem gravar nada` | pass |
| C28 | `browser - reach the state, save captures/job-edit-desktop.running.png` | pass |
| C29 | `run unit / ✓ tests/f3-jobs.test.ts > editar > salva com as regras de criar e a recusa não muda nada` | pass |
| C30 | `run e2e / ✓ editar › Editar abre os campos preenchidos e Salvar responde 303 com os valores novos` | pass |
| C30 | `run e2e / ✓ editar › recusa mostra a mensagem e Cancelar e Voltar não mudam nada` | pass |
| C31 | `run unit / ✓ tests/f3-upload-rules.test.ts > textos > caixa de apagar o trabalho com 0, 1 e 48 fotos` | pass |
| C31 | `run e2e / ✓ apagar trabalho › Apagar trabalho abre a caixa com o nome e as fotos e Cancelar não muda nada` | pass |
| C32 | `browser - reach the state, save captures/job-confirm-job-desktop.running.png` | **diverges** (screens.md) |
| C33 | `run unit / ✓ tests/f3-jobs.test.ts > apagar > apaga os objetos do prefixo e depois as linhas e deixa os de out` | pass |
| C33 | `run e2e / ✓ apagar trabalho › confirmar apaga os objetos e as linhas e responde 303 para a lista` | pass |
| C34 | `run unit / ✓ tests/f3-jobs.test.ts > apagar > falha do armazenamento no 2º objeto não apaga linha e a nova ten` | pass |
| C34 | `run e2e / ✓ apagar trabalho › falha do armazenamento mantém a caixa com a faixa e a nova tentativa apaga` | pass |
| C35 | `run unit / ✓ tests/f3-jobs.test.ts > posse > só a dona acha o trabalho em draft` | pass |
| C35 | `run e2e / ✓ posse › toda rota do trabalho responde 404 para outra fotógrafa, id inexistente, id que não é uuid` | pass |
| C36 | `run e2e / ✓ cabeçalho › Trabalhos fica marcado nas páginas de trabalho e leva à lista com a marca Leafen` | pass |
| C36 | `run e2e / ✓ cabeçalho › mostra o nome comercial, o logo só quando existe e Marca, Senha e Sair` | pass |
| C37 | `run e2e / ✓ sessão › /dashboard abre a lista de trabalhos` | pass |
| C37 | `run e2e / ✓ entrar › e-mail com maiúsculas e espaços entra com cookie de 30 dias e 303 para /dashboard` | pass |
| C37 | `run e2e / ✓ cadastro › convite válido grava leafen_session e responde 303 para /dashboard` | pass |
| C37 | `run e2e / ✓ redefinir › entra no painel e derruba a outra sessão` | pass |
| C38 | `run e2e / ✓ envio › Selecionar fotos abre a escolha de vários JPEG e PNG e Selecionar pasta a de pasta` | pass |
| C38 | `run e2e / ✓ envio › arquivos soltos na área são enviados como selecionados` | pass |
| C38 | `run unit / ✓ tests/f3-upload-rules.test.ts > arquivo no navegador > pasta solta é lida com as subpastas` | pass |
| C39 | `run e2e / ✓ envio › 3 JPEGs novos viram 3 fotos ready e a barra termina em 3 de 3` | pass |
| C40 | `browser - reach the state, save captures/job-uploading-desktop.running.png` | **diverges** (screens.md) |
| C41 | `run e2e / ✓ envio › durante o lote mostra o aviso, a barra e Enviando nos cartões` | pass |
| C42 | `run unit / ✓ tests/f3-upload-rules.test.ts > arquivo no navegador > tipo pelos primeiros bytes e tamanho de 1 ` | pass |
| C43 | `run e2e / ✓ envio › arquivos que não servem ficam em Não enviados e o resto do lote segue` | pass |
| C44 | `run unit / ✓ tests/f3-photos.test.ts > registro > recusa tipo, tamanho e nome fora da regra sem gravar nada` | pass |
| C44 | `run e2e / ✓ api › registro recusa corpo que não é o JSON com 400 e campos fora da regra com 422` | pass |
| C45 | `run unit / ✓ tests/f3-photos.test.ts > registro > nome e tamanho de foto ready ou failed é pulado e de uploadi` | pass |
| C45 | `run unit / ✓ tests/f3-photos.test.ts > registro > lote de 300 retomado com 120 ready e 1 uploading não duplica` | pass |
| C46 | `run e2e / ✓ envio › selecionar a pasta de novo pula as prontas e termina as que não terminaram` | pass |
| C47 | `run unit / ✓ tests/f3-photos.test.ts > registro > mesmo nome com outro tamanho é recusado e nomes que só difer` | pass |
| C47 | `run e2e / ✓ envio › mesmo nome com outro tamanho fica em Não enviados` | pass |
| C48 | `run unit / ✓ tests/f3-photos.test.ts > registro > teto de 1000 fotos vale com dois registros ao mesmo tempo` | pass |
| C48 | `run unit / ✓ tests/f3-photos.test.ts > registro > o registro trava a linha do trabalho antes de contar as foto` | pass |
| C48 | `run e2e / ✓ envio › trabalho com 1000 fotos lista Limite de 1000 fotos por trabalho` | pass |
| C49 | `run e2e / ✓ envio › PUT que falha deixa a foto em uploading e lista Falha de rede` | pass |
| C50 | `run e2e / ✓ página do trabalho › foto em uploading mostra Envio não terminou com Apagar` | pass |
| C51 | `run unit / ✓ tests/f3-photos.test.ts > registro > a URL de envio aponta para a chave do original com 3600 s e ` | pass |
| C52 | `run unit / ✓ tests/f3-photos.test.ts > apagar > apaga original e prévia e depois a linha` | pass |
| C52 | `run e2e / ✓ apagar foto › Apagar em cada cartão abre a caixa e Apagar foto tira o cartão e os objetos` | pass |
| C53 | `browser - reach the state, save captures/job-confirm-desktop.running.png` | **diverges** (screens.md) |
| C54 | `run unit / ✓ tests/f3-photos.test.ts > apagar > falha do armazenamento mantém a linha` | pass |
| C54 | `run e2e / ✓ apagar foto › falha do armazenamento mantém a caixa com a faixa` | pass |
| C55 | `run unit / ✓ tests/f3-upload-rules.test.ts > ordem natural > IMG_2 antes de IMG_10 e img_3 entre eles sem dife` | pass |
| C55 | `run e2e / ✓ página do trabalho › a grade segue a ordem natural ao carregar e durante o lote` | pass |
| C56 | `run e2e / ✓ página do trabalho › linha do pacote conta as enviadas fora do lote` | pass |
| C56 | `browser - reach the state, save captures/job-confirm-desktop.running.png` | **diverges** (screens.md) |
| C57 | `run e2e / ✓ página do trabalho › com fotos a faixa compacta mantém Selecionar fotos e Selecionar pasta` | pass |
| C58 | `run e2e / ✓ envio › no fim do lote some o aviso e ficam a barra cheia e Não enviados` | pass |
| C59 | `run unit / ✓ tests/f3-preview.test.ts > prévia > lado maior de até 1600 px sem ampliar` | pass |
| C59 | `run unit / ✓ tests/f3-preview.test.ts > prévia > orientação EXIF aplicada nos pixels e nenhum metadado na prév` | pass |
| C59 | `run unit / ✓ tests/f3-preview.test.ts > prévia > PNG com transparência vira JPEG e o original fica como chegou` | pass |
| C60 | `run unit / ✓ tests/f3-preview.test.ts > prévia > HEIC, JPEG cortado e objeto acima do limite falham sem prévia` | pass |
| C60 | `run e2e / ✓ página do trabalho › prévia que falha mostra Prévia falhou com Apagar` | pass |
| C61 | `run unit / ✓ tests/f3-preview.test.ts > prévia > sem o original responde original_missing e a foto fica em upl` | pass |
| C61 | `run e2e / ✓ api › prévia sem o original responde 409 original_missing` | pass |
| C62 | `run unit / ✓ tests/f3-preview.test.ts > marca d'água > logo centrado com 35% da largura e 40% de opacidade` | pass |
| C62 | `run unit / ✓ tests/f3-preview.test.ts > marca d'água > logo alto encolhe até caber em 80% da altura sem cortar` | pass |
| C62 | `run unit / ✓ tests/f3-preview.test.ts > marca d'água > sem logo o nome comercial centrado com 35% da largura e` | pass |
| C62 | `run unit / ✓ tests/f3-preview.test.ts > marca d'água > nome com & e marcação é desenhado como digitado` | pass |
| C63 | `run unit / ✓ tests/f3-preview.test.ts > prévia > trocar a marca não refaz a prévia pronta e a próxima usa a ma` | pass |
| C64 | `run unit / ✓ tests/f3-preview.test.ts > prévia > pedir de novo não refaz e devolve o mesmo estado` | pass |
| C65 | `run e2e / ✓ página do trabalho › cartões ready usam a URL de leitura da prévia e nada aponta para o original` | pass |
| C66 | `run previews / PASS C66 three previews, one with a logo and two without, with their sources` | pass |
| C66 | `run previews / PASS C66 the owner's approval is recorded in their words` | pass |
| C67 | `run homologacao / PASS C67 100 photos ready in homologacao, upright with the watermark, none uploading` | **fail** |
| C68 | `run homologacao / PASS C68 the preview of a 15 MB JPEG answered within 5 s in homologacao` | **fail** |
| C69 | `run e2e / ✓ 360 px › lista, novo trabalho e editar cabem sem rolar na horizontal` | pass |
| C69 | `run e2e / ✓ 360 px › página do trabalho vazia, no lote e com as caixas cabe sem rolar na horizontal` | pass |
| C70 | `run e2e / ✓ regras do lote › no máximo 3 arquivos ficam em voo ao mesmo tempo` | pass |
| C71 | `run e2e / ✓ regras do lote › sair no meio do lote pede confirmação e depois do lote não` | pass |
| C72 | `run e2e / ✓ regras do lote › sessão vencida no meio do lote leva ao login` | pass |
| C73 | `run e2e / ✓ regras do lote › o mesmo nome duas vezes no lote segue a AD-040 contra o primeiro` | pass |
| Run r2 | `node .specs/features/f3-trabalho-e-upload/verify-f3-live.ts r2` | **fail** - exit 1 |
| Run railway | `node .specs/features/f3-trabalho-e-upload/verify-f3-live.ts railway` | **fail** - exit 1 |
| Run homologacao | `node .specs/features/f3-trabalho-e-upload/verify-f3-live.ts homologacao` | **fail** - exit 1 |
| Build | `pnpm exec biome ci` | pass |
| Build | `pnpm exec tsc --noEmit` | pass |

## Output

`Run r2` - exit 1

```
  
  To continue without logging in, rerun this command with `--temporary`. Wrangler will use a temporary account and print a claim URL.


🪵  Logs were written to "C:\Users\cdpfe\AppData\Roaming\xdg.config\.wrangler\logs\wrangler-2026-12-08_09-56-18_452.log"
file:///D:/workspace/leafen/.specs/features/f3-trabalho-e-upload/verify-f3-live.ts:55
    throw new Error(
          ^

Error: R2_ACCOUNT_ID, R2_HOMOLOGACAO_ACCESS_KEY_ID and R2_HOMOLOGACAO_SECRET_ACCESS_KEY are needed
    at config (file:///D:/workspace/leafen/.specs/features/f3-trabalho-e-upload/verify-f3-live.ts:55:11)
    at r2 (file:///D:/workspace/leafen/.specs/features/f3-trabalho-e-upload/verify-f3-live.ts:124:17)
    at async file:///D:/workspace/leafen/.specs/features/f3-trabalho-e-upload/verify-f3-live.ts:278:20

Node.js v24.16.0
```

`Run railway` - exit 1

```
FAIL C2 homologacao has the four R2 variables, R2_BUCKET leafen-homologacao and no R2_ENDPOINT: Command failed: railway variables --service leafen --environment homologacao --json
FAIL C2 producao has the four R2 variables, R2_BUCKET leafen-producao and no R2_ENDPOINT: Command failed: railway variables --service leafen --environment producao --json
Environment is deleted. Run `railway environment` to connect to an environment.
Environment is deleted. Run `railway environment` to connect to an environment.
```

`Run unit` - exit 0

```
 ✓ tests/f3-photos.test.ts > registro > a URL de envio aponta para a chave do original com 3600 s e o tipo assinado 1120ms
 ✓ tests/f3-jobs.test.ts > apagar > apaga os objetos do prefixo e depois as linhas e deixa os de outro trabalho 1150ms
 ✓ tests/f3-jobs.test.ts > apagar > falha do armazenamento no 2º objeto não apaga linha e a nova tentativa apaga tudo 1151ms
 ✓ tests/f3-preview.test.ts > prévia > trocar a marca não refaz a prévia pronta e a próxima usa a marca nova 1427ms
 ✓ tests/f3-photos.test.ts > apagar > apaga original e prévia e depois a linha 1189ms
 ✓ tests/f3-photos.test.ts > apagar > falha do armazenamento mantém a linha 1195ms
 ✓ tests/f3-preview.test.ts > marca d'água > logo centrado com 35% da largura e 40% de opacidade 1161ms
 ✓ tests/f3-preview.test.ts > marca d'água > logo alto encolhe até caber em 80% da altura sem cortar 893ms
 ✓ tests/f3-preview.test.ts > marca d'água > sem logo o nome comercial centrado com 35% da largura e 40% de opacidade 910ms
 ✓ tests/f3-preview.test.ts > marca d'água > nome com & e marcação é desenhado como digitado 1015ms

 Test Files  7 passed (7)
      Tests  46 passed (46)
   Start at  06:56:21
   Duration  16.40s (tests 94%, import 6%)
```

`Run e2e` - exit 0

```
  ✓  77 [chromium] › e2e\f3-upload.spec.ts:807:3 › regras do lote › o mesmo nome duas vezes no lote segue a AD-040 contra o primeiro (325ms)

  77 passed (24.3s)
[WebServer] $ node scripts/db-migrate.ts
[WebServer] Error: Invalid Server Actions request.
[WebServer]     at D:\workspace\leafen\node_modules\.pnpm\next@16.5.0_@playwright+tes_a22172fd8b0de3d04930fbdcacb35b9f\node_modules\next\dist\compiled\next-server\app-page-turbo.runtime.prod.js:18:1252
[WebServer]     at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
[WebServer]     at async t0 (D:\workspace\leafen\node_modules\.pnpm\next@16.5.0_@playwright+tes_a22172fd8b0de3d04930fbdcacb35b9f\node_modules\next\dist\compiled\next-server\app-page-turbo.runtime.prod.js:17:12275)
[WebServer]     at async sy (D:\workspace\leafen\node_modules\.pnpm\next@16.5.0_@playwright+tes_a22172fd8b0de3d04930fbdcacb35b9f\node_modules\next\dist\compiled\next-server\app-page-turbo.runtime.prod.js:282:2231)
[WebServer]     at async l (D:\workspace\leafen\.next\server\chunks\ssr\[root-of-the-server]__01qgzm_uhfuat._.js:1:11406)
[WebServer]     at async n (D:\workspace\leafen\.next\server\chunks\ssr\[root-of-the-server]__01qgzm_uhfuat._.js:2:4913)
[WebServer]     at async le.handleResponse (D:\workspace\leafen\node_modules\.pnpm\next@16.5.0_@playwright+tes_a22172fd8b0de3d04930fbdcacb35b9f\node_modules\next\dist\compiled\next-server\app-page-turbo.runtime.prod.js:326:54326)
[WebServer]     at async D:\workspace\leafen\.next\server\chunks\ssr\[root-of-the-server]__01qgzm_uhfuat._.js:2:6732
[WebServer]     at async D:\workspace\leafen\.next\server\chunks\ssr\[root-of-the-server]__01qgzm_uhfuat._.js:2:6358
[WebServer]     at async NextNodeServer.renderToResponseWithComponentsImpl (D:\workspace\leafen\node_modules\.pnpm\next@16.5.0_@playwright+tes_a22172fd8b0de3d04930fbdcacb35b9f\node_modules\next\dist\server\base-server.js:1778:9)
```

`Run previews` - exit 0

```
PASS C66 three previews, one with a logo and two without, with their sources
PASS C66 the owner's approval is recorded in their words
```

`Run homologacao` - exit 1

```
FAIL C67 100 photos ready in homologacao, upright with the watermark, none uploading: no homologacao.md: the walk in homologacao has not happened
FAIL C68 the preview of a 15 MB JPEG answered within 5 s in homologacao: no timing recorded in homologacao.md
```

`env -u R2_ACCOUNT_ID -u R2_ACCESS_KEY_ID -u R2_SECRET_ACCESS_KEY -u R2_BUCKET -u R2_ENDPOINT pnpm gates` - exit 0

```
warning: You appear to have cloned an empty repository.
(node:29520) [DEP0190] DeprecationWarning: Passing args to a child process with shell option true can lead to security vulnerabilities, as the arguments are not escaped, only concatenated.
(Use `node --trace-deprecation ...` to show where the warning was created)
[WebServer] $ node scripts/db-migrate.ts
[WebServer] Error: Invalid Server Actions request.
[WebServer]     at D:\workspace\leafen\node_modules\.pnpm\next@16.5.0_@playwright+tes_a22172fd8b0de3d04930fbdcacb35b9f\node_modules\next\dist\compiled\next-server\app-page-turbo.runtime.prod.js:18:1252
[WebServer]     at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
[WebServer]     at async t0 (D:\workspace\leafen\node_modules\.pnpm\next@16.5.0_@playwright+tes_a22172fd8b0de3d04930fbdcacb35b9f\node_modules\next\dist\compiled\next-server\app-page-turbo.runtime.prod.js:17:12275)
[WebServer]     at async sy (D:\workspace\leafen\node_modules\.pnpm\next@16.5.0_@playwright+tes_a22172fd8b0de3d04930fbdcacb35b9f\node_modules\next\dist\compiled\next-server\app-page-turbo.runtime.prod.js:282:2231)
[WebServer]     at async l (D:\workspace\leafen\.next\server\chunks\ssr\[root-of-the-server]__01qgzm_uhfuat._.js:1:11406)
[WebServer]     at async n (D:\workspace\leafen\.next\server\chunks\ssr\[root-of-the-server]__01qgzm_uhfuat._.js:2:4913)
[WebServer]     at async le.handleResponse (D:\workspace\leafen\node_modules\.pnpm\next@16.5.0_@playwright+tes_a22172fd8b0de3d04930fbdcacb35b9f\node_modules\next\dist\compiled\next-server\app-page-turbo.runtime.prod.js:326:54326)
[WebServer]     at async D:\workspace\leafen\.next\server\chunks\ssr\[root-of-the-server]__01qgzm_uhfuat._.js:2:6732
[WebServer]     at async D:\workspace\leafen\.next\server\chunks\ssr\[root-of-the-server]__01qgzm_uhfuat._.js:2:6358
[WebServer]     at async NextNodeServer.renderToResponseWithComponentsImpl (D:\workspace\leafen\node_modules\.pnpm\next@16.5.0_@playwright+tes_a22172fd8b0de3d04930fbdcacb35b9f\node_modules\next\dist\server\base-server.js:1778:9)
```
