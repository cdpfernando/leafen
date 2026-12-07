# Roadmap

Épicos e features. Cada feature vira uma spec em `.specs/features/<feature>/` e passa pelo ciclo
do PRD §8. O produto está descrito em [PRD.md](PRD.md).

## Versão 1 — galeria de seleção e entrega (03/12 a 13/12/2026)

| Dia | Feature | Entrega |
|---|---|---|
| 1–2 | [x] **F0 Fundação** | Next.js + TypeScript, Biome, Vitest, Playwright; hooks e skills do projeto; CI; Railway homologação (`develop`) e produção (`master`); automação Issue → PR → revisão |
| 1–2 | [ ] **F1 Spike de pré-triagem** | Jev × LLM de visão em ~30 fotos livres: acerto, tempo e custo; decisão registrada em ADR |
| 3 | [ ] **F2 Conta e marca** | Login do fotógrafo; logo e cores como dado |
| 4–5 | [ ] **F3 Trabalho e upload** | Criar trabalho; upload direto ao R2; prévias com orientação corrigida e marca d'água |
| 6 | [ ] **F4 Pré-triagem** | Sinais de desfocada e olhos fechados; filtro para a fotógrafa |
| 7–8 | [ ] **F5 Galeria do cliente** | Link + PIN; seleção com contador e extras; concluir seleção |
| 9 | [ ] **F6 Entrega** | Finais em resolução cheia; download individual e zip |
| 10 | [ ] **F7 Aviso por n8n** | Webhook "seleção concluída" → e-mail |
| 11 | [ ] **F8 Retenção** | Expiração em 90 dias com aviso; folga |
| 12 (14/12) | [ ] **F9 Métricas** | Script que gera `docs/metricas.md` a partir do GitHub + custo total de IA dos painéis — insumo da apresentação |

**Ordem de corte** se o prazo apertar: opcionais → F8 → F7. F4, F5 e F6 nunca saem.

## Opcionais (só com folga)

PWA da tela de seleção; aviso por Telegram; assistente com RAG sobre FAQ e contrato do fotógrafo;
domínio próprio por fotógrafo; feature nova ao vivo na apresentação.

## Depois da versão 1

Cadastro aberto e planos; cobrança de extras; WhatsApp; agenda, contratos e portfólio — sem data.
