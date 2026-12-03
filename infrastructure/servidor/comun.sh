#!/usr/bin/env bash
# ZOCO · Lo que comparten las órdenes del servidor (instalar, actualizar, copia, restaurar, estado y ajustar).
# No se lanza sola: la cargan las demás.
#
# Las variables ZOCO_PRUEBA, ZOCO_ETC, ZOCO_DATOS, ZOCO_COPIAS, ZOCO_UNIDADES, ZOCO_CADDYFILE, ZOCO_PG_SOCKET y ZOCO_PG_PUERTO
# solo sirven para probar estas órdenes fuera de un servidor de verdad (sin systemd y sin tocar /etc). En un servidor no se ponen.
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PRUEBA="${ZOCO_PRUEBA:-0}"
ETC="${ZOCO_ETC:-/etc/zoco}"
DATOS="${ZOCO_DATOS:-/var/lib/zoco}"
COPIAS="${ZOCO_COPIAS:-/var/backups/zoco}"
UNIDADES="${ZOCO_UNIDADES:-/etc/systemd/system}"
CADDYFILE="${ZOCO_CADDYFILE:-/etc/caddy/Caddyfile}"
ENV="$ETC/zoco.env"
BD="${ZOCO_BD:-zoco}"
PG_SOCKET="${ZOCO_PG_SOCKET:-/var/run/postgresql}"
SERVICIOS=(zoco-api zoco-trabajador zoco-panel zoco-tienda)

di() { printf '%s\n' "$*"; }
paso() { printf '\n── %s\n' "$*"; }
fallo() { printf '\nNo se ha podido: %s\n' "$*" >&2; exit 1; }

solo_administrador() {
  [ "$(id -u)" = 0 ] || fallo "esta orden hay que lanzarla como administrador. Escríbela otra vez con «sudo» delante."
}

# Lee los ajustes de la instalación. Sin ellos, ZOCO no está instalado aquí.
cargar_ajustes() {
  [ -f "$ENV" ] || fallo "no encuentro los ajustes en $ENV. ¿Está ZOCO instalado en este servidor? Se instala con «instalar.sh»."
  set -a; . "$ENV"; set +a
}

# El puerto de PostgreSQL: el de la primera instalación en marcha de este servidor.
puerto_de_postgres() {
  if [ -n "${ZOCO_PG_PUERTO:-}" ]; then di "$ZOCO_PG_PUERTO"; return; fi
  local puerto=""
  if command -v pg_lsclusters >/dev/null 2>&1; then puerto="$(pg_lsclusters -h 2>/dev/null | awk '$4 == "online" { print $3; exit }')"; fi
  di "${puerto:-5432}"
}

# Lanza una herramienta de PostgreSQL (psql, pg_dump, pg_restore) como administrador de la base de datos.
# En el servidor entra por el usuario «postgres» del sistema, sin contraseña: no hay ninguna clave de administrador guardada.
pg() {
  local herramienta="$1"; shift
  if [ "$PRUEBA" = 1 ]; then "$herramienta" -h "$PG_SOCKET" -p "$(puerto_de_postgres)" -U postgres "$@"
  else runuser -u postgres -- "$herramienta" -p "$(puerto_de_postgres)" "$@"; fi
}

# Lanza una orden como el usuario «zoco», que es el dueño del programa y no es administrador.
como_zoco() {
  if [ "$PRUEBA" = 1 ]; then "$@"; else runuser -u zoco -- env HOME="$DATOS" PATH="$PATH" "$@"; fi
}

servicios() {
  [ "$PRUEBA" = 1 ] && return 0
  systemctl "$1" "${SERVICIOS[@]}"
}

# Espera a que la API conteste. Devuelve 1 si no lo hace en un minuto.
esperar_a_la_api() {
  local i
  for i in $(seq 1 60); do
    if curl -fsS --max-time 3 "http://127.0.0.1:${PUERTO_API:-4000}/api/v1/salud" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  return 1
}

# Aplica las migraciones de la base de datos como administrador de PostgreSQL (crean usuarios internos, y eso solo lo puede hacer él).
migrar() {
  local url="postgresql://postgres@localhost:$(puerto_de_postgres)/${BD}?host=${PG_SOCKET}"
  if [ "$PRUEBA" = 1 ]; then (cd "$RAIZ/packages/database" && DATABASE_URL="$url" node_modules/.bin/prisma migrate deploy)
  else (cd "$RAIZ/packages/database" && runuser -u postgres -- env HOME=/var/lib/postgresql PATH="$PATH" DATABASE_URL="$url" node_modules/.bin/prisma migrate deploy); fi
}

# La contraseña con la que el programa entra en la base de datos (sale de sus ajustes).
clave_de_la_aplicacion() {
  node -e 'process.stdout.write(decodeURIComponent(new URL(process.argv[1]).password))' "$DATABASE_URL_APP"
}

poner_clave_de_la_aplicacion() {
  pg psql -v ON_ERROR_STOP=1 -q -d postgres -v clave="$(clave_de_la_aplicacion)" >/dev/null <<'SQL'
ALTER ROLE zoco_app LOGIN PASSWORD :'clave';
SQL
}

# Instala lo que necesita el programa y lo compila, con sus ajustes a la vista (como el usuario «zoco»).
compilar_todo() {
  # Sin NODE_ENV=production: para compilar hacen falta también las herramientas de desarrollo.
  (cd "$RAIZ" && como_zoco env -u NODE_ENV CI=1 pnpm install --frozen-lockfile)
  migrar
  poner_clave_de_la_aplicacion
  (cd "$RAIZ" && como_zoco env NODE_ENV=production API_URL="$API_URL" ZOCO_URL_PANEL="$ZOCO_URL_PANEL" ZOCO_URL_TIENDA="$ZOCO_URL_TIENDA" pnpm compilar)
}

version_instalada() {
  local numero corte
  numero="$(node -e 'process.stdout.write(require(process.argv[1]).version)' "$RAIZ/package.json")"
  corte="$(cd "$RAIZ" && como_zoco git log -1 --format='%h del %cd' --date=format:'%d/%m/%Y %H:%M' 2>/dev/null || true)"
  di "$numero${corte:+ ($corte)}"
}
