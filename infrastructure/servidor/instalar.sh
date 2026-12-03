#!/usr/bin/env bash
# ZOCO · Instalación en un servidor, con una sola orden.
#
#   sudo bash infrastructure/servidor/instalar.sh panel.tuempresa.es tiendas.tuempresa.es tu@correo.es
#
# Deja ZOCO funcionando con https, arrancando solo al encender el servidor y con una copia de seguridad cada noche.
# Sirve para Ubuntu 24.04 y Debian 12 o posteriores. Se puede lanzar más de una vez: no borra nada de lo que ya hay.
# Los pasos, uno a uno y con lo que hay que ver en cada momento, están en docs/DESPLIEGUE.md.
. "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
solo_administrador

DOMINIO_PANEL="${1:-}"; DOMINIO_TIENDAS="${2:-}"; CORREO="${3:-}"
pedir() { local pregunta="$1" valor=""; while [ -z "$valor" ]; do read -r -p "$pregunta: " valor; done; di "$valor"; }
if [ ! -f "$ENV" ]; then
  [ -n "$DOMINIO_PANEL" ] || DOMINIO_PANEL="$(pedir "Dirección del panel, sin https (por ejemplo panel.tuempresa.es)")"
  [ -n "$DOMINIO_TIENDAS" ] || DOMINIO_TIENDAS="$(pedir "Dirección de las tiendas, sin https (por ejemplo tiendas.tuempresa.es)")"
  [ -n "$CORREO" ] || CORREO="$(pedir "Tu correo (lo pide quien da los certificados https, para avisarte si caducan)")"
  for d in "$DOMINIO_PANEL" "$DOMINIO_TIENDAS"; do
    [[ "$d" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || fallo "«$d» no es una dirección válida. Va en minúsculas y sin «https://» ni barras, por ejemplo panel.tuempresa.es"
  done
  [ "$DOMINIO_PANEL" != "$DOMINIO_TIENDAS" ] || fallo "el panel y las tiendas necesitan dos direcciones distintas."
  [[ "$CORREO" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || fallo "«$CORREO» no parece un correo."
fi

# ── 1 · El servidor ───────────────────────────────────────────────────────────
paso "1 de 7 · Comprobando el servidor"
if [ "$PRUEBA" != 1 ]; then
  . /etc/os-release
  case "${ID:-}:${VERSION_ID%%.*}" in
    ubuntu:2[4-9]|ubuntu:[3-9][0-9]|debian:1[2-9]|debian:[2-9][0-9]) ;;
    *) [ "${ZOCO_FORZAR:-0}" = 1 ] || fallo "este instalador está hecho para Ubuntu 24.04 y Debian 12 o posteriores, y este servidor es ${PRETTY_NAME:-otro sistema}." ;;
  esac
  case "$RAIZ" in /root/*|/home/*) fallo "ZOCO está en $RAIZ, y ahí el servidor no deja que arranque solo. Muévelo a /opt/zoco (sudo mv \"$RAIZ\" /opt/zoco) y lanza esta orden desde allí." ;; esac
  memoria="$(awk '/MemTotal/ { print int($2 / 1024) }' /proc/meminfo)"
  disco="$(df -Pm "$(dirname "$RAIZ")" | awk 'NR == 2 { print int($4 / 1024) }')"
  di "Memoria: ${memoria} MB. Disco libre: ${disco} GB."
  if [ "${ZOCO_FORZAR:-0}" != 1 ]; then
    [ "$memoria" -ge 1700 ] || fallo "este servidor tiene ${memoria} MB de memoria y ZOCO necesita al menos 2 GB (4 GB para ir holgado). Amplíalo desde el panel de tu proveedor y vuelve a lanzar esta orden. No se ha tocado nada."
    [ "$disco" -ge 6 ] || fallo "quedan ${disco} GB libres en el disco y ZOCO necesita al menos 6 GB. Amplía el disco y vuelve a lanzar esta orden. No se ha tocado nada."
  fi
  # Compilar el panel y las tiendas pide memoria: en un servidor pequeño y sin intercambio, se le da un archivo de 2 GB.
  if [ "$memoria" -lt 3500 ] && [ "$(swapon --noheadings | wc -l)" = 0 ] && [ ! -e /swapfile ]; then
    di "El servidor tiene ${memoria} MB de memoria: se añade un archivo de intercambio de 2 GB para poder compilar."
    fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
fi
di "Correcto."

# ── 2 · Los programas de los que depende ──────────────────────────────────────
paso "2 de 7 · Instalando PostgreSQL, Redis, Caddy y Node.js (tarda unos minutos la primera vez)"
if [ "$PRUEBA" != 1 ]; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq ca-certificates curl gnupg git postgresql postgresql-contrib redis-server caddy >/dev/null
  if ! command -v node >/dev/null 2>&1 || [ "$(node -p 'Number(process.versions.node.split(".")[0])')" -lt 22 ]; then
    command -v node >/dev/null 2>&1 && di "Este servidor tiene Node.js $(node -v) y ZOCO necesita el 22: se actualiza. Lo que ya use Node.js seguirá funcionando con el nuevo."
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
    apt-get install -y -qq nodejs >/dev/null
  fi
  command -v pnpm >/dev/null 2>&1 || npm install -g --silent "pnpm@$(node -p 'require(process.argv[1]).packageManager.split("@")[1]' "$RAIZ/package.json")"
  systemctl enable --now postgresql redis-server >/dev/null 2>&1
  id zoco >/dev/null 2>&1 || useradd --system --home-dir "$DATOS" --shell /usr/sbin/nologin zoco
fi
for programa in node pnpm psql pg_dump pg_restore git curl; do command -v "$programa" >/dev/null 2>&1 || fallo "falta «$programa» después de instalar."; done
di "Node.js $(node -v), pnpm $(pnpm -v), $(psql --version | awk '{ print $1, $3 }')."

# ── 3 · Carpetas y ajustes ────────────────────────────────────────────────────
paso "3 de 7 · Preparando las carpetas y los ajustes"
mkdir -p "$ETC" "$DATOS/archivos" "$COPIAS" "$UNIDADES"
chmod 700 "$COPIAS"
# Un puerto está libre si nadie contesta en él.
libre() { ! (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
puerto_libre() { local p="$1"; while ! libre "$p"; do p=$((p + 1)); done; di "$p"; }
azar() { node -e 'process.stdout.write(require("node:crypto").randomBytes(Number(process.argv[1])).toString("base64url"))' "$1"; }
if [ -f "$ENV" ]; then
  di "Ya había ajustes en $ENV: se respetan (claves, direcciones y código de instalación)."
else
  codigo="$(node -e 'const { randomInt } = require("node:crypto"), l = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; process.stdout.write(Array.from({ length: 12 }, () => l[randomInt(l.length)]).join("").replace(/(.{4})(.{4})(.{4})/, "$1-$2-$3"))')"
  puerto_api="$(puerto_libre 4000)"; puerto_panel="$(puerto_libre 3000)"; puerto_tienda="$(puerto_libre 3100)"
  ip="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{ for (i = 1; i < NF; i++) if ($i == "src") { print $(i + 1); exit } }' || true)"
  case "$ip" in 10.*|192.168.*|172.1[6-9].*|172.2[0-9].*|172.3[01].*|127.*|"") ip="$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)" ;; esac
  umask 077
  cat > "$ENV" <<AJUSTES
# ZOCO · Ajustes de esta instalación. Los escribió instalar.sh. No los subas a ningún sitio: llevan las claves.
# Para cambiar uno: sudo bash $RAIZ/infrastructure/servidor/ajustar.sh NOMBRE valor
NODE_ENV=production

# Base de datos y colas. La aplicación entra con un usuario que no puede saltarse la separación entre organizaciones.
DATABASE_URL_APP=postgresql://zoco_app:$(azar 24)@127.0.0.1:$(puerto_de_postgres)/${BD}
REDIS_URL=${ZOCO_REDIS_URL:-redis://127.0.0.1:6379}

# Puertos, solo dentro del servidor: desde internet se entra por Caddy, con https.
ZOCO_ESCUCHA=127.0.0.1
PUERTO_API=${puerto_api}
PUERTO_PANEL=${puerto_panel}
PUERTO_TIENDA=${puerto_tienda}
API_URL=http://127.0.0.1:${puerto_api}

# Direcciones públicas.
ZOCO_URL_PANEL=https://${DOMINIO_PANEL}
ZOCO_URL_TIENDA=https://${DOMINIO_TIENDAS}
# Adónde deben apuntar los dominios propios de las tiendas.
ZOCO_TIENDAS_IP=${ip}
ZOCO_TIENDAS_DESTINO=${DOMINIO_TIENDAS}

# Secreto del que salen las claves internas. Si se pierde, no se pueden leer las claves de pago guardadas: va en cada copia.
ZOCO_SECRETO=$(azar 48)
# Código que pide el panel una sola vez, al crear la primera cuenta.
ZOCO_CODIGO_INSTALACION=${codigo}

# Fotos y archivos de descarga: en una carpeta del servidor, fuera de lo público.
ZOCO_ALMACEN=local
ZOCO_CARPETA_DE_ARCHIVOS=${DATOS}/archivos

# Correo saliente. Sin SMTP_URL, ZOCO no envía correos y lo avisa. Ejemplo: smtp://usuario:clave@servidor.de.correo:587
SMTP_URL=
CORREO_REMITENTE="ZOCO <no-responder@${DOMINIO_PANEL}>"

# Certificados https y copias.
ZOCO_CORREO_CERTIFICADOS=${CORREO}
ZOCO_COPIAS_DIAS=14
AJUSTES
  umask 022
fi
cargar_ajustes
DOMINIO_PANEL="${ZOCO_URL_PANEL#https://}"; DOMINIO_TIENDAS="${ZOCO_URL_TIENDA#https://}"
if [ "$PRUEBA" != 1 ]; then
  chown root:zoco "$ETC" "$ENV"; chmod 750 "$ETC"; chmod 640 "$ENV"
  chown -R zoco:zoco "$DATOS" "$RAIZ"
fi
di "Ajustes en $ENV. Archivos en $DATOS/archivos. Copias en $COPIAS."

# ── 4 · La base de datos ──────────────────────────────────────────────────────
paso "4 de 7 · Creando la base de datos"
if [ "$(pg psql -tA -d postgres -c "SELECT 1 FROM pg_database WHERE datname = '${BD}'")" = 1 ]; then
  di "La base de datos «${BD}» ya existe: se conserva y se le aplican las novedades."
else
  pg psql -q -d postgres -c "CREATE DATABASE \"${BD}\" ENCODING 'UTF8' TEMPLATE template0" >/dev/null
  di "Base de datos «${BD}» creada."
fi

# ── 5 · El programa ───────────────────────────────────────────────────────────
paso "5 de 7 · Instalando y compilando ZOCO (es el paso más largo: entre 5 y 15 minutos)"
compilar_todo >"$DATOS/instalacion.log" 2>&1 || { tail -n 40 "$DATOS/instalacion.log" >&2; fallo "la compilación ha fallado. El detalle completo está en $DATOS/instalacion.log"; }
di "Compilado. Versión $(version_instalada)."

# ── 6 · Arranque automático, https y copia nocturna ───────────────────────────
paso "6 de 7 · Dejándolo en marcha: arranque automático, https y copia de cada noche"
NODE="$(command -v node)"
usuario_de_servicio() { if [ "$PRUEBA" = 1 ]; then id -un; else di zoco; fi; }
servicio() { # nombre, descripción, carpeta, orden
  cat > "$UNIDADES/$1.service" <<UNIDAD
[Unit]
Description=ZOCO · $2
After=network-online.target postgresql.service redis-server.service
Wants=network-online.target

[Service]
User=$(usuario_de_servicio)
WorkingDirectory=$RAIZ/$3
EnvironmentFile=$ENV
ExecStart=$4
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectHome=true

[Install]
WantedBy=multi-user.target
UNIDAD
}
servicio zoco-api "API" apps/api "$NODE dist/main.js"
servicio zoco-trabajador "Trabajador de tareas" apps/worker "$NODE dist/main.js"
servicio zoco-panel "Panel" apps/admin "$NODE node_modules/next/dist/bin/next start -H 127.0.0.1 -p \${PUERTO_PANEL}"
servicio zoco-tienda "Tiendas" apps/tienda "$NODE node_modules/next/dist/bin/next start -H 127.0.0.1 -p \${PUERTO_TIENDA}"
cat > "$UNIDADES/zoco-copia.service" <<UNIDAD
[Unit]
Description=ZOCO · Copia de seguridad
After=postgresql.service

[Service]
Type=oneshot
ExecStart=/bin/bash $RAIZ/infrastructure/servidor/copia.sh
UNIDAD
cat > "$UNIDADES/zoco-copia.timer" <<UNIDAD
[Unit]
Description=ZOCO · Copia de seguridad de cada noche

[Timer]
OnCalendar=*-*-* 03:30:00
RandomizedDelaySec=600
Persistent=true

[Install]
WantedBy=timers.target
UNIDAD

# Caddy pone el https. Los sitios de ZOCO van en un archivo aparte, y el Caddyfile del servidor solo lleva una línea que los trae
# y el permiso para los dominios propios. Si el servidor ya tenía otras webs en Caddy, se conservan tal cual: se les añade lo de
# ZOCO, se comprueba que el conjunto es válido y, si no lo es, no se toca nada.
SITIOS="$(dirname "$CADDYFILE")/zoco.caddy"
mkdir -p "$(dirname "$CADDYFILE")"
cat > "$SITIOS" <<CADDY
# ZOCO · el panel, las tiendas y los dominios propios de las tiendas. Lo escribe instalar.sh: no lo cambies a mano.
${DOMINIO_PANEL} {
	encode zstd gzip
	header Strict-Transport-Security "max-age=31536000"
	reverse_proxy 127.0.0.1:${PUERTO_PANEL}
}

${DOMINIO_TIENDAS} {
	encode zstd gzip
	header Strict-Transport-Security "max-age=31536000"
	reverse_proxy 127.0.0.1:${PUERTO_TIENDA}
}

https:// {
	tls {
		on_demand
	}
	encode zstd gzip
	header Strict-Transport-Security "max-age=31536000"
	reverse_proxy 127.0.0.1:${PUERTO_TIENDA}
}
CADDY
chmod 644 "$SITIOS"
CADDY_A_MANO=""
hecho="$(node "$RAIZ/infrastructure/servidor/unir-caddy.mjs" "$CADDYFILE" "$SITIOS" "$PUERTO_API" "${ZOCO_CORREO_CERTIFICADOS:-$CORREO}")"
case "$hecho" in
  igual) ;;
  nuevo|unido)
    if command -v caddy >/dev/null 2>&1 && ! motivo="$(caddy validate --adapter caddyfile --config "$CADDYFILE.con-zoco" 2>&1)"; then
      CADDY_A_MANO="Caddy no da por bueno el resultado: $(printf '%s' "$motivo" | tail -n 1)"
      mv "$CADDYFILE.con-zoco" "$ETC/Caddyfile.propuesto"
    else
      if [ -s "$CADDYFILE" ]; then cp -p "$CADDYFILE" "$CADDYFILE.antes-de-zoco-$(date +%Y%m%d-%H%M%S)"; fi
      # Se escribe encima sin cambiar de archivo, para conservar su dueño y sus permisos.
      cat "$CADDYFILE.con-zoco" > "$CADDYFILE" && rm -f "$CADDYFILE.con-zoco"
      if [ "$hecho" = unido ]; then di "Este servidor ya tenía otras webs en Caddy: se conservan, y se les ha añadido ZOCO. La copia de antes está al lado del Caddyfile."; fi
    fi ;;
  a-mano:*) CADDY_A_MANO="${hecho#a-mano: }" ;;
  *) fallo "no se ha podido preparar la configuración de Caddy: $hecho" ;;
esac
if [ "$PRUEBA" != 1 ]; then
  systemctl daemon-reload
  systemctl enable "${SERVICIOS[@]}" zoco-copia.timer >/dev/null 2>&1
  systemctl restart "${SERVICIOS[@]}"
  systemctl start zoco-copia.timer
  [ -n "$CADDY_A_MANO" ] || { systemctl enable caddy >/dev/null 2>&1; systemctl reload caddy 2>/dev/null || systemctl restart caddy; }
fi
di "Servicios: ${SERVICIOS[*]}. Copia de seguridad: cada noche a las 3:30."

# ── 7 · Comprobación ──────────────────────────────────────────────────────────
paso "7 de 7 · Comprobando que funciona"
if [ "$PRUEBA" = 1 ]; then
  di "(Modo de prueba: los servicios no se arrancan aquí.)"
else
  esperar_a_la_api || { journalctl -u zoco-api -n 30 --no-pager >&2 || true; fallo "la API no contesta. Arriba están sus últimas líneas."; }
  di "La API contesta."
  for d in "$DOMINIO_PANEL" "$DOMINIO_TIENDAS"; do
    apunta="$(getent ahostsv4 "$d" 2>/dev/null | awk '{ print $1; exit }' || true)"
    if [ -z "$apunta" ]; then di "AVISO: «$d» todavía no apunta a ningún sitio. Hasta que no apunte a este servidor (${ZOCO_TIENDAS_IP:-su IP}), no se podrá abrir."
    elif [ -n "${ZOCO_TIENDAS_IP:-}" ] && [ "$apunta" != "$ZOCO_TIENDAS_IP" ]; then di "AVISO: «$d» apunta a $apunta y este servidor es $ZOCO_TIENDAS_IP. Revísalo en el DNS de tu dominio."; fi
  done
fi

cat <<FIN

════════════════════════════════════════════════════════════════
 ZOCO está instalado.  Versión $(version_instalada)

 Panel ................ ${ZOCO_URL_PANEL}
 Tiendas .............. ${ZOCO_URL_TIENDA}/<número de la tienda>
 Código de instalación  ${ZOCO_CODIGO_INSTALACION}
   (lo pide el panel una sola vez, al crear tu cuenta)

 Lo siguiente:
  1. Abre el panel y crea tu cuenta con ese código. Activa el doble paso en Configuración.
  2. Pon el correo saliente (sin él no salen los correos de los pedidos):
       sudo bash $RAIZ/infrastructure/servidor/ajustar.sh SMTP_URL 'smtp://usuario:clave@servidor:587'
  3. Guarda las copias fuera del servidor: están en $COPIAS

 Ver cómo está todo ... sudo bash $RAIZ/infrastructure/servidor/estado.sh
 Actualizar ........... sudo bash $RAIZ/infrastructure/servidor/actualizar.sh
════════════════════════════════════════════════════════════════
FIN
if [ -n "$CADDY_A_MANO" ]; then
  cat <<AVISO

AVISO: ZOCO está instalado y en marcha, pero todavía NO se ve desde fuera.
Este servidor ya tenía otras webs en Caddy ($CADDYFILE) y no se ha podido añadir ZOCO sin riesgo, así que no se ha tocado.
Motivo: $CADDY_A_MANO
Las otras webs siguen funcionando igual. Dile a quien te ayuda con ZOCO este motivo: es un ajuste de un par de líneas.
AVISO
fi
