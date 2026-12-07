# F2 Conta e marca

> Plan from this document. Each slice below carries its own shape - copy it, do not re-derive it.
> Status: confirmed by cdpfernando (dono do projeto), 2026-12-07, nesta sessão de descoberta; a feature foi comprometida no `docs/ROADMAP.md`

## Situation

- Project: em construção ativa. A F0 foi entregue, e o app é um Next.js vazio, sem banco e sem armazenamento. Hoje é 07/12, dia 5 da janela, e o roadmap previa a F2 para o dia 3.
- Decision: comprometida por cdpfernando no `docs/ROADMAP.md` e no PRD §5.1/§9 (e-mail e senha com `argon2` + `iron-session`, Postgres + Drizzle).
- In flight: nada; a F1 (spike) não começou, e os PRs abertos são as provas da F0. Daqui se copiam a configuração dos serviços pela API do Railway (AD-026) e o `pnpm gates` como único comando de qualidade (AD-009).
- At stake: caro. A tabela `photographer` é a raiz de tudo o que a F3, a F5 e a F6 vão gravar, e esta é a primeira vez que o app abre uma conexão permanente, contra a AD-024.

## Problem

O PRD promete uma galeria com a marca de cada fotógrafo, e o modelo de dados aceita vários fotógrafos desde o início (§3). Sem a F2, nada da v1 tem dono: a F3 (Trabalho e upload) não tem a quem ligar um trabalho nem um logo de onde gerar a marca d'água, e a F5 (Galeria do cliente) não tem marca para mostrar ao cliente. Escrever a F3 antes significaria simular um fotógrafo e reescrever a posse de cada registro depois. Não há número a medir: nada foi lançado.

## Success

- Worked if: até 09/12, a primeira fotógrafa tem conta em produção, criada pelo próprio convite, com nome comercial e logo, e o plano da F3 liga o trabalho a `photographer.id` e lê o logo sem nada simulado.
- Going wrong: no fim de 08/12 as telas ainda não existem no Stitch, e todo o resto da F2 espera por elas; ou o serviço `leafen` de homologação para de dormir depois que o banco entra (aparece no Railway como sempre `ACTIVE`).
- Review: início do plano da F3 - cdpfernando.

## Boundary

In: o banco Postgres nos dois ambientes, a conta do fotógrafo (cadastro por convite, entrar, sair, trocar e redefinir a senha), a marca (nome comercial e logo), o MCP do Stitch com o tema padrão e as telas desta feature.

Out: cores da marca - por decisão do dono, a galeria usa o tema padrão do Stitch, como diz o PRD §5.1. Cadastro aberto e planos - PRD §7. Envio de e-mail, inclusive de recuperação de senha - F7 (Aviso por n8n). Como a galeria aplica a marca - F5. Marca d'água a partir do logo - F3. Remover o logo sem trocar por outro - só substituir na v1. Tela de administração e papel de admin - não existem.

Language: todo o domínio da aplicação é em inglês, ou seja, tabelas, colunas, rotas, variáveis de ambiente, campos e classes; o texto de tela segue em pt-BR. Os termos do glossário do PRD §4 viram: Fotógrafo → `photographer`, nome comercial → `business_name`, Marca → `brand`, Convite → `invite`, Sessão → `session`.

Unchanged: o `.gitignore` e o bloqueio de escrita da AD-029 seguem como estão. O `GET /api/saude` (AD-023) fica com o nome que tem e não passa a consultar o banco; renomeá-lo mexe no healthcheck dos dois ambientes e fica fora desta feature.

## Shape

O fotógrafo é uma linha de `photographer` no Postgres, com o logo numa tabela ao lado. Uma conta só nasce, ou recupera a senha, quando a pessoa apresenta um e-mail e um código que o dono pôs na variável `INVITES` do ambiente. A partir daí ela entra com e-mail e senha e recebe um cookie selado que vale 30 dias. A porta cara é `photographer.id` como dono de todo registro futuro, mais o logo guardado no banco, uma divergência do "armazenamento" do PRD §5.1.

Guardar o logo no R2 já agora só compensaria se ele precisasse sair por CDN ou em vários tamanhos; nenhum dos dois é verdade na v1, e com o logo no banco nada da F3 é escrito duas vezes.

## Key decisions

1. **Todo registro de um fotógrafo referencia `photographer.id` (uuid), e toda leitura feita numa sessão filtra pelo fotógrafo dela.** A F3 em diante herda essa regra; o e-mail é único, guardado em minúsculas e sem espaços nas pontas.
2. **Só a variável `INVITES` do ambiente cria uma conta ou redefine uma senha.** O formato é `email:code` separado por vírgula, por exemplo `ana@example.com:K7P2QX9MWT4R`, e uma entrada com código de menos de 12 caracteres é ignorada. Com a variável vazia ou ausente, `/signup` e `/reset-password` respondem 404. A lista nunca aparece numa resposta, e e-mail fora dela e código errado recebem a mesma recusa.
3. **Um código funciona uma vez.** A conta guarda o hash do último código que consumiu; um cadastro para um e-mail que já tem conta é recusado, e uma redefinição com o código já consumido também. Dois cadastros simultâneos do mesmo e-mail deixam uma conta só e nenhuma linha órfã.
4. **A sessão é um cookie selado com o `photographer.id` e a `session_version`, válido por 30 dias e renovado a cada uso. Toda requisição logada confere a versão no banco.** Trocar ou redefinir a senha incrementa a versão: as outras sessões caem na próxima requisição e a atual é reemitida. Um cookie selado sozinho não pode ser revogado, por isso a conferência no banco não é opcional.
5. **O logo é um PNG de até 2 MB, conferido pelo conteúdo e não pela extensão, guardado em `photographer_logo` e servido sem login em `GET /api/photographers/<id>/logo`.** O acesso é público porque a galeria do cliente (F5) mostra o logo sem conta. A tabela fica separada para que conferir a sessão nunca carregue a imagem.
6. **O app não mantém conexão ociosa com o banco: uma conexão parada fecha bem antes da janela de sono do Railway.** Segundo a documentação do Railway, uma conexão de banco aberta mantém o serviço acordado, e a AD-024 manda os dois ambientes dormirem. O Postgres de cada ambiente também dorme e acorda na primeira conexão.
7. **O schema só muda por migração versionada do Drizzle, aplicada no deploy antes de o tráfego trocar (o pre-deploy do serviço, gravado pela API como na AD-026).** Nunca por `push`, nem à mão. A mesma migração monta o banco dos gates.
8. **Os gates usam PGlite (Postgres em processo) com as mesmas migrações; produção e homologação usam o driver de Postgres em rede.** Assim o `pnpm gates` segue sem Docker no hook de fim de turno (AD-030), no CI e no agente da nuvem. Testes que dependam do comportamento de rede do driver ficam fora dos gates.

## Work

| Slice | Delivers | Status |
|---|---|---|
| [photographer](#photographer) | Postgres nos dois ambientes, migração no deploy, tabelas `photographer` e `photographer_logo`, gates com PGlite | clear |
| [Stitch](#stitch) | MCP do Stitch configurado, tema padrão no app, telas de cadastro, entrar, redefinir senha, trocar senha e marca desenhadas | design |
| [Account](#account) | Cadastro por convite, entrar, sair, trocar e redefinir senha, sessão de 30 dias | design |
| [Brand](#brand) | Nome comercial e logo editáveis no painel; logo público por fotógrafo | design |

Order: photographer → Stitch → Account → Brand. O plano de photographer começa já. Os de Account e Brand podem começar pelo servidor, porque contratos e estados abaixo são finais, e linkam as telas quando o Stitch as entregar.

Derivable from the repository, left to the plan: textos em pt-BR, os testes ao lado do código como em `tests/` e `e2e/`, Playwright a 360 px como em `e2e/home.spec.ts`.

### photographer

**Delivers** o banco de cada ambiente e o registro do fotógrafo. **Status: clear.** É a porta: Key decisions 1, 6, 7 e 8.

| State | What should happen |
|---|---|
| Deploy com migração nova | A migração roda antes de o tráfego trocar; se falha, o deploy falha e o anterior segue no ar (como a AD-023) |
| Gates em clone sem Postgres | Rodam com PGlite e as mesmas migrações; nenhum serviço externo é exigido |
| App sem tráfego por 10 min | O app e o Postgres dormem; a primeira requisição acorda os dois |

Table `photographer`; table `photographer_logo`; no existing table changes.

| Column | Type | Null | References | Note |
|---|---|---|---|---|
| `id` | uuid | no | | chave; gerada pelo banco |
| `email` | text | no | | único; minúsculas, sem espaços nas pontas |
| `password_hash` | text | no | | argon2id |
| `business_name` | text | no | | 1 a 80 caracteres |
| `session_version` | integer | no | | começa em 1; Key decision 4 |
| `invite_code_hash` | text | no | | hash do último código consumido; Key decision 3 |
| `created_at` | timestamptz | no | | |

| Column | Type | Null | References | Note |
|---|---|---|---|---|
| `photographer_id` | uuid | no | `photographer.id` | chave; apagado junto com o fotógrafo |
| `content` | bytea | no | | PNG, até 2 MB |
| `updated_at` | timestamptz | no | | muda a cada troca de logo |

```mermaid
erDiagram
  photographer ||--o| photographer_logo : "tem no máximo um"
```

Alternatives considered: Postgres num contêiner de serviço no CI e Docker local - ganha se um teste precisar do comportamento de rede do driver (pool, queda de conexão).

### Stitch

**Delivers** o MCP do Stitch configurado no repositório, o tema padrão do app (cores e tipografia) tirado do Stitch e as telas desta feature. **Status: design.**

- Design: cadastro, entrar, redefinir senha, trocar senha e marca, a 360 px e no computador. Precisam responder aos estados das tabelas de [Account](#account) e [Brand](#brand), inclusive as recusas e a marca sem logo. As telas entram em Sources deste documento quando existirem.

### Account

**Delivers** a conta do fotógrafo, do convite à sessão. **Status: design**, só pelas telas. Key decisions 2, 3 e 4.

| State | What should happen | Caller sees |
|---|---|---|
| `INVITES` vazia ou ausente | Nada é lido | 404 em `/signup` e `/reset-password` |
| Cadastro com e-mail fora da lista ou código errado | Nada é gravado | "E-mail ou código de convite inválido." |
| Cadastro com convite válido e e-mail sem conta | Conta criada, código consumido, sessão aberta | 303 para `/dashboard` |
| Cadastro com convite válido e e-mail que já tem conta | Nada é gravado | "Este e-mail já tem conta. Entre ou redefina a senha." |
| Dois cadastros simultâneos do mesmo e-mail | Um cria a conta; o outro recebe a recusa acima | |
| Senha com menos de 10 caracteres, ou nome comercial vazio | Nada é gravado | A mensagem no campo |
| Entrar com e-mail ou senha errados | Nada muda | "E-mail ou senha incorretos.", igual nos dois casos |
| Entrar certo | Sessão de 30 dias | 303 para `/dashboard` |
| Já logada abre `/login` ou `/signup` | | 303 para `/dashboard` |
| Sem sessão, ou sessão vencida, abre `/dashboard/*` | | 303 para `/login` |
| Redefinir com convite válido, ainda não consumido, para e-mail com conta | Senha nova, código consumido, `session_version` + 1, sessão aberta | 303 para `/dashboard` |
| Redefinir com código já consumido | Nada muda | "E-mail ou código de convite inválido." |
| Redefinir com convite válido para e-mail sem conta | Nada é gravado | "Este e-mail ainda não tem conta. Faça o cadastro." |
| Trocar a senha logada com a senha atual errada | Nada muda | "Senha atual incorreta." |
| Trocar a senha logada | Senha nova, `session_version` + 1, sessão atual reemitida | As outras sessões vão para `/login` na próxima requisição |
| Sair | O cookie é apagado | 303 para `/login` |

`POST /signup` `{businessName, email, code, password}` → `303` `/dashboard`
`POST /login` `{email, password}` → `303` `/dashboard`
`POST /reset-password` `{email, code, password}` → `303` `/dashboard`
`POST /dashboard/password` `{currentPassword, newPassword}` → `303` `/dashboard`
`POST /logout` → `303` `/login`

`/dashboard` leva para `/dashboard/brand` até a F3 lhe dar a lista de trabalhos.

```mermaid
sequenceDiagram
  participant C as Navegador
  participant S as Signup
  participant E as INVITES
  participant DB as Postgres
  C->>S: POST /signup
  alt INVITES vazia
    S-->>C: 404, nada lido
  end
  S->>E: o par e-mail e código existe?
  alt não existe
    S-->>C: convite inválido, nada lido do banco
  end
  S->>DB: BEGIN · insere photographer com invite_code_hash
  alt outro cadastro do mesmo e-mail chegou antes
    DB-->>S: e-mail já existe
    S->>DB: ROLLBACK, nenhuma linha fica
    S-->>C: este e-mail já tem conta
  else
    S->>DB: COMMIT
    S-->>C: 303 /dashboard com o cookie de sessão
  end
```

Open, default taken:
1. Limite de tentativas em `/login`, `/signup` e `/reset-password` - por IP e e-mail, em memória (uma réplica só; o contador zera quando o app dorme).
2. Segredo do cookie - variável `SESSION_SECRET` por ambiente, com pelo menos 32 caracteres; o app não sobe sem ela.

- Design: as telas de cadastro, entrar, redefinir senha e trocar senha - ver [Stitch](#stitch).

### Brand

**Delivers** nome comercial e logo editáveis no painel e o logo de cada fotógrafo num endereço público. **Status: design**, só pela tela. Key decision 5.

| State | What should happen | Caller sees |
|---|---|---|
| Primeira vez, sem logo | | Nome comercial e um espaço vazio para o logo |
| Sobe um PNG de até 2 MB | Substitui o logo anterior, `updated_at` muda | O logo novo na página |
| Sobe um arquivo que não é PNG, ou passa de 2 MB | O logo anterior fica | "Envie um PNG de até 2 MB." |
| Muda o nome comercial para 1 a 80 caracteres | Gravado | O nome novo |
| Nome comercial vazio ou com mais de 80 | Nada muda | A mensagem no campo |
| `GET` do logo de um fotógrafo sem logo, ou de um id inexistente | | 404 |
| `GET` do logo depois de uma troca | O logo novo, nunca o antigo em cache | 200 `image/png` |

`GET /dashboard/brand` → `200` a página de marca
`POST /dashboard/brand` `{businessName, logo?}` multipart → `303` `/dashboard/brand`
`GET /api/photographers/<id>/logo` → `200` `image/png`

Nenhum diretório de código se chama `marca`: o `.gitignore` ignora `marca/`, e a AD-029 bloqueia a escrita do Claude Code em todo caminho com um diretório `marca`. Na tela, a página se chama "Marca". Os PNGs dos testes são gerados no próprio teste, nunca versionados (`AGENTS.md`).

- Design: a página de marca com e sem logo e com o erro de upload - ver [Stitch](#stitch).

Alternatives considered: logo no R2 - ganha se o logo precisar sair por CDN ou em vários tamanhos.

## Sources

- `docs/ROADMAP.md` - a F2 no dia 3, entre a F0 e a F3.
- `docs/PRD.md` §3, §4, §5.1, §7 e §9 - usuários, glossário, conta e marca, fora de escopo, arquitetura comprometida.
- `.design/f0-fundacao.md` - o Postgres deixado para a F2, e o MCP do Stitch para a primeira feature com tela desenhada.
- `.specs/STATE.md` - AD-009, AD-023, AD-024, AD-026, AD-029 e AD-030.
- Railway, Serverless (docs.railway.com/deployments/serverless, consultado em 07/12/2026) - uma conexão de banco aberta mantém o serviço acordado, e o banco dorme e acorda na próxima conexão.
- Drizzle ORM, drivers PGlite e migrator (Context7 `/drizzle-team/drizzle-orm-docs`, consultado em 07/12/2026) - o mesmo schema e as mesmas migrações rodam no PGlite em processo.
