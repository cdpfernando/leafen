# Project state

## Decisions

| ID | Decision | Rationale | Status | Date |
| --- | --- | --- | --- | --- |
| AD-001 | Commits humanos neste repositório usam o e-mail `19779796+cdpfernando@users.noreply.github.com`; os 2 commits anteriores ao primeiro push foram reescritos com ele | repositório público: o e-mail pessoal ficaria exposto para sempre no histórico. Pergunta: "Antes do primeiro push, o que fazer?" - escolhido "Trocar pelo noreply" | active | 2026-12-04 |
| AD-002 | Branch padrão no GitHub é `develop`; `master` só recebe o que vem de `develop` | issues viram PRs contra `develop` sem configuração por issue (F0, fatia Repositório, default 1). Pergunta: "Branch padrão do repositório?" - escolhido "develop" | active | 2026-12-04 |
| AD-003 | `develop` e `master` são protegidas por rulesets sem nenhum bypass, nem do dono/admin: tudo entra por PR | D7 (nada sobe sem gates verdes) vale para o dono também. Pergunta: "A proteção vale também para você, dono e admin?" - escolhido "Vale para todos" | active | 2026-12-04 |
| AD-004 | PRs entram só por merge commit, em `develop` e em `master`; squash e rebase desligados | o histórico é a evidência da F9 (autores dos commits, D1) e `develop` → `master` nunca diverge. Pergunta: "Que método de merge os PRs usam?" - escolhido "Só merge commit" | active | 2026-12-04 |
| AD-005 | O label que encerra o laço automático chama-se `revisao-humano`, não `precisa-humano`; os labels do laço são `ia` e `revisao-humano`. `docs/PRD.md` §8 e `.design/f0-fundacao.md` passam a usar `revisao-humano` | departure do desenho F0 (default 2 da fatia Repositório) e do PRD §8. Pergunta: "Quais labels o repositório cria de saída? (O laço do agente lê esses nomes exatos.)" - resposta do dono: "ia e revisao-humano" | active | 2026-12-04 |
| AD-006 | Workflows de PRs de fork só rodam com aprovação do dono, para todo contribuidor externo | um PR inocente mergeado não abre a porta para rodar workflows sem aprovação. Pergunta: "PRs de fork num repo público: de quem os workflows precisam da sua aprovação antes de rodar?" - escolhido "Todo contribuidor externo" | active | 2026-12-04 |
| AD-007 | O check `release-guard` roda em `pull_request_target`: o workflow e o script vêm da branch padrão e o código do PR nunca é baixado | com `pull_request` um PR para `master` que edita o workflow ou o script decide o próprio resultado (achado do Verifier da fatia Repositório). Pergunta: "Can I make the change?" - escolhido "pull_request_target (Recommended)" | active | 2026-12-04 |
