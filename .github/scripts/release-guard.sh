#!/usr/bin/env bash
# release-guard: um PR para master só passa se vier da branch develop deste repositório.
# Entradas: HEAD_REF (branch de origem), HEAD_REPO e BASE_REPO (owner/nome).
# Sai 0 quando aceita e 1 quando recusa.
set -u

if [ "${HEAD_REF:-}" = "develop" ] && [ -n "${BASE_REPO:-}" ] && [ "${HEAD_REPO:-}" = "${BASE_REPO}" ]; then
  echo "release-guard: PR de develop deste repositório - liberado"
  exit 0
fi

echo "release-guard: master só aceita PR de develop deste repositório (origem: ${HEAD_REPO:-?}:${HEAD_REF:-?})" >&2
exit 1
