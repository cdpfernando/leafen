# F2 Conta e marca

**Approved**: 2026-12-07 - user: "Aprovado"

> Build this with **tlc-implement**. Every criterion becomes a check with a proof; nothing under
> the open questions is settled while building.

## Problem

O PRD promete uma galeria com a marca de cada fotógrafo, e o modelo de dados aceita vários
fotógrafos desde o início (PRD §3). Hoje o app é um Next.js sem banco e sem conta: nada da v1 tem
dono. A F3 (Trabalho e upload) não tem a quem ligar um trabalho nem um logo de onde gerar a marca
d'água, e a F5 (Galeria do cliente) não tem marca para mostrar ao cliente. Escrever a F3 antes
significaria simular um fotógrafo e reescrever a posse de cada registro depois. A F2 estava prevista
para o dia 3 da janela e hoje é o dia 5 (`.design/f2-conta-e-marca.md`, Situation). A fonte não
traz número a medir: nada foi lançado.

Quando isto sair, a fotógrafa que recebeu um convite do dono cria a própria conta em produção, entra
com e-mail e senha, troca ou redefine a senha, cadastra o nome comercial e o logo, e o logo fica
num endereço público que a F5 vai ler; a F3 liga cada trabalho a `photographer.id` sem nada
simulado, e os dois ambientes continuam dormindo sem tráfego.

## Shape

Reusa o App Router do Next.js (páginas, Server Actions para os formulários, `proxy.ts` para a
porta do `/dashboard`), o Postgres do Railway com o pre-deploy e o Serverless que já configuram o
serviço (AD-021, AD-024, AD-026), `argon2` e `iron-session` do PRD §9, e o Drizzle para schema e
migração. As regras que mudam um resultado - ler `INVITES`, criar a conta, consumir o convite,
conferir a senha e a `session_version`, contar tentativas, validar nome e logo - vivem em módulos
TypeScript sem React, chamados pelas Server Actions e pelos route handlers, e testados no gate
`vitest` contra PGlite com as mesmas migrações; o gate `playwright` sobe `next start` contra um
PGlite exposto por socket (door 8) e percorre as telas a 360 px.

1. formulário de uma página da F2 (new) -> Server Action do Next.js (new) - lê os campos e chama o módulo de conta ou de marca
2. módulo de convites (new) - lê `INVITES` do ambiente a cada chamada (door 6) e diz se o par
   e-mail e código existe; com a variável vazia ou ausente, a página responde 404 antes de qualquer
   leitura
3. módulo de tentativas (new) - em memória, por par IP e e-mail: 5 falhas em 15 min bloqueiam o
   par
4. módulo de conta (new) - numa transação, grava `photographer` e `consumed_invite` (door 2), ou
   confere o hash `argon2id`, ou troca a senha e soma 1 a `session_version`; fala com o Postgres pelo
   pool do `pg` (door 9), que fecha conexão parada em 10 s
5. módulo de sessão (new) - sela `{photographerId, sessionVersion}` no cookie `leafen_session`
   (door 5), com 30 dias, renovado a cada requisição logada
6. `proxy.ts` (new) - em `/dashboard` e `/dashboard/*`, abre o cookie e confere a
   `session_version` no banco; sem sessão válida, `303` para `/login`
7. módulo de marca (new) - valida o nome (1 a 80) e o PNG (assinatura e até 2 MiB), grava
   `photographer.business_name` e `photographer_logo` na mesma transação
8. `GET /api/photographers/<id>/logo` (new) - lê `photographer_logo` sem login e responde o PNG
   com `ETag`, sem servir versão velha (door 7)
9. deploy no Railway (exists) - o pre-deploy `pnpm db:migrate` (door 3) aplica as migrações antes
   de o tráfego trocar, e zera o banco quando o histórico gravado não é prefixo da pasta (AD-033);
   depois, o healthcheck `GET /api/saude` (exists, sem mudança)
10. out: o cookie de sessão e um `303`; a página com a mensagem do campo; o PNG do logo; nada fica
    conectado ao Postgres 10 s depois da última consulta

```mermaid
flowchart LR
    F["1. formulário - Server Action (new)"] --> I{"2. INVITES (door 6)"}
    I -- vazia --> N404["2. 404 - convites (new)"]
    I -- par existe --> T{"3. tentativas (new)"}
    F --> T
    T -- 5 falhas em 15 min --> M429["3. recusa - tentativas (new)"]
    T -- ok --> C["4. conta (new)"]
    C --> PG[("Postgres - photographer, consumed_invite, photographer_logo (door 2)")]
    C --> S["5. sessão leafen_session (door 5)"]
    S --> D["10. 303 para o painel - sessão (new)"]
    P["6. proxy.ts (new) em /dashboard/*"] --> PG
    P -- versão não bate --> L["6. 303 para o Login - proxy.ts (new)"]
    B["7. marca (new)"] --> PG
    G["8. GET /api/photographers/id/logo (new)"] --> PG
    R["9. pre-deploy pnpm db:migrate (door 3)"] --> PG
```

**Changes underneath**

| Front | What changes |
| --- | --- |
| domain | nasce `photographer` (Fotógrafo), `business_name` (nome comercial), `brand` (Marca), `invite` (Convite) e `session` (Sessão), como no `AGENTS.md`; nenhum termo existente muda de sentido |
| stored data | nada a migrar: o app não tem banco hoje. Até o MVP, uma mudança de schema pode reescrever as migrações e zerar o banco (AD-033) |
| readers | o healthcheck do Railway segue em `GET /api/saude`, que não consulta o banco; `e2e/home.spec.ts` segue valendo, porque a home não muda; o `playwright.config.ts` passa a subir o servidor com o PGlite por socket (door 8); a F3 e a F5 vão ler `photographer.id` e o endereço do logo, e entram em `Out of scope` |

```mermaid
erDiagram
    photographer ||--o| photographer_logo : "tem no máximo um"
    photographer ||--o{ consumed_invite : "consumiu"
```

New: as tabelas `photographer`, `photographer_logo` e `consumed_invite`, e as duas relações acima.
One-way constraints: `photographer.id` uuid gerado pelo banco e referenciado por todo registro
futuro (door 2); `photographer.email` único e igual a `lower(btrim(email))` (door 2);
`consumed_invite.code_hash` único (door 2, AD-036); `photographer_logo` e `consumed_invite` apagados
junto com o fotógrafo (door 2).

```mermaid
stateDiagram-v2
    [*] --> SemSessao
    SemSessao --> Logada : cadastro, entrar ou redefinir com sucesso
    Logada --> Logada : requisição logada (cookie renovado, 30 dias)
    Logada --> SemSessao : sair
    Logada --> SemSessao : 30 dias sem uso
    Logada --> SemSessao : session_version mudou (troca ou redefinição em outra sessão)
    Logada --> Logada : trocar a senha nesta sessão (cookie reemitido com a versão nova)
```

## Surface

| Route | In | Out | Status | Who |
| --- | --- | --- | --- | --- |
| `GET /login` | nada | a página de entrar | `200`; `303` `/dashboard` com sessão válida | anyone |
| `POST /login` (Server Action) | `email`, `password` | cookie `leafen_session` | `303` `/dashboard`; a página com a mensagem quando recusa | anyone; com sessão válida, `303` `/dashboard` |
| `GET /signup` | nada | a página de cadastro | `200`; `404` com `INVITES` vazia ou ausente; `303` `/dashboard` com sessão válida | anyone |
| `POST /signup` (Server Action) | `businessName`, `email`, `code`, `password` | cookie `leafen_session` | `303` `/dashboard`; `404` com `INVITES` vazia; a página com a mensagem quando recusa | anyone com convite |
| `GET /reset-password` | nada | a página de redefinir | `200`; `404` com `INVITES` vazia ou ausente | anyone |
| `POST /reset-password` (Server Action) | `email`, `code`, `password` | cookie `leafen_session` | `303` `/dashboard`; `404` com `INVITES` vazia; a página com a mensagem quando recusa | anyone com convite |
| `GET /dashboard` | cookie | nada | `303` `/dashboard/brand`; `303` `/login` sem sessão válida | fotógrafa logada |
| `GET /dashboard/brand` | cookie | a página de marca | `200`; `303` `/login` sem sessão válida | fotógrafa logada |
| `POST /dashboard/brand` (Server Action, multipart) | `businessName`, `logo?` | nada | `303` `/dashboard/brand`; a página com a mensagem quando recusa; `303` `/login` sem sessão válida | fotógrafa logada |
| `GET /dashboard/password` | cookie | a página de trocar a senha | `200`; `303` `/login` sem sessão válida | fotógrafa logada |
| `POST /dashboard/password` (Server Action) | `currentPassword`, `newPassword` | cookie reemitido | `303` `/dashboard/password`; a página com a mensagem quando recusa; `303` `/login` sem sessão válida | fotógrafa logada |
| `POST /logout` (Server Action) | cookie | cookie apagado | `303` `/login` | anyone |
| `GET /api/photographers/<id>/logo` | `id` | o PNG, `Content-Type: image/png`, `ETag`, `Cache-Control: no-cache` | `200`; `304` com `If-None-Match` igual; `404` sem logo, id inexistente ou id que não é uuid | anyone - a galeria do cliente (F5) mostra o logo sem conta |

## Landing

| One-way door | Literal shape | Alternative rejected |
| --- | --- | --- |
| 1. Postgres nos dois ambientes | um serviço Postgres (template do Railway) em `homologacao` e outro em `producao`, na região do app; no serviço `leafen` de cada ambiente, a variável `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (rede privada); o Postgres não dorme (AD-037) | Postgres num provedor de fora (Neon, Supabase) - outra conta, outro painel e tráfego pela internet pública; um banco só para os dois ambientes - homologação apagaria produção pelo reset da AD-033 |
| 2. schema | `photographer` (`id` uuid `default gen_random_uuid()` PK, `email` text not null unique com CHECK `email = lower(btrim(email))`, `password_hash` text not null, `business_name` text not null, `session_version` integer not null default 1, `created_at` timestamptz not null default now()); `photographer_logo` (`photographer_id` uuid PK FK `photographer.id` on delete cascade, `content` bytea not null, `updated_at` timestamptz not null); `consumed_invite` (`code_hash` text PK = sha256 hex de `<email>:<code>`, `photographer_id` uuid not null FK on delete cascade, `consumed_at` timestamptz not null default now()) | `invite_code_hash` em `photographer` - deixava um código antigo voltar a valer (AD-036); uuidv7 - o PGlite (Postgres 17) não tem `uuidv7()`; `citext` no e-mail - extensão a carregar no PGlite e no Railway, e o CHECK já garante a forma; limites de nome e logo no banco - o dono escolheu "Só o e-mail" |
| 3. migração no deploy | `drizzle-kit generate` grava SQL versionado em `drizzle/`; o script `pnpm db:migrate` aplica com o migrator de `drizzle-orm/node-postgres` (histórico em `drizzle.__drizzle_migrations`); é o Pre-deploy Command do serviço `leafen` nos dois ambientes, com Pre-deploy Timeout de 300 s, gravados pela API do Railway como na AD-026; até o MVP, quando o histórico gravado não é prefixo da pasta, o script apaga os schemas `public` e `drizzle` e aplica tudo (AD-033); nunca `drizzle-kit push` | migrar no start do app - a primeira requisição pagaria a migração e um erro derrubaria o app em vez de falhar o deploy; `drizzle-kit migrate` no pre-deploy - pede o `drizzle-kit` na imagem de produção |
| 4. dependências | `drizzle-orm` 0.45.4, `pg` 8, `argon2`, `iron-session` em `dependencies`; `drizzle-kit` 0.31.11, `@types/pg`, `@electric-sql/pglite`, `@electric-sql/pglite-socket` em `devDependencies` | `drizzle-orm` 1.0.0-rc.6 - release candidate, o dono escolheu "0.45.4 estável"; `postgres` (postgres.js) - `idle_timeout` desligado por padrão, e a doc do Railway mostra o `pg` para dormir |
| 5. cookie de sessão | `leafen_session`, selado pelo `iron-session` com `SESSION_SECRET` (32 caracteres ou mais, por ambiente), conteúdo `{photographerId, sessionVersion}`, `Max-Age` 30 dias renovado a cada requisição logada, `HttpOnly`, `SameSite=Lax`, `Secure` fora de `localhost`, `Path=/`; mudar o nome, o conteúdo ou o segredo derruba todas as sessões | tabela de sessões no banco - uma escrita por requisição; JWT sem conferência - não revoga, e a troca de senha precisa derrubar as outras sessões |
| 6. formato de `INVITES` | variável de ambiente `INVITES` = entradas `email:code` separadas por vírgula, por exemplo `ana@example.com:K7P2QX9MWT4R`; espaços nas pontas de cada entrada ignorados; e-mail comparado em minúsculas e sem espaços; código comparado exatamente; entrada com código de menos de 12 caracteres ignorada; lida a cada requisição | tabela de convites com tela de admin - não existe papel de admin (Boundary do desenho) |
| 7. endereço público do logo | `GET /api/photographers/<id>/logo`, sem login, `ETag` por `updated_at` e `Cache-Control: no-cache`; a F5 passa a depender do caminho | logo no R2 por URL pública - só compensa com CDN ou vários tamanhos, nenhum na v1; URL com versão (`?v=`) - quem guarda a URL fica com a velha |
| 8. banco dos gates | `vitest`: PGlite em processo (`drizzle-orm/pglite`) com as migrações de `drizzle/`; `playwright`: o `webServer` sobe `pglite-server` (de `@electric-sql/pglite-socket`), aplica `pnpm db:migrate` e roda `next build && next start` com o `DATABASE_URL` dele; o app usa o mesmo `pg` em todo lugar; `pnpm gates` segue sem Docker e sem serviço externo (AD-009, AD-030) | Postgres em contêiner no CI e Docker local - quebra o hook de fim de turno sem Docker; o app trocar de driver por variável - código de teste no caminho de produção |
| 9. conexão do app | um `pg.Pool` por processo com `idleTimeoutMillis: 10_000`, `allowExitOnIdle: true` e `application_name: "leafen-app"`; nada abre conexão fora de uma requisição (AD-024) | conexão por requisição sem pool - um connect por consulta; pool sem fim de ociosidade - o serviço nunca dorme |
| 10. exceções do `.gitignore` (AD-035) | `!` para a foto de fundo do Login, com a origem anotada no `.gitignore` ("gerada pelo Google via Stitch, C2PA trainedAlgorithmicMedia"), e `!.specs/features/*/captures/*.png` | foto fora do repositório - o build do Railway não a teria |

- Nothing else in this change is hard to reverse

## Criteria

### S1: o banco existe nos dois ambientes e muda só por migração no deploy (P1)

Um merge em `develop` com migração nova cria as tabelas em homologação antes de o tráfego trocar, e
os gates rodam com o mesmo schema sem Postgres instalado.

**Acceptance Criteria**

1. The Railway project `leafen` SHALL have one Postgres service in `homologacao` and one in `producao`, and the service `leafen` in each environment SHALL have the variable `DATABASE_URL` referencing that environment's Postgres, the pre-deploy command `pnpm db:migrate` and a pre-deploy timeout of `300` s, as read from the Railway API
2. WHEN a commit with a new migration in `drizzle/` deploys to an environment THEN the deploy logs SHALL show `pnpm db:migrate` finishing before the healthcheck, and the tables `photographer`, `photographer_logo` and `consumed_invite` SHALL exist in that environment's Postgres with the columns and constraints of door 2
   - `homologacao` depois do merge deste PR em `develop`; `producao` depois do próximo PR `develop` → `master`
3. IF `pnpm db:migrate` exits non-zero THEN the Railway deployment SHALL end `FAILED` and the previous deployment SHALL keep answering `200` on `GET /api/saude`
   - uma migração com SQL inválido, num ambiente descartável do projeto apagado ao fim, como no critério 9 de `f0-railway`
4. WHEN the migration history stored in a database is not a prefix of the migrations in `drizzle/` THEN `pnpm db:migrate` SHALL drop the schemas `public` and `drizzle`, apply every migration and exit `0`; WHEN it is a prefix THEN it SHALL apply only the missing ones and keep every row (AD-033)
   - banco com a 1ª migração e pasta com 1ª e 2ª → aplica só a 2ª, as linhas ficam; banco com uma migração cujo hash não está na pasta (pasta reescrita) → zera e aplica tudo; banco vazio → aplica tudo
5. The database SHALL reject a second `photographer` with the same `email`, and SHALL reject an `email` that differs from `lower(btrim(email))`
   - `ana@example.com` duas vezes → a segunda falha; `Ana@example.com` → falha; `" ana@example.com"` → falha
6. WHEN a `photographer` is deleted THEN its `photographer_logo` and `consumed_invite` rows SHALL be deleted with it
7. The repository SHALL have a test inside `pnpm gates` that fails when `drizzle/` has no migration for a change in the Drizzle schema, and `pnpm gates` SHALL exit `0` on a clone with no Postgres installed and no `DATABASE_URL` in the environment
   - uma coluna nova no schema sem `drizzle-kit generate` → o teste falha e `pnpm gates` sai `1`
8. WHILE an environment receives no request for 15 minutes, its `leafen` service SHALL be `SLEEPING`, and 30 s after the last request `pg_stat_activity` SHALL list no connection with `application_name` `leafen-app`
9. WHEN a logged-in `GET /dashboard/brand` reaches an environment whose `leafen` is `SLEEPING` THEN it SHALL answer `200` with the brand page within 60 s

### S2: a fotógrafa cria a conta pelo convite (P1)

Com um e-mail e um código que o dono pôs em `INVITES`, a fotógrafa cria a conta com nome comercial
e senha e cai no painel já logada.

**Acceptance Criteria**

10. WHEN anyone opens `/signup` THEN the system SHALL show the screen in `.specs/features/f2-conta-e-marca/captures/signup-desktop.png` (`.specs/features/f2-conta-e-marca/captures/signup-desktop.html`) at 1280 px, with "Nome comercial", "E-mail profissional", "Código de convite" and "Senha" sent as `businessName`, `email`, `code` and `password`
11. IF `INVITES` is empty or absent THEN `GET /signup`, `POST /signup`, `GET /reset-password` and `POST /reset-password` SHALL answer `404`, and no database query SHALL run
12. IF the pair email and code is not in `INVITES`, or its code has fewer than 12 characters THEN `/signup` SHALL record nothing and show "E-mail ou código de convite inválido."
    - e-mail fora da lista → a mensagem; código errado para um e-mail da lista → a mesma mensagem; entrada `bia@example.com:ABC123` (6 caracteres) com o código certo → a mesma mensagem; `ANA@example.com ` com o código certo de `ana@example.com` → aceito
13. WHEN the pair is in `INVITES`, the email has no account and the fields are valid THEN the system SHALL create the `photographer` with the email in lower case and without edge spaces, `password_hash` in `argon2id`, `session_version` `1`, record the pair in `consumed_invite` in the same transaction, set `leafen_session` and answer `303` to `/dashboard`
14. IF the email already has an account THEN `/signup` SHALL record nothing and show "Este e-mail já tem conta. Entre ou redefina a senha."
15. WHEN two sign-ups for the same email arrive at the same time THEN exactly one `photographer` and one `consumed_invite` SHALL exist afterwards, and the other request SHALL show the message of criterion 14
16. IF the password has fewer than 10 or more than 128 characters, or `businessName` is empty after trimming or longer than 80 characters THEN `/signup` SHALL record nothing and show the field's message: "Pelo menos 10 caracteres." for a short password, "Use no máximo 128 caracteres." for a long one, "Informe o nome comercial, com até 80 caracteres." for the name
    - senha de 9 caracteres → recusa; de 10 → aceita; de 128 → aceita; de 129 → recusa; nome `"   "` → recusa; nome de 80 caracteres → aceito; de 81 → recusa
17. IF a pair already in `consumed_invite` is used again THEN `/signup` and `/reset-password` SHALL record nothing and show "E-mail ou código de convite inválido."

### S3: a fotógrafa entra e sai (P1)

Com e-mail e senha, ela entra no painel, a sessão vale 30 dias de uso, e sair a leva de volta ao
Login.

**Acceptance Criteria**

18. WHEN anyone opens `/login` THEN the system SHALL show the screen in `.specs/features/f2-conta-e-marca/captures/login-mobile.png` (`.specs/features/f2-conta-e-marca/captures/login-mobile.html`) at 360 px and in `.specs/features/f2-conta-e-marca/captures/login-desktop.png` (`.specs/features/f2-conta-e-marca/captures/login-desktop.html`) at 1280 px, minus the differences listed under `## Differences from the source`, with no horizontal scroll at 360 px
19. WHEN the photographer submits "Acessar estúdio" with the email and password of her account THEN the system SHALL set `leafen_session` with `Max-Age` of 2592000 s (30 days) and answer `303` to `/dashboard`
    - e-mail digitado com maiúsculas e espaço nas pontas → entra
20. IF the email has no account or the password is wrong THEN `/login` SHALL show "E-mail ou senha incorretos.", the same text in both cases, and set no cookie
21. IF one IP and email pair has 5 failed attempts within 15 minutes on `/login`, `/signup` or `/reset-password` THEN the 6th attempt SHALL be refused without checking the password or the invite and show "Muitas tentativas. Tente de novo em 15 minutos."; a successful attempt SHALL reset the count for that pair
    - 4 falhas e depois a senha certa → entra (o exemplo dizia 5, contra a regra; user: "Bloqueia após 5 (Recommended)"); 6 falhas → a 6ª mostra a mensagem mesmo com a senha certa; outro e-mail do mesmo IP → não bloqueado
22. WHEN a logged-in page load (a request that accepts `text/html`) or form send (`POST`) reaches `/dashboard` or `/dashboard/*` THEN the system SHALL reissue `leafen_session` with `Max-Age` 2592000 s; a prefetch does not reissue it, so one still in flight cannot write the cookie back after "Sair" (user: "Carga de página e envio (Recommended)", AD-039)
23. IF a request to `/dashboard` or `/dashboard/*` has no `leafen_session`, a cookie that does not unseal, a cookie whose `sessionVersion` differs from the account's `session_version`, or the account no longer exists THEN the system SHALL answer `303` to `/login`
24. WHEN a logged-in photographer opens `/login` or `/signup` THEN the system SHALL answer `303` to `/dashboard`
25. WHEN a logged-in photographer opens `/dashboard` THEN the system SHALL redirect to `/dashboard/brand`
26. WHEN the photographer uses "Sair" in the dashboard THEN the system SHALL delete `leafen_session` and answer `303` to `/login`, and a following `GET /dashboard/brand` SHALL answer `303` to `/login`
27. WHEN the photographer uses "Esqueci minha senha" on `/login` THEN the system SHALL open `/reset-password`; WHEN she uses "Criar conta de estúdio" on `/login` THEN it SHALL open `/signup`; WHEN she uses "Entrar" on `/signup` or "Voltar para entrar" on `/reset-password` THEN it SHALL open `/login`
28. IF `SESSION_SECRET` is absent or shorter than 32 characters THEN `next start` SHALL not serve requests and SHALL print a message naming `SESSION_SECRET`

### S4: a fotógrafa redefine a senha com um convite novo (P1)

Sem e-mail na v1, quem esqueceu a senha pede ao dono um código novo e redefine sozinha.

**Acceptance Criteria**

29. WHEN anyone opens `/reset-password` THEN the system SHALL show the screen in `.specs/features/f2-conta-e-marca/captures/reset-password-desktop.png` (`.specs/features/f2-conta-e-marca/captures/reset-password-desktop.html`) at 1280 px, with "E-mail profissional", "Código de convite" and "Nova senha" sent as `email`, `code` and `password`; the banner with "E-mail ou código de convite inválido." appears only after a refusal (criterion 12)
30. WHEN the pair is in `INVITES` and not in `consumed_invite`, and the email has an account THEN the system SHALL replace `password_hash`, add 1 to `session_version`, record the pair in `consumed_invite` in the same transaction, set `leafen_session` with the new version and answer `303` to `/dashboard`; every other session of that account SHALL get `303` to `/login` on its next request
31. IF the email has no account THEN `/reset-password` SHALL record nothing and show "Este e-mail ainda não tem conta. Faça o cadastro."
32. IF the new password has fewer than 10 or more than 128 characters THEN `/reset-password` SHALL record nothing and show the field's message of criterion 16

### S5: a fotógrafa troca a senha logada (P2)

Logada, ela troca a senha com a senha atual; as outras sessões caem e a dela continua.

**Acceptance Criteria**

33. WHEN the logged-in photographer uses "Senha" in the dashboard header THEN the system SHALL open `/dashboard/password` with the screen in `.specs/features/f2-conta-e-marca/captures/change-password-desktop.png` (`.specs/features/f2-conta-e-marca/captures/change-password-desktop.html`) at 1280 px, "Senha" marked as the current item, with "Senha atual" and "Nova senha" sent as `currentPassword` and `newPassword`
34. WHEN she uses "Salvar nova senha" with the right current password and a new one of 10 to 128 characters THEN the system SHALL replace `password_hash`, add 1 to `session_version`, reissue `leafen_session` with the new version, answer `303` to `/dashboard/password`, and that page SHALL show the success banner (criterion 52) with "Senha alterada."; a second session opened before the change SHALL get `303` to `/login` on its next request
35. IF the current password is wrong THEN the system SHALL change nothing and show "Senha atual incorreta."
36. IF the new password has fewer than 10 or more than 128 characters THEN the system SHALL change nothing and show the field's message of criterion 16

### S6: a fotógrafa cadastra o nome comercial e o logo (P1)

No painel, ela muda o nome comercial e sobe o logo; o logo fica num endereço público, sempre o
mais novo.

**Acceptance Criteria**

37. WHEN the logged-in photographer with no logo opens `/dashboard/brand`, or uses "Marca" in the dashboard header THEN the system SHALL show the screen in `.specs/features/f2-conta-e-marca/captures/brand-empty-desktop.png` (`.specs/features/f2-conta-e-marca/captures/brand-empty-desktop.html`) at 1280 px, "Marca" marked as the current item, with her `business_name` in "Nome comercial"
38. WHEN she uses "Escolher arquivo" (or "Trocar logo"), picks a PNG of up to 2097152 bytes and uses "Salvar marca" THEN the system SHALL replace `photographer_logo.content`, set `updated_at` to the time of the change, answer `303` to `/dashboard/brand`, and the page SHALL show the screen in `.specs/features/f2-conta-e-marca/captures/brand-logo-desktop.png` (`.specs/features/f2-conta-e-marca/captures/brand-logo-desktop.html`) with the new logo in the preview, "Trocar logo", and the success banner (criterion 52) with "Marca salva."
    - PNG de 1,5 MB → aceito (o limite padrão de 1 MB do corpo das Server Actions não pode recusá-lo); PNG de exatamente 2097152 bytes → aceito; com logo, abrir `/dashboard/brand` mostra este estado sem a faixa
39. IF the file does not start with the PNG signature `89 50 4E 47 0D 0A 1A 0A` or has more than 2097152 bytes THEN the system SHALL keep the previous logo and the previous `business_name` and show the screen in `.specs/features/f2-conta-e-marca/captures/brand-error-desktop.png` (`.specs/features/f2-conta-e-marca/captures/brand-error-desktop.html`), with "Envie um PNG de até 2 MB." under the logo field; with a previous logo, the logo field keeps the preview of criterion 38 and shows the same message under it
    - um JPEG com a extensão de PNG no nome → recusa; um PNG com a extensão jpg no nome → aceito; 2097153 bytes → recusa com a mensagem, nunca uma página de erro do framework
40. WHEN she uses "Salvar marca" with a `business_name` of 1 to 80 characters after trimming THEN the system SHALL save it trimmed, and the page SHALL show the new name in "Nome comercial" and in the header (criterion 49) and the success banner with "Marca salva."; saving with no file chosen SHALL keep the current logo
41. IF `business_name` is empty after trimming or longer than 80 characters THEN the system SHALL change nothing and show the field's message
42. WHEN anyone sends `GET /api/photographers/<id>/logo` for a photographer with a logo THEN the system SHALL answer `200`, `Content-Type: image/png`, the stored bytes, an `ETag` and `Cache-Control` containing `no-cache`, with no login; a request with that `ETag` in `If-None-Match` SHALL get `304`
43. IF the photographer has no logo, the id does not exist, or the id is not a uuid THEN `GET /api/photographers/<id>/logo` SHALL answer `404`
44. WHEN the logo is replaced THEN the next `GET /api/photographers/<id>/logo` SHALL return the new bytes with a different `ETag`, and a request with the old `ETag` SHALL get `200` with the new bytes
45. WHILE logged in as photographer A, no page or action SHALL read or change photographer B's `business_name` or logo: every query of the brand module SHALL filter by the session's `photographerId`

### S7: o tema do Stitch vale no app (P2)

As telas da F2 usam o tema do projeto Stitch; a home segue como está.

**Acceptance Criteria**

46. The pages of this feature SHALL use the colours and the typefaces of the captures (Cormorant Garamond in the headings and Inter in the text), loaded at build time so that the server makes no request to a font host at runtime
47. The repository SHALL have `.mcp.json` with the server `stitch` at the Stitch MCP endpoint and the header `X-Goog-Api-Key` read from `${STITCH_API_KEY}`, and no tracked file SHALL contain a Stitch API key
48. The repository SHALL keep `e2e/home.spec.ts` unchanged and passing, and `pnpm gates` SHALL exit `0`
49. WHILE logged in, every page under `/dashboard` SHALL show the header of `.specs/features/f2-conta-e-marca/captures/brand-empty-desktop.png` with the Leafen mark, "Marca", "Senha" and "Sair", and at its right one line with her `business_name` and, when she has a logo, that logo served by `GET /api/photographers/<id>/logo`; with no logo, no image; no person name and no portrait (AD-038)
    - conta sem logo → só o nome comercial; depois de "Salvar marca" com um PNG → o logo novo aparece no cabeçalho; nome trocado → o cabeçalho mostra o novo
50. WHEN she uses the Leafen mark in the dashboard header THEN the system SHALL open `/dashboard` (criterion 25)
51. WHEN anyone uses the eye button of a password field ("Senha", "Nova senha", "Senha atual") THEN that field SHALL show the typed characters, and using it again SHALL hide them; the value is kept in both cases
52. The system SHALL show a refusal that belongs to the whole form ("E-mail ou senha incorretos.", "E-mail ou código de convite inválido.", "Este e-mail já tem conta. Entre ou redefina a senha.", "Este e-mail ainda não tem conta. Faça o cadastro.", "Muitas tentativas. Tente de novo em 15 minutos.", "Senha atual incorreta.") in the banner above the fields drawn in `.specs/features/f2-conta-e-marca/captures/reset-password-desktop.png`; a refusal of one field SHALL appear under that field in the error style of `.specs/features/f2-conta-e-marca/captures/brand-error-desktop.png`, and for a password it SHALL replace the hint "Pelo menos 10 caracteres."; a success ("Marca salva.", "Senha alterada.") SHALL appear in a banner of the same shape above the form, in the theme's success colour; after a refusal, every field except the passwords and the file SHALL keep what she typed
53. WHEN any page of this feature (`/login`, `/signup`, `/reset-password`, `/dashboard/brand` in its three states, `/dashboard/password`) renders at 360 px THEN it SHALL have no horizontal scroll and show every label, field, message and action of its 1280 px capture; `/signup` and `/reset-password` SHALL follow the one-column arrangement of `.specs/features/f2-conta-e-marca/captures/login-mobile.png`, and the dashboard header SHALL keep "Marca", "Senha" and "Sair" reachable

## Out of scope

| Excluded | Why |
| --- | --- |
| Cores da marca por fotógrafo | decisão do dono: a galeria usa o tema padrão (PRD §5.1) |
| Cadastro aberto e planos | PRD §7 |
| Envio de e-mail, inclusive de recuperação de senha | F7 (Aviso por n8n) |
| Como a galeria aplica a marca, e "Acesso do cliente por código" | F5 (AD-034) |
| Marca d'água a partir do logo | F3 |
| Ligar o trabalho a `photographer.id` | F3, que herda a regra do door 2 |
| Remover o logo sem pôr outro | só substituir na v1 |
| Tela ou papel de administração | não existem; convites vivem em `INVITES` |
| Páginas de Privacidade e Termos de uso | fora da v1 (AD-034) |
| Backup do Postgres de produção | o desenho não pede; até o MVP o banco pode ser zerado (AD-033) |
| Tirar o reset da AD-033 do `pnpm db:migrate` | a feature que fecha o MVP |
| `GET /api/saude` consultar o banco, ou ser renomada | `Unchanged` do desenho; mexe no healthcheck dos dois ambientes |
| Mudar a home `/` para o tema do Stitch | a home segue como está (`e2e/home.spec.ts`) |
| Limite de tentativas compartilhado entre réplicas ou sobrevivendo ao sono | uma réplica só; o contador zera quando o app dorme (default do desenho) |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Corte da F2 em planos | um plano só, com photographer, Stitch, Account e Brand | user: "as telas do stitch já estão prontas, basta conectar ao mcp" - o motivo para separar (telas ainda por desenhar) não existe | y |
| Migração de dados existentes | até o MVP (v1) terminar, a pasta de migrações pode ser reescrita do zero (squash); quando o histórico gravado num banco não bate com a pasta, o pre-deploy zera aquele banco e aplica tudo de novo, nos dois ambientes (AD-033) | user: "não se preocupar com migration de dados enquanto nao concluirmos todo o mvp"; depois, "Pode reescrever as migrações" | y |
| Versão do Drizzle | `drizzle-orm` 0.45.4 e `drizzle-kit` 0.31.11 (estáveis) | user: "0.45.4 estável (Recommended)" | y |
| Regras que o banco impõe | UNIQUE em `photographer.email` e CHECK `email = lower(btrim(email))`; os limites de `business_name` e do logo ficam no app | user: "Só o e-mail (Recommended)" | y |
| Ambientes desta feature | Postgres e pre-deploy em `homologacao` e `producao` no build; a prova em `producao` espera o próximo PR `develop` → `master` | user: "Os dois ambientes agora (Recommended)" | y |
| Limite de tentativas em `/login`, `/signup` e `/reset-password` | em memória, por par IP e e-mail: na 6ª falha dentro de 15 min, a recusa com "Muitas tentativas. Tente de novo em 15 minutos."; um acerto zera a contagem | user: "5 falhas em 15 min (Recommended)"; a pergunta citava `429`, mas uma Server Action responde a página com a mensagem, então o status não é critério | y |
| Telas que faltavam no Stitch | desenhadas pelo dono no projeto "Leafen Photography Platform Design System" só a 1280 px: `Cadastro`, `Redefinir senha`, `Trocar senha`, `Marca`, `Marca (Com logo)` e `Marca (Erro)`; exportadas para `captures/` e vinculantes | user: "as demais telas foram criadas no stitch" | y |
| Telas da F2 a 360 px, sem captura mobile | o builder adapta seguindo `Login — Leafen (Mobile)`: uma coluna, sem a foto; nenhum scroll horizontal e todo rótulo, campo, mensagem e ação da captura de 1280 px visível (critério 53) | pergunta "Como ficam a 360 px?"; user: "Builder adapta (Recommended)" | y |
| Cabeçalho do painel | uma linha com o `business_name` e o logo quando existe; sem nome da pessoa e sem retrato (AD-038) | user: "Nome comercial + logo (Recommended)" | y |
| Retorno de "Salvar marca" e "Salvar nova senha" | fica na mesma tela e mostra uma faixa de sucesso no formato da faixa de erro do `Redefinir senha`: "Marca salva." e "Senha alterada." | nenhuma captura desenha o sucesso; user: "Mesma tela + faixa (Recommended)" | y |
| Mensagem da senha curta | o texto de ajuda "Pelo menos 10 caracteres." passa ao estilo de erro de `Marca (Erro)`, no lugar da ajuda | user: "Ajuda vira erro (Recommended)" | y |
| Nomes dos campos no HTML do Stitch | os `name` do HTML exportado (`studioName`, `inviteCode`) não são contrato; os campos enviados são os de `## Surface` (`businessName`, `code`) | o HTML do Stitch é desenho, e `business_name` é o termo do domínio | n |
| "Escolher arquivo" e "Trocar logo" | abrem o seletor de arquivos com `accept="image/png"`, como no HTML da captura; o arquivo só vai ao servidor em "Salvar marca"; antes de salvar, a área do logo mostra o nome do arquivo escolhido | a captura não desenha o estado entre escolher e salvar; a regra do PNG segue no servidor (critério 39) | n |
| Faixa de sucesso depois de recarregar | não é critério: o builder pode carregá-la pelo endereço ou por cookie | nada depende de ela sumir ao recarregar | n |
| Caixa "Manter sessão ativa" no Login | sai; toda sessão dura 30 dias (AD-034) | user: "Tirar a caixa (Recommended)" | y |
| Links do Login para páginas que não existem | saem "Acesso do cliente por código", "Privacidade" e "Termos de uso" (AD-034) | user: "Tirar os três até existirem (Recommended)" | y |
| Foto do Login e capturas no repositório | duas exceções `!` no `.gitignore` com a origem (AD-035) | user: "Duas exceções explícitas (Recommended)" | y |
| Um código de convite usado duas vezes | todo par consumido fica em `consumed_invite` e nunca volta a valer (AD-036) | user: "Guardar todos os consumidos (Recommended)" | y |
| Mensagem do nome comercial | "Informe o nome comercial, com até 80 caracteres.", sob o campo | o desenho diz "a mensagem no campo" sem o texto, e nenhuma captura desenha o erro do nome | n |
| Tamanho máximo da senha | 128 caracteres, com "Use no máximo 128 caracteres." sob o campo | sem limite, um corpo enorme custa um `argon2` caro; 128 cabe qualquer gerenciador de senhas; "Pelo menos 10 caracteres." seria falso para uma senha longa | n |
| 2 MB do logo | 2097152 bytes (2 MiB) | o desenho diz "2 MB" sem a base | n |
| Upload do logo com erro e nome válido no mesmo envio | nada do formulário é gravado | um envio é uma mudança só; o desenho diz "o logo anterior fica" sem falar do nome | n |
| Hash do convite consumido | sha256 hex de `<email normalizado>:<code>` | o código tem 12 caracteres ou mais e é de uso único; `argon2` aqui só atrasaria a conferência | n |
| Versão do Postgres | a do template do Railway; as migrações usam só o que o Postgres 17 do PGlite também tem | os gates rodam no PGlite | n |
| Prazo do pre-deploy | 300 s, o mesmo do healthcheck (AD-023) | sem prazo, uma migração presa segura o deploy para sempre | n |
| Marca "Leafen" nas telas | o texto das capturas ("Leafen", "Gestão e entrega de galerias fotográficas") vale nas telas da F2; a home segue com "leafen" | as capturas vinculam as telas; a home tem o próprio teste | n |
| Postgres dormindo sem tráfego | não: o Postgres fica ligado nos dois ambientes; só o `leafen` dorme (AD-037) | user: "postgres dormindo: não considere isso, antes do lançamento oficial haverá um rehost" | y |
| Status de `/dashboard` → `/dashboard/brand` | `303` do `proxy.ts`, como em `## Surface` (no build: o redirect de uma página não move quem está sem JavaScript) | o desenho não dá o status; nada consome esse redirect | n |

**Open questions:**

- `blocks go-live` - os critérios 1 e 2 em `producao` só se provam quando o dono mergear o PR `develop` → `master` depois do merge desta feature

## Differences from the source

| Source shows | Product shows | Confirmed |
| --- | --- | --- |
| Login: caixa "Manter sessão ativa neste computador" (desktop) e "Manter sessão ativa" (mobile) | nada; toda sessão dura 30 dias | y - AD-034 |
| Login: link "Acesso do cliente por código" | nada até a F5 | y - AD-034 |
| Login: "Privacidade · Termos de uso" (desktop) e "Privacidade · Termos" (mobile) | nada | y - AD-034 |
| Painel (`Marca`, `Marca (Com logo)`, `Marca (Erro)`, `Trocar senha`): no cabeçalho, "Helena Viana" (nome da pessoa), "Estúdio Viana" (nome comercial) e um retrato | uma linha com o `business_name` e o logo quando existe; sem nome da pessoa e sem retrato | y - AD-038 |
| Desenho F2, Key decision 3: `photographer.invite_code_hash` com o último código consumido | tabela `consumed_invite` com todos os pares consumidos | y - AD-036 |
| Desenho F2, Unchanged: o `.gitignore` segue como está | duas exceções `!`: a foto do Login e `captures/*.png` | y - AD-035 |
| Desenho F2, Key decision 6: o Postgres de cada ambiente também dorme | o Postgres fica ligado; só o `leafen` dorme | y - AD-037 |
| Desenho F2, Key decision 7: o schema só muda por migração, acrescentada | até o MVP, as migrações podem ser reescritas e o pre-deploy zera o banco que não bate | y - AD-033 |

## Sources

- `.design/f2-conta-e-marca.md` (confirmado por cdpfernando em 07/12/2026) - binding - problema, limites, Key decisions 1 a 8, estados e rotas de Account e Brand, colunas das tabelas
- `docs/PRD.md` §3, §4, §5.1, §7, §9 - binding - glossário, conta e marca, fora de escopo, `argon2` + `iron-session`, Postgres + Drizzle
- `AGENTS.md` - domínio em inglês, texto de tela em pt-BR, repositório público, exceção `!caminho` com origem
- `.specs/STATE.md` - AD-009, AD-021, AD-023, AD-024, AD-026, AD-029, AD-030, AD-033 a AD-036
- Stitch, projeto "Leafen Photography Platform Design System" (`projects/8208920246193305202`), lido pelo MCP em 07/12/2026; o Stitch não devolveu screenshot, então as imagens abaixo são o HTML exportado renderizado pelo Playwright (Chromium) no mesmo dia
- ![Login - Leafen](captures/login-desktop.png) - binding - `Login — Leafen` (`node_11899988539410057694`), 1280 px, HTML em `captures/login-desktop.html`
- ![Login - Leafen (Mobile)](captures/login-mobile.png) - binding - `Login — Leafen (Mobile)` (`node_14745024785865751156`), 390 px, HTML em `captures/login-mobile.html`
- Stitch, mesmo projeto, relido pelo MCP em 07/12/2026 depois de o dono desenhar as telas que faltavam (user: "as demais telas foram criadas no stitch"); de novo sem screenshot, então cada imagem é o HTML exportado renderizado pelo Playwright (Chromium) a 1280 px no mesmo dia; só versões desktop
- ![Cadastro - Leafen](captures/signup-desktop.png) - binding - `Cadastro — Leafen` (`node_506375054577980394`), 1280 px, HTML em `captures/signup-desktop.html`
- ![Redefinir senha - Leafen](captures/reset-password-desktop.png) - binding - `Redefinir senha — Leafen` (`node_11030616075813548561`), 1280 px, com a faixa de erro, HTML em `captures/reset-password-desktop.html`
- ![Trocar senha - Leafen](captures/change-password-desktop.png) - binding - `Trocar senha — Leafen` (`node_13565231659819031648`), 1280 px, HTML em `captures/change-password-desktop.html`
- ![Marca - Leafen](captures/brand-empty-desktop.png) - binding - `Marca — Leafen` (`node_8252576075693220791`), 1280 px, sem logo, HTML em `captures/brand-empty-desktop.html`
- ![Marca (Com logo) - Leafen](captures/brand-logo-desktop.png) - binding - `Marca (Com logo) — Leafen` (`node_2702803483388989209`), 1280 px, HTML em `captures/brand-logo-desktop.html`
- ![Marca (Erro) - Leafen](captures/brand-error-desktop.png) - binding - `Marca (Erro) — Leafen` (`node_13985326008589201450`), 1280 px, HTML em `captures/brand-error-desktop.html`
- Railway Docs via Context7 (`/railwayapp/docs`) em 07/12/2026 - pre-deploy roda na rede privada com as variáveis do serviço, falha não repete e o deploy não segue, timeout de 1 a 3600 s (padrão sem limite); conexão de banco aberta impede o sono; exemplo do `pg` com `idleTimeoutMillis: 10_000` e `allowExitOnIdle`
- docs.railway.com/deployments/serverless, lido em 07/12/2026 - um serviço dormindo acorda com tráfego da internet ou da rede privada; a primeira requisição pode responder `502`; nada sobre banco de dados
- Drizzle ORM via Context7 (`/drizzle-team/drizzle-orm-docs`) em 07/12/2026 - migrator de `node-postgres`, driver `pglite`, histórico em `drizzle.__drizzle_migrations`
- PGlite via Context7 (`/electric-sql/pglite`) em 07/12/2026 - `pglite-server` (`@electric-sql/pglite-socket`) com `--run` e `--include-database-url`, `--max-connections` (padrão 1)
- npm em 07/12/2026 - `drizzle-orm` latest 0.45.4, rc 1.0.0-rc.6; `drizzle-kit` latest 0.31.11; `@electric-sql/pglite` 0.6.2; `@electric-sql/pglite-socket` 0.3.2; `pg` 8.23.1
