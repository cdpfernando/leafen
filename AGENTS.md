# leafen

Galeria de seleção e entrega de fotos para fotógrafos: o fotógrafo sobe um trabalho, o cliente
escolhe as fotos no celular e recebe as finais. Construída com IA no ciclo inteiro (spec,
código, revisão, CI/CD) — o processo faz parte do produto e fica registrado no repositório.

## Mapa

| Onde | O quê |
| --- | --- |
| `docs/` | PRD, roadmap, ADRs e dívida técnica (`DIVIDA-TECNICA.md`) |
| `.specs/` | Specs por feature (spec-driven development) |

## Idioma

- **Domínio da aplicação em inglês**: tabelas, colunas, rotas, variáveis de ambiente, campos de
  formulário, tipos, classes e funções. Os termos do glossário do PRD §4 viram nomes em inglês
  (Fotógrafo → `photographer`, Marca → `brand`, Convite → `invite`).
- **Texto de tela em pt-BR**, o que a fotógrafa e o cliente leem.
- **Documentação em português**: PRD, roadmap, desenhos e specs; identificadores citados nela
  aparecem como estão no código.
- Nomes em português anteriores a esta regra (`/api/saude`, ambientes `homologacao` e `producao`
  do Railway) ficam como estão até uma feature decidir renomeá-los.

## Repositório público

Este repositório é aberto. Tudo que identifica um fotógrafo ou um cliente é **dado**, não código:

- Marca de cada fotógrafo (nome comercial, logo, domínio) vive no banco e no
  armazenamento, cadastrada pela aplicação.
- Imagens de exemplo, seed e teste vêm de fontes livres ou são geradas. Fotos de clientes ficam
  só no armazenamento de produção.
- Segredos vivem em variáveis de ambiente (`.env` local, secrets do CI e da hospedagem).

O `.gitignore` bloqueia formatos de foto por padrão; uma imagem que precise ser versionada entra
por exceção explícita (`!caminho`) com a origem anotada.
