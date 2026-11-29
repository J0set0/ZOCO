#!/usr/bin/env bash
# ZOCO · Arranque completo con una sola orden:  pnpm arrancar
# Levanta los servicios, aplica las migraciones, compila y arranca la API, el trabajador y el panel.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Se ha creado el archivo .env a partir del ejemplo. Cambia las contraseñas antes de usarlo fuera de tu ordenador."
fi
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

echo "5/5 · Arrancando la API, el trabajador y el panel…"
trap 'kill 0' EXIT INT TERM
pnpm --filter @zoco/api iniciar &
pnpm --filter @zoco/worker iniciar &
pnpm --filter @zoco/admin iniciar &
echo
echo "ZOCO está en marcha:"
echo "  Panel ............ http://localhost:3000"
echo "  API .............. http://localhost:${PUERTO_API:-4000}/api/v1/salud"
echo "  Documentación .... http://localhost:${PUERTO_API:-4000}/api/docs"
echo "Pulsa Ctrl+C para pararlo."
wait
