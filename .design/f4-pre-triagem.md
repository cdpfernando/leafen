# F4 Pré-triagem

> Plan from this document. Each slice below carries its own shape - copy it, do not re-derive it.
> Status: confirmed by cdpfernando (dono do projeto), 2026-12-08, nesta sessão de descoberta; a feature foi comprometida no `docs/ROADMAP.md` e no PRD §5.3, e o spike F1 entra nela como a fatia [Motor](#motor)
> Alterado depois: a AD-046 (2026-12-09) tirou `auto_triage` e a fatia [auto_triage](#auto_triage). A pré-triagem só roda quando a fotógrafa confirma "Fazer pré-triagem" na página do trabalho. Onde este documento difere, vale `.specs/features/f4-pre-triagem/plan.md`.

## Situation

- Project: em construção ativa. A F0, a F2 e a F3 estão em `develop` (o `docs/ROADMAP.md` ainda não marca a F2 e a F3). Hoje é 08/12, o dia 6 da janela, o dia que o roadmap dá à F4. O spike F1, previsto para os dias 1 e 2, não rodou.
- Decision: comprometida por cdpfernando no `docs/ROADMAP.md` e no PRD §5.3: dois sinais (desfocada, olhos fechados), um motor atrás de uma interface com duas implementações (Jev e LLM de visão), e a F1 escolhe a padrão. Nesta sessão o dono decidiu rodar a F1 como spike dentro da F4.
- In flight: daqui se copiam o processamento pela página aberta, sem fila, e o armazenamento atrás de uma fronteira com substituto nos gates, ambos da F3 (`.design/f3-trabalho-e-upload.md`). Publicar e a galeria do cliente ficam na F5, que lê `photo` sem nada desta feature.
- At stake: médio. Os sinais são só sugestivos e nada é apagado pela IA, mas cada chamada ao motor custa dinheiro e manda a foto de um cliente a um terceiro.

## Problem

O PRD promete que a IA faz a pré-triagem antes de o cliente ver as fotos (§2, objetivo 2) e que a fotógrafa filtra as sinalizadas antes de publicar (§10, item 2). Sem a F4, esse passo do critério de aceite não existe, a F5 desenha a publicação sem o filtro que vem antes dela, e a F9 não tem o custo por foto que o PRD §8 manda tirar da F1. A F4 vem agora, antes da F5, porque a F5 é o momento em que a fotógrafa publica, e a pré-triagem é o que ela usa logo antes. Nada foi lançado, então não há número medido. O volume vem da F3: até 300 fotos por trabalho, e o critério de aceite usa 50. Como a primeira fotógrafa descarta fotos hoje também não foi medido (PRD §11).

## Success

- Worked if: o ADR da F1 existe até 09/12 com o motor padrão, o limiar de cada sinal e o custo por foto. Até 10/12, em `homologacao`, com a pré-triagem ligada, um trabalho de 50 fotos livres rotuladas à mão sinaliza pelo menos 80% das desfocadas e das de olhos fechados, e a fotógrafa as acha em "Sinalizadas" e apaga.
- Going wrong: no conjunto da F1, nenhum motor chega a 80% das ruins com no máximo 1 em 4 sinalizações falsas, ou a triagem de uma foto leva mais de 5 s.
- Review: o ADR da F1 e o início do plano da F5 - cdpfernando.

## Boundary

In: o spike F1 e o ADR dele, o motor atrás de uma fronteira com as duas implementações e o substituto dos gates, o resultado da triagem em `photo`, a configuração `auto_triage` da conta, a triagem pedida pela página aberta, os sinais nos cartões e o filtro da grade.

Out: o cliente nunca vê sinais - a F5 não os lê. Esconder uma foto do cliente sem apagá-la - o dono decidiu que excluir é o "Apagar" da F3. Outros sinais além de desfocada e olhos fechados - PRD §5.3. Mostrar a probabilidade na tela. Triar fora de `draft`. Triar de novo uma foto que já tem resultado. Fila ou processo em segundo plano - a F3 decidiu que a página fica aberta. Telas novas no Stitch - o dono aprova capturas do build em vez disso.

Unchanged: `photo.status` e os estados `uploading`, `ready` e `failed` ficam como estão: uma foto sem triagem conta como pronta. O contrato de `POST /dashboard/jobs/<id>/photos/<photoId>/preview`, as chaves no R2 e `GET /api/saude`, que não passa a consultar o motor.

Language: Pré-triagem → `triage`, desfocada → `blurry`, olhos fechados → `eyes_closed`. Na tela, "Pré-triagem", "Desfocada", "Olhos fechados", "Sinalizadas", "Sem triagem" e "Triando".

## Prior art

- A nitidez da imagem inteira, pela variância do Laplaciano, é o detector de foto desfocada mais repetido, e o `sharp` já a calcula de graça (`stats().sharpness`). A falha que todos relatam é sinalizar como desfocado o retrato com fundo desfocado de propósito. A F1 a mede como linha de base do sinal `blurry`, com fotos assim no conjunto.
- A probabilidade que um LLM declara na resposta não é calibrada, e a do Jev é (documentação do Jev). Por isso não há um limiar universal de 0,5: a Key decision 2 guarda a probabilidade e aplica o limiar de cada motor.

## Shape

A pré-triagem é um resultado gravado na `photo`: uma probabilidade por sinal e o motor que a deu. A página aberta de um trabalho o pede para cada foto `ready` que ainda não o tem, quando a conta tem `auto_triage` ligado. O motor fica atrás de uma fronteira única, e a porta é guardar a probabilidade e aplicar o limiar na leitura, porque trocar o limiar ou o motor depois não reescreve linha nenhuma nem paga de novo. Manter só o motor vencedor no app seria mais leve, mas o PRD §5.3 compromete as duas implementações, e o spike escreve as duas de qualquer forma.

Triar sem a página aberta (fila e worker) só compensaria se a fotógrafa fechasse a página antes de as prévias ficarem prontas, e a F3 decidiu que ela fica aberta.

## Key decisions

1. **A pré-triagem só sinaliza: nunca muda `photo.status`, nunca esconde nem apaga uma foto, e nada dela chega ao cliente.** A fotógrafa exclui uma foto pelo "Apagar" da F3. Para a F5, uma foto triada e uma sem triagem são iguais.
2. **O resultado é uma probabilidade de 0 a 1 por sinal, gravada com o nome do motor que a deu. Uma foto é sinalizada quando a probabilidade alcança o limiar daquele motor para aquele sinal, e esse limiar vem do ADR da F1 e é aplicado na leitura.** Mudar o limiar resinaliza tudo sem chamar o motor de novo.
3. **Uma foto com resultado nunca é triada de novo, e o primeiro resultado gravado fica.** Cada chamada custa. Sem resultado (a configuração estava desligada, o motor falhou ou a página fechou antes), a foto está "sem triagem", e a próxima abertura do trabalho com `auto_triage` ligado a pede. Duas abas podem pagar duas vezes a mesma foto, mas a segunda resposta não sobrescreve a primeira.
4. **O que sai do app para o motor é uma imagem de no máximo 1600 px no lado maior, sem metadados, nunca o original. O provedor não pode treinar com os envios nem guardá-los além da resposta.** A imagem é a prévia, a menos que a F1 mostre que a marca d'água no centro atrapalha (ver [Motor](#motor)). Um provedor cujos termos não garantem isso está fora, qualquer que seja o acerto.
5. **O motor fica atrás de uma fronteira única com duas implementações, Jev e LLM de visão, escolhida por variável de ambiente em cada ambiente, e a padrão é a do ADR da F1. Nos gates, um substituto em processo responde sem rede.** É o mesmo princípio da Key decision 8 da F3: os gates não exigem conta de provedor, e o motor de verdade é provado em `homologacao`.
6. **A triagem é pedida pela página aberta do trabalho, uma requisição por foto, sem fila, só com `auto_triage` ligado, só em trabalho `draft` e só em foto `ready`.** Segue a AD-024: nenhuma conexão fica aberta entre requisições.

## Work

| Slice | Delivers | Status |
|---|---|---|
| [Motor](#motor) | O spike F1, o ADR, as duas implementações atrás da fronteira e o substituto dos gates | spike |
| [auto_triage](#auto_triage) | A configuração da conta, desligada por padrão, na página Marca | open — 1 default taken |
| [triage](#triage) | O resultado em `photo` e a rota que tria uma foto, pedida pela página aberta | clear |
| [Filtro](#filtro) | Os sinais nos cartões e o filtro da grade do trabalho | design |

Order: Motor e auto_triage em paralelo → triage (contra o substituto dos gates até o ADR sair) → Filtro.

Already handled by existing code: excluir uma foto sinalizada → o "Apagar" da F3 (AD-042); foto `uploading` ou `failed` → nunca é triada, e a grade da F3 já mostra o estado dela; sem sessão em `/dashboard/*` → o `proxy.ts` da F2.

Derivable from the repository, left to the plan: textos em pt-BR, formulários com 303 depois do envio como `/dashboard/brand`, posse por `photographer.id` e 404 para o que não é da sessão como `job` e `photo`, o limite de envios simultâneos da página do trabalho, testes em `tests/` e `e2e/` com imagens geradas ou livres e nunca versionadas (`AGENTS.md`), Playwright a 360 px.

### Motor

**Delivers** a decisão de qual motor é o padrão, com números, e as duas implementações atrás da fronteira. **Status: spike.** É a Key decision 4 e 5, e o que sair daqui não é decidido nesta sessão.

| State | What should happen |
|---|---|
| Gates num clone sem chave de provedor | Rodam com o substituto; nenhuma conta de provedor é exigida |
| O motor responde | Uma probabilidade por sinal |
| O motor falha, estoura o tempo ou responde fora do formato | Nada é gravado; a foto segue sem triagem (Key decision 3) |

Variáveis por ambiente: `TRIAGE_ENGINE` (`jev` ou `vision_llm`) e a chave do provedor escolhido. Criar as contas e as chaves é passo do dono, como o R2.

- Spike: qual motor, na imagem da Key decision 4, sinaliza pelo menos 80% das fotos desfocadas e pelo menos 80% das de olhos fechados, com no máximo 1 em 4 sinalizações falsas, a no máximo R$ 5 por trabalho de 300 fotos (cerca de R$ 0,017 por foto), com p95 de até 5 s por foto, e com termos de provedor que atendam a Key decision 4? O conjunto tem cerca de 30 fotos livres de pessoas, rotuladas à mão, com desfocadas, olhos fechados e retratos com fundo desfocado de propósito, e cada uma passa pela prévia da F3 com e sem a marca d'água. A nitidez local do `sharp` entra como linha de base de `blurry`. O que cada resposta muda: o vencedor vira o padrão e o ADR fixa o limiar de cada sinal; se os dois passam, fica o mais barato; se a marca d'água tira mais de 10 pontos do acerto de algum sinal, a etapa da prévia também grava uma cópia sem marca d'água, do mesmo tamanho e sem metadados, sob o prefixo da foto (Key decision 2 da F3), e o motor recebe essa cópia; se a nitidez local passa em `blurry`, esse sinal sai do motor e não custa nada; se nenhum passa num sinal, esse sinal sai da v1, e se nenhum passa em nenhum, a F4 para e o dono decide. Risco conhecido: a entrada de imagem do Jev ainda é experimental (desde a 1.14, atrás de um cabeçalho). Para em 09/12 às 12h, ou antes, com o ADR em `docs/`.

### auto_triage

**Delivers** a escolha da fotógrafa de ligar a pré-triagem automática. **Status: open.** Telas: a seção "Pré-triagem" da página Marca, adaptada pelo builder (ver [Filtro](#filtro)).

| State | What should happen | Caller sees |
|---|---|---|
| Conta nova | `auto_triage` desligado | A seção "Pré-triagem" com o controle desligado |
| Liga | Gravado; a próxima abertura de cada trabalho `draft` tria as fotos `ready` sem resultado | 303 para `/dashboard/brand` |
| Desliga | Gravado; os resultados que já existem ficam; fotos novas ficam sem triagem | 303 para `/dashboard/brand` |

`POST /dashboard/brand/triage` `{autoTriage}` → `303` `/dashboard/brand`

Table `photographer`; ganha uma coluna.

| Column | Type | Null | References | Note |
|---|---|---|---|---|
| `auto_triage` | boolean | no | | começa em `false`; só a fotógrafa muda |

Open, default taken:
1. Ambiente sem as variáveis do motor - o app sobe mesmo assim (a pré-triagem é opcional, diferente do R2), a seção mostra "Pré-triagem indisponível neste ambiente" e o controle não liga.

### triage

**Delivers** a triagem de uma foto e o lugar onde o resultado fica. **Status: clear.** Key decision 2, 3, 4 e 6.

| State | What should happen | Caller sees |
|---|---|---|
| A página abre um trabalho `draft` com `auto_triage` ligado | Pede a triagem de cada foto `ready` sem resultado | Esses cartões em "Triando" |
| Uma prévia fica `ready` durante o envio, com `auto_triage` ligado | A página pede a triagem dela | O cartão em "Triando" |
| O motor responde | O resultado é gravado, se a foto ainda não tem um | `{triaged: true, blurry, eyesClosed}` |
| A foto já tem resultado | O motor não é chamado | O resultado gravado |
| O motor falha | Nada é gravado | `{triaged: false}`, e o cartão em "Sem triagem" |
| `auto_triage` desligado | O motor não é chamado | 409 |
| A foto não está `ready` | O motor não é chamado | 409 |
| O trabalho não está em `draft`, é de outra fotógrafa, ou a foto ou o trabalho não existe | Nada é lido | 404 |

`POST /dashboard/jobs/<id>/photos/<photoId>/triage` → `200` `{triaged: true, blurry, eyesClosed}` | `200` `{triaged: false}`

`blurry` e `eyesClosed` são booleanos: o limiar já foi aplicado (Key decision 2), e a probabilidade não sai do servidor.

Table `photo`; ganha quatro colunas, todas nulas juntas (sem triagem) ou todas preenchidas.

| Column | Type | Null | References | Note |
|---|---|---|---|---|
| `blurry_probability` | real | yes | | 0 a 1 |
| `eyes_closed_probability` | real | yes | | 0 a 1 |
| `triage_engine` | text | yes | | `jev` ou `vision_llm`; escolhe o limiar na leitura |
| `triaged_at` | timestamptz | yes | | gravado uma vez (Key decision 3) |

```mermaid
sequenceDiagram
  participant B as Navegador
  participant A as App
  participant DB as Postgres
  participant R as R2
  participant M as Motor
  B->>A: POST .../photos/<photoId>/triage
  A->>DB: trabalho da sessão, em draft, e foto do trabalho?
  alt não
    A-->>B: 404, nada lido
  end
  A->>DB: auto_triage ligado e foto ready?
  alt não
    A-->>B: 409, motor não chamado
  end
  A->>DB: a foto já tem resultado?
  alt sim
    A-->>B: o resultado gravado
  end
  A->>R: lê a imagem da Key decision 4
  A->>M: triagem da imagem
  alt falha, tempo esgotado ou formato errado
    A-->>B: triaged false, nada gravado
  else
    A->>DB: grava o resultado só se a foto ainda não tem um
    alt outra aba gravou antes
      A-->>B: o resultado que já estava gravado
    else
      A-->>B: o resultado novo
    end
  end
```

### Filtro

**Delivers** os sinais na grade e o filtro que a fotógrafa usa antes de publicar. **Status: design.** Key decision 1 e 2.

| State | What should happen | Caller sees |
|---|---|---|
| Foto triada sem sinal | | O cartão como na F3 |
| Foto com um ou dois sinais | | "Desfocada", "Olhos fechados" ou os dois no cartão |
| Triagem em curso | | "Triando" no cartão |
| Sem resultado, com `auto_triage` ligado | | "Sem triagem" no cartão |
| `auto_triage` desligado e nenhuma foto triada no trabalho | | Nenhum sinal e nenhum filtro: a grade da F3 |
| Escolhe um filtro | Só a grade muda; nada é gravado | Todas, Sinalizadas, Desfocadas, Olhos fechados ou Sem triagem, cada uma com a contagem |
| O filtro não tem fotos | | "Nenhuma foto neste filtro." |
| Apaga uma foto com um filtro escolhido | O "Apagar" da F3 | 303 de volta ao trabalho com o mesmo filtro |

`GET /dashboard/jobs/<id>?filter=flagged|blurry|eyes_closed|untriaged` → `200` a grade filtrada; sem `filter`, todas

- Design: sem telas novas no Stitch, por decisão do dono. O builder adapta a grade da F3 e a página Marca ao tema atual, e o dono aprova capturas a 1280 px e a 360 px antes do merge, como as prévias de exemplo da F3. As capturas aprovadas vão para `.specs/features/f4-pre-triagem/captures/` (AD-035). Elas respondem pelos estados desta tabela e pela seção "Pré-triagem" de [auto_triage](#auto_triage).

## Sources

- `docs/ROADMAP.md` - a F1 nos dias 1 e 2 (não rodou) e a F4 no dia 6, entre a F3 e a F5; a F4 nunca sai na ordem de corte.
- `docs/PRD.md` §2, §5.3, §6, §8, §10 e §11 - objetivo da pré-triagem, os dois sinais e as duas implementações, LGPD, custo por foto da F1 para a F9, critério de aceite 2.
- `.design/f3-trabalho-e-upload.md` - a página aberta sem fila, as chaves no R2, a prévia com marca d'água no centro, gates sem serviço externo.
- `.specs/STATE.md` - AD-024, AD-033, AD-035 e AD-042.
- Jev, TypeSafe AI ([OpenRouter, "What Is Jev?"](https://openrouter.ai/blog/insights/what-is-jev/); [Flavio Copes, "How to build typed decisions with Jev"](https://flaviocopes.com/jev/); [Google Codelabs, discriminative models](https://codelabs.developers.google.com/codelabs/discriminative-models), consultados em 08/12/2026) - imagens desde a 1.14, experimentais e atrás de um cabeçalho; perguntas Noul, Choice e Score com probabilidades calibradas.
- sharp, `stats()` (Context7 `/lovell/sharp`, consultado em 08/12/2026) - `sharpness`, a nitidez estimada pelo desvio padrão de uma convolução Laplaciana.
