#!/usr/bin/env bash
# Gera dist-web/: site estático em /demos/team-dashboard/. Funciona em clone limpo.
# Uso: ./build-web.sh            (dados mock, padrão público)
#      NEXT_PUBLIC_DATA=http NEXT_PUBLIC_API_BASE=http://127.0.0.1:4730/api ./build-web.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
REPO="$ROOT"
WEB="$ROOT/web"
MODE="${NEXT_PUBLIC_DATA:-mock}"

# Arquivos compartilhados são só lidos; as cópias ficam dentro desta demo e são geradas a cada build.
mkdir -p "$WEB/lib/generated"
cp "$REPO/packages/tokens/palettes.css" "$WEB/app/palettes.css"
cp "$REPO/packages/tokens/bootstrap.js" "$WEB/lib/generated/bootstrap.js"
cp "$REPO/packages/tokens/palettes.json" "$WEB/lib/generated/palettes.json"
cp "$REPO/contracts/fixtures/team-dashboard.json" "$WEB/lib/generated/fixture.json"

cd "$WEB"
pnpm install --frozen-lockfile
NEXT_PUBLIC_DATA="$MODE" pnpm build

OUT="${OUT_DIR:-$ROOT/dist-web}"
rm -rf "$OUT"
cp -r "$WEB/out" "$OUT"
echo "$OUT gerado (dados: $MODE)"
