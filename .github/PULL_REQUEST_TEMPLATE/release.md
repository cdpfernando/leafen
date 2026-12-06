<!--
Release develop → master. Título: `chore(release): develop → master (<features ou fatias>)`.
Abrir com este modelo: https://github.com/cdpfernando/leafen/compare/master...develop?expand=1&template=release.md
Lista do que sobe: git log --first-parent --oneline origin/master..origin/develop
-->

## O que sobe

<!-- Um item por PR mergeado em develop desde o último release. -->

- #<n> - <título>

## Homologação

- [ ] O deploy de `develop` em `homologacao` está `SUCCESS` no commit `<sha>` (o head deste PR)
- [ ] `https://leafen-homologacao.up.railway.app/api/saude` responde `200` `{"status":"ok"}`
- [ ] Conferido à mão em homologação: <o que foi visto, ou "nada visível nesta release">

## Checks

- [ ] `gates` e `commits` verdes neste PR
- [ ] `release-guard` verde (a origem é `develop`)

## Depois do merge

- [ ] O deploy de `master` em `producao` fica `SUCCESS` no commit do merge (Wait for CI espera o `gates` do push)
- [ ] `https://leafen.up.railway.app/api/saude` responde `200` `{"status":"ok"}`
- [ ] Se o deploy falhar, o anterior segue no ar (healthcheck, AD-023): abrir os logs do deploy no Railway antes de qualquer outro merge em `master`
