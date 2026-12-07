# F2 Conta e marca - checks

Build: `pnpm exec biome ci`; `pnpm exec tsc --noEmit`
Run unit: `pnpm exec vitest run tests/f2- --reporter=verbose`
Run e2e: `CI=1 pnpm exec playwright test e2e/f2- --reporter=list`
Run railway: `python .specs/features/f2-conta-e-marca/verify_f2_railway.py railway`
Plan: `.specs/features/f2-conta-e-marca/plan.md`

68 checks in 7 slices · 10 one-way doors · 1 open, which blocks go-live (C1 and C2 in `producao` wait for the next `develop` → `master` PR)

The rules live in TypeScript modules under `lib/` and are proven by `vitest` (`tests/f2-*.test.ts`)
against PGlite with the migrations of `drizzle/`. The screens and the HTTP contract are proven by
`playwright` (`e2e/f2-*.spec.ts`) at 360 px against `next start` on a PGlite served by socket, with a
second `next start` on the same build where `INVITES` is empty and `DATABASE_URL` points at a port
nobody listens on. The Railway claims are read live by `verify_f2_railway.py`, like `f0-railway`:
`railway` passes only after this feature is merged into `develop` (and, for `producao`, after the
owner merges `develop` into `master`); `predeploy` and `sono` change or wait on the live project and
run alone.

## Checks

### S1 - o banco existe nos dois ambientes e muda só por migração no deploy

**C1** - The Railway project `leafen` has one Postgres service in `homologacao` and one in `producao`; the service `leafen` of each environment has `DATABASE_URL` referencing that environment's Postgres, `preDeployCommand` `pnpm db:migrate` and a pre-deploy timeout of `300` s, as the Railway API reports (AC 1, door 1, door 3)
Proof: run railway | PASS C1 homologacao has a Postgres service referenced by DATABASE_URL
Proof: run railway | PASS C1 producao has a Postgres service referenced by DATABASE_URL
Proof: run railway | PASS C1 homologacao runs pnpm db:migrate before deploy with a 300 s timeout
Proof: run railway | PASS C1 producao runs pnpm db:migrate before deploy with a 300 s timeout

**C2** - For the deployed head of each environment, the deploy logs show `pnpm db:migrate` finishing before the healthcheck, and that environment's Postgres has `photographer`, `photographer_logo` and `consumed_invite` with the columns and constraints of door 2 (AC 2)
Proof: run railway | PASS C2 homologacao ran db:migrate before the healthcheck
Proof: run railway | PASS C2 homologacao has the tables of door 2
Proof: run railway | PASS C2 producao ran db:migrate before the healthcheck
Proof: run railway | PASS C2 producao has the tables of door 2

**C3** - In a throwaway environment duplicated from `homologacao`, a deploy whose `pnpm db:migrate` exits non-zero ends `FAILED`, the previous deployment keeps answering `GET /api/saude` with `200`, and the environment is deleted at the end (AC 3)
Proof: `python .specs/features/f2-conta-e-marca/verify_f2_railway.py predeploy`

**C4** - `pnpm db:migrate`'s core, run on a database whose history is a prefix of `drizzle/`, applies only the missing migrations and keeps every row; on a history with a hash not in the folder, drops `public` and `drizzle` and applies every migration; on an empty database, applies every migration (AC 4, AD-033)
Proof: run unit | ✓ tests/f2-schema.test.ts > db:migrate > aplica só as migrações que faltam e mantém as linhas
Proof: run unit | ✓ tests/f2-schema.test.ts > db:migrate > zera os schemas e aplica tudo quando o histórico não é prefixo da pasta
Proof: run unit | ✓ tests/f2-schema.test.ts > db:migrate > aplica tudo num banco vazio

**C5** - The migrated database rejects a second `photographer` with `ana@example.com`, and rejects `Ana@example.com` and `" ana@example.com"` (AC 5, door 2)
Proof: run unit | ✓ tests/f2-schema.test.ts > banco > recusa o mesmo e-mail duas vezes
Proof: run unit | ✓ tests/f2-schema.test.ts > banco > recusa e-mail com maiúscula ou espaço nas pontas

**C6** - Deleting a `photographer` deletes its `photographer_logo` row and its `consumed_invite` rows, and leaves another photographer's rows (AC 6, door 2)
Proof: run unit | ✓ tests/f2-schema.test.ts > banco > apagar o fotógrafo apaga o logo e os convites consumidos dele

**C7** - A test inside `pnpm gates` regenerates the migrations from the Drizzle schema into a copy of `drizzle/` and fails when that adds a file; the same test on a schema with one more column reports the missing migration; `pnpm gates` exits `0` with `DATABASE_URL` unset and no Postgres on the machine (AC 7)
Proof: run unit | ✓ tests/f2-schema.test.ts > migrações > drizzle/ está em dia com o schema
Proof: run unit | ✓ tests/f2-schema.test.ts > migrações > uma coluna nova sem drizzle-kit generate é apontada
Proof: `env -u DATABASE_URL pnpm gates`

**C8** - After 15 minutes with no request, the `leafen` service of `homologacao` is `SLEEPING`, and 30 s after the last request `pg_stat_activity` lists no connection with `application_name` `leafen-app` (AC 8, door 9)
Proof: `python .specs/features/f2-conta-e-marca/verify_f2_railway.py sono`

**C9** - Right after C8 finds `homologacao` `SLEEPING`, a logged-in `GET /dashboard/brand` answers `200` with the brand page within 60 s (AC 9)
Proof: `python .specs/features/f2-conta-e-marca/verify_f2_railway.py sono`

**C10** - The schema after the migrations has, in `photographer`, `id` uuid default `gen_random_uuid()` PK, `email` text not null unique with the CHECK `email = lower(btrim(email))`, `password_hash` text not null, `business_name` text not null, `session_version` integer not null default `1`, `created_at` timestamptz not null default `now()`; in `photographer_logo`, `photographer_id` uuid PK FK on delete cascade, `content` bytea not null, `updated_at` timestamptz not null; in `consumed_invite`, `code_hash` text PK, `photographer_id` uuid not null FK on delete cascade, `consumed_at` timestamptz not null default `now()` (door 2)
Proof: run unit | ✓ tests/f2-schema.test.ts > banco > as tabelas têm as colunas e as restrições do door 2

**C11** - `package.json` has `drizzle-orm` `0.45.4`, `pg` 8, `argon2` and `iron-session` in `dependencies`, `drizzle-kit` `0.31.11`, `@types/pg`, `@electric-sql/pglite` and `@electric-sql/pglite-socket` in `devDependencies`, and the script `db:migrate` runs the `node-postgres` migrator, never `drizzle-kit push` or `drizzle-kit migrate` (door 3, door 4)
Proof: run unit | ✓ tests/f2-config.test.ts > repositório > dependências do door 4
Proof: run unit | ✓ tests/f2-config.test.ts > repositório > db:migrate usa o migrator do node-postgres

**C12** - The app's `pg.Pool` is created with `idleTimeoutMillis` `10000`, `allowExitOnIdle` `true` and `application_name` `leafen-app`, and importing the database module opens no connection (door 9)
Proof: run unit | ✓ tests/f2-config.test.ts > banco do app > o pool fecha conexão parada em 10 s e se chama leafen-app
Proof: run unit | ✓ tests/f2-config.test.ts > banco do app > importar o módulo não abre conexão

**C13** - `playwright.config.ts`'s `webServer` starts `pglite-server`, applies `pnpm db:migrate` and runs `next build && next start` with its `DATABASE_URL` (door 8)
Proof: run unit | ✓ tests/f2-config.test.ts > repositório > o playwright sobe o pglite-server, migra e roda next build e next start

### S2 - a fotógrafa cria a conta pelo convite

**C14** - `/signup` at 1280 px matches `.specs/features/f2-conta-e-marca/captures/signup-desktop.png` (`signup-desktop.html`) (AC 10)
Proof: browser - reach the state, save `captures/signup-desktop.running.png`

**C15** - The sign-up form sends "Nome comercial", "E-mail profissional", "Código de convite" and "Senha" as `businessName`, `email`, `code` and `password` (AC 10)
Proof: run e2e | ✓ cadastro › envia businessName, email, code e password

**C16** - With `INVITES` empty, `GET` and `POST` to `/signup` and `/reset-password` answer `404` on a server whose `DATABASE_URL` reaches no database (AC 11)
Proof: run e2e | ✓ sem INVITES › /signup e /reset-password respondem 404 a GET e POST sem consultar o banco

**C17** - The invites module, given `INVITES`, accepts a pair only when the e-mail (lower case, trimmed) and the exact code are an entry with a code of 12 characters or more: an e-mail not listed, a wrong code for a listed e-mail, and `bia@example.com:ABC123` with its right code are refused; `ANA@example.com ` with `ana@example.com`'s code is accepted; spaces around each entry are ignored; empty or absent `INVITES` reads as no invites (AC 11, AC 12, door 6)
Proof: run unit | ✓ tests/f2-invites.test.ts > INVITES > e-mail fora da lista é recusado
Proof: run unit | ✓ tests/f2-invites.test.ts > INVITES > código errado para um e-mail da lista é recusado
Proof: run unit | ✓ tests/f2-invites.test.ts > INVITES > entrada com código de menos de 12 caracteres é ignorada
Proof: run unit | ✓ tests/f2-invites.test.ts > INVITES > e-mail com maiúsculas e espaço nas pontas é aceito
Proof: run unit | ✓ tests/f2-invites.test.ts > INVITES > espaços nas pontas de cada entrada são ignorados
Proof: run unit | ✓ tests/f2-invites.test.ts > INVITES > vazia ou ausente não tem convite

**C18** - A sign-up with a pair not in `INVITES` records nothing and answers "E-mail ou código de convite inválido.", and the page shows it in the banner (AC 12)
Proof: run unit | ✓ tests/f2-account.test.ts > cadastro > convite inválido não grava nada
Proof: run e2e | ✓ cadastro › convite inválido mostra a faixa e mantém os campos

**C19** - A valid sign-up creates the `photographer` with the e-mail lower case and trimmed, `password_hash` starting `$argon2id$`, `session_version` `1`, and the pair's `consumed_invite` row; through the page, the `POST` answers `303` to `/dashboard` and sets `leafen_session` (AC 13)
Proof: run unit | ✓ tests/f2-account.test.ts > cadastro > convite válido cria a conta com e-mail normalizado, argon2id, versão 1 e o convite consumido
Proof: run e2e | ✓ cadastro › convite válido grava leafen_session e responde 303 para /dashboard

**C20** - A sign-up for an e-mail that has an account, with a valid unconsumed pair, records nothing and answers "Este e-mail já tem conta. Entre ou redefina a senha." (AC 14)
Proof: run unit | ✓ tests/f2-account.test.ts > cadastro > e-mail que já tem conta não grava nada

**C21** - Two sign-ups for the same e-mail started together leave exactly one `photographer` and one `consumed_invite`, and the other answers the message of C20 (AC 15)
Proof: run unit | ✓ tests/f2-account.test.ts > cadastro > dois cadastros simultâneos do mesmo e-mail deixam uma conta só

**C22** - Sign-up refuses, recording nothing, a password of 9 characters ("Pelo menos 10 caracteres.") and of 129 ("Use no máximo 128 caracteres."), a name `"   "` and one of 81 characters ("Informe o nome comercial, com até 80 caracteres."), and accepts a password of 10 and of 128 and a name of 80 (AC 16)
Proof: run unit | ✓ tests/f2-account.test.ts > cadastro > limites da senha e do nome comercial

**C23** - A pair already in `consumed_invite` is refused by sign-up and by reset, recording nothing, with "E-mail ou código de convite inválido." (AC 17, AD-036)
Proof: run unit | ✓ tests/f2-account.test.ts > convite consumido > é recusado no cadastro e na redefinição

### S3 - a fotógrafa entra e sai

**C24** - `/login` at 1280 px matches `captures/login-desktop.png`, minus the differences listed in the plan (AC 18)
Proof: browser - reach the state, save `captures/login-desktop.running.png`

**C25** - `/login` at 390 px matches `captures/login-mobile.png`, minus the differences listed in the plan (AC 18)
Proof: browser - reach the state, save `captures/login-mobile.running.png`

**C26** - Logging in with the account's e-mail typed in upper case with edge spaces and its password answers `303` to `/dashboard` and sets `leafen_session` with `Max-Age=2592000` (AC 19)
Proof: run unit | ✓ tests/f2-account.test.ts > entrar > e-mail com maiúsculas e espaços e a senha certa entram
Proof: run e2e | ✓ entrar › e-mail com maiúsculas e espaços entra com cookie de 30 dias e 303 para /dashboard

**C27** - An e-mail with no account and a wrong password both answer "E-mail ou senha incorretos.", and the page sets no cookie (AC 20)
Proof: run unit | ✓ tests/f2-account.test.ts > entrar > e-mail sem conta e senha errada dão a mesma recusa
Proof: run e2e | ✓ entrar › senha errada mostra a faixa e não grava cookie

**C28** - For one IP and e-mail pair, 5 refused attempts within 15 minutes on login, sign-up or reset make the 6th refused with "Muitas tentativas. Tente de novo em 15 minutos." without checking the password or the invite, even when the password is right; 4 refusals then the right password enter and reset the count; another e-mail from the same IP is not blocked; a failure older than 15 minutes no longer counts (AC 21)
Proof: run unit | ✓ tests/f2-attempts.test.ts > tentativas > 4 falhas e depois a senha certa entram e zeram a contagem
Proof: run unit | ✓ tests/f2-attempts.test.ts > tentativas > a 6ª tentativa é recusada mesmo com a senha certa
Proof: run unit | ✓ tests/f2-attempts.test.ts > tentativas > outro e-mail do mesmo IP não é bloqueado
Proof: run unit | ✓ tests/f2-attempts.test.ts > tentativas > uma falha de mais de 15 minutos não conta
Proof: run unit | ✓ tests/f2-attempts.test.ts > tentativas no cadastro e na redefinição > convite inválido conta como falha e bloqueia o par
Proof: run e2e | ✓ entrar › a 6ª tentativa mostra Muitas tentativas mesmo com a senha certa

**C29** - A logged-in page load of `/dashboard/brand` reissues `leafen_session` with `Max-Age=2592000`, and so does a form send; a prefetch (`Accept: */*`) does not (AC 22, settled mid-build)
Proof: run e2e | ✓ sessão › requisição logada reemite leafen_session com 30 dias
Proof: run e2e | ✓ sessão › Sair apaga o cookie e volta ao login

**C30** - `GET /dashboard` and `GET /dashboard/brand` answer `303` to `/login` with no cookie, with a cookie that does not unseal, with a cookie of an older `session_version`, and with the cookie of a deleted account (AC 23)
Proof: run unit | ✓ tests/f2-session.test.ts > sessão > só vale o cookie que abre com a versão atual de uma conta que existe
Proof: run e2e | ✓ sessão › sem sessão válida /dashboard responde 303 para /login

**C31** - Logged in, `GET /login` and `GET /signup` answer `303` to `/dashboard` (AC 24)
Proof: run e2e | ✓ sessão › logada, /login e /signup respondem 303 para /dashboard

**C32** - Logged in, opening `/dashboard` ends on `/dashboard/brand` (AC 25)
Proof: run e2e | ✓ sessão › /dashboard leva a /dashboard/brand

**C33** - "Sair" in the dashboard header deletes `leafen_session`, answers `303` to `/login`, and a following `GET /dashboard/brand` answers `303` to `/login` (AC 26)
Proof: run e2e | ✓ sessão › Sair apaga o cookie e volta ao login

**C34** - "Esqueci minha senha" opens `/reset-password`, "Criar conta de estúdio" opens `/signup`, "Entrar" on `/signup` and "Voltar para entrar" on `/reset-password` open `/login` (AC 27)
Proof: run e2e | ✓ navegação › os links levam entre entrar, cadastro e redefinir

**C35** - `next start` with `SESSION_SECRET` absent, and with 31 characters, does not answer requests and prints a message naming `SESSION_SECRET` (AC 28)
Proof: run e2e | ✓ SESSION_SECRET › next start sem SESSION_SECRET ou com menos de 32 caracteres não serve e cita a variável

**C36** - `leafen_session` is `HttpOnly`, `SameSite=Lax`, `Path=/`, carries `{photographerId, sessionVersion}` sealed with `SESSION_SECRET` and is `Secure` everywhere but `localhost` and `127.0.0.1` (door 5)
Proof: run unit | ✓ tests/f2-session.test.ts > sessão > o cookie é HttpOnly, Lax, Path=/, 30 dias e Secure fora de localhost
Proof: run e2e | ✓ sessão › leafen_session é HttpOnly, SameSite=Lax e Path=/

### S4 - a fotógrafa redefine a senha com um convite novo

**C37** - `/reset-password` after a refused pair, at 1280 px, matches `captures/reset-password-desktop.png` (AC 29)
Proof: browser - reach the state, save `captures/reset-password-desktop.running.png`

**C38** - The reset form sends `email`, `code` and `password`, and the banner appears only after a refusal (AC 29)
Proof: run e2e | ✓ redefinir › envia email, code e password e só mostra a faixa depois da recusa

**C39** - A reset with a pair in `INVITES`, not consumed, for an e-mail with an account replaces `password_hash`, adds 1 to `session_version` and records the pair in one transaction; through the page it answers `303` to `/dashboard` with the new version in `leafen_session`, and another session of that account gets `303` to `/login` on its next request (AC 30)
Proof: run unit | ✓ tests/f2-account.test.ts > redefinir > troca o hash, soma 1 à versão e consome o par
Proof: run e2e | ✓ redefinir › entra no painel e derruba a outra sessão

**C40** - A reset for an e-mail with no account records nothing and answers "Este e-mail ainda não tem conta. Faça o cadastro." (AC 31)
Proof: run unit | ✓ tests/f2-account.test.ts > redefinir > e-mail sem conta não grava nada

**C41** - A reset with a new password of 9 or of 129 characters records nothing and answers the field's message of C22 (AC 32)
Proof: run unit | ✓ tests/f2-account.test.ts > redefinir > senha fora de 10 a 128 não grava nada

### S5 - a fotógrafa troca a senha logada

**C42** - `/dashboard/password` at 1280 px matches `captures/change-password-desktop.png`, minus the header differences of AD-038 (AC 33)
Proof: browser - reach the state, save `captures/change-password-desktop.running.png`

**C43** - "Senha" in the dashboard header opens `/dashboard/password` with "Senha" as `aria-current="page"` and the fields `currentPassword` and `newPassword` (AC 33)
Proof: run e2e | ✓ trocar a senha › Senha no cabeçalho abre a página com currentPassword e newPassword

**C44** - "Salvar nova senha" with the right current password and a new one of 10 characters replaces `password_hash`, adds 1 to `session_version`, answers `303` to `/dashboard/password`, shows "Senha alterada." in the success banner, this session stays logged in and a session opened before gets `303` to `/login` (AC 34)
Proof: run unit | ✓ tests/f2-account.test.ts > trocar a senha > com a senha atual certa troca o hash e soma 1 à versão
Proof: run e2e | ✓ trocar a senha › mostra Senha alterada, mantém esta sessão e derruba a outra

**C45** - A wrong current password changes nothing and answers "Senha atual incorreta." in the banner (AC 35)
Proof: run unit | ✓ tests/f2-account.test.ts > trocar a senha > senha atual errada não muda nada
Proof: run e2e | ✓ trocar a senha › senha atual errada mostra a faixa

**C46** - A new password of 9 or of 129 characters changes nothing and answers the field's message of C22 (AC 36)
Proof: run unit | ✓ tests/f2-account.test.ts > trocar a senha > nova senha fora de 10 a 128 não muda nada

### S6 - a fotógrafa cadastra o nome comercial e o logo

**C47** - `/dashboard/brand` with no logo, at 1280 px, matches `captures/brand-empty-desktop.png`, minus the header differences of AD-038 (AC 37)
Proof: browser - reach the state, save `captures/brand-empty-desktop.running.png`

**C48** - "Marca" in the dashboard header opens `/dashboard/brand` with "Marca" as `aria-current="page"` and her `business_name` in "Nome comercial" (AC 37)
Proof: run e2e | ✓ marca › Marca no cabeçalho abre a página com o nome comercial

**C49** - `/dashboard/brand` after saving a PNG, at 1280 px, matches `captures/brand-logo-desktop.png` plus the success banner "Marca salva." (AC 38)
Proof: browser - reach the state, save `captures/brand-logo-desktop.running.png`

**C50** - Saving a PNG of 2097152 bytes replaces `photographer_logo.content` and sets `updated_at` to the time of the change; through the page, choosing a PNG of 1.5 MB with "Escolher arquivo" and using "Salvar marca" answers `303` to `/dashboard/brand`, shows the new logo in the preview, "Trocar logo" and "Marca salva."; a PNG of exactly 2097152 bytes is accepted; reopening the page shows the logo with no banner (AC 38)
Proof: run unit | ✓ tests/f2-brand.test.ts > marca > PNG de 2097152 bytes substitui o logo e atualiza updated_at
Proof: run e2e | ✓ marca › PNG de 1,5 MB é salvo e aparece com Trocar logo e Marca salva
Proof: run e2e | ✓ marca › PNG de exatamente 2097152 bytes é aceito

**C51** - `/dashboard/brand` after refusing a file, at 1280 px, matches `captures/brand-error-desktop.png` (AC 39)
Proof: browser - reach the state, save `captures/brand-error-desktop.running.png`

**C52** - A JPEG named `.png` and a file of 2097153 bytes are refused with "Envie um PNG de até 2 MB." keeping the previous logo and `business_name` even when the name changed in the same send; a PNG named `.jpg` is accepted; through the page, 2097153 bytes show the message under the logo field, never a framework error page, and with a previous logo the preview stays (AC 39)
Proof: run unit | ✓ tests/f2-brand.test.ts > marca > JPEG com nome .png é recusado e nada muda
Proof: run unit | ✓ tests/f2-brand.test.ts > marca > 2097153 bytes são recusados e nada muda
Proof: run unit | ✓ tests/f2-brand.test.ts > marca > PNG com nome .jpg é aceito
Proof: run e2e | ✓ marca › 2097153 bytes mostram a mensagem sob o logo e mantêm o logo anterior

**C53** - Saving a `business_name` of 1 to 80 characters after trimming stores it trimmed, the page shows it in "Nome comercial" and in the header with "Marca salva."; saving with no file keeps the current logo (AC 40)
Proof: run unit | ✓ tests/f2-brand.test.ts > marca > nome salvo sem os espaços das pontas e sem arquivo o logo fica
Proof: run e2e | ✓ marca › nome novo aparece no campo e no cabeçalho com Marca salva

**C54** - A `business_name` empty after trimming or of 81 characters changes nothing and answers "Informe o nome comercial, com até 80 caracteres." (AC 41)
Proof: run unit | ✓ tests/f2-brand.test.ts > marca > nome vazio ou com 81 caracteres não muda nada

**C55** - With no cookie, `GET /api/photographers/<id>/logo` of a photographer with a logo answers `200`, `Content-Type: image/png`, the stored bytes, an `ETag` and `Cache-Control` containing `no-cache`; with that `ETag` in `If-None-Match` it answers `304` (AC 42, door 7)
Proof: run e2e | ✓ logo público › responde 200 com o PNG, ETag e no-cache sem login, e 304 com o mesmo ETag

**C56** - `GET /api/photographers/<id>/logo` answers `404` for a photographer with no logo, a uuid with no photographer, and `nao-e-uuid` (AC 43)
Proof: run e2e | ✓ logo público › responde 404 sem logo, a id inexistente e a id que não é uuid

**C57** - After the logo is replaced, `GET /api/photographers/<id>/logo` returns the new bytes with a different `ETag`, and the old `ETag` in `If-None-Match` gets `200` with the new bytes (AC 44)
Proof: run e2e | ✓ logo público › trocar o logo muda os bytes e o ETag

**C58** - Every read and write of the brand module takes the photographer from the session: saving as A changes neither B's `business_name` nor B's logo, and reading as A returns A's (AC 45)
Proof: run unit | ✓ tests/f2-brand.test.ts > marca > a marca de A não lê nem muda a de B

### S7 - o tema do Stitch vale no app

**C59** - On `/login` and `/dashboard/brand` the headings compute to Cormorant Garamond and the text to Inter, and loading them requests no host but the app's (AC 46)
Proof: run e2e | ✓ tema › títulos em Cormorant Garamond e texto em Inter, sem pedir fonte a outro host

**C60** - `.mcp.json` has the server `stitch` at `https://stitch.googleapis.com/mcp` with the header `X-Goog-Api-Key` equal to `${STITCH_API_KEY}`, and no tracked file contains a Google API key (AC 47)
Proof: run unit | ✓ tests/f2-config.test.ts > repositório > .mcp.json tem o stitch com a chave lida de STITCH_API_KEY
Proof: run unit | ✓ tests/f2-config.test.ts > repositório > nenhum arquivo rastreado tem chave de API do Google

**C61** - `e2e/home.spec.ts` is unchanged from `67c35c6` and `pnpm gates` exits `0` (AC 48)
Proof: `git diff --exit-code 67c35c6 -- e2e/home.spec.ts`
Proof: `pnpm gates`

**C62** - Every dashboard page shows the header of `captures/brand-empty-desktop.png` (minus AD-038) with the Leafen mark, "Marca", "Senha", "Sair" and one line with her `business_name`; with no logo there is no image; after saving a PNG the header shows that logo from `GET /api/photographers/<id>/logo`; after renaming it shows the new name; no person name and no portrait (AC 49, AD-038)
Proof: run e2e | ✓ cabeçalho › mostra o nome comercial, o logo só quando existe e Marca, Senha e Sair
Proof: browser - reach the state, save `captures/brand-empty-desktop.running.png`

**C63** - The Leafen mark in the dashboard header opens `/dashboard`, which ends on `/dashboard/brand` (AC 50)
Proof: run e2e | ✓ cabeçalho › a marca Leafen abre o painel

**C64** - The eye button of "Senha" (`/login`, `/signup`), "Nova senha" (`/reset-password`, `/dashboard/password`) and "Senha atual" shows the typed characters, and using it again hides them, the value kept both times (AC 51)
Proof: run e2e | ✓ senha › o olho mostra e esconde cada campo de senha sem perder o valor

**C65** - A form refusal appears in the banner above the fields drawn in `captures/reset-password-desktop.png`; a field refusal appears under its field in the error style of `captures/brand-error-desktop.png`, a password's replacing the hint "Pelo menos 10 caracteres."; a success appears in a banner of the same shape in the success colour; after a refusal every field but the passwords and the file keeps what she typed (AC 52)
Proof: run e2e | ✓ mensagens › recusa do campo fica sob o campo no lugar da ajuda e os campos mantêm o que foi digitado
Proof: run e2e | ✓ cadastro › convite inválido mostra a faixa e mantém os campos
Proof: run e2e | ✓ marca › nome novo aparece no campo e no cabeçalho com Marca salva
Proof: browser - reach the state, save `captures/reset-password-desktop.running.png`
Proof: browser - reach the state, save `captures/brand-error-desktop.running.png`

**C66** - At 360 px, `/login`, `/signup`, `/reset-password`, `/dashboard/brand` with no logo, with a logo and with the error, and `/dashboard/password` have no horizontal scroll and show every label, field, message and action of their 1280 px capture; `/signup` and `/reset-password` follow the one-column arrangement of `captures/login-mobile.png`, and the dashboard header keeps "Marca", "Senha" and "Sair" visible (AC 53)
Proof: run e2e | ✓ 360 px › entrar, cadastro e redefinir cabem sem rolar na horizontal
Proof: run e2e | ✓ 360 px › marca nos três estados e trocar a senha cabem sem rolar na horizontal
Proof: browser - reach the state, save `captures/login-mobile.running.png`

**C67** - `.gitignore` lets through the Login photo with its origin noted ("gerada pelo Google via Stitch, C2PA trainedAlgorithmicMedia") and `.specs/features/*/captures/*.png`, and still ignores any other `.jpg` and `.png` (door 10, AD-035)
Proof: run unit | ✓ tests/f2-config.test.ts > repositório > o .gitignore deixa passar só a foto do login e as capturas

**C68** - After a refused send the file field is empty, and the logo area no longer shows the name of the file chosen before it, only "PNG de até 2 MB." (found while saving the pictures: the name stayed after React emptied the field)
Proof: run e2e | ✓ marca › 2097153 bytes mostram a mensagem sob o logo e mantêm o logo anterior

## Coverage

| Set (size) | Member -> proof | Unproven |
| --- | --- | --- |
| one-way doors in `Landing` (10) | 1 C1 · 2 C10, C5, C6 · 3 C1, C11, C4 · 4 C11 · 5 C36 · 6 C17 · 7 C55 · 8 C13 · 9 C12, C8 · 10 C67 | - |
| stored shape: tables (3) | `photographer` C10 · `photographer_logo` C10 · `consumed_invite` C10 | - |
| stored shape: relations (2) | logo cascade C6 · consumed cascade C6 | - |
| `GET /login` statuses (2) | 200 C24, C66 · 303 C31 | - |
| `POST /login` outcomes (3) | 303 C26 · refusal page C27 · logged-in 303 C31 (proxy covers every method of the path) | - |
| `GET /signup` statuses (3) | 200 C14, C15 · 404 C16 · 303 C31 | - |
| `POST /signup` outcomes (3) | 303 C19 · 404 C16 · refusal page C18 | - |
| `GET /reset-password` statuses (2) | 200 C38 · 404 C16 | - |
| `POST /reset-password` outcomes (3) | 303 C39 · 404 C16 · refusal page C38 | - |
| `GET /dashboard` statuses (2) | redirect to brand C32 · 303 login C30 | - |
| `GET /dashboard/brand` statuses (2) | 200 C48 · 303 login C30, C33 | - |
| `POST /dashboard/brand` outcomes (3) | 303 C50 · refusal page C52 · 303 login - proxy rule of C30 on every method, and the action rereads the session (C58) | - |
| `GET /dashboard/password` statuses (2) | 200 C43 · 303 login - same proxy rule as C30 | - |
| `POST /dashboard/password` outcomes (3) | 303 C44 · refusal page C45 · 303 login - proxy rule of C30 | - |
| `POST /logout` outcomes (1) | 303 `/login` C33 | - |
| `GET /api/photographers/<id>/logo` statuses (3) | 200 C55 · 304 C55 · 404 C56 | - |
| AC 4 examples (3) | prefix C4 · rewritten folder C4 · empty C4 | - |
| AC 5 examples (3) | twice C5 · `Ana@` C5 · `" ana@"` C5 | - |
| AC 12 examples (4) | not listed C17 · wrong code C17 · 6-char code C17 · `ANA@example.com ` C17 | - |
| AC 16 examples (7) | 9 · 10 · 128 · 129 · `"   "` · 80 · 81 - C22, one table-driven test over the 7 | - |
| AC 21 examples (3) | 4 then right C28 (settled mid-build) · 6th with right C28 · other e-mail C28 | - |
| AC 23 cases (4) | no cookie C30 · bad seal C30 · old version C30 · deleted account C30 - one e2e over the 4 | - |
| AC 38 examples (3) | 1.5 MB C50 · 2097152 C50 · reopen without banner C50 | - |
| AC 39 examples (3) | JPEG as `.png` C52 · PNG as `.jpg` C52 · 2097153 C52 | - |
| AC 49 examples (3) | no logo C62 · logo after save C62 · new name C62 | - |
| messages, AC 52 (12) | "E-mail ou senha incorretos." C27 · "E-mail ou código de convite inválido." C18, C38 · "Este e-mail já tem conta…" C20 · "Este e-mail ainda não tem conta…" C40 · "Muitas tentativas…" C28 · "Senha atual incorreta." C45 · "Pelo menos 10 caracteres." C22, C65 · "Use no máximo 128 caracteres." C22 · "Informe o nome comercial…" C54 · "Envie um PNG de até 2 MB." C52 · "Marca salva." C50, C53 · "Senha alterada." C44 | - |
| source controls: `login-desktop` minus differences (4) | e-mail field C26 · password field and eye C64 · "Esqueci minha senha" C34 · "Acessar estúdio" C26 · "Criar conta de estúdio" C34 | - |
| source controls: `signup-desktop` (7) | "Nome comercial" C15 · "E-mail profissional" C15 · "Código de convite" C15 · "Senha" C15 · eye C64 · "Criar estúdio" C19 · "Entrar" C34 | - |
| source controls: `reset-password-desktop` (6) | "E-mail profissional" C38 · "Código de convite" C38 · "Nova senha" C38 · eye C64 · "Redefinir senha" C39 · "Voltar para entrar" C34 | - |
| source controls: `change-password-desktop` (6) | "Senha atual" C43 · "Nova senha" C43 · eye of each C64 · "Salvar nova senha" C44 · header "Marca" C48 · header "Sair" C33 | - |
| source controls: `brand-*-desktop` (8) | "Nome comercial" C53 · "Escolher arquivo" C50 · "Trocar logo" C50, C57 · "Salvar marca" C50 · header "Marca" C48 · "Senha" C43 · "Sair" C33 · Leafen mark C63 | - |
| screens at 360 px, AC 53 (7) | login C66 · signup C66 · reset C66 · brand empty C66 · brand logo C66 · brand error C66 · password C66 | - |
| startup config: `SESSION_SECRET` (2 assemblies) | `next start` C35 · the e2e server (`playwright.config.ts`) C13 | - |
| startup config: `DATABASE_URL` (3 places) | app pool C12 · `pnpm db:migrate` C4, C1 · e2e server C13 | - |

## Swept

- validation: C17, C22, C52, C54 - and the server rereads every field, no limit lives only in the markup
- failure modes: C3 (failed migration keeps the old deploy), C52 (a refused logo saves no name), C23 (transaction: no account without its consumed pair)
- idempotency: C23 - a consumed pair never works again; C57 - the logo GET answers from what is stored
- authorization: C30, C58 - proxy and every action reread the session; C28 - throttling; C17 - one refusal for unknown e-mail and wrong code; C27 - one refusal for unknown e-mail and wrong password
- concurrency: C21
- data lifecycle: C6 (cascade), C4 (AD-033 reset), C53 (a saved name comes back unchanged on reopen)
- dependency failure: C16 - with no `INVITES`, `/signup` and `/reset-password` never reach the database; C9 - the app waking a sleeping service
- state transitions: C30, C33, C39, C44 - the session diagram's five transitions
- observability: n/a - the plan asks for no logging; `pnpm db:migrate` prints whether it reset and how many migrations it applied, which C2 reads in the deploy logs

## Handoff

- **Settled mid-build:** Railway go-ahead asked (Postgres, variables, pre-deploy, throwaway env, proof account); user: "Push e pr para codereview do revisor" - branch pushed and PR opened for the Revisor, nothing changed on Railway, so C1-C3, C8 and C9 stay unproven until the owner authorizes it; after the Revisor flagged it (PR #31, F1), the owner chose to merge first and track it as technical debt DT-001 in `docs/DIVIDA-TECNICA.md`. AC 22 renewed the cookie on every dashboard request, prefetches included, and a prefetch in flight during "Sair" wrote the session back; asked, user: "Carga de página e envio (Recommended)" - the proxy reissues on a page load (`Accept` with `text/html`) or a `POST`, never on a prefetch (C29, AD-039). AC 21 contradicted its first example ("5 falhas e depois a senha certa → entra"); asked which rule holds, user: "Bloqueia após 5 (Recommended)" - after 5 failures the 6th attempt is refused even with the right password, and the example becomes 4 failures then the right password enter (C28)
- **Dispatched:** none
- **Boundary:** none closed yet
- **Abandoned:** none
- **Walked:** at `eece2db`, `next start` on a PGlite by socket, Chromium at each capture's size, mouse off the controls: `/login` at 1280 and 390 (photo panel, no checkbox, no client-access or Privacidade links); `/signup` at 1280; `/reset-password` at 1280 after sending an unknown pair (the banner); logged in as "Helena Viana Fotografia": `/dashboard/password`, `/dashboard/brand` with no logo, after sending a file that is not a PNG (dashed red box, message under it, file name gone - C68, found here), and after saving a 96 px HV monogram PNG (preview, "Trocar logo", "Marca salva.", the logo beside the name in the header). How she reaches each state: Login from any `/dashboard` link without a session; sign-up and reset from the Login links; the dashboard pages from the header. Pictures: `captures/*.running.png`
