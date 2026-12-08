# F3 Trabalho e upload

> Plan from this document. Each slice below carries its own shape - copy it, do not re-derive it.
> Status: confirmed by cdpfernando (dono do projeto), 2026-12-07, nesta sessão de descoberta; a feature foi comprometida no `docs/ROADMAP.md` e no PRD §5.2

## Situation

- Project: em construção ativa. A F0 e a F2 estão em `develop`. Hoje é 07/12, o dia 5 da janela, e o roadmap previa a F3 para os dias 4 e 5.
- Decision: comprometida por cdpfernando no `docs/ROADMAP.md` e no PRD §5.2/§9: upload direto do navegador ao Cloudflare R2 por URL pré-assinada e prévias com `sharp`.
- In flight: daqui se copiam a posse por `photographer.id` com a sessão conferida no banco, a validação por conteúdo do logo e os gates sem serviço externo, tudo da F2 (`.design/f2-conta-e-marca.md`). A DT-001 segue aberta, porque o Railway ainda não tem banco nem variáveis, e a F3 depende dela para chegar a `homologacao`.
- At stake: caro. `job`, `photo` e o lugar de cada arquivo no R2 são o que a F4 (pré-triagem), a F5 (galeria), a F6 (entrega) e a F8 (retenção) leem e apagam, e um arquivo de cliente esquecido no armazenamento é um problema de LGPD.

## Problem

O PRD promete que a fotógrafa sobe um trabalho e o cliente escolhe entre prévias com a marca dela (§2, §10 item 1). Sem a F3 não existe trabalho nem foto: a F4 não tem prévia para triar, a F5 não tem galeria para mostrar e a F6 não tem original para entregar. Escrever qualquer uma delas antes significaria simular fotos e reescrever o caminho de cada arquivo depois. O volume vem do dono: um trabalho real tem até 300 fotos de cerca de 15 MB, uns 4,5 GB, e o critério de aceite pede 50. Nada foi lançado, então não há número medido.

## Success

- Worked if: até 09/12, em `homologacao`, 50 JPEGs livres sobem pelo celular a 360 px e pelo computador, cada um com prévia de orientação certa e marca d'água, e os planos da F4 e da F5 leem `photo` e as prévias sem nada simulado.
- Going wrong: em `homologacao`, a prévia de uma foto de 15 MB leva mais de 5 s, ou um lote de 50 fotos pelo celular termina com fotos presas em `uploading`.
- Review: início do plano da F4 - cdpfernando.

## Boundary

In: o R2 nos dois ambientes (conta, buckets, chaves, CORS), o trabalho em `draft` (criar, listar, editar, apagar), o upload das fotos, a prévia com orientação corrigida e marca d'água, a grade da fotógrafa com o estado de cada foto, apagar uma foto, o original guardado em resolução cheia e privado, e as telas no Stitch.

Out: publicar, ou seja, passar a `in_selection` - F5, junto com o link e o PIN. Pré-triagem - F4. Finais e zip - F6; o original guardado aqui é o candidato a final. Expiração e a varredura de objetos órfãos - F8. HEIC, RAW e outros formatos - PRD §5.2. Reordenar fotos à mão e regenerar prévias quando a marca muda - fora da v1, por decisão do dono.

Language: Trabalho → `job`, Foto → `photo`, Prévia → `preview`, Pacote (N) → `package_size`, e os estados do PRD §4 viram `draft` → `in_selection` → `selection_done` → `delivered` → `expired`. Na tela, "Trabalho", "Prévia" e "Rascunho".

Unchanged: `photographer`, `photographer_logo` e `GET /api/photographers/<id>/logo` ficam como estão. A prévia lê o logo, não o altera. O `GET /api/saude` não passa a consultar o R2.

## Shape

Um trabalho é uma linha de `job` da fotógrafa, e cada foto é uma linha de `photo` com dois objetos no R2. O original vai do navegador direto ao bucket por uma URL pré-assinada; a prévia é gerada pelo app com `sharp` na requisição que o navegador faz logo depois do envio. O app não tem fila nem processo em segundo plano: uma foto só conta como enviada quando a prévia ficou pronta ou falhou, com a página aberta. A porta cara é a chave de cada objeto no bucket privado, porque a F5, a F6 e a F8 leem e apagam por ela.

Um processamento assíncrono (evento do R2 para uma fila e um worker) só compensa se a fotógrafa precisasse fechar a página antes de as prévias ficarem prontas, ou com trabalhos de milhares de fotos. O dono decidiu que a página fica aberta e que um trabalho tem até 300.

## Key decisions

1. **Todo `job` referencia `photographer.id` e toda `photo` referencia `job.id`. Um trabalho ou uma foto de outra fotógrafa responde igual a um inexistente.** Segue a Key decision 1 da F2. `job.status` guarda os estados em inglês desta lista, e a F3 só cria `draft`. Tudo o que a F3 permite (editar, subir, apagar) vale só em `draft`.
2. **Um bucket R2 privado por ambiente, e cada objeto tem a chave `photographers/<photographer_id>/jobs/<job_id>/photos/<photo_id>/original` ou `.../preview.jpg`.** A chave é feita só de ids, nunca do nome do arquivo nem do cliente, porque chaves aparecem em URLs e logs. Tudo de um trabalho fica sob o prefixo dele, e apagar o trabalho, ou expirá-lo na F8, é apagar esse prefixo.
3. **O bucket nunca é público: toda leitura e toda escrita passam por uma URL pré-assinada que o app emite depois de conferir que a sessão é dona do trabalho.** A URL de envio vale 1 h, para uma chave e um tipo de conteúdo. A de leitura da prévia vale 1 h. O original não ganha URL de leitura na F3. O CORS do bucket aceita só as origens do app no ambiente dele. A F5 herda a regra: o cliente recebe URLs de leitura depois do PIN.
4. **Uma foto só fica `ready` depois que o servidor leu o original no R2 e confirmou que é JPEG ou PNG pelo conteúdo e que tem até 50 MB.** A conferência no navegador é cortesia, porque a URL pré-assinada não impede o envio de outro arquivo. O que o servidor não consegue transformar em prévia vira `failed`, nunca some.
5. **A prévia tem até 1600 px no lado maior, orientação aplicada nos pixels, nenhum metadado (sem GPS) e a marca d'água da fotógrafa no momento em que nasce: o logo, ou o `business_name` em texto quando não há logo.** Trocar o logo ou o nome depois não refaz prévias existentes (decisão do dono). O original fica como chegou, com o EXIF, porque é o candidato a final do cliente.
6. **O nome do arquivo é único dentro do trabalho e é a chave de retomada.** Reenviar um nome que já está `ready` ou `failed` pula o arquivo. Reenviar um nome preso em `uploading` reaproveita a mesma `photo` com uma URL nova. Assim, selecionar de novo a pasta inteira retoma um lote interrompido sem nada guardado no navegador.
7. **Apagar uma foto ou um trabalho apaga os objetos no R2 antes das linhas. Se o R2 falha, nenhuma linha some e a fotógrafa vê o erro para tentar de novo.** Uma linha apagada com o arquivo do cliente ainda no bucket é o órfão que ninguém mais encontra. Não copiar o `saveBrand` da F2, que grava tudo numa transação de banco: aqui uma das metades fica fora do banco.
8. **Os gates rodam sem serviço externo: o armazenamento fica atrás de uma fronteira única, com o R2 nos ambientes e um substituto em processo nos gates que aceita o envio do navegador por URL.** É o mesmo princípio da Key decision 8 da F2 (PGlite). O R2 de verdade (assinatura e CORS) é provado em `homologacao`, como os checks de ambiente da F2.

## Work

| Slice | Delivers | Status |
|---|---|---|
| [R2](#r2) | Conta, um bucket privado por ambiente, chaves, CORS, variáveis no Railway e o substituto dos gates | open — 2 defaults taken |
| [job](#job) | Tabela `job`, a lista em `/dashboard`, criar, editar e apagar um trabalho em `draft` | clear |
| [photo](#photo) | Tabela `photo`, o envio pelo navegador com retomada, recusas e progresso, apagar uma foto | clear |
| [preview](#preview) | A prévia com orientação e marca d'água, `ready` ou `failed`, e a grade com URLs de leitura | open — 1 default taken |
| [Stitch](#stitch) | As telas de lista, criar e editar, e da página do trabalho, capturadas a 1280 px | open — 3 defaults taken |

Order: R2 → job → photo → preview. As telas já existem (ver [Stitch](#stitch)), e cada plano liga os estados da sua fatia às capturas.

Already handled by existing code: sem sessão ou com sessão vencida em `/dashboard/*` → o `proxy.ts` da F2 manda para `/login`; o logo da marca d'água → `photographer_logo` da F2.

Derivable from the repository, left to the plan: textos em pt-BR e mensagens no campo, como a F2 faz; formulários com 303 depois do envio, como `/dashboard/brand`; validação de e-mail como no cadastro da F2; testes em `tests/` e `e2e/` com imagens geradas no próprio teste, nunca versionadas (`AGENTS.md`); Playwright a 360 px.

### R2

**Delivers** o armazenamento das fotos nos dois ambientes e nos gates. **Status: open.** É a base da Key decision 2, 3 e 8.

| State | What should happen |
|---|---|
| Deploy sem as variáveis do R2 | O app não sobe, como acontece sem `SESSION_SECRET`; pela AD-023, o deploy anterior segue no ar |
| Envio de uma origem fora do CORS do bucket | O R2 recusa e nada é gravado |
| Gates num clone sem credenciais | Rodam com o substituto em processo; nenhuma conta Cloudflare é exigida |

Variáveis por ambiente: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`. A chave de API de cada ambiente só alcança o bucket dele. Criar a conta, os buckets `leafen-homologacao` e `leafen-producao`, as chaves e o CORS é passo do dono e fecha junto com a DT-001.

Open, default taken:
1. O substituto dos gates: um servidor compatível com S3 em processo, se algum aceitar PUT por URL pré-assinada. Se nenhum aceitar, um armazenamento em disco atrás da mesma fronteira, que emite URLs para uma rota do próprio app ligada só nos gates. O plano decide lendo a documentação do candidato.
2. Um objeto enviado depois que a foto ou o trabalho foi apagado (uma URL ainda válida usada por outra aba) fica órfão no bucket. O default é aceitar isso na F3 e deixar a varredura de prefixos sem linha para a F8.

### job

**Delivers** o trabalho da fotógrafa em `draft`. **Status: clear.** Key decision 1 e 7. Telas: `jobs-desktop`, `jobs-empty-desktop`, `job-new-desktop`, `job-new-error-desktop`, `job-edit-desktop` e a caixa de apagar trabalho de `job-confirm-desktop`.

| State | What should happen | Caller sees |
|---|---|---|
| Nenhum trabalho ainda | | `/dashboard` com a lista vazia e "Criar trabalho" |
| Cria com nome do cliente de 1 a 80 caracteres, e-mail válido e N inteiro de 1 a 1000 | `job` em `draft` | 303 para `/dashboard/jobs/<id>` |
| Algum campo fora disso | Nada é gravado | A mensagem no campo |
| Lista com trabalhos | | Nome do cliente, N, quantas fotos e a data, os mais recentes primeiro |
| Edita os campos em `draft` | Gravado, com as mesmas regras de criar | 303 para `/dashboard/jobs/<id>` |
| Apaga um trabalho em `draft`, com ou sem fotos, depois de confirmar | Objetos do prefixo apagados, depois as linhas (Key decision 7) | 303 para `/dashboard` |
| Apagar quando o R2 falha | Nada some | "Não foi possível apagar agora. Tente de novo." |
| Abre, edita ou apaga um trabalho de outra fotógrafa, ou um id inexistente | Nada muda | 404 |

`GET /dashboard` → `200` a lista (deixa de levar a `/dashboard/brand`)
`GET /dashboard/jobs/new` → `200` o formulário
`POST /dashboard/jobs/new` `{clientName, clientEmail, packageSize}` → `303` `/dashboard/jobs/<id>`
`GET /dashboard/jobs/<id>` → `200` a página do trabalho com a grade
`POST /dashboard/jobs/<id>/edit` `{clientName, clientEmail, packageSize}` → `303` `/dashboard/jobs/<id>`
`POST /dashboard/jobs/<id>/delete` → `303` `/dashboard`

Table `job`; no existing table changes.

| Column | Type | Null | References | Note |
|---|---|---|---|---|
| `id` | uuid | no | | chave; gerada pelo banco |
| `photographer_id` | uuid | no | `photographer.id` | índice; sem cascata: apagar uma fotógrafa exige limpar o R2 antes (Key decision 7) |
| `client_name` | text | no | | 1 a 80 caracteres, sem espaços nas pontas |
| `client_email` | text | no | | minúsculas, sem espaços nas pontas |
| `package_size` | integer | no | | 1 a 1000 |
| `status` | text | no | | `draft`, `in_selection`, `selection_done`, `delivered`, `expired`; começa em `draft` |
| `created_at` | timestamptz | no | | ordena a lista |

```mermaid
erDiagram
  photographer ||--o{ job : "é dona de"
  job ||--o{ photo : "contém"
  photographer ||--o| photographer_logo : "tem no máximo um"
```

### photo

**Delivers** o envio das fotos do navegador ao R2, com retomada e recusas. **Status: clear.** Key decision 3, 4 e 6. Telas: `job-empty-desktop`, `job-uploading-desktop` e a caixa de apagar foto de `job-confirm-desktop`.

| State | What should happen | Caller sees |
|---|---|---|
| Seleciona arquivos que não são JPEG nem PNG pelo conteúdo, ou passam de 50 MB | Não são enviados; o resto do lote segue | No fim, a lista "Não enviados" com nome e motivo, por exemplo "IMG_0412.HEIC — Exporte em JPEG" |
| Seleciona arquivos válidos | Cada um ganha uma `photo` em `uploading` e vai direto ao R2 | O progresso, por exemplo "120 de 300", e "Mantenha esta página aberta" |
| Um arquivo chega ao R2 | O navegador pede a prévia (ver [preview](#preview)) | A foto conta no progresso quando fica `ready` ou `failed` |
| Reenvia a pasta depois de uma interrupção | Nomes `ready` ou `failed` são pulados; nomes em `uploading` são reenviados na mesma `photo` | Por exemplo, "120 já estavam no trabalho" |
| Abre o trabalho com fotos presas em `uploading` | Nada muda | Essas fotos aparecem como "Envio não terminou", com a dica de selecionar a pasta de novo e o botão "Apagar" |
| O envio de um arquivo falha na rede | A `photo` fica em `uploading` | O arquivo entra em "Não enviados" com o motivo "falha de rede" |
| Apaga uma foto em `draft` | Objetos apagados, depois a linha (Key decision 7) | 303 para `/dashboard/jobs/<id>` |
| Sobe, ou apaga, num trabalho fora de `draft` ou de outra fotógrafa | Nada é gravado | 404 |

`POST /dashboard/jobs/<id>/photos` `{fileName, byteSize, contentType}` → `201` `{photoId, uploadUrl}` | `200` `{skipped: true}`
`POST /dashboard/jobs/<id>/photos/<photoId>/delete` → `303` `/dashboard/jobs/<id>`

Table `photo`; no existing table changes.

| Column | Type | Null | References | Note |
|---|---|---|---|---|
| `id` | uuid | no | | chave; gerada pelo banco; vai na chave do objeto (Key decision 2) |
| `job_id` | uuid | no | `job.id` | apagada junto com o trabalho, depois do prefixo no R2 |
| `file_name` | text | no | | único por `job_id` (Key decision 6); a grade ordena por ele em ordem natural (IMG_2 antes de IMG_10) |
| `byte_size` | bigint | no | | o que o navegador declarou; o servidor confere o objeto (Key decision 4) |
| `status` | text | no | | `uploading`, `ready`, `failed` |
| `created_at` | timestamptz | no | | |

```mermaid
stateDiagram-v2
  [*] --> uploading: o navegador registra o arquivo
  uploading --> uploading: reenvio do mesmo nome
  uploading --> ready: o servidor gera a prévia
  uploading --> failed: o servidor não consegue gerar a prévia
  uploading --> [*]: apagar
  ready --> [*]: apagar
  failed --> [*]: apagar
```

Alternatives considered: pular pelo hash do conteúdo em vez do nome - ganha se duas fotos diferentes com o mesmo nome no mesmo trabalho deixarem de ser raras; custa ler 4,5 GB no navegador antes de enviar.

### preview

**Delivers** a prévia de cada foto e a grade que a mostra. **Status: open.** Key decision 4 e 5.

| State | What should happen | Caller sees |
|---|---|---|
| O navegador pede a prévia de uma foto em `uploading` cujo original chegou | O servidor lê o original, confere, gera a prévia com a marca atual, grava `preview.jpg` e marca `ready` | `{status: "ready", previewUrl}` |
| O original não é JPEG/PNG, passa de 50 MB ou está corrompido | `failed`; o original fica até a fotógrafa apagar | `{status: "failed"}` e, na grade, "Prévia falhou" com "Apagar" |
| O original ainda não está no R2 | Nada muda; a foto segue em `uploading` | 409 |
| A fotógrafa tem logo | Marca d'água do logo | |
| A fotógrafa não tem logo | Marca d'água do `business_name` em texto | |
| Troca o logo ou o nome depois | As prévias que já existem ficam como estão | |
| Pede de novo a prévia de uma foto já `ready` ou `failed` | Nada é refeito | O mesmo estado de antes |
| A grade abre | Uma URL de leitura de 1 h por prévia `ready` (Key decision 3) | As prévias em ordem natural do nome |
| A foto ou o trabalho foi apagado, ou é de outra fotógrafa | Nada é gerado | 404 |

`POST /dashboard/jobs/<id>/photos/<photoId>/preview` → `200` `{status: "ready", previewUrl}` | `200` `{status: "failed"}`

```mermaid
sequenceDiagram
  participant B as Navegador
  participant A as App
  participant DB as Postgres
  participant R as R2
  B->>A: POST /dashboard/jobs/<id>/photos
  A->>DB: o trabalho é da sessão e está em draft?
  alt não
    A-->>B: 404, nada gravado
  end
  A->>DB: nome já ready ou failed?
  alt sim
    A-->>B: skipped
  end
  A->>DB: photo em uploading (nova, ou a mesma do nome)
  A-->>B: URL de envio, 1 h
  B->>R: PUT original
  B->>A: POST .../photos/<photoId>/preview
  A->>R: lê o original
  alt não chegou
    A-->>B: 409, segue uploading
  end
  alt não é JPEG/PNG, passa de 50 MB ou não abre
    A->>DB: failed
    A-->>B: failed
  else
    A->>R: grava preview.jpg
    A->>DB: ready
    A-->>B: ready e URL de leitura
  end
```

Open, default taken:
1. O visual da marca d'água - centralizada, com cerca de 35% da largura da prévia e 40% de opacidade, tanto o logo quanto o nome em texto. Antes do merge, o dono aprova 3 prévias de exemplo geradas de fotos livres, com logo e sem logo.

### Stitch

**Delivers** as telas da F3, desenhadas pelo dono no projeto Stitch "Leafen Photography Platform Design System", com o tema e o cabeçalho da F2, mais o item "Trabalhos" no menu. **Status: open.** As capturas ficam em `.specs/features/f3-trabalho-e-upload/captures/` (o HTML exportado e o PNG renderizado no tamanho da tela). Elas vinculam o plano, como as da F2, e só existem a 1280 px.

| Tela no Stitch | Captura | Estados que desenha |
|---|---|---|
| Trabalhos | `jobs-desktop` | A lista, os mais recentes primeiro |
| Trabalhos (Vazio) | `jobs-empty-desktop` | Nenhum trabalho ainda |
| Novo trabalho | `job-new-desktop` | Criar |
| Novo trabalho (Erro) | `job-new-error-desktop` | A mensagem no campo do pacote |
| Editar trabalho | `job-edit-desktop` | Editar e "Apagar trabalho" |
| Trabalho (Vazio) | `job-empty-desktop` | Trabalho sem fotos, com "Selecionar fotos" e "Selecionar pasta" |
| Trabalho (Enviando) | `job-uploading-desktop` | Progresso, "Mantenha esta página aberta até terminar", quantos já estavam no trabalho, "Enviando", "Prévia falhou", "Envio não terminou" e "Não enviados" |
| Trabalho (Confirmar) | `job-confirm-desktop` | Confirmar apagar foto e trabalho, e "Não foi possível apagar agora. Tente de novo." |

O HTML de `job-uploading-desktop` e de `job-confirm-desktop` traz um bloco neutro no lugar das fotos geradas pelo Stitch (Google, C2PA `trainedAlgorithmicMedia`); o PNG mostra a tela com elas.

Open, default taken:
1. A 360 px - o builder adapta como na F2: uma coluna, sem scroll horizontal, e todo rótulo, campo, mensagem e ação da captura de 1280 px visível.
2. "Apagar" numa foto `ready` - o mesmo "Apagar" do rodapé dos cartões com "Prévia falhou", em todo cartão; a captura só o desenha nos cartões com problema.
3. Enviar mais fotos, ou selecionar a pasta de novo, num trabalho que já tem fotos - "Selecionar fotos" e "Selecionar pasta" ficam numa faixa compacta acima da grade; a captura só desenha a área de soltar no trabalho vazio.

## Sources

- `docs/ROADMAP.md` - a F3 nos dias 4 e 5, entre a F2 e a F4.
- `docs/PRD.md` §4, §5.2, §5.5, §5.7, §6 e §9 - glossário e estados, trabalho e upload, original como candidato a final, retenção por trabalho, LGPD e arquitetura comprometida.
- `.design/f2-conta-e-marca.md` - posse por `photographer.id`, logo por conteúdo, gates sem serviço externo.
- `.specs/STATE.md` - AD-023, AD-024, AD-026, AD-033 e AD-035.
- `docs/DIVIDA-TECNICA.md` - DT-001, de que a F3 depende para chegar a `homologacao`.
- `.specs/features/f3-trabalho-e-upload/captures/` - as 8 telas do Stitch da F3, capturadas em 07/12/2026.
- Cloudflare R2, presigned URLs e CORS (Context7 `/websites/developers_cloudflare_r2`, consultado em 07/12/2026) - a URL de envio prende chave e tipo de conteúdo, e o envio pelo navegador exige uma política de CORS no bucket.
- sharp, `autoOrient`, `resize` e saída (Context7 `/lovell/sharp`, consultado em 07/12/2026) - a orientação do EXIF é aplicada nos pixels, e a saída sai sem metadados por padrão.
