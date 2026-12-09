# Dívida técnica

O que ficou para depois de forma consciente: o que falta, o risco enquanto falta, e o que fecha o
item. Um item fechado sai da tabela de abertos e vai para a de fechados com o commit ou PR que o
fechou.

## Abertos

| ID | Origem | O que falta | Risco enquanto falta | Fecha quando |
| --- | --- | --- | --- | --- |
| DT-001 | F2, PR #31 (achado F1 da revisão) | Configurar o Railway da F2 em `homologacao` e `producao`: Postgres, `DATABASE_URL`, `SESSION_SECRET`, `INVITES` e o pre-deploy `pnpm db:migrate`; depois provar os critérios 1, 2, 3, 8 e 9 do plano (C1–C3, C8, C9 em `.specs/features/f2-conta-e-marca/checks.md`) | O dono aceitou o merge em `develop` antes disso: o deploy de `homologacao` falha (`next start` sai em `next.config.ts` sem `SESSION_SECRET`; o pre-deploy sai 1 em `scripts/db-migrate.ts` sem `DATABASE_URL`), e pela AD-023 o deploy anterior segue no ar. A F2 não chega a `homologacao` até o item fechar, e `develop` não deve ir para `master` antes disso | Os dois ambientes têm as variáveis e o pre-deploy, o deploy de `homologacao` passa no healthcheck, e a saída de C1 (e depois C2, C3, C8 e C9) está anexada em `checks.md` |
| DT-002 | F3, verificação (AD-043) | Na conta Cloudflare, o bucket `leafen-producao` sem URL pública e com o CORS da porta 1 da F3 só para `https://leafen.up.railway.app`, uma chave de `producao` só nesse bucket, e no `leafen` de `producao` `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` e `R2_BUCKET` (`leafen-producao`), sem `R2_ENDPOINT`; depois provar os critérios 1, 2, 4 e 5 da F3 em `producao` e o critério 3 (isolamento entre as chaves) com `node .specs/features/f3-trabalho-e-upload/verify-f3-live.ts r2 producao` e `... railway producao` | Nenhum enquanto `master` não tem a F3. O PR de `develop` para `master` que levar a F3 sem isso faz o deploy de `producao` falhar (`next start` sai sem as variáveis R2), e pela AD-023 o deploy anterior segue no ar | `verify-f3-live.ts r2 producao` e `railway producao` saem 0, antes do merge da F3 em `master` |

## Fechados

| ID | Fechado em | Como |
| --- | --- | --- |
