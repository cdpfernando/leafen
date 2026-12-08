# F3 Trabalho e upload screens

**Verifier**: independent sub-agent (author != verifier)
**Round**: 2
**HEAD**: 6d641c2 (pictures re-saved at ae1f97f; the commits after ae1f97f touch only `.specs/`)

Round 1 judged 695e994 (pictures at 80c6371) and found 4 rows `differs`. Round 2 reopened only
those rows on the re-saved pictures; no `same` row is visibly broken by them.

| Screen | Compared with | Verdict | Finding |
| --- | --- | --- | --- |
| `captures/jobs-empty-desktop.running.png` | `captures/jobs-empty-desktop.png` | matches | 0 rows differ |
| `captures/jobs-desktop.running.png` | `captures/jobs-desktop.png` | matches | 0 rows differ |
| `captures/job-new-desktop.running.png` | `captures/job-new-desktop.png` | matches | 0 rows differ |
| `captures/job-new-error-desktop.running.png` | `captures/job-new-error-desktop.png` | matches | 0 rows differ |
| `captures/job-edit-desktop.running.png` | `captures/job-edit-desktop.png` | matches | 0 rows differ |
| `captures/job-empty-desktop.running.png` | `captures/job-empty-desktop.png` | matches | round 2: the 1 row that differed is now same |
| `captures/job-uploading-desktop.running.png` | `captures/job-uploading-desktop.png` | matches | round 2: the 1 row that differed is now same |
| `captures/job-confirm-desktop.running.png` | `captures/job-confirm-desktop.png` | matches | round 2: the 1 row that differed is now same |
| `captures/job-confirm-job-desktop.running.png` | `captures/job-confirm-desktop.png` | matches | round 2: the 1 row that differed is now same |

Applied from `## Differences from the source`: the header draws the `business_name` and no "HV" box
when there is no logo (AD-041); a job with at least 1 photo draws the compact strip with "Selecionar
fotos" and "Selecionar pasta" above the grid (AD-042, criterion 37); "Apagar" on every registered
photo card, never on "Enviando" (AD-042, criterion 33). Photo content, file names, counts and client
names are test data and not judged as copy where the criterion makes them data.

### `captures/jobs-empty-desktop.running.png`

| Element | Result | Picture draws |
| --- | --- | --- |
| header bar: Leafen mark and wordmark at left, nav `Trabalhos` `Marca` `Senha` `Sair`, bottom border across the window | same | |
| nav: `Trabalhos` marked current with a filled pill | same | |
| header right: `Helena Viana Fotografia` and the `HV` box | same | name only, no box - approved departure (AD-041) |
| page title `Trabalhos`, serif, at left | same | |
| `+ Criar trabalho` filled terracotta button at right of the title | same | |
| empty-state panel: full width, dashed border, rounded, cream fill | same | |
| empty-state icon: `photo_library` in a grey circle, centred | same | |
| heading `Nenhum trabalho ainda`, serif, centred | same | |
| sentence `Crie o primeiro trabalho para organizar as fotografias e enviar a galeria ao seu cliente.` on two centred lines | same | |
| `+ Criar trabalho` filled button centred under the sentence | same | |
| nothing below the panel | same | |

### `captures/jobs-desktop.running.png`

| Element | Result | Picture draws |
| --- | --- | --- |
| header bar, nav, `Trabalhos` marked current | same | |
| header right: `Helena Viana Fotografia` and the `HV` box | same | name only - approved departure (AD-041) |
| page title `Trabalhos` and `+ Criar trabalho` filled button on the right | same | |
| list: one rounded bordered panel, rows separated by horizontal rules, cream fill | same | |
| row left: client name, semi-bold, then `Rascunho` pill badge | same | |
| row right, in this order: `Pacote: <n> fotos`, `<n> fotos`, date `DD mmm AAAA`, chevron `>` | same | |
| rows: Clara Mendes 07 dez 2026, Estúdio Nogueira 04 dez 2026, Atelier Oliva 28 nov 2026, Família Monteiro 19 nov 2026, Beatriz & Lucas 12 nov 2026 - newest first | same | |
| values per row (30/48, 40/64, 25/36, 30/52, 50/94) | same | |
| no pagination, nothing below the list | same | |

### `captures/job-new-desktop.running.png`

| Element | Result | Picture draws |
| --- | --- | --- |
| header bar, nav, `Trabalhos` marked current | same | |
| header right: name and `HV` box | same | name only - approved departure (AD-041) |
| narrow centred column | same | |
| back link `← Voltar para trabalhos` above the title | same | |
| title `Novo trabalho`, serif | same | |
| form card: rounded, bordered, cream fill | same | |
| label `Nome do cliente`, input with placeholder `Ex.: Clara Mendes` | same | |
| label `E-mail do cliente`, input with placeholder `cliente@email.com.br` | same | |
| label `Tamanho do pacote (fotos incluídas)`, input with placeholder `Ex.: 30` | same | |
| fields stacked full width in the card | same | |
| `Criar trabalho` filled terracotta, then `Cancelar` outlined, at left under the fields | same | |

### `captures/job-new-error-desktop.running.png`

| Element | Result | Picture draws |
| --- | --- | --- |
| header bar, nav, `Trabalhos` marked current | same | |
| header right: name and `HV` box | same | name only - approved departure (AD-041) |
| back link, title `Novo trabalho`, form card | same | |
| `Nome do cliente` keeps `Clara Mendes` | same | |
| `E-mail do cliente` keeps `clara.mendes@email.com.br` | same | |
| `Tamanho do pacote (fotos incluídas)` holds `0` with a red border | same | |
| under the field: error icon and `Informe um número de 1 a 1000.` in red | same | message sits about 2 px lower (note) |
| `Criar trabalho` filled, `Cancelar` outlined, under the message | same | about 2 px lower (note) |

### `captures/job-edit-desktop.running.png`

| Element | Result | Picture draws |
| --- | --- | --- |
| header bar, nav, `Trabalhos` marked current | same | |
| header right: name and `HV` box | same | name only - approved departure (AD-041) |
| back link `← Voltar para trabalhos` | same | |
| title `Editar trabalho`, serif | same | |
| form card with the three labels and fields filled `Clara Mendes`, `clara.mendes@email.com.br`, `30` | same | |
| `Salvar` filled terracotta, `Cancelar` outlined, at left | same | |
| horizontal rule across the card under the buttons | same | |
| `Apagar trabalho` with trash icon: red text, pale red fill, red border, at left under the rule | same | trash glyph without the two inner lines (note) |

### `captures/job-empty-desktop.running.png`

| Element | Result | Picture draws |
| --- | --- | --- |
| header bar, nav, `Trabalhos` marked current | same | |
| header right: name and `HV` box | same | name only - approved departure (AD-041) |
| back link `← Voltar para trabalhos` at left | same | |
| meta line: `Rascunho` pill and `Pacote: 30 fotos` | same | sits 8 px higher (note) |
| title `Clara Mendes`, serif; `✎ Editar` in terracotta at the right, on the title's line | same | 8 px higher (note) |
| horizontal rule under the title block | same | |
| drop area: full width, dashed terracotta border, rounded, cream fill | same | starts 16 px higher (note) |
| drop-area icon: cloud upload in a pink circle, centred | same | a cloud with a filled arrow inside, where the capture's arrow stem runs below the cloud (note) |
| heading `Arraste as fotos ou selecione a pasta`, serif, centred | same | |
| `Selecionar fotos` filled terracotta with add-photo icon | same | |
| `Selecionar pasta` outlined, with an open-folder icon (`folder_open`) | same | round 1: differs (a closed-folder icon); round 2: an open-folder icon |
| hint `JPEG ou PNG, até 50 MB cada` under the buttons | same | |
| `Nenhuma foto ainda.` centred below the drop area | same | |

### `captures/job-uploading-desktop.running.png`

| Element | Result | Picture draws |
| --- | --- | --- |
| header bar, nav, `Trabalhos` marked current | same | |
| header right: name and `HV` box | same | name only - approved departure (AD-041) |
| back link, `Rascunho` pill and `Pacote: 30 fotos` (no `· enviadas` while the batch runs), title `Clara Mendes`, `✎ Editar` at right, rule | same | |
| notice strip: info icon and `Mantenha esta página aberta até terminar`, full width, peach fill | same | |
| progress panel: `<feitos> de <total>` bold at left, `<n> já estavam no trabalho` at right, terracotta bar on a grey track below | same | `1 de 3`, `2 já estavam no trabalho`, bar a third full (data) |
| compact strip above the grid | same | approved departure (AD-042, criterion 37): dashed strip with `Arraste mais fotos ou selecione — JPEG ou PNG, até 50 MB cada`, `Selecionar fotos`, `Selecionar pasta` |
| grid: 5 columns of square cards, file name in a footer row under each | same | 9 cards in two rows (data) |
| ready card: preview image, file name in footer | same | also `Apagar` in the footer - approved departure (AD-042); previews carry the watermark |
| `Prévia falhou` card: warning icon and text centred, tan border, footer name and `Apagar` | same | |
| `Envio não terminou — selecione a pasta de novo` card: error icon, dark red text, pale pink fill, pink border, footer name and `Apagar` | same | |
| `Enviando` card: spinner and `Enviando` centred, grey fill, footer name, no `Apagar` | same | |
| `Não enviados (3)` panel below the grid: error icon, bold heading, chevron at right, rule, then the three lines `IMG_0412.HEIC — Exporte em JPEG`, `IMG_0533.JPG — Maior que 50 MB`, `IMG_0601.JPG — Falha de rede` | same | round 1: differs (render - cut off at the bottom of the 1280×1199 picture after the first line). Round 2: the whole panel is in view at 1280×1199 - heading, chevron, rule, the three lines and the bottom edge |

### `captures/job-confirm-desktop.running.png`

Photo-delete box state over the job page. The capture draws both boxes at once; the job-delete box
belongs to the other picture and is not a gap here.

| Element | Result | Picture draws |
| --- | --- | --- |
| page behind: header, nav, back link, `Rascunho` and `Pacote: 30 fotos · 48 enviadas`, title `Ana Souza`, `✎ Editar`, rule | same | present behind the overlay; see next row for how they are drawn |
| overlay extent: the dark translucent blur covers only the grid panel (rounded, inside the page); header, nav, title block and `Editar` stay sharp and undimmed | same | round 1: differs (the dark blur covered the whole window). Round 2: the dark blur covers only the grid panel; header, nav, back link, `Rascunho` and `Pacote: 30 fotos · 48 enviadas`, `Ana Souza`, `Editar` and the compact strip stay sharp. The grid of this test job is taller than the window, so the dimmed panel runs past the picture's bottom edge (note) |
| grid of photo cards behind the overlay, blurred | same | also the compact strip above the grid - approved departure (AD-042) |
| error strip `Não foi possível apagar agora. Tente de novo.` with error icon, pale red fill, rounded, directly above the box | same | as wide as the single box (the capture's strip spans both boxes it draws) (note) |
| box: rounded, light fill, shadow | same | centred in the window |
| box icon: trash in a pale pink circle at top left | same | trash glyph without the inner lines (note) |
| box title `Apagar esta foto?`, serif | same | |
| box body `A foto e a prévia serão apagadas.` | same | |
| rule across the box above the buttons | same | |
| `Cancelar` outlined and `Apagar foto` filled dark red, right-aligned | same | |

### `captures/job-confirm-job-desktop.running.png`

Job-delete box state; per criterion 17 it opens on the edit page, so the page behind is the edit
form, not the job page the capture draws. The photo-delete box belongs to the other picture.

| Element | Result | Picture draws |
| --- | --- | --- |
| page behind: header, nav, the page the box was opened on | same | the edit page (`Editar trabalho`, form with `Ana Souza`) - required by criterion 17 |
| overlay extent: the dark translucent blur covers only the content panel under the page's title block; header, nav and title stay sharp and undimmed | same | round 1: differs (the dark blur covered the whole window). Round 2: the dark blur covers only the edit form's card; header, nav, back link and `Editar trabalho` stay sharp |
| error strip `Não foi possível apagar agora. Tente de novo.` with error icon, pale red fill, directly above the box | same | as wide as the single box (note) |
| box: rounded, light fill, shadow | same | centred in the window |
| box icon: warning triangle in a pale pink circle at top left | same | |
| box title `Apagar o trabalho de Ana Souza?`, serif | same | |
| box body `As 48 fotos serão apagadas. Isso não pode ser desfeito.` wrapping to a second line | same | |
| rule across the box above the buttons | same | |
| `Cancelar` outlined and `Apagar trabalho` filled dark red, right-aligned | same | |
