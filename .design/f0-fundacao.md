# F0 Fundação

| | |
|---|---|
| **Status** | confirmed by cdpfernando (dono do projeto), 2026-12-04, nesta sessão de descoberta; a feature em si foi comprometida no `docs/ROADMAP.md` |
| **Ready to plan?** | 6 fatias: 1 clara, 4 com defaults assumidos, 1 clara com go-live aguardando uma conferência no painel do Railway; a spec de nenhuma está bloqueada |
| **Review** | 05/12/2026, no início da F2 (Conta e marca) - cdpfernando (dono do projeto) |

**Como ler.** De Resumo até Em aberto está o desenho com que o projeto se alinha. Fatias corta o trabalho em uma seção por fatia, com as regras, o contrato e os dados de cada uma. A spec de cada fatia começa dela e detalha o resto contra o código.

## Resumo

Hoje o repositório versiona só PRD, roadmap e `AGENTS.md`; as skills do ciclo de desenvolvimento estão instaladas, mas fora do Git. Esta fundação cria o app vazio com os gates de qualidade, os dois agentes de IA no GitHub Actions (um implementa, outro revisa) e os ambientes de homologação e produção no Railway. Não cria banco, armazenamento nem automação de e-mail: isso entra nas features que usam cada um.

1. Uma issue recebe o label `ia` do dono, o agente implementador abre um PR, e o agente revisor o aprova ou pede correção, em até 3 revisões.
2. Todo o estado do laço é o que o GitHub já registra: autores dos commits, reviews, execuções do CI e labels.
3. Nada chega a um ambiente sem gates verdes. Homologação acompanha `develop`, produção acompanha `master`, e o merge é sempre humano.
4. Tudo usa a claude-code-action e os recursos do GitHub e do Railway como vêm, configurados, sem orquestrador próprio.

**O que é caro errar:** a identidade de quem faz commit (D1). Os PRs mergeados antes de uma correção ficam sem métrica para sempre, porque o histórico do Git não é reescrito. Logo atrás vem o gatilho do agente num repositório público (D3).

## Contexto e problema

**Onde o projeto está.** Em construção ativa, com nada no ar. Não há remote no GitHub nem projeto `leafen` no Railway. A janela da F0 no roadmap são os dias 1 e 2 (03 e 04/12/2026), e hoje é o dia 2.

**O que esta peça promete.** Toda feature da versão 1 passa pelo ciclo do PRD §8: spec aprovada → código feito pela IA na nuvem → revisão por outro agente → merge humano → deploy. Esse é o critério de aceite 7 do PRD. A F9 (Métricas, último item do roadmap) gera `docs/metricas.md` no fim lendo o que o GitHub registrou: PRs abertos pela IA, PRs mergeados sem alteração humana e rodadas de correção.

**O que trava sem ela.** A F2 (Conta e marca, dia 3) não começa pelo caminho prometido. O código seria escrito à mão ou por um agente local, e a F9 não teria dados dessas features.

**Por que agora.** Cada feature construída antes do ciclo é uma feature a menos na métrica. Não há número a medir: nada foi construído.

**O que isto reusa.** As skills já instaladas no repositório, que definem o ciclo de dentro: tlc-plan (escreve o plano aprovado de cada feature), tlc-implement (build com verificação) e the-judge (revisão de PR). O spike F1 (pré-triagem, em paralelo) fica fora.

## Como saberemos que funcionou

| O que observar | Meta | Como medir |
|---|---|---|
| Uma issue trivial faz o ciclo inteiro sem ninguém escrever código | Até o fim de 04/12: homologação e produção no ar com o código dela | O PR da issue tem só commits de `claude[bot]` e o veredito de aprovação do revisor; os deploys aparecem no Railway |
| A trilha da F9 existe desde o primeiro PR | Todo PR do agente identificável pelo autor dos commits | Listar os autores dos commits do PR da issue de prova |

**Sinais de que está dando errado:**

- Às 18h de 04/12 o agente ainda não abriu nenhum PR. Cortar então nesta ordem: produção (vai para 05/12) e depois os hooks locais. CI, Implementador e Revisor não saem.
- Algum commit do agente aparece com outro autor que não `claude[bot]`.

## Escopo

**Dentro**

- Repositório público `leafen` no GitHub, com o histórico e as skills versionados, e o lar das specs `.specs/` criado
- App Next.js + TypeScript vazio e os gates de qualidade no CI
- Hooks locais do Claude Code
- Agente implementador e agente revisor no GitHub Actions
- Homologação e produção no Railway

**Fora**

| Deixado de fora | Por quê / onde entra |
|---|---|
| Postgres | F2 (Conta e marca), a primeira feature que grava dados |
| Cloudflare R2 (armazenamento das fotos) | F3 (Trabalho e upload) |
| n8n | F7 (Aviso por n8n) |
| MCP do Stitch (telas desenhadas) | A primeira feature com tela desenhada |
| Script de métricas | F9; esta fundação só garante que os dados que ele lê existam |
| Hooks no Cursor e no Windsurf | Lá as regras valem pelo `AGENTS.md`; o CI é a autoridade para todos |
| Spike F1 | Corre em paralelo, com o próprio ADR |

**Não muda:** `AGENTS.md` (segue canônico), `CLAUDE.md` (segue sendo ponteiro), `.gitignore` (nenhuma regra sai).

## Como funciona

### Visão geral

```mermaid
flowchart LR
  D[cdpfernando] -->|label ia| I[Issue]
  I --> IMP[Implementador]
  IMP -->|PR como claude bot| PR[PR para develop]
  PR --> CI[Gates no CI]
  CI -->|vermelho, até 3 correções| IMP
  CI -->|verde| REV[Revisor]
  REV -->|pede mudanças, revisões 1 e 2| IMP
  REV -->|aprova| D2[cdpfernando faz merge]
  D2 --> H[Homologação]
  H -->|PR develop para master, merge humano| P[Produção]
```

- O label aplicado pelo dono é o único gatilho do agente (D3).
- As setas de volta ao Implementador são as rodadas de correção (D5). São encadeadas pelo próprio fluxo, não por eventos comuns (D4).
- As setas para os ambientes só existem com o CI verde (D7).

### Ciclo de vida

O registro deste desenho é o PR do agente. Ele tem três escritores: Implementador, Revisor e o dono.

```mermaid
stateDiagram-v2
  [*] --> Aberto: claude[bot] abre o PR
  Aberto --> CorrigindoCI: CI vermelho, falha 1 a 3
  CorrigindoCI --> Aberto: claude[bot] faz commit
  Aberto --> EmRevisao: CI verde
  EmRevisao --> Corrigindo: revisor pede mudanças, revisão 1 ou 2
  Corrigindo --> Aberto: claude[bot] faz commit
  EmRevisao --> Aprovado: revisor aprova
  Aberto --> PrecisaHumano: 4ª falha de CI
  EmRevisao --> PrecisaHumano: 3ª revisão sem aprovação
  Aberto --> Humano: commit de outro autor
  EmRevisao --> Humano: commit de outro autor
  CorrigindoCI --> Humano: commit de outro autor
  Corrigindo --> Humano: commit de outro autor
  Aprovado --> Humano: commit de outro autor
  PrecisaHumano --> Humano
  Aprovado --> Mergeado: cdpfernando faz o merge
  Humano --> Mergeado: cdpfernando faz o merge
  Mergeado --> [*]
```

`Mergeado` sem passar por `Humano` é o que a F9 conta como "mergeado sem alteração humana". Um commit de outro autor leva a `Humano` de qualquer estado antes do merge. `PrecisaHumano` é o label `revisao-humano` no PR, e `Humano` é a presença de um commit de outro autor; nenhum dos dois tem registro próprio além disso (D4).

### Vocabulário

| Termo | Significa |
|---|---|
| **gates** | O comando único que roda Biome, `tsc --noEmit`, Vitest e Playwright a 360 px |
| **rodada** | Uma volta automática do Implementador sobre o mesmo PR, por falha de CI ou por pedido do revisor |
| **plano aprovado** | A spec de uma feature, como o PRD §8 a chama: o `plan.md` em `.specs/features/<feature>/`, escrito pela skill tlc-plan, com a linha `Approved` que registra a data e as palavras de aprovação do dono |
| **`revisao-humano`** | Label que encerra o laço automático de um PR ou de uma issue |
| **F0 a F9** | As features da versão 1, numeradas em `docs/ROADMAP.md`; cada uma é explicada aqui onde aparece |

### Alternativa mais pesada

Um orquestrador próprio (um app GitHub próprio, ou um fluxo n8n com banco) que guarda rodadas e métricas ao vivo.

- **Por que não agora:** o PRD §8 decidiu que as métricas são geradas uma vez, no fim (14/12), a partir do que o GitHub já registra.
- **Quando ela ganha:** se as métricas precisarem aparecer durante a construção, ou se mais de um fornecedor de agente entrar no laço.
- **O que este desenho não aguenta:** um laço com estado que o GitHub não registra, como orçamento de tokens por PR ou fila entre issues. Isso forçaria a troca.

## Decisões-chave

Estas são as decisões difíceis de desfazer. As fatias citam cada uma pelo código.

| | Decisão | Fatias afetadas |
|---|---|---|
| D1 | Só o implementador é `claude[bot]` | Implementador, Revisor |
| D2 | Revisor com identidade própria | Revisor |
| D3 | Só o dono aciona o agente | Repositório, Implementador |
| D4 | Estado do laço só no GitHub | Implementador, Revisor |
| D5 | Três rodadas e depois `revisao-humano` | Implementador, Revisor |
| D6 | Gates únicos com o CI como autoridade | Gates, Hooks |
| D7 | Nada sobe sem gates verdes | Repositório, Railway |

### D1 — Só o implementador é `claude[bot]`

**Regra.** Só o agente implementador faz commits como `claude[bot]`, e qualquer outro autor de commit é humano. Um PR "mergeado sem alteração humana" é um PR cujos commits são todos de `claude[bot]`.

**Consequência.** O trabalho local (spec, design, roadmap) fica com o autor humano, mesmo com o trailer `Co-Authored-By`, e fica fora dessa métrica. Confirmado pelo dono em 04/12.

### D2 — Revisor com identidade própria

**Regra.** O revisor publica como `github-actions[bot]`, nunca como `claude[bot]`. Ele julga pelo `AGENTS.md` e pelos critérios do plano aprovado da feature.

**Consequência.** A aprovação do revisor é uma review de outro autor, o que torna literal o "agente separado" do PRD §8.

**Cuidado.** O padrão da claude-code-action é usar `claude[bot]` para tudo. Não copiar esse padrão no revisor: o autor de um PR não aprova o próprio PR.

### D3 — Só o dono aciona o agente

**Regra.** O agente só roda quando cdpfernando aplica o label `ia` a uma issue que aponta para um `plan.md` com a linha `Approved`. Abrir ou comentar uma issue nunca aciona o agente.

**Consequência.** A conta de IA é o token da assinatura Claude, nunca uma chave de API cobrada por uso, e a F9 usa como custo o total do painel. Confirmado pelo dono em 04/12.

### D4 — Estado do laço só no GitHub

**Regra.** As rodadas são contadas a partir de reviews, execuções do CI, autores dos commits e labels. Nenhum arquivo, banco ou variável guarda o laço.

**Consequência.** A F9 conta rodadas com a mesma leitura que o laço usa.

**Cuidado.** Ações feitas com o `GITHUB_TOKEN` não disparam outros workflows. As exceções são `workflow_dispatch` e `repository_dispatch`. Cada rodada é encadeada explicitamente; uma review ou um label do revisor sozinho não move nada.

### D5 — Três rodadas e depois `revisao-humano`

**Regra.** Por PR, o revisor faz no máximo 3 revisões, e só as 2 primeiras despacham uma rodada; a 3ª sem aprovação encerra. O CI dispara no máximo 3 rodadas de correção; a 4ª falha encerra. Ao encerrar, o PR recebe `revisao-humano` e o laço para. Um commit humano no PR também para o laço daquele PR, definitivamente.

**Consequência.** Confirmado pelo dono em 04/12. Um PR que você toca é seu até o merge.

### D6 — Gates únicos com o CI como autoridade

**Regra.** O hook local e o CI rodam o mesmo comando de gates, e só o CI decide o merge. Conventional Commits é conferido no CI.

**Consequência.** Os commits de `claude[bot]` não passam pelos hooks locais e são julgados pelo mesmo padrão.

### D7 — Nada sobe sem gates verdes

**Regra.** Homologação faz deploy de `develop` e produção faz deploy de `master`, ambos só depois que todos os workflows do commit passam. `master` só recebe PR vindo de `develop`. O merge feito por cdpfernando é a aprovação humana.

**Consequência.** Não se exige review aprovada nos PRs que o próprio dono abre, como `develop` → `master`.

## Em aberto

Itens que precisam de alguém antes de a fundação ir ao ar. O dono de todos é cdpfernando (dono do projeto).

| Item | Situação | Bloqueia | Onde |
|---|---|---|---|
| Se cada ambiente de um mesmo projeto Railway acompanha uma branch diferente | Verificado em 06/12/2026 (Railway Docs, "Isolate staging and production", via Context7): cada serviço em cada ambiente tem a própria branch de gatilho; um projeto basta (AD-021) | Nada | [Railway](#railway) |
| Se o `GITHUB_TOKEN` pode aprovar PRs com a configuração do repositório | Não verificado; a regra do autor que não aprova o próprio PR também é citada de memória | Nada: um default assumido cobre os dois casos | D2 |

## Fatias

| Fatia | Entrega | Status |
|---|---|---|
| [Repositório](#repositório) | `leafen` público no GitHub com `develop` e `master` protegidos | clara — 2 defaults assumidos |
| [Gates](#gates) | App Next.js vazio e os gates rodando no CI | clara |
| [Implementador](#implementador) | Issue com label `ia` vira PR de `claude[bot]` para `develop`; rodadas de CI e de revisão | clara — 1 default assumido |
| [Revisor](#revisor) | Review por PR e laço de correção até 3 rodadas | clara — 2 defaults assumidos |
| [Railway](#railway) | Projeto com homologação e produção | clara — go-live aguarda a conferência da branch por ambiente |
| [Hooks](#hooks) | Hooks do Claude Code versionados | clara — 1 default assumido |

**Ordem:** Repositório → Gates → Implementador → Revisor → Railway → Hooks. Railway pode começar logo depois de Gates, em paralelo com Implementador. Hooks vêm por último, porque o CI já garante o que eles garantem. No corte por prazo, sai primeiro o go-live de produção e depois Hooks.

**Deixado para a spec:** nomes de workflows e jobs, texto dos comentários do agente, modelo e limite de turnos do agente, versões das bibliotecas (conferidas na documentação atual na hora, como pede o PRD §9).

---

### Repositório

> **Entrega:** o repositório público `leafen` no GitHub, com o histórico atual, as skills de `.claude/`, `.cursor/` e `.windsurf/` e o lock de `.agents/` versionados, `.specs/` criado e as duas branches protegidas.
> **Status:** clara — 2 defaults assumidos · **Aplica:** D3 (Só o dono aciona o agente), D7 (Nada sobe sem gates verdes) · **Depende de:** nada

**Comportamento**

| Situação | O que acontece |
|---|---|
| Push direto em `develop` ou `master` | Recusado. Só entra por PR com os gates verdes. |
| PR para `master` vindo de outra branch que não `develop` | Recusado. |
| PR de fork | Nenhum workflow recebe segredos (padrão do GitHub Actions para `pull_request`), e o agente não roda. |
| Issue aberta por terceiro | Fica como issue comum; sem o label `ia`, não tem efeito. |

**Em aberto — defaults assumidos**

1. Branch padrão do repositório. **Default: `develop`.** Assim as issues viram PRs contra `develop` sem configuração por issue.
2. Labels criados de saída. **Default: `ia` e `revisao-humano`.** São os dois que o laço lê.

---

### Gates

> **Entrega:** o app Next.js (App Router) + TypeScript com pnpm, uma página inicial mínima e os gates rodando no CI em todo PR e em todo push para `develop` e `master`.
> **Status:** clara · **Aplica:** D6 (Gates únicos com o CI como autoridade) · **Depende de:** Repositório

**Comportamento**

| Situação | O que acontece |
|---|---|
| Qualquer gate vermelho | O check do PR falha, o merge fica bloqueado e nenhum deploy acontece. |
| Mensagem de commit fora de Conventional Commits | O check falha, inclusive para commits de `claude[bot]`. |
| Playwright | Roda a 360 px de largura contra o app construído, começando por um teste da página inicial. |

---

### Implementador

> **Entrega:** o workflow que, no label `ia`, roda o agente com a skill tlc-implement sobre o plano aprovado da issue e abre um PR para `develop` como `claude[bot]`. Ele também acompanha o fim do CI nos PRs de `claude[bot]`, conta as falhas e roda as rodadas de correção, e roda as rodadas que o Revisor despacha.
> **Status:** clara — 1 default assumido · **Aplica:** D1 (Só o implementador é `claude[bot]`), D3 (Só o dono aciona o agente), D4 (Estado do laço só no GitHub), D5 (Três rodadas e depois `revisao-humano`) · **Depende de:** Gates

**Comportamento**

| Situação | O que acontece | Resposta |
|---|---|---|
| Label `ia` aplicado por cdpfernando; a issue aponta para um plano aprovado | O agente cria uma branch `feature/*` (PRD §8), implementa e abre o PR para `develop`. | Comentário na issue com o link do PR |
| Label aplicado por outra pessoa | Nada roda. | Nenhuma |
| Issue sem plano aprovado | Nada é criado. | Comentário: a issue precisa apontar para um `plan.md` com `Approved` |
| Label aplicado de novo numa issue com PR aberto | Nenhum segundo PR. | Comentário com o link do PR existente |
| O agente falha ou estoura o tempo | Nenhum PR; a issue recebe `revisao-humano`. | Comentário com o link da execução |
| CI vermelho num PR de `claude[bot]`, falha 1 a 3 | O agente roda de novo com o log da falha. Na 4ª falha o PR recebe `revisao-humano`. | Commits novos no mesmo PR |

**Contrato**

Entradas, todas consumidas por este workflow: o label `ia` numa issue; o fim de uma execução de CI vermelha num PR de `claude[bot]`; e o despacho de rodada do Revisor, com o número do PR e a review.

**Em aberto — defaults assumidos**

1. Duas issues com label ao mesmo tempo. **Default: uma execução por issue, em paralelo.** Um conflito entre os PRs vira trabalho humano no merge.

---

### Revisor

> **Entrega:** o workflow que revisa cada PR para `develop` com a skill the-judge e despacha as rodadas de correção.
> **Status:** clara — 2 defaults assumidos · **Aplica:** D1 (Só o implementador é `claude[bot]`), D2 (Revisor com identidade própria), D4 (Estado do laço só no GitHub), D5 (Três rodadas e depois `revisao-humano`) · **Depende de:** Implementador

**Comportamento**

| Situação | O que acontece | Resposta |
|---|---|---|
| PR de `claude[bot]` com os gates verdes | Revisão contra o `AGENTS.md` e os critérios do plano. | Review `APPROVE` ou `REQUEST_CHANGES` de `github-actions[bot]` |
| Pedido de mudanças na revisão 1 ou 2 | O Implementador é despachado com a review (D4). | Commits novos e, depois deles, nova revisão |
| 3ª revisão sem aprovação | O laço para. | Label `revisao-humano` |
| Commit de outro autor no PR | O laço para naquele PR, definitivamente. | Nenhuma rodada a mais |
| PR aprovado | Aguarda o merge de cdpfernando. | PR verde e aprovado |

**Alternativas consideradas**

- Revisor de outro fornecedor (Codex, por exemplo) — ganha se a apresentação precisar mostrar dois modelos se revisando. O PRD pede agente separado, não fornecedor separado.

**Em aberto — defaults assumidos**

1. PR aberto por cdpfernando (trabalho local). **Default: o revisor roda e comenta, mas nunca despacha o Implementador.** O laço é só para PRs de `claude[bot]`.
2. O `GITHUB_TOKEN` não poder aprovar PRs no repositório. **Default: o veredito do revisor vira um check obrigatório em `develop`, no lugar da review aprovada.** O check só reprova PRs de `claude[bot]`; num PR do dono ele passa com os comentários, como pede D7.

---

### Railway

> **Entrega:** o projeto `leafen` no Railway, com o ambiente homologação acompanhando `develop` e o ambiente produção acompanhando `master`, ambos com deploy automático pelo GitHub e "Wait for CI" ligado.
> **Status:** clara — go-live aguarda a conferência da branch por ambiente · **Aplica:** D7 (Nada sobe sem gates verdes) · **Depende de:** Gates

**Comportamento**

| Situação | O que acontece |
|---|---|
| Merge em `develop` com o CI verde | Homologação faz o deploy. |
| Commit com algum workflow falho | O deploy é pulado. |
| PR `develop` → `master` mergeado | Produção faz o deploy. |
| Workflows sem terminar após 2 horas | O deploy é pulado (limite do Railway). |

**Alternativas consideradas**

- Dois projetos Railway, um por ambiente — ganha se o painel não permitir branches diferentes por ambiente num mesmo projeto. Nenhuma outra decisão muda.

---

### Hooks

> **Entrega:** os hooks do PRD §8 versionados no repositório: na configuração do Claude Code e, para a mensagem de commit, um hook `commit-msg` do git (AD-027).
> **Status:** clara — default decidido em 06/12 (AD-028); plano em `.specs/features/f0-hooks/plan.md` · **Aplica:** D6 (Gates únicos com o CI como autoridade) · **Depende de:** Gates

**Comportamento**

| Situação | O que acontece |
|---|---|
| Edição de arquivo | Formata e linta o arquivo editado. |
| Escrita em `.env*`, `marca/` ou arquivo de imagem | Bloqueada nas ferramentas de arquivo do Claude; `.env.example` liberado; imagem são as extensões de foto do `.gitignore` (AD-029). |
| Commit | Mensagem conferida contra Conventional Commits pelo `commit-msg` do git, em todo commit local, de qualquer ferramenta (AD-027). |
| Abertura de sessão | `.specs/STATE.md` é carregado, se existir. |
| Fim de tarefa com algum gate vermelho | "Pronto" é barrado; os gates rodam só com código mudado desde o último verde (AD-030). |

**Em aberto — defaults assumidos**

1. Hooks dentro do agente da nuvem. **Default: não.** Lá o CI cumpre o mesmo papel, e rodar os gates duas vezes por rodada só gasta minutos de Actions. **Decidido em 06/12 (AD-028):** os hooks do Claude Code ficam desligados na nuvem; o `commit-msg` do git vale lá.

## Referências

- `docs/PRD.md` §8 e §9 — o ciclo, os hooks, as aprovações humanas e a pilha.
- `docs/ROADMAP.md` — escopo e janela da F0, e ordem de corte.
- claude-code-action, `action.yml` e `docs/faq.md` (github.com/anthropics/claude-code-action), lidos em 04/12/2026 — `label_trigger`, `claude_code_oauth_token`, identidade `claude[bot]` e o `github-actions` que não dispara workflows.
- GitHub Docs, "Triggering a workflow", lido em 04/12/2026 — eventos do `GITHUB_TOKEN` não criam execuções, salvo `workflow_dispatch` e `repository_dispatch`; token de app GitHub dispara.
- Railway Docs, "GitHub autodeploys", lido em 04/12/2026 — Wait for CI, workflow falho pula o deploy, limite de 2 horas, branch de gatilho por serviço.
- Citado de memória, não relido: o GitHub recusa a aprovação de um PR pelo próprio autor.
