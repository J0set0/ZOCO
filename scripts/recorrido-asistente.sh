#!/usr/bin/env bash
# ZOCO · Recorre el asistente de IA del panel con un navegador de verdad y una IA de mentira que sigue un guion.
# Uso: bash scripts/recorrido-asistente.sh [carpeta_de_capturas]
# Arranca la API y el panel sobre una base de datos recién creada, con una tienda de ejemplo. No sale a internet ni usa ninguna
# clave: lo que se comprueba es lo que hace ZOCO con lo que la IA pide y contesta, no lo bien que contesta un modelo de verdad.
# Necesita PostgreSQL y Redis (ZOCO_PRUEBAS_ADMIN_URL y ZOCO_PRUEBAS_REDIS_URL) y Playwright para Python. Si el código es más nuevo que lo compilado, compila antes.
set -euo pipefail
cd "$(dirname "$0")/.."
CAPTURAS="${1:-/tmp/zoco-recorrido-asistente}"
ADMIN="${ZOCO_PRUEBAS_ADMIN_URL:-postgresql://zoco:zoco@localhost:5432/postgres}"
REDIS_BASE="${ZOCO_PRUEBAS_REDIS_URL:-redis://localhost:6379}"
export ZOCO_PRUEBAS_REDIS_URL="${REDIS_BASE%/}/4"

if [ ! -f apps/api/dist/main.js ] || [ -n "$(find apps/api/src -type f -newer apps/api/dist/main.js -print -quit)" ]; then pnpm --filter ./apps/api compilar >/dev/null; fi
if [ ! -f apps/admin/.next/BUILD_ID ] || [ -n "$(find apps/admin/app apps/admin/componentes -type f -newer apps/admin/.next/BUILD_ID -print -quit)" ]; then pnpm --filter ./apps/admin compilar >/dev/null; fi

ZOCO_PRUEBAS_BD=zoco_recorrido_asistente node apps/api/pruebas/preparar.mjs
redis-cli -u "$ZOCO_PRUEBAS_REDIS_URL" flushdb >/dev/null
BD_APP="$(node -e 'const u=new URL(process.argv[1]);u.username="zoco_app";u.password="zoco_app_pruebas";u.pathname="/zoco_recorrido_asistente";console.log(u.toString())' "$ADMIN")"
BD_RAIZ="$(node -e 'const u=new URL(process.argv[1]);u.pathname="/zoco_recorrido_asistente";console.log(u.toString())' "$ADMIN")"

if curl -s -o /dev/null http://localhost:4104/api/v1/salud || curl -s -o /dev/null http://localhost:3104/ || curl -s -o /dev/null http://127.0.0.1:4197/; then
  echo "Los puertos 4104, 3104 o 4197 están ocupados por otro programa. Ciérralo y vuelve a intentarlo." >&2; exit 1
fi
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
# La IA de mentira: contesta como la API de Anthropic, siguiendo el guion que le manda el recorrido.
(cd apps/api && exec node pruebas/_ia-de-mentira.mjs 4197 >/tmp/zoco-recorrido-asistente-ia.log 2>&1) &
(cd apps/api && exec env DATABASE_URL_APP="$BD_APP" REDIS_URL="$ZOCO_PRUEBAS_REDIS_URL" PUERTO_API=4104 ZOCO_URL_PANEL=http://localhost:3104 ZOCO_URL_TIENDA=http://localhost:3105 ZOCO_SIN_BARRIDO=1 \
  ZOCO_IA_API=http://127.0.0.1:4197 ZOCO_IA_CLAVE=sk-ant-clave-de-pruebas \
  ZOCO_SECRETO="secreto-del-recorrido-de-mas-de-treinta-y-dos-caracteres" ZOCO_ALMACEN=local ZOCO_CARPETA_DE_ARCHIVOS="$(mktemp -d)" S3_ENDPOINT= node dist/main.js >/tmp/zoco-recorrido-asistente-api.log 2>&1) &
(cd apps/admin && exec env API_URL=http://localhost:4104 ZOCO_URL_TIENDA=http://localhost:3105 node node_modules/next/dist/bin/next start -p 3104 >/tmp/zoco-recorrido-asistente-panel.log 2>&1) &
for i in $(seq 1 80); do curl -sf http://localhost:4104/api/v1/salud >/dev/null && curl -sf -o /dev/null http://localhost:3104/entrar && curl -s -o /dev/null http://127.0.0.1:4197/ && break; sleep 0.5; done

rm -rf "$CAPTURAS"
python3 scripts/recorrido-asistente.py http://localhost:3104 http://localhost:4104 http://127.0.0.1:4197 "$CAPTURAS" "$BD_RAIZ"
