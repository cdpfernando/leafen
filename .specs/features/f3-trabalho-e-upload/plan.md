# F3 Trabalho e upload

**Approved**: 2026-12-08 - user: "Approved"

> Build this with **tlc-implement**. Every criterion becomes a check with a proof; nothing under
> the open questions is settled while building.

## Problem

O PRD promete que a fotógrafa sobe um trabalho e o cliente escolhe entre prévias com a marca dela
(§2, §10 item 1). Hoje o painel da F2 tem conta, nome comercial e logo, e nada mais: não existe
trabalho nem foto. A F4 (pré-triagem) não tem prévia para triar, a F5 (galeria) não tem galeria para
mostrar e a F6 (entrega) não tem original para entregar; escrever qualquer uma delas antes
significaria simular fotos e reescrever o caminho de cada arquivo depois. O volume vem do dono: um
trabalho real tem até 300 fotos de cerca de 15 MB, uns 4,5 GB, e o critério de aceite pede 50
(`.design/f3-trabalho-e-upload.md`, Problem). Nada foi lançado, então não há número medido. A F3
estava prevista para os dias 4 e 5 da janela, e hoje é o dia 5.

Quando isto sair, a fotógrafa logada cria um trabalho com o nome e o e-mail do cliente e o tamanho
do pacote, seleciona as fotos ou a pasta inteira no computador ou no celular, e cada JPEG ou PNG
vai direto do navegador ao bucket privado do R2, ganha uma prévia de até 1600 px com a orientação
certa, sem metadados e com a marca d'água dela, e aparece na grade; um lote interrompido retoma
selecionando a pasta de novo, e apagar uma foto ou o trabalho apaga os arquivos antes das linhas. A
F4 e a F5 leem `photo` e as prévias sem nada simulado.

## Shape

Reusa o App Router da F2 (páginas, Server Actions para os formulários com `303`, `proxy.ts` para a
porta do `/dashboard`), a posse por `photographer.id` com a sessão conferida no banco, o
`photographer_logo` e o `business_name` como fonte da marca d'água (`lib/brand.ts`), o Postgres com
Drizzle e o pre-deploy `pnpm db:migrate` (AD-033), e os gates sem serviço externo (AD-009). As
regras que mudam um resultado - validar os campos do trabalho, conferir posse e `draft`, decidir
entre registrar, reaproveitar, pular ou recusar um arquivo (AD-040, teto de 1000), conferir o
original pelo conteúdo, gerar a prévia, ordenar a grade em ordem natural, contar as fotos, formatar
a data da lista e apagar no R2 antes das linhas - vivem em módulos TypeScript sem React, chamados
pelas Server Actions e pelos route handlers e testados no gate `vitest` contra PGlite e contra o
substituto do R2 (door 5); o gate `playwright` sobe `next start` com o substituto e percorre as
telas a 360 px.

1. página do trabalho (new) - lê os arquivos escolhidos, confere no navegador o tipo pelos primeiros
   bytes e o tamanho (cortesia), e manda cada arquivo aceito a
   `POST /dashboard/jobs/<id>/photos` (new); antes, `proxy.ts` (exists) confere a sessão e, em
   toda rota sob `/dashboard/jobs/<id>`, que o trabalho é da sessão e está em `draft`, ou responde
   `404`
2. módulo de fotos (new) - numa transação com o `job` travado, confere que o trabalho é da sessão e
   está em `draft`, aplica a AD-040 (pular, reaproveitar ou recusar pelo nome e tamanho) e o teto de
   1000 fotos, e grava `photo` em `uploading` (door 3)
3. fronteira de armazenamento (new) - assina uma URL de envio de 3600 s para a chave
   `.../photos/<photo_id>/original` (door 2) e o tipo declarado, falando com o R2 (door 1) ou com o
   substituto dos gates (door 5) pelo mesmo cliente S3 (door 4)
4. navegador -> R2 (door 1) - `PUT` do original direto ao bucket privado, sem passar pelo app
5. página do trabalho (new) -> `POST /dashboard/jobs/<id>/photos/<photoId>/preview` (new) -> módulo
   de prévia (new) - lê o original pela fronteira, confere JPEG ou PNG pelo conteúdo e até
   52428800 bytes, gera a prévia com `sharp` (door 4) e a marca d'água do logo ou do
   `business_name` lidos de `lib/brand.ts` (exists), grava `preview.jpg` e marca `ready`, ou marca
   `failed`
6. página do trabalho (new) - no render do servidor, lista as fotos em ordem natural do nome com uma
   URL de leitura de 3600 s por prévia `ready`; nunca uma URL do original
7. Server Actions de trabalho e foto (new) - criar, editar e apagar o trabalho, apagar a foto;
   apagar lista e apaga os objetos do prefixo pela fronteira e só depois apaga as linhas
8. out: o `303` de cada formulário; o JSON das duas rotas; os objetos `original` e `preview.jpg` no
   bucket; `photo.status` `ready` ou `failed`, que a F4 e a F5 leem

```mermaid
sequenceDiagram
    participant B as página do trabalho (new)
    participant P as proxy.ts (exists)
    participant F as módulo de fotos (new)
    participant S as fronteira de armazenamento (new)
    participant DB as Postgres (door 3)
    participant R as R2 bucket (door 1)
    participant V as módulo de prévia (new)
    B->>P: 1. POST /dashboard/jobs/<id>/photos
    alt sem trabalho dela em draft
        P-->>B: 1. 404
    end
    P->>F: 1. sessão válida e trabalho dela em draft
    F->>DB: 2. trava o job, confere posse, draft, AD-040, teto
    alt não é dela, não é draft ou não existe
        F-->>B: 2. 404
    else nome e tamanho já ready ou failed
        F-->>B: 2. 200 skipped
    else nome igual, tamanho diferente
        F-->>B: 2. 409 name_taken
    end
    F->>DB: 2. photo uploading (nova ou a mesma)
    F->>S: 3. assina PUT de 3600 s
    S-->>B: 3. 201 photoId e uploadUrl
    B->>R: 4. PUT original
    B->>V: 5. POST .../photos/<photoId>/preview
    V->>S: 5. lê o original
    alt original ausente
        V-->>B: 5. 409 original_missing
    else não é JPEG ou PNG, passa do limite ou não abre
        V->>DB: 5. failed
        V-->>B: 5. 200 failed
    else
        V->>S: 5. grava preview.jpg
        V->>DB: 5. ready
        V-->>B: 5. 200 ready e previewUrl
    end
    B->>S: 6. carga da página: URLs de leitura das prévias
    B->>S: 7. apagar: objetos do prefixo primeiro
    S->>DB: 7. depois as linhas
```

**Changes underneath**

| Front | What changes |
| --- | --- |
| domain | nascem `job` (Trabalho), `photo` (Foto), `preview` (Prévia) e `package_size` (Pacote N), com `job.status` nos estados do PRD §4 em inglês (`draft`, `in_selection`, `selection_done`, `delivered`, `expired`); a F3 só cria `draft`. `/dashboard` mudava de sentido: era o redirecionamento para `/dashboard/brand` (critério 25 da F2, o ramo `isDocument` de `proxy.ts` e `app/(studio)/dashboard/page.tsx`) e passa a ser a lista de trabalhos (critério 22) |
| stored data | nada a migrar: as tabelas `job` e `photo` nascem vazias numa migração nova; `photographer`, `photographer_logo` e `consumed_invite` não mudam. Apagar uma `photographer` com trabalhos passa a falhar pela chave estrangeira sem cascata (door 3); nada no app apaga uma fotógrafa |
| readers | o cabeçalho do painel ganha "Trabalhos" (critério 21); `e2e/f2-account.spec.ts` e `e2e/f2-brand.spec.ts` esperam `/dashboard/brand` depois de entrar, cadastrar e redefinir, e no teste "/dashboard leva a /dashboard/brand": passam a esperar `/dashboard` (critério 22); `next.config.ts` passa a conferir as variáveis do R2 no `next start` (critério 6); o `playwright.config.ts` sobe o substituto do R2 com o PGlite (door 5); `GET /api/saude` não muda; a F4, a F5, a F6 e a F8 leem `job`, `photo` e as chaves do door 2, e entram em `Out of scope` |

```mermaid
erDiagram
    photographer ||--o{ job : "é dona de"
    job ||--o{ photo : "contém"
    photographer ||--o| photographer_logo : "tem no máximo um"
    photographer ||--o{ consumed_invite : "consumiu"
```

New: as tabelas `job` e `photo` e as relações `photographer` → `job` e `job` → `photo`; no R2, os
objetos `original` e `preview.jpg` de cada `photo` (door 2). One-way constraints: `job.id` e
`photo.id` uuid gerados pelo banco e usados na chave do objeto (doors 2 e 3); `photo` única por
`(job_id, file_name)` (door 3); `job.photographer_id` sem cascata e `photo.job_id` com cascata
(door 3); `job.client_email` igual a `lower(btrim(client_email))` (door 3); `job.status` e
`photo.status` presos à lista de valores (door 3).

```mermaid
stateDiagram-v2
    [*] --> uploading : POST photos registra o arquivo
    uploading --> uploading : reenvio do mesmo nome e tamanho (nova URL)
    uploading --> ready : prévia gerada
    uploading --> failed : original não é JPEG ou PNG, passa de 52428800 bytes ou não abre
    uploading --> [*] : Apagar foto ou Apagar trabalho
    ready --> [*] : Apagar foto ou Apagar trabalho
    failed --> [*] : Apagar foto ou Apagar trabalho
```

## Surface

| Route | In | Out | Status | Who |
| --- | --- | --- | --- | --- |
| `GET /dashboard` | cookie | a lista de trabalhos | `200` (deixa de levar a `/dashboard/brand`); `303` `/login` sem sessão válida | fotógrafa logada |
| `GET /dashboard/jobs/new` | cookie | o formulário de novo trabalho | `200`; `303` `/login` sem sessão válida | fotógrafa logada |
| `POST /dashboard/jobs/new` (Server Action) | `clientName`, `clientEmail`, `packageSize` | nada | `303` `/dashboard/jobs/<id>`; a página com a mensagem no campo quando recusa; `303` `/login` sem sessão válida | fotógrafa logada |
| `GET /dashboard/jobs/<id>` | cookie | a página do trabalho com a grade | `200`; `404` para trabalho de outra fotógrafa, inexistente, id que não é uuid ou fora de `draft`; `303` `/login` sem sessão válida | a dona do trabalho |
| `GET /dashboard/jobs/<id>/edit` | cookie | o formulário de editar | `200`; `404` como acima; `303` `/login` sem sessão válida | a dona do trabalho |
| `POST /dashboard/jobs/<id>/edit` (Server Action "Salvar") | `clientName`, `clientEmail`, `packageSize` | nada | `303` `/dashboard/jobs/<id>`; a página com a mensagem no campo quando recusa; `404` como acima | a dona do trabalho |
| Server Action "Apagar trabalho" (na página de editar) | o id do trabalho | nada | `303` `/dashboard`; a caixa com "Não foi possível apagar agora. Tente de novo." quando o R2 falha; `404` como acima | a dona do trabalho |
| `POST /dashboard/jobs/<id>/photos` (route handler, JSON) | `{fileName, byteSize, contentType}` | `{photoId, uploadUrl}` ou `{skipped: true}`; erro `{error: "<code>"}` | `201` com URL (nova `photo` ou a mesma em `uploading`); `200` `{skipped: true}`; `409` `name_taken`; `422` `unsupported_type`, `too_large`, `invalid_name`, `too_many_photos`; `400` `invalid_request` para corpo que não é esse JSON; `404` como acima; `303` `/login` sem sessão válida (`proxy.ts`) | a dona do trabalho |
| `POST /dashboard/jobs/<id>/photos/<photoId>/preview` (route handler, JSON) | nada | `{status: "ready", previewUrl}` ou `{status: "failed"}`; erro `{error: "<code>"}` | `200`; `409` `original_missing`; `404` como acima, e para `photoId` que não é uuid ou não é desse trabalho; `303` `/login` sem sessão válida | a dona do trabalho |
| Server Action "Apagar foto" (na página do trabalho) | os ids do trabalho e da foto | nada | `303` `/dashboard/jobs/<id>`; a caixa com "Não foi possível apagar agora. Tente de novo." quando o R2 falha; `404` como na rota de prévia | a dona do trabalho |

## Landing

| One-way door | Literal shape | Alternative rejected |
| --- | --- | --- |
| 1. R2 nos dois ambientes | na conta Cloudflare do dono, os buckets `leafen-homologacao` e `leafen-producao`, com acesso público desligado (sem URL `r2.dev`, sem domínio próprio); um token de API por ambiente, "Object Read & Write" só no bucket dele; CORS de cada bucket = `[{"AllowedOrigins": ["<origem do app no ambiente>"], "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["Content-Type"], "ExposeHeaders": ["ETag"], "MaxAgeSeconds": 3600}]`, com `https://leafen-homologacao.up.railway.app` e `https://leafen.up.railway.app` (AD-022); no serviço `leafen` de cada ambiente, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` e `R2_BUCKET`; o endpoint é `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`, com endereçamento por caminho, a menos que `R2_ENDPOINT` exista (só nos gates, door 5) | um bucket só com prefixo por ambiente - a chave de homologação alcançaria as fotos de produção; leitura por URL pública ou domínio próprio - a foto do cliente ficaria acessível sem conferir a posse (Key decision 3 do desenho) |
| 2. chave de cada objeto | `photographers/<photographer_id>/jobs/<job_id>/photos/<photo_id>/original` e `photographers/<photographer_id>/jobs/<job_id>/photos/<photo_id>/preview.jpg`; tudo de um trabalho sob `photographers/<photographer_id>/jobs/<job_id>/`; nenhuma chave leva o nome do arquivo, o nome ou o e-mail do cliente | chave com o nome do arquivo - aparece em URLs e logs, e dois arquivos de mesmo nome colidiriam; chave sem o prefixo do trabalho - apagar ou expirar um trabalho (F8) exigiria ler as linhas antes de achar os objetos |
| 3. schema | `job` (`id` uuid `default gen_random_uuid()` PK, `photographer_id` uuid not null FK `photographer.id` sem cascata, com índice, `client_name` text not null, `client_email` text not null com CHECK `client_email = lower(btrim(client_email))`, `package_size` integer not null, `status` text not null default `'draft'` com CHECK `status in ('draft', 'in_selection', 'selection_done', 'delivered', 'expired')`, `created_at` timestamptz not null default now()); `photo` (`id` uuid `default gen_random_uuid()` PK, `job_id` uuid not null FK `job.id` on delete cascade, `file_name` text not null, `byte_size` bigint not null, `status` text not null default `'uploading'` com CHECK `status in ('uploading', 'ready', 'failed')`, `created_at` timestamptz not null default now(), UNIQUE `(job_id, file_name)`); numa migração nova em `drizzle/` | `photo.job_id` sem cascata - apagar o trabalho exigiria apagar as linhas uma a uma, e as linhas só saem depois do R2 de qualquer forma; enum do Postgres para `status` - acrescentar um valor depois é `ALTER TYPE`, e o CHECK muda numa migração comum; limites de nome e de pacote no banco - a F2 deixou os limites de texto no app (user: "Só o e-mail") |
| 4. dependências | `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` e `sharp` em `dependencies` | `aws4fetch` - sem release desde 2024 e sem listagem nem remoção em lote prontas, que apagar o prefixo precisa; assinar à mão - mais código do lado que guarda as fotos do cliente |
| 5. armazenamento dos gates | um servidor HTTP compatível com o subconjunto de S3 que o app usa (`PUT`, `GET`, `HEAD` e `DELETE` de objeto, `ListObjectsV2` por prefixo, `DeleteObjects`), escrito no repositório como script de teste, guardando em memória ou num diretório temporário; recusa uma URL assinada vencida e um `PUT` com `Content-Type` diferente do assinado; o `webServer` do Playwright o sobe junto com o PGlite e passa ao app `R2_ENDPOINT` apontando para ele e valores de teste nas quatro variáveis; o `vitest` o sobe em processo; o app usa o mesmo cliente S3 em todo lugar e `pnpm gates` segue sem Docker e sem conta Cloudflare (AD-009, AD-030) | `s3rver` - sem release desde 2022; MinIO ou LocalStack - binário ou Docker, que o gate local não tem; uma rota de upload do próprio app ligada só nos gates - código de teste no caminho de produção, como a F2 recusou no door 8 dela |

- Nothing else in this change is hard to reverse

## Criteria

### S1: o R2 existe nos dois ambientes, e os gates rodam sem ele (P1)

Cada ambiente guarda as fotos num bucket privado só dele, e um clone sem credenciais roda os gates
com o substituto.

**Acceptance Criteria**

1. The Cloudflare account SHALL have the bucket `leafen-homologacao` with public access off (no `r2.dev` URL and no custom domain) and the CORS policy of door 1 with only its own environment's origin, as read from `wrangler r2 bucket cors list` and `wrangler r2 bucket dev-url get`; `leafen-producao`, the same with the `producao` origin, is DT-002 (AD-043)
2. The service `leafen` in `homologacao` SHALL have `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_BUCKET` (`leafen-homologacao`), and no `R2_ENDPOINT`, as read from the Railway API; in `producao` (`leafen-producao`) it is DT-002 (AD-043)
3. (DT-002, AD-043: proven before F3 goes to `master`, when both buckets exist; no F3 check) IF the key of one environment signs a request to the other environment's bucket THEN R2 SHALL answer `403` and store nothing
   - chave de `homologacao` com `PUT` em `leafen-producao` → `403`; chave de `producao` com `GET` em `leafen-homologacao` → `403`
4. IF anyone requests an object of `leafen-homologacao` with no signature, or with a signed URL past its expiry THEN R2 SHALL refuse it without the object: `400` `InvalidArgument` with no signature, `403` `ExpiredRequest` past the expiry; for `leafen-producao` it is DT-002 (AD-043)
   - `GET` sem assinatura de um "preview.jpg" que existe → `400` `InvalidArgument`, sem os bytes do objeto; URL de leitura assinada com 1 s e usada depois de 2 s → `403` `ExpiredRequest`
5. IF a page at an origin other than the environment's app origin sends the CORS preflight of a `PUT` to a signed upload URL of `leafen-homologacao` THEN the response SHALL carry no `Access-Control-Allow-Origin`; from the app origin it SHALL carry that origin; for `leafen-producao` it is DT-002 (AD-043)
   - "Origin: https://exemplo.invalid" → sem o cabeçalho; "Origin: https://leafen-homologacao.up.railway.app" no bucket de homologação → o cabeçalho com essa origem
6. IF `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` or `R2_BUCKET` is absent or empty THEN `next start` SHALL not serve requests and SHALL print a message naming the missing variable
   - sem `R2_BUCKET` → a mensagem nomeia `R2_BUCKET`; com as quatro e sem `R2_ENDPOINT` → serve
7. IF an upload URL is used with a `Content-Type` other than the one it was signed for, or after its 3600 s THEN R2 SHALL answer `403` and store nothing
   - URL assinada para `image/jpeg` e `PUT` com `image/png` → `403`; a mesma URL com `image/jpeg` dentro do prazo → `200`
8. The repository SHALL have `pnpm gates` exit `0` on a clone with no R2 credentials and no Cloudflare access, with the upload, preview and delete criteria of S3 and S4 exercised through the substitute of door 5 by signed URL

### S2: a fotógrafa cria, lista, edita e apaga um trabalho (P1)

O painel abre na lista de trabalhos; ela cria um trabalho em `draft` com os dados do cliente, edita
e apaga.

**Acceptance Criteria**

9. WHEN the logged-in photographer with no job opens `/dashboard` THEN the system SHALL show the screen in `.specs/features/f3-trabalho-e-upload/captures/jobs-empty-desktop.png` (`.specs/features/f3-trabalho-e-upload/captures/jobs-empty-desktop.html`) at 1280 px, "Trabalhos" marked as the current item
10. WHEN she has jobs and opens `/dashboard` THEN the system SHALL show the screen in `.specs/features/f3-trabalho-e-upload/captures/jobs-desktop.png` (`.specs/features/f3-trabalho-e-upload/captures/jobs-desktop.html`), one row per job of hers with `client_name`, "Rascunho", "Pacote: <package_size> fotos", "<n> fotos" with `n` the number of her job's photos in any status, and `created_at` as `DD mmm AAAA` in `America/Sao_Paulo`, newest first, every job with no pagination; the whole row opens `/dashboard/jobs/<id>`
    - criado em `2026-12-07T02:30:00Z` → "06 dez 2026"; dois trabalhos criados às 10:00 e às 10:01 → o das 10:01 primeiro; trabalho com 1 foto → "1 foto"; pacote 1 → "Pacote: 1 foto"; uma foto em `uploading` e uma em `failed` → "2 fotos"; os trabalhos e as fotos de outra fotógrafa → não aparecem nem contam
11. WHEN she uses "Criar trabalho" (in the header of the list or in the empty state) THEN the system SHALL open `/dashboard/jobs/new` with the screen in `.specs/features/f3-trabalho-e-upload/captures/job-new-desktop.png` (`.specs/features/f3-trabalho-e-upload/captures/job-new-desktop.html`), with "Nome do cliente", "E-mail do cliente" and "Tamanho do pacote (fotos incluídas)" sent as `clientName`, `clientEmail` and `packageSize`
12. WHEN she uses "Criar trabalho" in the form with valid fields THEN the system SHALL create one `job` of hers with `status` `draft`, `client_name` trimmed, `client_email` trimmed and in lower case, `package_size` as the integer typed, and answer `303` to `/dashboard/jobs/<id>`, which SHALL show the screen in `.specs/features/f3-trabalho-e-upload/captures/job-empty-desktop.png` (`.specs/features/f3-trabalho-e-upload/captures/job-empty-desktop.html`)
    - `"  Clara Mendes "` → "Clara Mendes"; `" Clara@Email.com.br"` → `clara@email.com.br`; pacote `1` e `1000` → aceitos
13. IF `packageSize` is not an integer from 1 to 1000 THEN the system SHALL record nothing and show the screen in `.specs/features/f3-trabalho-e-upload/captures/job-new-error-desktop.png` (`.specs/features/f3-trabalho-e-upload/captures/job-new-error-desktop.html`), with "Informe um número de 1 a 1000." under the field and the other fields keeping what she typed
    - `0`, `1001`, `30.5`, `abc` e vazio → a mensagem; `30` → aceito
14. IF `clientName` is empty after trimming or longer than 80 characters, or `clientEmail` is not a valid e-mail THEN the system SHALL record nothing and show under each refused field, in the error style of criterion 13, "Informe o nome do cliente, com até 80 caracteres." or "Informe um e-mail válido.", every refused field at once
    - nome de 80 caracteres → aceito; de 81 → recusa; `"   "` → recusa; `clara@email` → recusa; `clara mendes@email.com.br` → recusa; `clara.mendes@email.com.br` → aceito
15. WHEN she uses "Cancelar" or "Voltar para trabalhos" on `/dashboard/jobs/new` THEN the system SHALL open `/dashboard` and record nothing; WHEN she uses "Voltar para trabalhos" on the job page THEN it SHALL open `/dashboard`
16. WHEN she uses "Editar" on the job page THEN the system SHALL open `/dashboard/jobs/<id>/edit` with the screen in `.specs/features/f3-trabalho-e-upload/captures/job-edit-desktop.png` (`.specs/features/f3-trabalho-e-upload/captures/job-edit-desktop.html`), the three fields filled with the job's current values; "Salvar" with valid fields SHALL save them with the rules of criteria 12 to 14 and answer `303` to `/dashboard/jobs/<id>`, which shows the new values; a refusal SHALL change nothing and show the messages of criteria 13 and 14; "Cancelar" and "Voltar para trabalhos" SHALL open `/dashboard/jobs/<id>` and `/dashboard` with nothing changed
17. WHEN she uses "Apagar trabalho" on the edit page THEN the system SHALL show the confirmation of `.specs/features/f3-trabalho-e-upload/captures/job-confirm-desktop.png` (`.specs/features/f3-trabalho-e-upload/captures/job-confirm-desktop.html`), the box "Apagar o trabalho de <client_name>?" with "As <n> fotos serão apagadas. Isso não pode ser desfeito.", `n` counted as in criterion 10; "Cancelar" SHALL close it with nothing changed
    - 0 fotos → só "Isso não pode ser desfeito."; 1 foto → "A foto será apagada. Isso não pode ser desfeito."
18. WHEN she confirms with "Apagar trabalho" THEN the system SHALL delete every object under `photographers/<photographer_id>/jobs/<job_id>/`, then the `job` and its `photo` rows, and answer `303` to `/dashboard`, where the job is no longer listed
    - trabalho com uma foto `ready`, uma `failed` e uma `uploading` cujo original chegou → nenhum objeto sobra sob o prefixo e nenhuma linha sobra
19. IF the storage fails while deleting a job THEN the system SHALL delete no row and keep the confirmation open with "Não foi possível apagar agora. Tente de novo." above it, as in `.specs/features/f3-trabalho-e-upload/captures/job-confirm-desktop.png`; confirming again once the storage answers SHALL delete it as in criterion 18
    - o armazenamento recusa a remoção do 2º de 3 objetos → as 3 fotos e o trabalho ficam; nova tentativa com o armazenamento de volta → tudo some
20. IF a request opens, edits, deletes, uploads to or deletes a photo of a job of another photographer, an id that does not exist, an id that is not a uuid, or a job not in `draft` THEN the system SHALL answer `404` and change nothing, on every route of `## Surface` under `/dashboard/jobs/<id>`
    - trabalho de B aberto por A → `404`; `POST .../photos` de A no trabalho de B → `404` e nenhuma `photo`; trabalho de A com `status` `in_selection` gravado direto no banco → `404` em editar, apagar e subir
21. WHILE logged in, every page under `/dashboard` SHALL show in the header "Trabalhos", "Marca", "Senha" and "Sair", with "Trabalhos" marked as the current item on `/dashboard` and on every page under `/dashboard/jobs`; "Trabalhos" and the Leafen mark SHALL open `/dashboard`; the right side of the header SHALL follow AD-041 (the `business_name`, and the logo only when there is one)
22. WHEN a logged-in photographer loads `/dashboard` THEN the system SHALL answer `200` with the list of criteria 9 and 10, with no redirect to `/dashboard/brand`, and the `303` to `/dashboard` after "Acessar estúdio", sign-up and reset SHALL land on that list (replaces criterion 25 of `f2-conta-e-marca`)

### S3: a fotógrafa sobe as fotos, e um lote interrompido retoma (P1)

Cada JPEG ou PNG escolhido vai direto do navegador ao R2; o que não serve fica listado com o motivo,
e selecionar a pasta de novo retoma sem duplicar.

**Acceptance Criteria**

23. WHEN she uses "Selecionar fotos" on a job in `draft` THEN the browser SHALL open a picker of several files that accepts JPEG and PNG; WHEN she uses "Selecionar pasta" THEN it SHALL open a folder picker; WHEN she drops files or a folder on the area "Arraste as fotos ou selecione a pasta" THEN the page SHALL treat them as if selected
24. WHEN she selects files THEN the page SHALL, for each file whose first bytes are `FF D8 FF` (JPEG) or `89 50 4E 47 0D 0A 1A 0A` (PNG) and whose size is 1 to 52428800 bytes, register it with `POST /dashboard/jobs/<id>/photos`, send it with `PUT` to the returned `uploadUrl`, then request its preview; while the batch runs the page SHALL show the screen in `.specs/features/f3-trabalho-e-upload/captures/job-uploading-desktop.png` (`.specs/features/f3-trabalho-e-upload/captures/job-uploading-desktop.html`): "Mantenha esta página aberta até terminar", the bar with "<feitos> de <total>", "<n> já estavam no trabalho" when `n` ≥ 1, and a card "Enviando" for each file not yet `ready` or `failed`
    - 3 JPEGs novos → 3 `photo` em `uploading`, depois `ready`, e a barra termina em "3 de 3"
25. IF a selected file is not JPEG or PNG by its first bytes, or has more than 52428800 bytes THEN the page SHALL not register nor send it, SHALL go on with the rest of the batch, and SHALL list it under "Não enviados (<n>)" as "<nome> — Exporte em JPEG" or "<nome> — Maior que 50 MB"
    - "IMG_0412.HEIC" → "Exporte em JPEG"; um JPEG renomeado para ".png" → enviado; um texto renomeado para ".jpg" → "Exporte em JPEG"; exatamente 52428800 bytes → enviado; 52428801 → "Maior que 50 MB"
26. IF `POST /dashboard/jobs/<id>/photos` receives a `contentType` other than `image/jpeg` or `image/png`, a `byteSize` below 1 or above 52428800, or a `fileName` that is empty, longer than 255 characters or contains `/` or `\` THEN it SHALL answer `422` with `{error: "unsupported_type"}`, `{error: "too_large"}` or `{error: "invalid_name"}` and record nothing; a body that is not that JSON SHALL get `400` `{error: "invalid_request"}`
27. WHEN a file is registered whose name and size equal a `photo` of the job in `ready` or `failed` THEN the system SHALL answer `200` `{skipped: true}` and change nothing; WHEN they equal a `photo` in `uploading` THEN it SHALL answer `201` with the same `photoId` and a new `uploadUrl`; the page SHALL count each skipped file in "<n> já estavam no trabalho" (AD-040)
    - lote de 300 interrompido com 120 `ready` e 1 `uploading`, pasta selecionada de novo → "120 já estavam no trabalho", 180 enviados, nenhuma `photo` duplicada, 300 `ready` no fim
28. IF a file is registered whose name equals a `photo` of the job but whose size differs THEN the system SHALL answer `409` `{error: "name_taken"}` and record nothing, and the page SHALL list "<nome> — Outra foto com este nome já está no trabalho" under "Não enviados" (AD-040)
    - "IMG_0001.JPG" de 4 MB `ready` e outra "IMG_0001.JPG" de 5 MB → não enviada, com a mensagem; "IMG_0001.JPG" e "img_0001.jpg" → nomes diferentes, as duas enviadas
29. IF the job already has 1000 photos THEN the system SHALL answer `422` `{error: "too_many_photos"}` and record nothing, and the page SHALL list "<nome> — Limite de 1000 fotos por trabalho" under "Não enviados"
    - trabalho com 999 fotos e dois registros ao mesmo tempo → exatamente um `201` e um `422`; com 1000 → `422`; uma foto apagada no trabalho com 1000 → o próximo registro aceito
30. IF the `PUT` of a file fails (network error or a status outside 2xx) THEN its `photo` SHALL stay in `uploading`, the page SHALL list "<nome> — Falha de rede" under "Não enviados" and count the file as done in the bar
31. WHEN she opens a job with photos in `uploading` that this page is not sending THEN each SHALL show the card "Envio não terminou — selecione a pasta de novo" with "Apagar", as in `.specs/features/f3-trabalho-e-upload/captures/job-uploading-desktop.png`; selecting the folder again SHALL send them on the same `photo` (criterion 27)
32. The `uploadUrl` SHALL point to the key `photographers/<photographer_id>/jobs/<job_id>/photos/<photo_id>/original` of the environment's bucket, signed for the declared `contentType` and valid for 3600 s, and no key SHALL contain the file name or the client's name or e-mail
33. WHEN she uses "Apagar" on a photo card THEN the system SHALL show the box "Apagar esta foto?" with "A foto e a prévia serão apagadas.", "Cancelar" and "Apagar foto" of `.specs/features/f3-trabalho-e-upload/captures/job-confirm-desktop.png`; "Apagar foto" SHALL delete the objects `original` and "preview.jpg" of that photo, then its row, and answer `303` to `/dashboard/jobs/<id>`, where the card is gone and the count of criterion 36 drops by one; "Cancelar" SHALL close it with nothing changed
    - foto `ready`, foto com "Prévia falhou" e foto com "Envio não terminou" → as três apagáveis
34. IF the storage fails while deleting a photo THEN the system SHALL keep the row and the confirmation open with "Não foi possível apagar agora. Tente de novo." above it
35. The grid SHALL order the photos by `file_name` in natural order, ignoring case, both when the page loads and as cards appear during a batch
    - "IMG_2.JPG" antes de "IMG_10.JPG"; "IMG_0408.JPG" antes de "IMG_0409.JPG"; "img_3.jpg" entre "IMG_2.JPG" e "IMG_10.JPG"
36. WHILE the job has at least 1 photo and no batch is running on the page, the line under the badge SHALL read "Pacote: <package_size> fotos · <n> enviadas", `n` counted as in criterion 10, as in `.specs/features/f3-trabalho-e-upload/captures/job-confirm-desktop.png`; with no photo, or while a batch runs, "Pacote: <package_size> fotos" alone
    - 1 foto → "· 1 enviada"
37. WHILE the job has at least 1 photo, "Selecionar fotos" and "Selecionar pasta" SHALL stay available in a compact strip above the grid, with the behaviour of criterion 23 (user: "Faixa compacta")
38. WHEN every file of a batch is `ready`, `failed` or listed under "Não enviados" THEN the page SHALL hide "Mantenha esta página aberta até terminar", keep the bar at "<total> de <total>" and keep "Não enviados" until she leaves the page (user: "Barra cheia fica (Recommended)")

### S4: cada foto ganha a prévia com a marca dela (P1)

O servidor confere o original pelo conteúdo e gera a prévia com a orientação certa, sem metadados e
com a marca d'água; a grade mostra as prévias por URL assinada.

**Acceptance Criteria**

39. WHEN the preview is requested for a `photo` in `uploading` whose original is in the bucket, starts with the JPEG or PNG bytes of criterion 24, has up to 52428800 bytes and decodes THEN the system SHALL write "preview.jpg" as a JPEG whose longest side is the smaller of 1600 px and the original's, with the EXIF orientation applied to the pixels, no EXIF or XMP metadata and the watermark of criterion 42, mark the `photo` `ready` and answer `200` `{status: "ready", previewUrl}` with a read URL valid for 3600 s
    - 6000×4000 → 1600×1067; 1000×800 → 1000×800; JPEG de 4000×3000 com orientação EXIF 6 e GPS → prévia de 1200×1600 em pé, sem a etiqueta de orientação e sem GPS; PNG de 2000×1000 com transparência → JPEG de 1600×800; o original segue byte a byte como chegou
40. IF the original does not start with the JPEG or PNG bytes, has more than 52428800 bytes, or does not decode THEN the system SHALL mark the `photo` `failed`, keep the original, write no preview and answer `200` `{status: "failed"}`, and the grid SHALL show the card "Prévia falhou" with "Apagar"
    - um HEIC enviado direto à URL com `Content-Type: image/jpeg` → `failed`; um JPEG cortado ao meio → `failed`; um objeto de 52428801 bytes → `failed`
41. IF the preview is requested and the original is not in the bucket THEN the system SHALL answer `409` `{error: "original_missing"}` and the `photo` SHALL stay in `uploading`
42. The watermark SHALL be the photographer's logo from `photographer_logo` when she has one, and her `business_name` as text when she has none, centred, about 35% of the preview's width (or smaller, until it fits, when 35% would make it taller than 80% of the preview; never cropped - user, in the build: "35% ou o que couber (Recommended)") and at 40% opacity, taken from the brand at the moment the preview is made (user: "Centro, 35%, 40% (Recommended)"); a `business_name` with characters of markup SHALL be drawn as typed
    - com logo → o logo; sem logo e nome "Beatriz & Lucas" → o texto "Beatriz & Lucas"; nome `<b>Estúdio</b>` → esse texto literal
43. WHEN the logo or the `business_name` changes after a preview exists THEN that "preview.jpg" SHALL stay byte for byte the same, and the next preview SHALL use the new brand
44. WHEN the preview is requested again for a `photo` already `ready` or `failed` THEN the system SHALL regenerate nothing and answer the same status, with a new `previewUrl` when `ready`
45. WHEN the job page loads THEN each `ready` card SHALL show its preview through a read URL valid for 3600 s, and neither the page nor any response of this feature SHALL carry a URL to an `original` key
46. WHEN the PR of this feature is ready to merge into `develop` THEN it SHALL carry 3 previews generated by the code from free-licence photos, one with a logo and two without, and the owner's approval of them in the owner's own words

### S5: o lote real passa em homologação (P1)

Com o R2 e o banco no ar, 50 fotos sobem pelo celular e pelo computador, e a prévia de uma foto
grande sai rápido.

**Acceptance Criteria**

47. WHEN in `homologacao` the photographer uploads 50 free-licence JPEGs, among them some with EXIF orientation 6 and 8, from a phone browser at 360 px, and another 50 from a desktop browser at 1280 px THEN all 100 SHALL end `ready` with an upright preview carrying the watermark, and no `photo` of those jobs SHALL be in `uploading` once the batch ends
48. WHEN in `homologacao` the preview of a 15 MB JPEG is requested THEN the response SHALL arrive within 5 s of the request, as measured once on that request
49. WHEN any page of this feature (`/dashboard` with and without jobs, `/dashboard/jobs/new` with and without the error, `/dashboard/jobs/<id>/edit`, `/dashboard/jobs/<id>` empty, sending and with the confirmations) renders at 360 px THEN it SHALL have no horizontal scroll and show every label, field, message and action of its 1280 px capture in one column (user: "360 px: builder adapta")

## Out of scope

| Excluded | Why |
| --- | --- |
| Publicar (passar a `in_selection`), o link e o PIN | F5 |
| Rótulos dos estados além de "Rascunho" na lista e na página | F5, quando os estados passam a existir |
| Pré-triagem | F4 |
| Finais, zip e URL de leitura do original | F6; o original guardado aqui é o candidato a final |
| Expiração e varredura de objetos sem linha no R2 | F8 |
| HEIC, RAW e outros formatos | PRD §5.2 |
| Reordenar fotos à mão | fora da v1, decisão do dono no desenho |
| Refazer prévias quando a marca muda | fora da v1, decisão do dono no desenho (critério 43) |
| Abrir a prévia em tamanho maior a partir da grade | nenhuma captura desenha |
| Paginação da lista de trabalhos | a lista mostra todos; um estúdio tem dezenas de trabalhos na v1 |
| Limite de requisições nas rotas de envio e de prévia | só a dona do trabalho chama, logada; o teto de 1000 fotos limita o que se guarda |
| Apagar a conta da fotógrafa | nada no app apaga uma fotógrafa; com trabalhos, a chave estrangeira recusa (door 3) |
| `GET /api/saude` consultar o R2 | `Unchanged` do desenho |
| R2 no `pnpm dev` local | o dev local usa o substituto do door 5; nenhuma chave de ambiente sai do Railway |
| Fechar a DT-001 (Postgres, `DATABASE_URL`, `SESSION_SECRET`, `INVITES` no Railway) | é da F2; a S5 depende dela (open questions) |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Corte da F3 em planos | um plano só, com R2, trabalho, foto e prévia | as portas (schema, chave do objeto, dependências, substituto) se revisam juntas; nenhuma peça quebra produção sem a outra, e a única espera (o R2 e a DT-001, passos do dono) só segura a S5 | n |
| Nome igual com conteúdo diferente | nome e tamanho decidem: igual nos dois pula ou retoma; tamanho diferente vai para "Não enviados" (AD-040) | user: "Nome + tamanho (Recommended)" | y |
| O que conta como foto na lista, na página e na caixa de apagar | toda `photo` do trabalho, em qualquer estado | user: "Todas do trabalho (Recommended)" | y |
| Teto de fotos por trabalho | 1000; a 1001ª é recusada com "Limite de 1000 fotos por trabalho" (critério 29) | user: "Até 1000 por trabalho"; o texto da recusa não está em nenhuma captura | y |
| Cabeçalho nas telas da F3 | o da F2, mais "Trabalhos": o `business_name` e o logo quando existe; sem logo, nenhuma imagem (AD-041) | user: "AD-038 vale na F3 (Recommended)" | y |
| Substituto do R2 nos gates | um servidor S3 mínimo escrito no repositório (door 5) | o desenho deixou ao plano; o único servidor S3 em npm (`s3rver`) não tem release desde 2022, e MinIO e LocalStack pedem binário ou Docker | n |
| Mensagens dos campos sem captura | "Informe o nome do cliente, com até 80 caracteres." e "Informe um e-mail válido." | segue a forma de "Informe um número de 1 a 1000." da captura e do nome comercial da F2 | n |
| E-mail válido | depois de tirar os espaços das pontas: até 254 caracteres, sem espaço, um `@` com algo antes, e depois dele um domínio com um ponto entre duas partes não vazias | a F2 não confere formato no servidor; o desenho pede "e-mail válido" sem dizer qual | n |
| 50 MB | 52428800 bytes (50 MiB), no navegador, no registro e no servidor | a F2 leu "2 MB" como 2 MiB | n |
| Singular e zero nos textos | "1 foto", "Pacote: 1 foto", "· 1 enviada"; na caixa de apagar, 0 fotos → só "Isso não pode ser desfeito." e 1 foto → "A foto será apagada. Isso não pode ser desfeito." | as capturas só desenham o plural | n |
| Data da lista | `DD mmm AAAA` com o mês em três letras minúsculas sem ponto, no fuso `America/Sao_Paulo` | a captura mostra "07 dez 2026"; a fotógrafa trabalha no horário de Brasília | n |
| Barra de progresso | o total é o número de arquivos do lote que vão ao R2 (fora os pulados e os recusados no navegador); um arquivo conta como feito quando fica `ready` ou `failed`, ou quando o `PUT` falha | a captura mostra "120 de 300" e "45 já estavam no trabalho" separados | n |
| Nomes repetidos no mesmo lote | o segundo arquivo de mesmo nome segue a AD-040 contra o primeiro: mesmo tamanho conta em "já estavam no trabalho", tamanho diferente vai para "Não enviados" | uma pasta com subpastas pode trazer o mesmo nome duas vezes | n |
| Arquivos de sistema numa pasta | nomes que começam com `.`, `Thumbs.db` e `desktop.ini` são ignorados sem aparecer em "Não enviados" | uma pasta do Windows ou do macOS traz esses arquivos, e listá-los só faz ruído | n |
| Arquivos em voo | no máximo 3 arquivos entre registro, envio e prévia ao mesmo tempo por página | cada prévia lê até 50 MB na memória do app | n |
| Sair da página no meio do lote | o navegador pede confirmação antes de sair enquanto o lote corre | a captura pede "Mantenha esta página aberta até terminar" | n |
| Sessão vencida no meio do lote | a rota responde o `303` do `proxy.ts`; a página leva a fotógrafa a `/login` | a sessão dura 30 dias renovados a cada uso (F2) | n |
| "Selecionar pasta" no celular | o botão fica; abre o seletor que o navegador oferecer | a prova do celular (critério 47) usa "Selecionar fotos" | n |
| "Não enviados" | aparece com o primeiro arquivo recusado, aberto, e a seta o fecha e abre | a captura desenha o bloco aberto durante o lote | n |
| Página e edição de um trabalho fora de `draft` | `404` até a F5 decidir o que a fotógrafa vê ali | a F3 só cria `draft` | n |
| Rotas de apagar | Server Actions na página onde o botão está (editar e trabalho), com os `303` do desenho, no lugar de `POST .../delete` | é o padrão da F2 (`saveBrandAction`); nada de fora chama essas rotas | n |
| Prévia de PNG com transparência | a transparência vira fundo branco no JPEG | JPEG não tem canal alfa | n |
| Texto da marca d'água | desenhado com um arquivo de fonte versionado no repositório (licença livre), passado ao `sharp` por `fontfile` | o servidor do Railway não garante fontes instaladas | n |
| Objeto enviado depois de a foto ou o trabalho ser apagado (URL ainda válida em outra aba) | fica no bucket privado, sem URL, até a varredura de prefixos sem linha da F8; a URL de envio segue com 3600 s | user: "Aceitar até a F8 (Recommended)" | y |
| "Apagar" em toda foto | em todo cartão, também no `ready`, além dos cartões com problema (critério 33) | a captura só desenha nos cartões com problema; user: "Apagar em toda foto" | y |
| Visual da marca d'água | centralizada, cerca de 35% da largura da prévia, 40% de opacidade, para o logo e para o nome em texto; o dono aprova 3 prévias de exemplo antes do merge (critérios 42 e 46) | user: "Centro, 35%, 40% (Recommended)" | y |
| Fim de um lote | some "Mantenha esta página aberta até terminar"; a barra fica em "<total> de <total>" e "Não enviados" fica até sair da página (critério 38) | nenhuma captura desenha; user: "Barra cheia fica (Recommended)" | y |
| Mais fotos num trabalho que já tem fotos | "Selecionar fotos" e "Selecionar pasta" numa faixa compacta acima da grade (critério 37) | a captura só desenha a área de soltar no trabalho vazio; user: "Faixa compacta" | y |
| Telas da F3 a 360 px, sem captura mobile | o builder adapta como na F2: uma coluna, sem scroll horizontal, todo rótulo, campo, mensagem e ação da captura de 1280 px visível (critério 49) | user: "360 px: builder adapta" | y |

**Open questions:**

- `blocks go-live` - a S5 e os critérios 1, 4, 5 e 7 em `homologacao` só se provam com o `wrangler` logado na conta do dono, a chave de `homologacao` no ambiente de quem prova e a passagem da S5 em homologação (`homologacao.md`); `homologacao` já serve a F3 com as variáveis R2 (critério 2 provado em 09/12/2026). A parte de `producao` dos critérios 1, 2, 4 e 5 e o critério 3 são a DT-002 (AD-043)

## Differences from the source

| Source shows | Product shows | Confirmed |
| --- | --- | --- |
| Desenho F3, Key decision 6: o nome do arquivo sozinho é a chave de retomada; reenviar um nome `ready` ou `failed` pula | o nome e o tamanho: mesmo nome e outro tamanho não é enviado e entra em "Não enviados" com "Outra foto com este nome já está no trabalho" | y - AD-040 |
| As 8 telas da F3: "Helena Viana Fotografia" e a caixa "HV" no cabeçalho | o `business_name` e o logo quando existe; sem logo, nenhuma imagem | y - AD-041 |
| `Trabalho (Vazio)` e `Trabalho (Enviando)`: a área de soltar só no trabalho vazio, e nenhum seletor com a grade na tela | com pelo menos 1 foto, "Selecionar fotos" e "Selecionar pasta" numa faixa compacta acima da grade (critério 37) | y - AD-042 |
| `Trabalho (Enviando)`: "Apagar" só nos cartões "Prévia falhou" e "Envio não terminou" | "Apagar" em todo cartão de foto registrada, também no pronto (critério 33); nunca num cartão "Enviando" | y - AD-042 |

## Sources

- `.design/f3-trabalho-e-upload.md` (confirmado por cdpfernando em 07/12/2026) - binding - problema, limites, Key decisions 1 a 8, estados e rotas de R2, job, photo e preview, colunas das tabelas, os defaults ainda abertos
- `docs/PRD.md` §2, §4, §5.2, §5.5, §5.7, §6, §9 e §10 - glossário e estados, trabalho e upload, original como candidato a final, retenção, LGPD e arquitetura comprometida
- `.specs/features/f2-conta-e-marca/plan.md` e o código da F2 (`proxy.ts`, `lib/brand.ts`, `app/(studio)/actions.ts`, `app/(studio)/dashboard/`) - posse, sessão, marca, padrão de formulário com `303`
- `.specs/STATE.md` - AD-009, AD-022, AD-023, AD-024, AD-030, AD-033, AD-035, AD-040, AD-041, AD-043
- `docs/DIVIDA-TECNICA.md` - DT-001, de que a S5 depende; DT-002, a parte de `producao` do R2 (AD-043)
- Stitch, projeto "Leafen Photography Platform Design System", as 8 telas da F3 desenhadas pelo dono e capturadas em 07/12/2026 só a 1280 px (o HTML exportado e o PNG renderizado); o HTML de `job-uploading-desktop` e de `job-confirm-desktop` traz um bloco neutro no lugar das fotos geradas pelo Stitch, e o PNG mostra a tela com elas
- ![Trabalhos](captures/jobs-desktop.png) - binding - `Trabalhos`, a lista, HTML em `captures/jobs-desktop.html`
- ![Trabalhos (Vazio)](captures/jobs-empty-desktop.png) - binding - `Trabalhos (Vazio)`, nenhum trabalho, HTML em `captures/jobs-empty-desktop.html`
- ![Novo trabalho](captures/job-new-desktop.png) - binding - `Novo trabalho`, HTML em `captures/job-new-desktop.html`
- ![Novo trabalho (Erro)](captures/job-new-error-desktop.png) - binding - `Novo trabalho (Erro)`, a mensagem do pacote, HTML em `captures/job-new-error-desktop.html`
- ![Editar trabalho](captures/job-edit-desktop.png) - binding - `Editar trabalho`, com "Apagar trabalho", HTML em `captures/job-edit-desktop.html`
- ![Trabalho (Vazio)](captures/job-empty-desktop.png) - binding - `Trabalho (Vazio)`, com "Selecionar fotos" e "Selecionar pasta", HTML em `captures/job-empty-desktop.html`
- ![Trabalho (Enviando)](captures/job-uploading-desktop.png) - binding - `Trabalho (Enviando)`, progresso, cartões e "Não enviados", HTML em `captures/job-uploading-desktop.html`
- ![Trabalho (Confirmar)](captures/job-confirm-desktop.png) - binding - `Trabalho (Confirmar)`, as duas caixas de apagar e a faixa de erro, HTML em `captures/job-confirm-desktop.html`
- Cloudflare R2 via Context7 (`/websites/developers_cloudflare_r2`) em 07/12/2026 - URL pré-assinada com `@aws-sdk/client-s3` e `@aws-sdk/s3-request-presigner`, `region: "auto"`, endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`; a URL de envio prende o `ContentType`; CORS com `AllowedOrigins`, `AllowedMethods`, `AllowedHeaders`, `ExposeHeaders` e `MaxAgeSeconds` para envio pelo navegador
- sharp via Context7 (`/lovell/sharp`) em 07/12/2026 - `composite` com imagem ou texto, `text.fontfile` com caminho absoluto, texto aceita marcação Pango (por isso o critério 42 pede o nome literal)
- npm em 07/12/2026 - `@aws-sdk/client-s3` e `@aws-sdk/s3-request-presigner` 3.1186.0, `sharp` 0.35.6, `aws4fetch` 1.0.20 (2024), `s3rver` 3.7.1 (2022)
