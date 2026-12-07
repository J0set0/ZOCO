#!/usr/bin/env bash
# ZOCO · Lo que comparten las órdenes del servidor (instalar, actualizar, copia, restaurar, estado y ajustar).
# No se lanza sola: la cargan las demás.
#
# Las variables ZOCO_PRUEBA, ZOCO_ETC, ZOCO_DATOS, ZOCO_SISTEMA, ZOCO_ORDENES, ZOCO_CASA_DE_OBRA, ZOCO_COPIAS, ZOCO_UNIDADES, ZOCO_CADDYFILE,
# ZOCO_PG_SOCKET, ZOCO_PG_PUERTO, ZOCO_PRUEBA_SERVICIOS, ZOCO_PRUEBA_USUARIO y ZOCO_PRUEBA_OBRA solo sirven para probar estas órdenes
# fuera de un servidor de verdad (sin systemd y sin tocar /etc). En un servidor no se ponen.
set -euo pipefail

# Estas órdenes están en dos sitios: en la carpeta del programa (de donde se escriben a mano) y en una copia que solo puede
# cambiar el administrador del servidor (de donde las lanza el servidor por su cuenta). La copia lleva apuntado dónde está el programa.
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "$AQUI/../../raiz" ]; then RAIZ="$(cat "$AQUI/../../raiz")"; else RAIZ="$(cd "$AQUI/../.." && pwd)"; fi
ORDENES="${ZOCO_ORDENES:-/usr/local/lib/zoco}"
PRUEBA="${ZOCO_PRUEBA:-0}"
ETC="${ZOCO_ETC:-/etc/zoco}"
DATOS="${ZOCO_DATOS:-/var/lib/zoco}"
# Lo que solo escribe el administrador del servidor y el programa solo puede leer: cómo va cada actualización y su registro.
SISTEMA="${ZOCO_SISTEMA:-/var/lib/zoco-sistema}"
# El aviso con el que el panel pide una actualización. El programa solo puede dejar este archivo; quien actualiza es el servidor.
SOLICITUD="$DATOS/solicitudes/actualizar"
COPIAS="${ZOCO_COPIAS:-/var/backups/zoco}"
UNIDADES="${ZOCO_UNIDADES:-/etc/systemd/system}"
CADDYFILE="${ZOCO_CADDYFILE:-/etc/caddy/Caddyfile}"
ENV="$ETC/zoco.env"
BD="${ZOCO_BD:-zoco}"
PG_SOCKET="${ZOCO_PG_SOCKET:-/var/run/postgresql}"
SERVICIOS=(zoco-api zoco-trabajador zoco-panel zoco-tienda)
# Dos usuarios sin privilegios, y ninguno es administrador. «zoco» ejecuta el programa y solo puede escribir en sus datos.
# «zoco-obra» es el dueño de la carpeta del programa: baja las versiones y las compila, y no ejecuta nada más.
# Así, aunque alguien llegara a controlar el programa en marcha, no podría cambiar el programa ni las órdenes del servidor.
USUARIO="${ZOCO_PRUEBA_USUARIO:-zoco}"
OBRA="${ZOCO_PRUEBA_OBRA:-zoco-obra}"
CASA_DE_OBRA="${ZOCO_CASA_DE_OBRA:-/var/lib/zoco-obra}"
# En los ensayos solo hay usuarios distintos si el ensayo los nombra.
con_usuarios() { [ "$PRUEBA" != 1 ] || [ -n "${ZOCO_PRUEBA_OBRA:-}" ]; }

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

# Lanza una orden como «zoco-obra», el dueño de la carpeta del programa: es quien baja las versiones y las compila.
como_obra() {
  if con_usuarios; then runuser -u "$OBRA" -- env HOME="$CASA_DE_OBRA" PATH="$PATH" "$@"; else "$@"; fi
}

# Deja cada cosa con su dueño: la carpeta del programa es de «zoco-obra» y los datos son de «zoco».
# En un servidor instalado cuando todo era de «zoco», lo cambia una vez (y se lleva el almacén de paquetes, para no volver a bajarlos).
repartir_propietarios() {
  con_usuarios || return 0
  if [ "$PRUEBA" != 1 ] && ! id "$OBRA" >/dev/null 2>&1; then useradd --system --home-dir "$CASA_DE_OBRA" --shell /usr/sbin/nologin "$OBRA"; fi
  mkdir -p "$CASA_DE_OBRA"
  if [ -d "$DATOS/.local/share/pnpm" ] && [ ! -e "$CASA_DE_OBRA/.local/share/pnpm" ]; then
    mkdir -p "$CASA_DE_OBRA/.local/share"
    mv "$DATOS/.local/share/pnpm" "$CASA_DE_OBRA/.local/share/pnpm"
  fi
  rm -rf "$DATOS/.local/share/pnpm" "$DATOS/.cache/pnpm"
  chown -R "$OBRA": "$CASA_DE_OBRA"; chmod 750 "$CASA_DE_OBRA"
  if [ "$(stat -c %U "$RAIZ")" != "$OBRA" ]; then chown -R "$OBRA": "$RAIZ"; fi
  chown "$USUARIO": "$DATOS"
  if [ -d "$DATOS/archivos" ]; then chown "$USUARIO": "$DATOS/archivos"; fi
}

# Copia las órdenes del servidor a la carpeta que solo escribe el administrador. De ahí las lanza el servidor por su cuenta
# (la copia de cada noche, el vigilante de Caddy y el de las actualizaciones), no de la carpeta del programa.
copiar_ordenes() {
  local destino="$ORDENES/infrastructure/servidor" archivo
  # Solo se copian si son las guardadas en git, tal cual.
  (cd "$RAIZ" && como_obra git diff --quiet HEAD -- infrastructure/servidor) || fallo "las órdenes del servidor que hay en $RAIZ/infrastructure/servidor no son las guardadas en git: alguien las ha cambiado. No se copian. Mira cuáles con:  git -C $RAIZ status"
  mkdir -p "$destino"
  for archivo in "$RAIZ"/infrastructure/servidor/*.sh "$RAIZ"/infrastructure/servidor/*.mjs; do
    install -m 644 "$archivo" "$destino/$(basename "$archivo")"
  done
  printf '%s\n' "$RAIZ" > "$ORDENES/raiz"
  if [ "$PRUEBA" != 1 ]; then chown -R root:root "$ORDENES"; chmod -R go-w "$ORDENES"; fi
}

# Apunta qué versión hay instalada, de qué rama y de qué repositorio, para que el programa lo lea sin tocar su propia carpeta.
apuntar_version() {
  mkdir -p "$SISTEMA"
  ( cd "$RAIZ"
    V_COMMIT="$(como_obra git rev-parse HEAD)" V_FECHA="$(como_obra git log -1 --format=%cI)" \
    V_RAMA="$(como_obra git rev-parse --abbrev-ref HEAD)" V_ORIGEN="$(como_obra git remote get-url origin)" node -e '
      const fs = require("node:fs"), e = process.env, ruta = process.argv[1];
      const dato = { version: JSON.parse(fs.readFileSync(process.argv[2], "utf8")).version, commit: e.V_COMMIT, date: e.V_FECHA, branch: e.V_RAMA, origin: e.V_ORIGEN };
      fs.writeFileSync(ruta + ".parcial", JSON.stringify(dato) + "\n");
      fs.chmodSync(ruta + ".parcial", 0o640);
      fs.renameSync(ruta + ".parcial", ruta);' "$SISTEMA/version.json" "$RAIZ/package.json" )
}

servicios() {
  if [ "$PRUEBA" = 1 ]; then
    # En los ensayos no hay systemd: si el ensayo dice cómo arrancar y parar, se hace así; si no, no se hace nada.
    # (Sin el cerrojo de la actualización: lo que arranca sigue vivo después, y se lo quedaría.)
    if [ -n "${ZOCO_PRUEBA_SERVICIOS:-}" ]; then bash "$ZOCO_PRUEBA_SERVICIOS" "$1" 9>&-; fi
    return 0
  fi
  systemctl "$1" "${SERVICIOS[@]}"
}
# Si hay servicios que arrancar y parar (en un servidor, siempre).
hay_servicios() { [ "$PRUEBA" != 1 ] || [ -n "${ZOCO_PRUEBA_SERVICIOS:-}" ]; }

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

# Deja la base de datos como estaba en una copia (un archivo .dump). Lo que hubiera se pierde: antes hay que haberlo copiado.
restaurar_base_de_datos() {
  pg psql -q -d postgres -c "DROP DATABASE IF EXISTS \"${BD}\" WITH (FORCE)" >/dev/null
  pg psql -q -d postgres -c "CREATE DATABASE \"${BD}\" ENCODING 'UTF8' TEMPLATE template0" >/dev/null
  pg pg_restore --exit-on-error --dbname "$BD" < "$1"
}

poner_clave_de_la_aplicacion() {
  pg psql -v ON_ERROR_STOP=1 -q -d postgres -v clave="$(clave_de_la_aplicacion)" >/dev/null <<'SQL'
ALTER ROLE zoco_app LOGIN PASSWORD :'clave';
SQL
}

# Instala lo que necesita el programa y lo compila, con sus ajustes a la vista (como el usuario «zoco»).
compilar_todo() {
  # Sin NODE_ENV=production: para compilar hacen falta también las herramientas de desarrollo.
  (cd "$RAIZ" && como_obra env -u NODE_ENV CI=1 pnpm install --frozen-lockfile)
  migrar
  poner_clave_de_la_aplicacion
  (cd "$RAIZ" && como_obra env NODE_ENV=production API_URL="$API_URL" ZOCO_URL_PANEL="$ZOCO_URL_PANEL" ZOCO_URL_TIENDA="$ZOCO_URL_TIENDA" pnpm compilar)
}

version_instalada() {
  local numero corte
  numero="$(node -e 'process.stdout.write(require(process.argv[1]).version)' "$RAIZ/package.json")"
  corte="$(cd "$RAIZ" && como_obra git log -1 --format='%h del %cd' --date=format:'%d/%m/%Y %H:%M' 2>/dev/null || true)"
  di "$numero${corte:+ ($corte)}"
}

# Deja en su sitio todo lo que el servidor hace por su cuenta como administrador: la copia de cada noche, volver a unir ZOCO
# a Caddy si alguien cambia su configuración, y actualizar cuando el panel lo pide. Las tres cosas se lanzan desde la copia de
# las órdenes que solo escribe el administrador, no desde la carpeta del programa.
preparar_servidor() {
  repartir_propietarios
  copiar_ordenes
  mkdir -p "$UNIDADES"
  cat > "$UNIDADES/zoco-copia.service" <<UNIDAD
[Unit]
Description=ZOCO · Copia de seguridad
After=postgresql.service

[Service]
Type=oneshot
ExecStart=/bin/bash $ORDENES/infrastructure/servidor/copia.sh
UNIDAD
  cat > "$UNIDADES/zoco-caddy.service" <<UNIDAD
[Unit]
Description=ZOCO · Volver a unir ZOCO a Caddy

[Service]
Type=oneshot
ExecStart=/bin/bash $ORDENES/infrastructure/servidor/caddy.sh
UNIDAD
  preparar_actualizaciones
  apuntar_version
}

# Deja listo el botón «Actualizar» del panel (Configuración › Actualizaciones).
#
# El programa no es administrador del servidor y no puede actualizarse a sí mismo. Lo único que puede hacer es dejar un aviso
# (un archivo vacío, sin nada que venga de la web) en su carpeta de solicitudes. Un vigilante del servidor lo ve y lanza
# «actualizar.sh», que es la misma orden que se escribe a mano. Cómo va y cómo ha terminado se apunta en una carpeta que el
# programa puede leer pero no escribir.
preparar_actualizaciones() {
  mkdir -p "$SISTEMA" "$(dirname "$SOLICITUD")" "$UNIDADES"
  if con_usuarios; then
    # Con el bit de grupo, lo que el administrador escribe ahí lo puede leer el programa sin más pasos.
    chown root:"$(id -gn "$USUARIO")" "$SISTEMA"; chmod 2750 "$SISTEMA"
    chown "$USUARIO": "$(dirname "$SOLICITUD")"; chmod 700 "$(dirname "$SOLICITUD")"
  fi
  AJUSTES_NUEVOS=0
  if ! grep -q '^ZOCO_ACTUALIZAR_SOLICITUD=' "$ENV"; then
    # Un servidor instalado antes de que existiera el botón: el programa tiene que volver a arrancar para enterarse.
    AJUSTES_NUEVOS=1
    cat >> "$ENV" <<AJUSTES

# El botón «Actualizar» del panel: dónde deja el programa el aviso y dónde lee cómo va la actualización.
ZOCO_ACTUALIZAR_SOLICITUD=$SOLICITUD
ZOCO_ACTUALIZAR_ESTADO=$SISTEMA/actualizacion.json
AJUSTES
  fi
  cat > "$UNIDADES/zoco-actualizar.service" <<UNIDAD
[Unit]
Description=ZOCO · Actualizar a la última versión (pedido desde el panel)
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/bin/bash $ORDENES/infrastructure/servidor/actualizar.sh --desde-el-panel
TimeoutStartSec=3600
UNIDAD
  cat > "$UNIDADES/zoco-actualizar.path" <<UNIDAD
[Unit]
Description=ZOCO · Vigila si el panel pide una actualización

[Path]
PathExists=$SOLICITUD
Unit=zoco-actualizar.service

[Install]
WantedBy=multi-user.target
UNIDAD
  if [ "$PRUEBA" != 1 ]; then
    systemctl daemon-reload
    systemctl enable --now zoco-actualizar.path >/dev/null 2>&1 || true
  fi
}

# Apunta cómo va la actualización (estado, paso y mensaje), para que el panel lo enseñe. Lo escribe solo el administrador.
# Los demás datos salen de las variables ACT_… que pone «actualizar.sh».
anotar_actualizacion() {
  ACT_ESTADO="$1" ACT_PASO="$2" ACT_MENSAJE="${3:-}" node -e '
    const fs = require("node:fs"), e = process.env, ruta = process.argv[1], ahora = new Date().toISOString();
    const frase = (e.ACT_MENSAJE || "").trim();
    const dato = {
      state: e.ACT_ESTADO, step: Number(e.ACT_PASO), steps: 5, message: frase ? frase[0].toUpperCase() + frase.slice(1) : null,
      origin: e.ACT_ORIGEN || "terminal", from: e.ACT_DESDE || null, to: e.ACT_HASTA || null,
      versionBefore: e.ACT_VERSION_ANTES || null, versionAfter: e.ACT_VERSION_DESPUES || null,
      startedAt: e.ACT_EMPEZADA || ahora, updatedAt: ahora, finishedAt: e.ACT_ESTADO === "running" ? null : ahora,
    };
    fs.writeFileSync(ruta + ".parcial", JSON.stringify(dato) + "\n");
    fs.chmodSync(ruta + ".parcial", 0o640);
    fs.renameSync(ruta + ".parcial", ruta);' "$SISTEMA/actualizacion.json"
}
