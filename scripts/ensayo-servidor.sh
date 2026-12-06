#!/usr/bin/env bash
# ZOCO · Ensayo de la instalación en un servidor, sin servidor: comprueba instalar.sh, copia.sh, restaurar.sh, ajustar.sh,
# estado.sh y actualizar.sh de punta a punta, sobre una copia limpia de lo guardado en git.
#
#   sudo bash scripts/ensayo-servidor.sh [carpeta_de_capturas]
#
# Qué hace: baja una copia limpia del repositorio, la instala en una carpeta temporal y en una base de datos aparte (zoco_ensayo),
# arranca los cuatro servicios leyendo sus archivos de systemd (misma carpeta, mismos ajustes y misma orden), pone Caddy delante
# con https (con certificados propios, no de verdad) y recorre el resultado con un navegador. Después hace una copia, cambia datos,
# restaura, cambia un ajuste, y actualiza a una versión nueva y a una que no compila.
#
# Qué NO puede comprobar: systemd arrancando los servicios, los certificados de verdad y la instalación de los paquetes del sistema.
#
# Necesita: PostgreSQL al que se entre como «postgres» por su socket (ZOCO_PG_SOCKET y ZOCO_PG_PUERTO), Redis (ZOCO_REDIS_URL),
# Caddy, Playwright para Python, los puertos 80 y 443 libres y lanzarse como administrador.
set -euo pipefail
cd "$(dirname "$0")/.."
ORIGEN="$PWD"
CAPTURAS="${1:-/tmp/zoco-ensayo-servidor}"
export ZOCO_PG_SOCKET="${ZOCO_PG_SOCKET:-/var/run/postgresql}" ZOCO_PG_PUERTO="${ZOCO_PG_PUERTO:-5432}" ZOCO_REDIS_URL="${ZOCO_REDIS_URL:-redis://127.0.0.1:6379/9}"
D="$(mktemp -d /tmp/zoco-ensayo.XXXXXX)"
export ZOCO_PRUEBA=1 ZOCO_BD=zoco_ensayo ZOCO_ETC="$D/etc" ZOCO_DATOS="$D/datos" ZOCO_COPIAS="$D/copias" ZOCO_UNIDADES="$D/unidades" ZOCO_CADDYFILE="$D/caddy/Caddyfile"
S="$D/zoco/infrastructure/servidor"
sql() { psql -h "$ZOCO_PG_SOCKET" -p "$ZOCO_PG_PUERTO" -U postgres -d "${2:-zoco_ensayo}" -tAc "$1"; }
hechas=0; fallos=0
comprobar() { hechas=$((hechas + 1)); if [ "$1" = "$2" ]; then echo "  bien  $3"; else fallos=$((fallos + 1)); echo "  FALLO $3 (esperaba «$2» y es «$1»)"; fi; }

# Arranca un servicio como lo haría systemd: en su carpeta, solo con las variables de su archivo de ajustes y con su orden.
cat > "$D/lanzar.py" <<'PY'
import os, re, shlex, sys
unidad = open(sys.argv[1]).read()
dato = lambda n: re.search(rf"^{n}=(.*)$", unidad, re.M).group(1)
entorno = {"PATH": os.environ["PATH"]}
for linea in open(dato("EnvironmentFile")):
    linea = linea.strip()
    if not linea or linea.startswith("#"): continue
    n, v = linea.split("=", 1)
    entorno[n] = v[1:-1] if len(v) > 1 and v[0] == v[-1] == '"' else v
orden = [re.sub(r"\$\{(\w+)\}", lambda m: entorno[m.group(1)], p) for p in shlex.split(dato("ExecStart"))]
os.chdir(dato("WorkingDirectory")); os.execve(orden[0], orden, entorno)
PY
parar() { for f in "$D"/*.pid; do [ -f "$f" ] && kill -- -"$(cat "$f")" 2>/dev/null || true; rm -f "$f"; done; sleep 2; }
arrancar() {
  local s
  for s in api trabajador panel tienda; do setsid python3 "$D/lanzar.py" "$D/unidades/zoco-$s.service" > "$D/$s.log" 2>&1 & echo $! > "$D/$s.pid"; done
  # El Caddyfile es el que escribe el instalador, con dos líneas más: certificados hechos por el propio Caddy y sin puerta de administración.
  sed -e "s/^\temail .*/&\n\tlocal_certs\n\tadmin off/" "$D/caddy/Caddyfile" > "$D/Caddyfile.ensayo"
  (cd "$D" && XDG_DATA_HOME="$D/caddy-datos" setsid caddy run --adapter caddyfile --config "$D/Caddyfile.ensayo" > "$D/caddy.log" 2>&1 & echo $! > "$D/caddy.pid")
  ( set -a; . "$D/etc/zoco.env"; set +a; for i in $(seq 1 60); do curl -fs -m 2 "http://127.0.0.1:$PUERTO_API/api/v1/salud" >/dev/null && break; sleep 1; done ); sleep 3
}
limpiar() { parar; sql "DROP DATABASE IF EXISTS zoco_ensayo WITH (FORCE)" postgres >/dev/null 2>&1 || true; }
trap limpiar EXIT
pedir() { curl -sk --noproxy '*' -m 20 "$@"; }

echo "── Unir ZOCO al Caddy de un servidor que ya tiene otras webs (caso a caso)"
U="$ORIGEN/infrastructure/servidor/unir-caddy.mjs"; mkdir -p "$D/union"; echo "# sitios de prueba" > "$D/union/zoco.caddy"
unir() { printf '%s' "$2" > "$D/union/$1"; rm -f "$D/union/$1.con-zoco"; node "$U" "$D/union/$1" "$D/union/zoco.caddy" 4000 jose@ejemplo.es; }
vale() { caddy validate --adapter caddyfile --config "$D/union/$1.con-zoco" 2>&1 | grep -c 'Valid configuration'; }
rm -f "$D/union/vacio"; comprobar "$(node "$U" "$D/union/vacio" "$D/union/zoco.caddy" 4000 jose@ejemplo.es) $(vale vacio)" "nuevo 1" "Sin Caddyfile, se escribe entero"
comprobar "$(unir muestra $'# The Caddyfile is an easy way to configure your Caddy web server.\n:80 {\n\troot * /usr/share/caddy\n\tfile_server\n}\n') $(vale muestra)" "nuevo 1" "El Caddyfile de muestra que trae Caddy se sustituye"
comprobar "$(unir sin-general $'web.ejemplo.test {\n\trespond \"hola\"\n}\n') $(vale sin-general) $(grep -c 'web.ejemplo.test {' "$D/union/sin-general.con-zoco")" "unido 1 1" "Con otras webs y sin bloque general, se añade el bloque y se conservan las webs"
comprobar "$(unir con-general $'{\n\temail otro@ejemplo.es\n\tservers {\n\t\tprotocols h1 h2\n\t}\n}\n\nweb.ejemplo.test {\n\theader X-Sitio {host}\n\trespond \"hola {http.request.uri}\"\n}\n') $(vale con-general) $(grep -c 'email otro@ejemplo.es' "$D/union/con-general.con-zoco") $(grep -c '^{$' "$D/union/con-general.con-zoco")" "unido 1 1 1" "Con bloque general (y bloques dentro), el permiso se mete en él sin abrir otro"
cp "$D/union/con-general.con-zoco" "$D/union/ya-unido"
comprobar "$(node "$U" "$D/union/ya-unido" "$D/union/zoco.caddy" 4000)" "igual" "Si ZOCO ya estaba unido, no cambia nada"
comprobar "$(unir ocupado $'{\n\ton_demand_tls {\n\t\task http://127.0.0.1:9999/otra-cosa\n\t}\n}\nweb.ejemplo.test {\n\trespond \"hola\"\n}\n' | cut -c1-7) $(ls "$D/union" | grep -c 'ocupado.con-zoco')" "a-mano: 0" "Si el servidor ya usa los certificados a demanda para otra cosa, no se toca y se dice"

echo "── Copia limpia de lo guardado en git, e instalación (en un servidor que ya tiene otra web en Caddy)"
mkdir -p "$D/caddy" "$D/otra-web"; echo "La otra web sigue aquí" > "$D/otra-web/index.html"
printf '{\n\temail webmaster@ejemplo.es\n}\n\notra.zoco.test {\n\troot * %s\n\tfile_server\n}\n' "$D/otra-web" > "$D/caddy/Caddyfile"
sql "DROP DATABASE IF EXISTS zoco_ensayo WITH (FORCE)" postgres >/dev/null
git clone -q --bare "$ORIGEN" "$D/origen.git"
git clone -q "$D/origen.git" "$D/zoco"
bash "$S/instalar.sh" panel.zoco.test tiendas.zoco.test jose@ejemplo.es > "$D/instalar.txt" 2>&1 || { tail -n 40 "$D/instalar.txt"; exit 1; }
comprobar "$(grep -c 'ZOCO está instalado' "$D/instalar.txt")" 1 "El instalador termina y lo dice"
comprobar "$(stat -c %a "$D/etc/zoco.env")" 600 "Los ajustes, con las claves, solo los puede leer su dueño"
comprobar "$(systemd-analyze verify "$D"/unidades/*.service "$D"/unidades/*.timer 2>&1 | wc -l)" 0 "systemd da por buenos los ocho archivos de servicio"
comprobar "$(caddy validate --adapter caddyfile --config "$D/caddy/Caddyfile" 2>&1 | grep -c 'Valid configuration')" 1 "Caddy da por buena su configuración"
comprobar "$(grep -c 'otra.zoco.test {' "$D/caddy/Caddyfile") $(grep -c 'tls-allowed' "$D/caddy/Caddyfile") $(grep -c "^import $D/caddy/zoco.caddy$" "$D/caddy/Caddyfile") $(grep -c 'se les ha añadido ZOCO' "$D/instalar.txt")" "1 1 1 1" "La otra web del servidor se conserva, y se le añade ZOCO"
comprobar "$(ls "$D/caddy" | grep -c '^Caddyfile.antes-de-zoco-')" 1 "Antes de tocar el Caddyfile se guarda una copia"
bash "$S/instalar.sh" > "$D/instalar-2.txt" 2>&1
comprobar "$(ls "$D/caddy" | grep -c '^Caddyfile.antes-de-zoco-') $(grep -c 'tls-allowed' "$D/caddy/Caddyfile") $(grep -c 'ZOCO ya estaba' "$D/instalar-2.txt")" "1 1 1" "Lanzado otra vez, no vuelve a tocar el Caddyfile"
comprobar "$(grep -c 'se respetan' "$D/instalar-2.txt")" 1 "Lanzado otra vez, respeta los ajustes y la base de datos que ya había"

echo "── Los servicios en marcha y https delante"
arrancar
set -a; . "$D/etc/zoco.env"; set +a
comprobar "$(pedir "http://127.0.0.1:$PUERTO_API/api/v1/salud" | grep -c '"estado":"bien"')" 1 "La API contesta y llega a la base de datos y a las colas"
escuchan="$(awk 'NR > 1 && $4 == "0A" { print $2 }' /proc/net/tcp | python3 -c "
import sys
puertos = {int(p) for p in sys.argv[1:]}
print(sorted({l.split(':')[0] for l in sys.stdin if int(l.strip().split(':')[1], 16) in puertos}))" "$PUERTO_API" "$PUERTO_PANEL" "$PUERTO_TIENDA")"
comprobar "$escuchan" "['0100007F']" "La API, el panel y las tiendas escuchan solo dentro del servidor (127.0.0.1)"
comprobar "$(pedir -o /dev/null -w '%{http_code} %{redirect_url}' --resolve panel.zoco.test:80:127.0.0.1 http://panel.zoco.test/)" "308 https://panel.zoco.test/" "Quien entra sin https es llevado a https"
comprobar "$(pedir -o /dev/null -w '%{http_code}' --resolve otra-web.test:443:127.0.0.1 https://otra-web.test/)" 000 "Un dominio que no es de ninguna tienda no recibe certificado"
comprobar "$(pedir --resolve otra.zoco.test:443:127.0.0.1 https://otra.zoco.test/)" "La otra web sigue aquí" "La otra web del servidor se sigue viendo como antes"
cabeceras="$(pedir -D - -o /dev/null --resolve panel.zoco.test:443:127.0.0.1 https://panel.zoco.test/instalar | tr -d '\r')"
comprobar "$(echo "$cabeceras" | grep -ci "^strict-transport-security: max-age=31536000$")" 1 "El panel dice al navegador que solo se entra por https"
comprobar "$(echo "$cabeceras" | grep -ci "^content-security-policy: .*frame-src 'self' https://tiendas.zoco.test;.*frame-ancestors 'none'")" 1 "El panel solo deja enmarcar las tiendas, y nadie lo enmarca a él"

echo "── Con un navegador: primera cuenta, tienda, constructor entre dos dominios y una compra"
mkdir -p "$CAPTURAS"
env -u HTTPS_PROXY -u HTTP_PROXY -u https_proxy -u http_proxy NO_PROXY='*' python3 "$ORIGEN/scripts/ensayo-servidor.py" "$ZOCO_CODIGO_INSTALACION" "$CAPTURAS" | tee "$D/navegador.txt" || true
comprobar "$(grep -c 'con fallos: 0' "$D/navegador.txt")" 1 "El recorrido con navegador no tiene fallos"

echo "── Copia de seguridad, y volver a ella"
echo "antes" > "$ZOCO_DATOS/archivos/antes-de-la-copia.txt"
bash "$S/copia.sh" > "$D/copia.txt"
marca="$(ls "$D/copias" | sed -n 's/^zoco-\(.*\)\.dump$/\1/p' | tail -n 1)"
comprobar "$(ls "$D/copias" | grep -c "^zoco-$marca\.\(dump\|archivos\.tar\.gz\|ajustes\)$")" 3 "La copia deja la base de datos, los archivos y los ajustes"
comprobar "$(stat -c %a "$D/copias/zoco-$marca.dump")" 600 "La copia solo la puede leer el administrador"
sql "UPDATE products SET title = 'CAMBIADO'" >/dev/null; echo "después" > "$ZOCO_DATOS/archivos/despues-de-la-copia.txt"
parar
# Como si la copia se llevara a un servidor recién instalado, que tiene otro secreto: al restaurar tiene que quedar el de la copia.
secreto="$ZOCO_SECRETO"
sed -i "s/^ZOCO_SECRETO=.*/ZOCO_SECRETO=el-secreto-de-otro-servidor-recien-instalado-0123456789/" "$D/etc/zoco.env"
ZOCO_SI=1 bash "$S/restaurar.sh" "$marca" > "$D/restaurar.txt" 2>&1 || { cat "$D/restaurar.txt"; exit 1; }
comprobar "$(sed -n 's/^ZOCO_SECRETO=//p' "$D/etc/zoco.env")" "$secreto" "Si la copia viene de otra instalación, su secreto pasa a los ajustes (sin él no se leen las claves guardadas)"
comprobar "$(ls "$D/etc" | grep -c '^zoco.env.antes-de-restaurar-')" 1 "…y los ajustes que había quedan guardados al lado"
comprobar "$(sql "SELECT title FROM products LIMIT 1")" "Timbre clásico" "Al restaurar, los datos vuelven a ser los de la copia"
comprobar "$(sql "SELECT count(*) FROM orders")" 1 "El pedido hecho antes de la copia sigue ahí"
comprobar "$(ls "$ZOCO_DATOS/archivos" | tr '\n' ' ')" "antes-de-la-copia.txt " "Los archivos vuelven a ser los de la copia"
comprobar "$(sql "SELECT pg_get_userbyid(proowner) FROM pg_proc WHERE proname = 'acceso_sesion'")" zoco_acceso "Las operaciones internas conservan su dueño (no quedan con permisos de administrador)"
comprobar "$(ls "$D/copias" | grep -c '\.dump$')" 2 "Antes de restaurar se guardó una copia de cómo estaba"
arrancar
comprobar "$(pedir -o /dev/null -w '%{http_code}' --resolve tiendas.zoco.test:443:127.0.0.1 "https://tiendas.zoco.test/$(sed -n 's/.*"tienda": "\(.*\)".*/\1/p' "$D/navegador.txt")")" 200 "Después de restaurar, la tienda se sigue viendo"

echo "── Otro instalador vuelve a escribir el Caddyfile del servidor: ZOCO se vuelve a unir"
printf '{\n\temail webmaster@ejemplo.es\n}\n\notra.zoco.test {\n\troot * %s\n\tfile_server\n}\n' "$D/otra-web" > "$D/caddy/Caddyfile"
comprobar "$(bash "$S/estado.sh" | grep -c 'ZOCO NO está en su configuración')" 1 "El estado avisa de que ZOCO ha desaparecido de Caddy"
comprobar "$(bash "$S/caddy.sh" | grep -c 'se les ha añadido ZOCO')" 1 "La orden de Caddy lo vuelve a unir"
comprobar "$(grep -c 'otra.zoco.test {' "$D/caddy/Caddyfile") $(grep -c "^import $D/caddy/zoco.caddy$" "$D/caddy/Caddyfile") $(caddy validate --adapter caddyfile --config "$D/caddy/Caddyfile" 2>&1 | grep -c 'Valid configuration')" "1 1 1" "…conservando la otra web, y el conjunto sigue siendo válido"
comprobar "$(bash "$S/caddy.sh" | grep -c 'No se ha cambiado nada')" 1 "Lanzada otra vez, no cambia nada"
comprobar "$(grep -c '^PathChanged=' "$D/unidades/zoco-caddy.path") $(grep -c 'caddy.sh$' "$D/unidades/zoco-caddy.service")" "1 1" "Queda un vigilante que la lanza solo cuando cambia el Caddyfile"

echo "── Cambiar un ajuste y ver el estado"
bash "$S/ajustar.sh" CORREO_REMITENTE 'Bici Sur <pedidos@bicisur.es>' >/dev/null
comprobar "$(grep -c '^CORREO_REMITENTE="Bici Sur <pedidos@bicisur.es>"$' "$D/etc/zoco.env")" 1 "Un ajuste con espacios se guarda entre comillas"
comprobar "$(bash "$S/ajustar.sh" ZOCO_SECRETO otro 2>&1 | grep -c 'no es un ajuste que se cambie así')" 1 "El secreto no se deja cambiar con esta orden"
comprobar "$(bash "$S/ajustar.sh" SMTP_URL 'esto no vale' 2>&1 | grep -c 'tiene esta forma')" 1 "Una dirección de correo saliente mal escrita se rechaza"
comprobar "$(bash "$S/ajustar.sh" CORREO_REMITENTE 'Malo $(id)' 2>&1 | grep -c 'no puede llevar')" 1 "Un valor con órdenes escondidas se rechaza"
comprobar "$(grep -c '^ZOCO_IA_CLAVE=$' "$D/etc/zoco.env") $(grep -c '^ZOCO_IA_MODELO=claude-haiku-5-5$' "$D/etc/zoco.env")" "1 1" "La instalación deja la IA sin conectar, con su hueco para la clave"
comprobar "$(bash "$S/ajustar.sh" ZOCO_IA_CLAVE 'esto no es una clave' 2>&1 | grep -c 'empieza por sk-ant-')" 1 "Una clave de la IA mal escrita se rechaza"
bash "$S/ajustar.sh" ZOCO_IA_CLAVE 'sk-ant-clave-de-ensayo-0000000000000000' >/dev/null
comprobar "$(grep -c '^ZOCO_IA_CLAVE=sk-ant-clave-de-ensayo-0000000000000000$' "$D/etc/zoco.env")" 1 "La clave de la IA se guarda en los ajustes del servidor"
bash "$S/ajustar.sh" ZOCO_IA_CLAVE '' >/dev/null
comprobar "$(grep -c '^ZOCO_IA_CLAVE=$' "$D/etc/zoco.env")" 1 "Con la clave vacía, la IA queda desconectada"
bash "$S/estado.sh" > "$D/estado.txt"
comprobar "$(grep -c 'La API contesta\|SIN PONER\|Última copia: zoco-' "$D/estado.txt")" 3 "El estado dice si contesta, que falta el correo saliente y cuál es la última copia"

echo "── Actualizar: sin nada nuevo, con una versión nueva y con una que no compila"
comprobar "$(bash "$S/actualizar.sh" 2>&1 | grep -c 'Ya tienes la última versión')" 1 "Sin nada nuevo, lo dice y no toca nada"
git clone -q "$D/origen.git" "$D/otra"
novedad() { (cd "$D/otra" && git -c user.name=Ensayo -c user.email=ensayo@ejemplo.es commit -qam "$1" && git push -q origin HEAD); }
(cd "$D/otra" && node -e 'const fs = require("node:fs"), p = JSON.parse(fs.readFileSync("package.json", "utf8")); p.version = "9.9.9"; fs.writeFileSync("package.json", JSON.stringify(p, null, 2) + "\n")')
novedad "Versión de ensayo"
parar
bash "$S/actualizar.sh" > "$D/actualizar.txt" 2>&1 || { tail -n 30 "$D/actualizar.txt"; exit 1; }
comprobar "$(grep -c 'Actualizado. Versión 9.9.9' "$D/actualizar.txt")" 1 "Con una versión nueva, la baja, la compila y lo dice"
comprobar "$(ls "$D/copias" | grep -c '\.dump$')" 3 "Antes de actualizar hizo una copia de seguridad"
buena="$(git -C "$D/zoco" rev-parse HEAD)"
echo "esto no es un programa {" >> "$D/otra/apps/api/src/main.ts"
novedad "Versión que no compila"
if bash "$S/actualizar.sh" > "$D/actualizar-mala.txt" 2>&1; then mala=0; else mala=1; fi
comprobar "$mala" 1 "Con una versión que no compila, la actualización dice que ha fallado"
comprobar "$(git -C "$D/zoco" rev-parse HEAD)" "$buena" "…y vuelve sola a la versión que había"
arrancar
comprobar "$(pedir "http://127.0.0.1:$PUERTO_API/api/v1/salud" | grep -c '"estado":"bien"')" 1 "…que sigue funcionando"

echo
echo "Comprobaciones del ensayo: $hechas · con fallos: $fallos (más las del navegador, arriba)"
[ "$fallos" = 0 ]
