# ADR 001 - Motor da pré-triagem

**Status**: encerrado sem motor - a pré-triagem saiu do produto em 11/12/2026 (decisão do dono, abaixo)
**Data**: 2026-12-11
**Plano**: `.specs/features/f4-pre-triagem/plan.md` (critérios 1 a 6)

## Contexto

O PRD §5.3 compromete duas implementações da pré-triagem, o Jev (TypeSafe System One) e um LLM de
visão (`vision_llm`, Claude Haiku 5.5, `claude-haiku-5-5`), e deixa ao spike a escolha do motor
padrão, do limiar de cada sinal e do custo por foto que a F9 lê. Cada motor é medido pela fronteira
do app (`lib/triage-engine.ts`, door 2), com a prévia de cada foto feita pela F3 (`makePreview`),
com e sem a marca d'água.

## Conjunto

33 fotos de pessoas, de licença livre, baixadas do Wikimedia Commons até 2400 px para
`.specs/features/f4-pre-triagem/spike/photos/` e nunca versionadas (o bloqueio de fotos do
`.gitignore` as cobre). Rótulos: 11 `desfocada`, 10 `olhos fechados`,
6 `fundo desfocado de propósito` e 6 `boa`. A mesma lista está em
`spike/labels.json`.

| Foto | Fonte | Licença | Autor | Rótulos |
| --- | --- | --- | --- | --- |
| p01 | [Blurry dancer.jpg](https://commons.wikimedia.org/wiki/File:Blurry_dancer.jpg) | CC BY 3.0 | Naitmare | desfocada |
| p02 | [03 portrait motion blur experimental digital photography by Rick Doble.jpg](https://commons.wikimedia.org/wiki/File:03_portrait_motion_blur_experimental_digital_photography_by_Rick_Doble.jpg) | CC BY-SA 4.0 | Rick Doble | desfocada |
| p03 | [Daily Slideshow Commodore's Ball 2016 (31033820855).jpg](https://commons.wikimedia.org/wiki/File:Daily_Slideshow_Commodore%27s_Ball_2016_(31033820855).jpg) | CC BY 2.0 | Isles Yacht Club | desfocada |
| p04 | [Boris-Björn-Bagger-3-6-19.jpg](https://commons.wikimedia.org/wiki/File:Boris-Bj%C3%B6rn-Bagger-3-6-19.jpg) | CC BY-SA 4.0 | Boris Björn Bagger | desfocada |
| p05 | [Alexander Huemer.jpg](https://commons.wikimedia.org/wiki/File:Alexander_Huemer.jpg) | CC BY-SA 4.0 | Alexander Huemer | desfocada |
| p06 | [Art Photography.jpg](https://commons.wikimedia.org/wiki/File:Art_Photography.jpg) | CC BY-SA 4.0 | Gaurav Dhwaj Khadka | desfocada |
| p07 | [Anthony Laffranchi (26 October 2008).jpg](https://commons.wikimedia.org/wiki/File:Anthony_Laffranchi_(26_October_2008).jpg) | CC BY-SA 2.0 | paddynapper | desfocada |
| p08 | [Dan Hadani collection (990044465270205171).jpg](https://commons.wikimedia.org/wiki/File:Dan_Hadani_collection_(990044465270205171).jpg) | CC BY 4.0 | Israel Press and Photo Agency (I.P.P.A.) photographer | desfocada |
| p09 | [Dan Hadani collection (990044353980205171).jpg](https://commons.wikimedia.org/wiki/File:Dan_Hadani_collection_(990044353980205171).jpg) | CC BY 4.0 | Israel Press and Photo Agency (I.P.P.A.) photographer | desfocada |
| p10 | [Dan Hadani collection (990048230410205171).jpg](https://commons.wikimedia.org/wiki/File:Dan_Hadani_collection_(990048230410205171).jpg) | CC BY 4.0 | Israel Press and Photo Agency (I.P.P.A.) photographer | desfocada |
| p11 | [Dan Hadani collection (990044349390205171).jpg](https://commons.wikimedia.org/wiki/File:Dan_Hadani_collection_(990044349390205171).jpg) | CC BY 4.0 | Israel Press and Photo Agency (I.P.P.A.) photographer | desfocada |
| p12 | [Closed Eyes (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Closed_Eyes_(Unsplash).jpg) | CC0 | Toa Heftiba heftiba | olhos fechados |
| p13 | [Closed eye smile in field (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Closed_eye_smile_in_field_(Unsplash).jpg) | CC0 | Priscilla Du Preez artographybyp | olhos fechados |
| p14 | [Caroline Veronez 2017 (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Caroline_Veronez_2017_(Unsplash).jpg) | CC0 | Caroline Veronez veronezcaroline | olhos fechados |
| p15 | [Carla Casarim 2019.jpg](https://commons.wikimedia.org/wiki/File:Carla_Casarim_2019.jpg) | CC0 | Rubens Monteiro | olhos fechados |
| p16 | [Cassandra Wilson 2.jpg](https://commons.wikimedia.org/wiki/File:Cassandra_Wilson_2.jpg) | CC BY-SA 2.0 | Scott Penner from Ottawa, Canada | olhos fechados |
| p17 | [Badi Assad.jpg](https://commons.wikimedia.org/wiki/File:Badi_Assad.jpg) | CC BY-SA 4.0 | Leonardo Beraldo | olhos fechados |
| p18 | [Darren Loucas 02.jpg](https://commons.wikimedia.org/wiki/File:Darren_Loucas_02.jpg) | CC BY 4.0 | Joe Mabel | olhos fechados |
| p19 | [Blinking Keynote (7993868305).jpg](https://commons.wikimedia.org/wiki/File:Blinking_Keynote_(7993868305).jpg) | CC BY 2.0 | Schezar from New York City, USA | olhos fechados |
| p20 | [Avitall Gerstetter (46568267104).jpg](https://commons.wikimedia.org/wiki/File:Avitall_Gerstetter_(46568267104).jpg) | CC BY-SA 2.0 | Stephan Röhl/Heinrich-Böll-Stiftung from Berlin, Deutschland | olhos fechados |
| p21 | [Ariana Hall 06 25 2016 -1 (27923099815).jpg](https://commons.wikimedia.org/wiki/File:Ariana_Hall_06_25_2016_-1_(27923099815).jpg) | CC BY 2.0 | Justin Higuchi from Los Angeles, CA, USA | olhos fechados |
| p22 | [Mainstream session (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Mainstream_session_(Unsplash).jpg) | CC0 | Maksym Zakharyak zakharyak | fundo desfocado de propósito |
| p23 | [Brunette woman portrait (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Brunette_woman_portrait_(Unsplash).jpg) | CC0 | Christopher Campbell chrisjoelcampbell | fundo desfocado de propósito |
| p24 | [Child portrait 2016 (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Child_portrait_2016_(Unsplash).jpg) | CC0 | Laura Aziz babypicturethis | fundo desfocado de propósito |
| p25 | [Smiling woman by a window (Unsplash NoRsyXmHGpI).jpg](https://commons.wikimedia.org/wiki/File:Smiling_woman_by_a_window_(Unsplash_NoRsyXmHGpI).jpg) | CC0 | Brooke Cagle brookecagle | fundo desfocado de propósito |
| p26 | [Portrait of a man (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Portrait_of_a_man_(Unsplash).jpg) | CC0 | William Stitt willpower | fundo desfocado de propósito |
| p27 | [Face portrait (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Face_portrait_(Unsplash).jpg) | CC0 | William Stitt willpower | fundo desfocado de propósito |
| p28 | [Curly hair and freckles man (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Curly_hair_and_freckles_man_(Unsplash).jpg) | CC0 | Jeremy Bishop tidesinourveins | boa |
| p29 | [Portrait of elderly woman (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Portrait_of_elderly_woman_(Unsplash).jpg) | CC0 | Christian Gertenbach kc_gertenbach | boa |
| p30 | [Gray-haired man portrait (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Gray-haired_man_portrait_(Unsplash).jpg) | CC0 | Foto Sushi fotosushi | boa |
| p31 | [Street portrait (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Street_portrait_(Unsplash).jpg) | CC0 | Clem Onojeghuo clemono2 | boa |
| p32 | [Man with a white beard and glasses, by Angelina Litvin, 2015-10-05 (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Man_with_a_white_beard_and_glasses,_by_Angelina_Litvin,_2015-10-05_(Unsplash).jpg) | CC0 | Angelina Litvin | boa |
| p33 | [Always smile (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Always_smile_(Unsplash).jpg) | CC0 | michael m_minimal | boa |

### Rótulos

O builder propôs cada rótulo olhando a foto, antes de qualquer motor rodar, e o dono confirmou o
conjunto em 2026-12-11, com as próprias palavras: "confirmo". Nenhum rótulo foi corrigido. Os
rótulos foram commitados antes de qualquer resposta de motor (`spike/labels.json` antes de
`spike/results.json`).

## Resultados

Rodado em 11/12/2026 com `node scripts/triage-spike.ts sharp` e `node scripts/triage-spike.ts
vision_llm`, pela fronteira do motor do app (`lib/triage-engine.ts`), uma chamada por foto e por
prévia (com e sem marca d'água): 66 chamadas ao `claude-haiku-5-5`, todas com resposta. As
respostas estão em `spike/results.json`, commitado depois de `spike/labels.json`. O limiar de
cada sinal é a maior probabilidade que ainda sinaliza ao menos 80% das fotos ruins
(`chooseThreshold`); acerto e falso alarme vêm de `shares`, em `scripts/triage-spike-lib.ts`.

### Visão por LLM (`vision_llm`, Claude Haiku 5.5)

| Prévia | Sinal | Limiar | Acerto | Falso alarme | Erros |
| --- | --- | --- | --- | --- | --- |
| com marca d'água | `blurry` | 0,70 | 81,8% (9 de 11) | 0% | p03 (0,30), p07 (0,35) |
| com marca d'água | `eyes_closed` | 0,85 | 90% (9 de 10) | 0% | p19 (0,60) |
| sem marca d'água | `blurry` | 0,75 | 81,8% (9 de 11) | 0% | p03 (0,20), p07 (0,35) |
| sem marca d'água | `eyes_closed` | 0,80 | 80% (8 de 10) | 0% | p13 (0,60), p16 (0,60) |

- Tempo: p95 de 2.919 ms com marca d'água e de 3.159 ms sem (máximo 3.280 ms), abaixo dos 5 s.
- Custo: em 3 chamadas iguais às da fronteira (p01, p12, p28, com marca d'água), 2.570 a 2.628
  tokens de entrada e 24 a 26 de saída. Ao preço do Haiku 5.5 (US$ 0,10 por milhão de entrada e
  US$ 0,50 de saída, tabela da skill `claude-api` de 03/11/2026), US$ 0,000276 por foto; na PTAX
  de venda de 10/12/2026, R$ 5,7344, **R$ 0,0016 por foto**, um décimo do teto de R$ 0,017. Um
  trabalho de 1.000 fotos custa cerca de R$ 1,60.
- As 6 fotos de fundo desfocado de propósito (p22 a p27) não foram sinalizadas como desfocadas em
  nenhuma das duas prévias.
- O conjunto tem 33 fotos: os limiares valem para ele e são conferidos de novo em `homologacao`,
  com o job de 50 fotos do critério 37.

### Base local (`sharp` `stats().sharpness`)

Sinalizando como desfocada a foto com nitidez até 2,386 (o corte que alcança 80%), o acerto é
81,8%, mas 69% das marcações são falsas (20 de 29). Não passa em `blurry`.

### Jev (TypeSafe System One)

Não recebe imagem (abaixo): fora do spike.

### Critérios 34 a 36

- Critério 34 não se aplica: a marca d'água não tira pontos do acerto de nenhum sinal (`blurry`
  81,8% nas duas prévias; `eyes_closed` 90% com marca e 80% sem). O motor recebe a
  `preview.jpg`, com os limiares da prévia com marca d'água.
- Critério 35 não se aplica: o `sharp` passa no acerto, mas não no falso alarme.
- Critério 36 não se aplica pelos números: os dois sinais passam no `vision_llm`. Só cairiam sem
  a garantia de retenção zero (abaixo).

### Jev (TypeSafe System One) não recebe imagem

Em 11/12/2026, uma chamada de sonda ao `POST https://api.typesafe.ai/v1/systemone`
(`jev-latest`), com a prévia sem marca d'água da foto p28 (144 KB de JPEG, em base64 no
`state`, como a fronteira do motor manda), voltou `400` com
`{"detail":{"error_type":"max_tokens_exceeded"}}` em 311 ms. A API leu a imagem como texto. A
documentação do cliente (`maful/jev`) só descreve o `state` como valor JSON, sem campo de imagem
nem anexo. O Jev não enxerga a foto, então não mede desfoque nem olhos fechados: ele sai do
spike sem as 66 chamadas, que gastariam crédito sem medir nada.

## Garantia de retenção zero e sem treino (AD-045)

Não obtida. A Anthropic guarda os dados da API por 30 dias por padrão; retenção zero só por
acordo, que não foi pedido. O TypeSafe saiu antes, por não receber imagem.

## Decisão

Nenhum motor é adotado: a pré-triagem saiu do produto. Pelos números, o `vision_llm` (Claude
Haiku 5.5) passa nos dois sinais com a prévia com marca d'água - `blurry` no limiar 0,70 e
`eyes_closed` no 0,85, p95 de 2,9 s, R$ 0,0016 por foto -, mas sem a garantia escrita de retenção
zero da AD-045 não passa pela regra do critério 5.

Mostrados esses números, o dono escreveu "seguir mesmo assim, essa feature ficará só para o
trabalho, não deixarei no produto", depois "o motor roda em homologacao tambem e vai pra anthropic
todas as fotos, só usarei no trabalho e depois arranco essa feature fora", e por fim "remover a
feature de pre triagem", escolhendo "Tirar do produto todo" e "Guardar no GitHub". O código, o
spike e este ADR ficam na branch `feature/f4-pre-triagem`, sem PR, como arquivo; a F4 e o spike
F1 saem do PRD e do ROADMAP, e a AD-048 substitui as AD-044 a AD-046.
