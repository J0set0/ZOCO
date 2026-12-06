#!/usr/bin/env bash
# ZOCO · Arranca la API, el panel y la aplicación de las tiendas sobre una base de datos recién creada y hace el recorrido completo con un navegador.
# Uso: bash scripts/recorrido-panel.sh [carpeta_de_capturas]
# Necesita PostgreSQL y Redis (ZOCO_PRUEBAS_ADMIN_URL y ZOCO_PRUEBAS_REDIS_URL) y Playwright para Python. Si el código es más nuevo que lo compilado, compila antes.
set -euo pipefail
cd "$(dirname "$0")/.."
CAPTURAS="${1:-/tmp/zoco-recorrido}"
ADMIN="${ZOCO_PRUEBAS_ADMIN_URL:-postgresql://zoco:zoco@localhost:5432/postgres}"
REDIS_BASE="${ZOCO_PRUEBAS_REDIS_URL:-redis://localhost:6379}"
export ZOCO_PRUEBAS_REDIS_URL="${REDIS_BASE%/}/5"
export ZOCO_CODIGO_INSTALACION="codigo-del-recorrido"
export ZOCO_BANDEJA_DE_PRUEBAS="$(mktemp -d)/correos.jsonl"

# Si el código ha cambiado después de la última compilación, se compila antes: recorrer una versión vieja no prueba nada.
if [ ! -f apps/api/dist/main.js ] || [ -n "$(find apps/api/src -type f -newer apps/api/dist/main.js -print -quit)" ]; then pnpm --filter ./apps/api compilar >/dev/null; fi
if [ ! -f apps/admin/.next/BUILD_ID ] || [ -n "$(find apps/admin/app apps/admin/componentes -type f -newer apps/admin/.next/BUILD_ID -print -quit)" ]; then pnpm --filter ./apps/admin compilar >/dev/null; fi
if [ ! -f apps/tienda/.next/BUILD_ID ] || [ -n "$(find apps/tienda/app apps/tienda/componentes apps/tienda/lib apps/tienda/plantillas apps/tienda/proxy.ts -type f -newer apps/tienda/.next/BUILD_ID -print -quit)" ]; then pnpm --filter ./apps/tienda compilar >/dev/null; fi

ZOCO_PRUEBAS_BD=zoco_recorrido node apps/api/pruebas/preparar.mjs
redis-cli -u "$ZOCO_PRUEBAS_REDIS_URL" flushdb >/dev/null
BD_APP="$(node -e 'const u=new URL(process.argv[1]);u.username="zoco_app";u.password="zoco_app_pruebas";u.pathname="/zoco_recorrido";console.log(u.toString())' "$ADMIN")"

if curl -s -o /dev/null http://localhost:4102/api/v1/salud || curl -s -o /dev/null http://localhost:3102/entrar || curl -s -o /dev/null http://localhost:3105/ || curl -s -o /dev/null http://127.0.0.1:4198/; then
  echo "Los puertos 4102, 3102, 3105 o 4198 están ocupados por otro programa. Ciérralo y vuelve a intentarlo." >&2; exit 1
fi
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
# Para la pantalla de actualizaciones: un «GitHub» de mentira en una carpeta, con el programa en la versión 1.0.0 y dos novedades
# publicadas después. Aquí nadie actualiza nada: el recorrido escribe lo que apuntaría el servidor y mira cómo lo cuenta el panel.
export ZOCO_RECORRIDO_ACTUALIZAR="$(mktemp -d)"
(
  cd "$ZOCO_RECORRIDO_ACTUALIZAR" && mkdir solicitudes sistema
  git init -q --bare -b main origen.git && git clone -q origen.git otra 2>/dev/null
  publicar() { git -C otra add -A && git -C otra -c user.name=Recorrido -c user.email=recorrido@ejemplo.es commit -qm "$1" && git -C otra push -q origin HEAD:main 2>/dev/null; }
  echo '{ "name": "zoco", "version": "1.0.0" }' > otra/package.json; publicar "Primera versión"
  git clone -q origen.git programa
  echo "teléfono" > otra/notas.txt; publicar "Los pedidos se pueden buscar por el teléfono del cliente, además de por su nombre y su correo"
  echo '{ "name": "zoco", "version": "1.1.0" }' > otra/package.json; publicar "Actualizar ZOCO desde el panel, con copia de seguridad antes y vuelta atrás si algo falla"
)
# «exec» hace que lo que se apaga al terminar sea el propio programa, y no una envoltura que lo deje huérfano.
# Un simulador de Stripe, Redsys y GoCardless (no cobra nada ni sale a internet), para conectar y comprobar las claves.
(cd apps/api && exec node pruebas/_pasarelas-de-mentira.mjs 4198 >/tmp/zoco-recorrido-panel-pasarelas.log 2>&1) &
(cd apps/api && exec env DATABASE_URL_APP="$BD_APP" REDIS_URL="$ZOCO_PRUEBAS_REDIS_URL" PUERTO_API=4102 ZOCO_URL_PANEL=http://localhost:3102 ZOCO_URL_TIENDA=http://localhost:3105 \
  ZOCO_STRIPE_API=http://127.0.0.1:4198 ZOCO_REDSYS_PRUEBAS=http://127.0.0.1:4198 ZOCO_GOCARDLESS_PRUEBAS=http://127.0.0.1:4198 ZOCO_SIN_BARRIDO=1 \
  ZOCO_ACTUALIZAR_RAIZ="$ZOCO_RECORRIDO_ACTUALIZAR/programa" ZOCO_ACTUALIZAR_SOLICITUD="$ZOCO_RECORRIDO_ACTUALIZAR/solicitudes/actualizar" ZOCO_ACTUALIZAR_ESTADO="$ZOCO_RECORRIDO_ACTUALIZAR/sistema/actualizacion.json" \
  ZOCO_SECRETO="secreto-del-recorrido-de-mas-de-treinta-y-dos-caracteres" ZOCO_ALMACEN=local ZOCO_CARPETA_DE_ARCHIVOS="$(mktemp -d)" S3_ENDPOINT= node dist/main.js >/tmp/zoco-recorrido-api.log 2>&1) &
(cd apps/admin && exec env API_URL=http://localhost:4102 ZOCO_URL_TIENDA=http://localhost:3105 node node_modules/next/dist/bin/next start -p 3102 >/tmp/zoco-recorrido-panel.log 2>&1) &
# La aplicación de las tiendas, para que el constructor visual enseñe la tienda dentro del panel.
(cd apps/tienda && exec env API_URL=http://localhost:4102 ZOCO_URL_PANEL=http://localhost:3102 ZOCO_URL_TIENDA=http://localhost:3105 node node_modules/next/dist/bin/next start -p 3105 >/tmp/zoco-recorrido-panel-tienda.log 2>&1) &
for i in $(seq 1 60); do curl -sf http://localhost:4102/api/v1/salud >/dev/null && curl -sf -o /dev/null http://localhost:3102/entrar && curl -s -o /dev/null http://localhost:3105/ && break; sleep 0.5; done

rm -rf "$CAPTURAS"
python3 scripts/recorrido-panel.py http://localhost:3102 "$CAPTURAS"
