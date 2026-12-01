#!/usr/bin/env bash
# ZOCO · Arranque completo con una sola orden:  pnpm arrancar
# Levanta los servicios, aplica las migraciones, compila y arranca la API, el trabajador, el panel y las tiendas.
set -euo pipefail
cd "$(dirname "$0")/.."

# Crea el archivo .env si falta y rellena el secreto y el código de instalación la primera vez.
node scripts/preparar-env.mjs
set -a; . ./.env; set +a

echo "1/5 · Levantando los servicios (base de datos, colas, buscador, analítica y archivos)…"
docker compose up -d --wait

echo "2/5 · Instalando dependencias…"
pnpm install --frozen-lockfile

echo "3/5 · Aplicando las migraciones de la base de datos…"
pnpm migrar
# El usuario de la aplicación recibe su contraseña aquí; la clave se pasa como variable, no escrita en la orden.
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -v clave="$ZOCO_APP_PASSWORD" <<'SQL' >/dev/null
ALTER ROLE zoco_app LOGIN PASSWORD :'clave';
SQL

echo "4/5 · Compilando…"
pnpm compilar

echo "5/5 · Arrancando la API, el trabajador, el panel y las tiendas…"
trap 'kill 0' EXIT INT TERM
pnpm --filter @zoco/api iniciar &
pnpm --filter @zoco/worker iniciar &
pnpm --filter @zoco/admin iniciar &
API_URL="http://localhost:${PUERTO_API:-4000}" pnpm --filter @zoco/tienda iniciar &
echo
echo "ZOCO está en marcha:"
echo "  Panel ............ http://localhost:3000"
echo "  Tiendas .......... http://localhost:3100/<número de la tienda> (solo las publicadas)"
echo "  API .............. http://localhost:${PUERTO_API:-4000}/api/v1/salud"
echo "  Documentación .... http://localhost:${PUERTO_API:-4000}/api/docs"
echo "Si es la primera vez, abre el panel y crea tu cuenta con este código de instalación: ${ZOCO_CODIGO_INSTALACION:-}"
echo "Pulsa Ctrl+C para pararlo."
wait
