# PRD — leafen

Galeria web de seleção e entrega de fotos para fotógrafos, com a identidade visual de cada
fotógrafo, construída com IA no ciclo inteiro de desenvolvimento.

Versão 1: construção de 03/12 a 13/12/2026.

## 1. Problema

Fotógrafos em início de carreira selecionam e entregam fotos com ferramentas de terceiros
(armazenamento genérico + plataformas de galeria por assinatura). Essas ferramentas não carregam
a identidade visual do fotógrafo, deixam as fotos dos clientes sob controle de outra empresa e
custam mais conforme o volume cresce. Uma galeria própria de seleção e entrega, com a marca do
fotógrafo, resolve isso e serve de base para um produto para outros fotógrafos.

## 2. Objetivos da versão 1

1. A fotógrafa sobe um trabalho, o cliente seleciona as fotos no celular e recebe as finais — com
   a marca dela, num trabalho real.
2. A IA faz a **pré-triagem** das fotos antes de o cliente ver.
3. O sistema inteiro nasce e evolui por um **ciclo de desenvolvimento conduzido por IA**, com
   aprovação humana em pontos definidos (ver §8).

## 3. Usuários

| Papel | Quem | Como entra |
|---|---|---|
| Fotógrafo | Dono da conta; primeiro usuário é uma fotógrafa real | E-mail e senha |
| Cliente | Quem contratou o ensaio | Link secreto + PIN, sem conta |

O modelo de dados aceita vários fotógrafos desde o início; cadastro aberto e planos ficam fora da
versão 1 (§7).

## 4. Glossário

- **Fotógrafo**: conta com marca própria (nome comercial e logo).
- **Trabalho**: um ensaio/evento de um cliente; contém as fotos, o tamanho do pacote e o estado.
- **Pacote (N)**: quantidade de fotos incluídas no contrato do trabalho.
- **Prévia**: versão reduzida (≤ 1600 px) com marca d'água, usada na seleção e na pré-triagem.
- **Final**: arquivo em resolução cheia, sem marca d'água, liberado só na entrega.
- **Seleção**: fotos escolhidas pelo cliente; até N são do pacote, acima de N são **extras
  desejadas**.
- **Pré-triagem**: sinais da IA sobre cada foto (desfocada, olhos fechados), apenas sugestivos.
- **Entrega**: liberação das finais para download.

Estados do trabalho: `rascunho` → `em-selecao` → `selecao-concluida` → `entregue` → `expirado`.

## 5. Escopo funcional

### 5.1 Conta e marca do fotógrafo

- Login por e-mail e senha (hash `argon2`, sessão em cookie selado).
- Marca como **dado**: nome comercial e logo, cadastrados na aplicação e guardados no banco.
  Nenhuma marca vive no código.
- As cores da galeria são o tema padrão da aplicação, iguais para todos os fotógrafos na versão 1.
- A galeria do cliente aplica o logo; a marca d'água das prévias é gerada a partir do logo.

### 5.2 Trabalho e upload

- Criar trabalho com nome do cliente, e-mail do cliente, tamanho do pacote (N).
- Upload de muitas fotos grandes **direto do navegador para o armazenamento** (URL pré-assinada),
  sem passar pelo servidor da aplicação.
- Para cada foto: gerar a prévia (≤ 1600 px, orientação corrigida pelos pixels, marca d'água).
- Aceita JPEG e PNG na versão 1.

### 5.3 Pré-triagem com IA

- Para cada prévia, perguntas tipadas: *desfocada?* (sim/não com probabilidade), *alguém de olhos
  fechados?* (sim/não com probabilidade).
- Motor atrás de uma interface única, com duas implementações: **Jev (TypeSafe AI)** — modelo
  discriminatório com respostas tipadas — e **LLM de visão** com saída em JSON schema. O spike F1
  decide qual é o padrão (§9).
- A pré-triagem **só sinaliza**: a fotógrafa vê as marcações, filtra e decide o que publicar.
  Nenhuma foto é escondida ou apagada pela IA.
- Falha do motor não bloqueia o trabalho: a foto fica "sem triagem".

### 5.4 Galeria do cliente

- Link secreto por trabalho + PIN de 6 dígitos; o link vale enquanto o trabalho não expira.
- Grade de prévias pensada para o celular (360 px), visualização ampliada, marcar/desmarcar.
- Contador "X de N". Acima de N, a foto entra como **extra desejada**; o sistema não cobra
  extras (§7), a fotógrafa combina por fora.
- Botão "concluir seleção" → trabalho vai para `selecao-concluida` e dispara o aviso (§5.6).

### 5.5 Entrega

- A fotógrafa vê a seleção (pacote e extras), sobe ou confirma as finais e marca o trabalho como
  `entregue`.
- O cliente baixa as finais pelo mesmo link: uma a uma ou todas (zip).

### 5.6 Aviso por automação (n8n)

- Evento "seleção concluída" → webhook para um fluxo n8n → e-mail para a fotógrafa com o resumo
  (quantas do pacote, quantas extras, link do trabalho).
- Telegram é opcional; WhatsApp fica fora da versão 1.

### 5.7 Retenção

- Fotos de um trabalho entregue são apagadas do armazenamento **90 dias após a entrega**; aviso à
  fotógrafa 7 dias antes. O trabalho passa a `expirado` e mantém só os metadados.
- O arquivo permanente dos originais é responsabilidade da fotógrafa, fora deste sistema.

## 6. Requisitos não funcionais

- **Mobile-first**: toda tela do cliente funciona a 360 px de largura.
- **Privacidade (LGPD)**: fotos de clientes ficam só no armazenamento de produção, com retenção
  limitada; links com PIN e expiração; nada de fotos reais no repositório.
- **Custo**: armazenamento sem cobrança por download (Cloudflare R2); custo de IA por foto medido no
  spike F1 (§9).
- **Repositório público**: ver `AGENTS.md`.

## 7. Fora de escopo (versão 1)

Agenda; CRM e contato com cliente; contratos e orçamentos; financeiro e cobrança, incluindo
cobrança de extras; portfólio e site público; venda de prints; edição de fotos; aplicativo
nativo; cadastro aberto e planos de assinatura; reconhecimento facial; editor de temas; domínio
próprio por fotógrafo (opcional); backup e arquivo permanente dos originais; WhatsApp.

## 8. Ciclo de desenvolvimento com IA

O processo é parte do produto e fica registrado no repositório.

```
spec da feature (humano aprova)
  → tarefas → código + testes (IA, GitHub Actions)
  → gates verdes → PR feature/* → develop
  → revisão por agente separado (padrões do AGENTS.md + critérios de aceite da spec)
  → ajustar → reverificar → revisar   (máx. 3 rodadas; senão label `revisao-humano`)
  → aprovação humana → merge em develop → deploy em homologação
  → PR develop → master (humano aprova) → deploy em produção
```

- **Roadmap e specs** em arquivos: `docs/ROADMAP.md` e `.specs/` (spec-driven development). Cada
  feature aprovada abre uma GitHub Issue que é só gatilho e cartão do quadro — aponta para a spec,
  não repete conteúdo.
- **Onde a IA roda**: local (terminal) para o que pede decisão — spec, design, roadmap; na nuvem
  (GitHub Actions) para implementar tarefas de spec aprovada, corrigir CI e responder revisão.
- **Aprovações humanas**: a spec de cada feature e o merge de cada PR.
- **Hooks**: formatar + lint a cada edição; bloqueio de escrita em `.env*`, `marca/` e arquivos de
  imagem; mensagem de commit em Conventional Commits; carregar `.specs/STATE.md` ao abrir a
  sessão; rodar os gates ao encerrar tarefa e barrar "pronto" com vermelho.
- **MCP**: Stitch (telas desenhadas à mão, trazidas para o código), GitHub (Issues e PRs),
  Railway (deploy).
- **Métricas** em `docs/metricas.md`, geradas **uma vez no fim** (14/12) por um script que lê o
  que o GitHub já registra: PRs abertos pela IA, mergeados sem alteração humana (pelos autores
  dos commits), rodadas de correção de CI e de revisão. Custo de IA entra como um total único,
  tirado dos painéis dos provedores; custo por foto vem do spike F1. Nada é atualizado durante a
  construção.

## 9. Arquitetura

| Peça | Escolha |
|---|---|
| Aplicação | Next.js (App Router) + TypeScript |
| Interface | Tailwind, a partir das telas do Stitch |
| Banco | Postgres (Railway) + Drizzle |
| Autenticação | `argon2` + `iron-session`, feita à mão |
| Armazenamento | Cloudflare R2, upload por URL pré-assinada |
| Imagens | `sharp` (prévia, orientação, marca d'água) |
| IA | Jev (TypeSafe AI) e LLM de visão atrás de uma interface de pré-triagem |
| Automação | n8n (Railway) por webhook |
| Hospedagem | Railway: homologação (`develop`) e produção (`master`) |
| Qualidade | pnpm, Biome, Vitest, Playwright (fluxo completo a 360 px), `tsc --noEmit` |

Bibliotecas e APIs são conferidas na documentação atual na configuração de cada uma.

## 10. Critérios de aceite da versão 1

1. Uma fotógrafa entra, cadastra o logo, cria um trabalho com N = 30 e sobe 50 fotos pelo
   celular ou computador.
2. Cada foto ganha prévia com marca d'água e sinais de pré-triagem; a fotógrafa filtra as
   sinalizadas e publica o trabalho.
3. O cliente abre o link no celular, digita o PIN, vê a galeria com a marca da fotógrafa, marca 32
   fotos, vê "30 de 30 + 2 extras" e conclui a seleção.
4. A fotógrafa recebe o e-mail do n8n, vê a seleção, entrega as finais; o cliente baixa o zip.
5. Um trabalho entregue há mais de 90 dias tem as fotos apagadas do armazenamento.
6. O fluxo 1–4 passa no Playwright a 360 px em homologação.
7. Toda feature da versão 1 passou pelo ciclo da §8, e `docs/metricas.md` mostra os números.

## 11. Em aberto

- Spike F1: qual motor de pré-triagem fica como padrão (acerto, tempo, custo).
- Adicionar uma feature nova **ao vivo** na apresentação, se possível.
- Fluxo atual da primeira fotógrafa (para ajustar §5.4 e §5.5 antes da F5).
