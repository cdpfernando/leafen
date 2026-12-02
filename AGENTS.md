# galeria-entrega

Galeria de seleção e entrega de fotos para fotógrafos: o fotógrafo sobe um trabalho, o cliente
escolhe as fotos no celular e recebe as finais. Construída com IA no ciclo inteiro (spec,
código, revisão, CI/CD) — o processo faz parte do produto e fica registrado no repositório.

Nome provisório.

## Mapa

| Onde | O quê |
| --- | --- |
| `docs/` | PRD, roadmap e ADRs |
| `.specs/` | Specs por feature (spec-driven development) |

## Repositório público

Este repositório é aberto. Tudo que identifica um fotógrafo ou um cliente é **dado**, não código:

- Marca de cada fotógrafo (nome comercial, logo, cores, domínio) vive no banco e no
  armazenamento, cadastrada pela aplicação.
- Imagens de exemplo, seed e teste vêm de fontes livres ou são geradas. Fotos de clientes ficam
  só no armazenamento de produção.
- Segredos vivem em variáveis de ambiente (`.env` local, secrets do CI e da hospedagem).

O `.gitignore` bloqueia formatos de foto por padrão; uma imagem que precise ser versionada entra
por exceção explícita (`!caminho`) com a origem anotada.
