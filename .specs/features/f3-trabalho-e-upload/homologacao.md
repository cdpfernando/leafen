# F3 em homologação - C67 e C68

A passagem da S5 em `https://leafen-homologacao.up.railway.app` em 09/12/2026, feita pelo dono no
deploy `9b145990` (merge do PR #33, `b2d886c`). Conferida pelo builder sem acesso ao banco: os objetos
do bucket `leafen-homologacao` (listados com a chave de homologação), os logs HTTP do serviço `leafen`
(RailQL) e as prévias abertas uma a uma.

| Check | Lote | Prontas | Enviando | Em pé, com a marca |
| --- | --- | --- | --- | --- |
| C67 | desktop | 50 | 0 | yes |
| C67 | phone | 50 | 0 | yes |

| Check | Prévia de um JPEG de 15 MB (ms) |
| --- | --- |
| C68 | 1282 |

## Como cada número foi lido

- **desktop** - trabalho `bdddb0b9`, lote enviado entre 21:51 e 21:52 UTC pelo Chrome no Windows
  (`client_ua` `Windows NT 10.0; Win64; x64`): 50 `original` e 50 `preview.jpg`. Orientação EXIF dos
  originais: 48 com 1, 1 com 6, 1 com 8. Depois do lote o trabalho recebeu o JPEG do C68, que não conta
  no lote.
- **phone** - trabalho `b8b5de8a`, criado e enviado pelo Chrome no Android (`client_ua`
  `Linux; Android 10; K ... Mobile Safari`): 56 registros `201` e 56 prévias `200`; o dono apagou 6
  pelo celular, e ficam 50 `original` e 50 `preview.jpg`. Orientação EXIF: 6 com 1, 2 com 3, 41 com 6,
  1 com 8, 1 sem EXIF (contados com 51, antes da última foto apagada).
- **Enviando 0** - em cada lote todo registro `201` teve o seu `POST .../preview`, que a página só
  manda depois que o `PUT` do original termina; cada original restante tem `preview.jpg`, logo nenhuma
  foto ficou `uploading` nem `failed`.
- **Em pé, com a marca** - prévias abertas: no desktop uma de cada orientação (1, 6, 8); no celular uma
  de cada (1, 3, 6, 8, sem EXIF). Todas em pé, com o logo no centro.
- **C68** - um JPEG de 16050382 bytes (15,31 MiB, 7800 × 5200, EXIF orientação 8), gerado do maior
  original do lote de desktop, enviado pelo Chrome no Windows ao trabalho `bdddb0b9`. O
  `POST .../photos/19575a86-.../preview` respondeu `200` às 22:05:59 UTC com `total_duration` 1282 ms
  na borda do Railway.
- As fotos são do dono, não de licença livre como o critério 47 pede; a diferença não muda o
  comportamento provado, e elas ficam só no bucket de homologação.
