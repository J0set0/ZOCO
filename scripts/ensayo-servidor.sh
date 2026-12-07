#!/usr/bin/env bash
# ZOCO · Ensayo de la instalación en un servidor, sin servidor: comprueba instalar.sh, copia.sh, restaurar.sh, ajustar.sh,
# estado.sh y actualizar.sh de punta a punta, sobre una copia limpia de lo guardado en git.
#
#   sudo bash scripts/ensayo-servidor.sh [carpeta_de_capturas]
#
# Qué hace: baja una copia limpia del repositorio, la instala en una carpeta temporal y en una base de datos aparte (zoco_ensayo),
# arranca los cuatro servicios leyendo sus archivos de systemd (misma carpeta, mismos ajustes y misma orden), pone Caddy delante
# con https (con certificados propios, no de verdad) y recorre el resultado con un navegador. Después hace una copia, cambia datos,
# restaura, cambia un ajuste, y actualiza: desde el servidor, desde el panel (entrando, mirando si hay versión nueva y pidiéndola con la
# contraseña), a una versión que no compila y a una que compila pero no arranca y además cambia la base de datos.
# El vigilante de systemd que recoge el aviso del panel se hace a mano: se lee su archivo y se lanza la orden que él lanzaría.
# Todo con dos usuarios de verdad, como en un servidor: «ensayo-zoco» ejecuta el programa y «ensayo-obra» es el dueño de su
# carpeta y lo compila. Así se comprueba que el programa en marcha no puede cambiar ni su carpeta ni las órdenes del servidor.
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
export ZOCO_PRUEBA=1 ZOCO_BD=zoco_ensayo ZOCO_ETC="$D/etc" ZOCO_DATOS="$D/datos" ZOCO_SISTEMA="$D/sistema" ZOCO_COPIAS="$D/copias" ZOCO_UNIDADES="$D/unidades" ZOCO_CADDYFILE="$D/caddy/Caddyfile"
S="$D/zoco/infrastructure/servidor"
for u in ensayo-zoco ensayo-obra; do id "$u" >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin "$u"; done
export ZOCO_PRUEBA_USUARIO=ensayo-zoco ZOCO_PRUEBA_OBRA=ensayo-obra ZOCO_CASA_DE_OBRA="$D/casa-de-obra" ZOCO_ORDENES="$D/ordenes"
chmod 755 "$D"
# Si este ordenador sale a internet por un intermediario con certificados propios, se dejan donde también los lea quien compila
# (que no es administrador y no puede leer la carpeta del administrador).
for v in NODE_EXTRA_CA_CERTS SSL_CERT_FILE CURL_CA_BUNDLE REQUESTS_CA_BUNDLE NIX_SSL_CERT_FILE; do
  if [ -n "${!v:-}" ] && [ -f "${!v}" ]; then cp "${!v}" "$D/certificados-$v.crt"; chmod 644 "$D/certificados-$v.crt"; export "$v=$D/certificados-$v.crt"; fi
done
if [ -n "${NPM_CONFIG_USERCONFIG:-}" ]; then
  if [ -f "$NPM_CONFIG_USERCONFIG" ]; then cp "$NPM_CONFIG_USERCONFIG" "$D/npmrc"; else : > "$D/npmrc"; fi
  chmod 644 "$D/npmrc"; export NPM_CONFIG_USERCONFIG="$D/npmrc"
fi
# El «GitHub» del ensayo es una carpeta, y de ella bajan versiones dos usuarios distintos: git solo lo permite si se le dice
# que esa carpeta es de fiar. (Solo esa: la del programa no, para que lo que se ensaya sea lo que pasa en un servidor.)
git config --system --add safe.directory "$D/origen.git"
# El ensayo corre como administrador y mira en carpetas que son de otro usuario.
gitr() { git -c safe.directory='*' "$@"; }
como() { local u="$1"; shift; runuser -u "$u" -- "$@"; }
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
# Como systemd: los ajustes los lee el administrador, y el servicio corre con el usuario que dice su archivo.
usuario = dato("User")
if os.getuid() == 0 and usuario != "root":
    import pwd
    p = pwd.getpwnam(usuario); os.initgroups(usuario, p.pw_gid); os.setgid(p.pw_gid); os.setuid(p.pw_uid)
    entorno["HOME"] = os.environ["ZOCO_DATOS"]
os.chdir(dato("WorkingDirectory")); os.execve(orden[0], orden, entorno)
PY
# Para cada servicio y espera a que se haya ido de verdad (Caddy tarda unos segundos en soltar sus puertos): si el siguiente
# arranque lo encontrara vivo, no podría ocupar los puertos y el viejo se quedaría sirviendo sin que nadie lo vigile.
parar() {
  local f p i
  for f in "$D"/*.pid; do
    [ -f "$f" ] || continue
    p="$(cat "$f")"; kill -- -"$p" 2>/dev/null || true
    for i in $(seq 1 75); do kill -0 -- -"$p" 2>/dev/null || break; sleep 0.2; done
    kill -9 -- -"$p" 2>/dev/null || true
    rm -f "$f"
  done
  sleep 1
}
arrancar() {
  local s
  for s in api trabajador panel tienda; do setsid python3 "$D/lanzar.py" "$D/unidades/zoco-$s.service" > "$D/$s.log" 2>&1 & echo $! > "$D/$s.pid"; done
  # El Caddyfile es el que escribe el instalador, con dos líneas más: certificados hechos por el propio Caddy y sin puerta de administración.
  sed -e "s/^\temail .*/&\n\tlocal_certs\n\tadmin off/" "$D/caddy/Caddyfile" > "$D/Caddyfile.ensayo"
  (cd "$D" && XDG_DATA_HOME="$D/caddy-datos" setsid caddy run --adapter caddyfile --config "$D/Caddyfile.ensayo" > "$D/caddy.log" 2>&1 & echo $! > "$D/caddy.pid")
  ( set -a; . "$D/etc/zoco.env"; set +a; for i in $(seq 1 60); do curl -fs -m 2 "http://127.0.0.1:$PUERTO_API/api/v1/salud" >/dev/null && break; sleep 1; done ); sleep 3
}
limpiar() { parar; git config --system --fixed-value --unset-all safe.directory "$D/origen.git" 2>/dev/null || true; sql "DROP DATABASE IF EXISTS zoco_ensayo WITH (FORCE)" postgres >/dev/null 2>&1 || true; }
trap limpiar EXIT
# Si un ensayo anterior se cortó y dejó su Caddy vivo, se quita: ocuparía los puertos 80 y 443 con su configuración vieja.
pkill -f "caddy run --adapter caddyfile --config /tmp/zoco-ensayo\." 2>/dev/null && sleep 2 || true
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
comprobar "$(systemd-analyze verify "$D"/unidades/*.service "$D"/unidades/*.timer "$D"/unidades/*.path 2>&1 | wc -l)" 0 "systemd da por buenos los diez archivos de servicio, temporizador y vigilantes"
comprobar "$(caddy validate --adapter caddyfile --config "$D/caddy/Caddyfile" 2>&1 | grep -c 'Valid configuration')" 1 "Caddy da por buena su configuración"
comprobar "$(grep -c 'otra.zoco.test {' "$D/caddy/Caddyfile") $(grep -c 'tls-allowed' "$D/caddy/Caddyfile") $(grep -c "^import $D/caddy/zoco.caddy$" "$D/caddy/Caddyfile") $(grep -c 'se les ha añadido ZOCO' "$D/instalar.txt")" "1 1 1 1" "La otra web del servidor se conserva, y se le añade ZOCO"
comprobar "$(ls "$D/caddy" | grep -c '^Caddyfile.antes-de-zoco-')" 1 "Antes de tocar el Caddyfile se guarda una copia"
comprobar "$(stat -c %U "$D/zoco") $(stat -c %U "$D/zoco/apps/api/dist/main.js") $(stat -c %U "$D/datos") $(stat -c %U "$D/datos/archivos")" "ensayo-obra ensayo-obra ensayo-zoco ensayo-zoco" "El programa es de quien lo compila y los datos son de quien lo ejecuta"
comprobar "$(como ensayo-zoco find "$D/zoco" "$D/ordenes" "$D/sistema" "$D/unidades" "$D/etc" -writable 2>/dev/null | wc -l)" 0 "Quien ejecuta el programa no puede escribir en su carpeta, ni en las órdenes del servidor, ni en sus ajustes"
comprobar "$(grep -h '^ExecStart=' "$D/unidades/zoco-copia.service" "$D/unidades/zoco-caddy.service" "$D/unidades/zoco-actualizar.service" | grep -c "^ExecStart=/bin/bash $D/ordenes/infrastructure/servidor/")" 3 "Lo que el servidor lanza por su cuenta (copia, Caddy y actualizar) sale de la carpeta del administrador"
comprobar "$(diff -r "$D/ordenes/infrastructure/servidor" "$S" | wc -l) $(cat "$D/ordenes/raiz") $(find "$D/ordenes" ! -user root | wc -l)" "0 $D/zoco 0" "…que es una copia exacta de las órdenes del programa, del administrador, y sabe dónde está el programa"
comprobar "$(node -p 'const v = require(process.argv[1]); [v.commit, v.branch, v.origin].join(" ")' "$D/sistema/version.json")" "$(gitr -C "$D/zoco" rev-parse HEAD) main $D/origen.git" "El servidor apunta qué versión hay instalada, para que el programa no tenga que mirar en su carpeta"
bash "$S/instalar.sh" > "$D/instalar-2.txt" 2>&1
comprobar "$(ls "$D/caddy" | grep -c '^Caddyfile.antes-de-zoco-') $(grep -c 'tls-allowed' "$D/caddy/Caddyfile") $(grep -c 'ZOCO ya estaba' "$D/instalar-2.txt")" "1 1 1" "Lanzado otra vez, no vuelve a tocar el Caddyfile"
comprobar "$(grep -c 'se respetan' "$D/instalar-2.txt")" 1 "Lanzado otra vez, respeta los ajustes y la base de datos que ya había"

echo "── Los servicios en marcha y https delante"
arrancar
set -a; . "$D/etc/zoco.env"; set +a
comprobar "$(pedir "http://127.0.0.1:$PUERTO_API/api/v1/salud" | grep -c '"estado":"bien"')" 1 "La API contesta y llega a la base de datos y a las colas"
comprobar "$(for s in api trabajador panel tienda; do ps -o uid= -p "$(cat "$D/$s.pid")"; done | tr -d ' ' | sort -u)" "$(id -u ensayo-zoco)" "Los cuatro servicios corren con el usuario que no es dueño del programa"
escuchan="$(awk 'NR > 1 && $4 == "0A" { print $2 }' /proc/net/tcp | python3 -c "
import sys
puertos = {int(p) for p in sys.argv[1:]}
print(sorted({l.split(':')[0] for l in sys.stdin if int(l.strip().split(':')[1], 16) in puertos}))" "$PUERTO_API" "$PUERTO_PANEL" "$PUERTO_TIENDA")"
comprobar "$escuchan" "['0100007F']" "La API, el panel y las tiendas escuchan solo dentro del servidor (127.0.0.1)"
comprobar "$(pedir -o /dev/null -w '%{http_code} %{redirect_url}' --resolve panel.zoco.test:80:127.0.0.1 http://panel.zoco.test/)" "308 https://panel.zoco.test/" "Quien entra sin https es llevado a https"
comprobar "$(pedir -o /dev/null -w '%{http_code}' --resolve otra-web.test:443:127.0.0.1 https://otra-web.test/)" 000 "Un dominio que no es de ninguna tienda no recibe certificado"
# (Caddy saca el certificado de la otra web al arrancar, y puede tardar unos segundos.)
otra=""; for i in $(seq 1 20); do otra="$(pedir --resolve otra.zoco.test:443:127.0.0.1 https://otra.zoco.test/ || true)"; [ -n "$otra" ] && break; sleep 1; done
comprobar "$otra" "La otra web sigue aquí" "La otra web del servidor se sigue viendo como antes"
cabeceras="$(pedir -D - -o /dev/null --resolve panel.zoco.test:443:127.0.0.1 https://panel.zoco.test/instalar | tr -d '\r')"
comprobar "$(echo "$cabeceras" | grep -ci "^strict-transport-security: max-age=31536000$")" 1 "El panel dice al navegador que solo se entra por https"
comprobar "$(echo "$cabeceras" | grep -ci "^content-security-policy: .*frame-src 'self' https://tiendas.zoco.test;.*frame-ancestors 'none'")" 1 "El panel solo deja enmarcar las tiendas, y nadie lo enmarca a él"

echo "── Con un navegador: primera cuenta, tienda, constructor entre dos dominios y una compra"
mkdir -p "$CAPTURAS"
env -u HTTPS_PROXY -u HTTP_PROXY -u https_proxy -u http_proxy NO_PROXY='*' python3 "$ORIGEN/scripts/ensayo-servidor.py" "$ZOCO_CODIGO_INSTALACION" "$CAPTURAS" | tee "$D/navegador.txt" || true
comprobar "$(grep -c 'con fallos: 0' "$D/navegador.txt")" 1 "El recorrido con navegador no tiene fallos"
comprobar "$(grep -il 'EACCES\|EPERM\|EROFS\|permission denied' "$D"/api.log "$D"/trabajador.log "$D"/panel.log "$D"/tienda.log | wc -l)" 0 "Después de usarlo entero, ningún servicio se ha quejado de no poder escribir"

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

echo "── Actualizar desde el servidor: sin nada nuevo lo dice y lo deja apuntado"
# Desde aquí, quien arranca y para los cuatro servicios es la propia orden de actualizar, como en un servidor (Caddy sigue en marcha).
cat > "$D/servicios.sh" <<SERVICIOS
#!/usr/bin/env bash
case "\$1" in
  stop) for s in api trabajador panel tienda; do [ -f "$D/\$s.pid" ] && kill -- -"\$(cat "$D/\$s.pid")" 2>/dev/null; rm -f "$D/\$s.pid"; done; sleep 2 ;;
  start) for s in api trabajador panel tienda; do setsid python3 "$D/lanzar.py" "$D/unidades/zoco-\$s.service" > "$D/\$s.log" 2>&1 & echo \$! > "$D/\$s.pid"; done ;;
esac
SERVICIOS
export ZOCO_PRUEBA_SERVICIOS="$D/servicios.sh"
apunte() { node -e 'const v = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")); console.log(process.argv.slice(2).map((k) => v[k]).join(" "))' "$D/sistema/actualizacion.json" "$@"; }
comprobar "$(bash "$S/actualizar.sh" 2>&1 | grep -c 'Ya tienes la última versión')" 1 "Sin nada nuevo, lo dice y no toca nada"
comprobar "$(apunte state origin)" "unchanged terminal" "…y queda apuntado para el panel"
comprobar "$(pedir "http://127.0.0.1:$PUERTO_API/api/v1/salud" | grep -c '"estado":"bien"')" 1 "…sin haber parado ZOCO"

echo "── Actualizar desde el panel: entrar, ver la versión nueva, pedirla con la contraseña y que el servidor la ponga"
comprobar "$(grep -c "^PathExists=$D/datos/solicitudes/actualizar$" "$D/unidades/zoco-actualizar.path") $(grep -c "actualizar.sh --desde-el-panel$" "$D/unidades/zoco-actualizar.service")" "1 1" "Queda un vigilante que lanza la actualización cuando el panel deja su aviso"
comprobar "$(grep -c "^ZOCO_ACTUALIZAR_SOLICITUD=$D/datos/solicitudes/actualizar$" "$D/etc/zoco.env") $(grep -c "^ZOCO_ACTUALIZAR_ESTADO=$D/sistema/actualizacion.json$" "$D/etc/zoco.env")" "1 1" "El programa sabe dónde dejar el aviso y dónde leer cómo va"
# Lo que haría systemd: si está el aviso que vigila «zoco-actualizar.path», lanza la orden de «zoco-actualizar.service».
vigilante() {
  [ -e "$(sed -n 's/^PathExists=//p' "$D/unidades/zoco-actualizar.path")" ] || return 1
  $(sed -n 's/^ExecStart=//p' "$D/unidades/zoco-actualizar.service") > "$1" 2>&1
}
# El panel, como lo usa un navegador: por https, con sus cookies y con el sello en lo que cambia algo.
GALLETAS="$D/galletas.txt"; : > "$GALLETAS"
panel() {
  local sello extra=()
  sello="$(awk '$6 == "zoco_csrf" { print $7 }' "$GALLETAS" 2>/dev/null | tail -n 1 || true)"
  if [ -n "${3:-}" ]; then extra=(-H 'content-type: application/json' -d "$3"); fi
  pedir -b "$GALLETAS" -c "$GALLETAS" --resolve panel.zoco.test:443:127.0.0.1 -X "$1" -H "x-zoco-csrf: $(node -e 'process.stdout.write(decodeURIComponent(process.argv[1] || ""))' "$sello")" "${extra[@]}" "https://panel.zoco.test/api/v1$2"
}
campo() { node -e 'let t = ""; process.stdin.on("data", (d) => (t += d)).on("end", () => { let v; try { v = JSON.parse(t); } catch { v = {}; } for (const k of process.argv[1].split(".")) v = v?.[k]; console.log(v === undefined || v === null ? "" : v); })' "$1"; }
CLAVE_DE_JOSE="una-clave-larga-de-ensayo-2026"
# Después de una actualización el panel tarda unos segundos más que la API en volver a contestar.
esperar_al_panel() { local i; for i in $(seq 1 60); do [ "$(panel GET /auth/session | campo user.email)" = jose@ejemplo.es ] && return 0; sleep 1; done; return 0; }
git clone -q "$D/origen.git" "$D/otra"
novedad() { (cd "$D/otra" && git add -A && git -c user.name=Ensayo -c user.email=ensayo@ejemplo.es commit -qm "$1" && git push -q origin HEAD 2>/dev/null); }
version_de_antes="$(node -p 'require(process.argv[1]).version' "$D/zoco/package.json")"
(cd "$D/otra" && node -e 'const fs = require("node:fs"), p = JSON.parse(fs.readFileSync("package.json", "utf8")); p.version = "9.9.9"; fs.writeFileSync("package.json", JSON.stringify(p, null, 2) + "\n")')
novedad "Versión de ensayo"
panel POST /auth/login "{\"email\":\"jose@ejemplo.es\",\"password\":\"$CLAVE_DE_JOSE\"}" >/dev/null
comprobar "$(panel GET /auth/session | campo installationAdmin)" true "Quien hizo la instalación es quien administra la instalación"
comprobar "$(panel GET /system/update | campo available) $(panel GET /system/update | campo installed.version) $(panel GET /system/update | campo pending.count)" "true $version_de_antes 0" "El panel dice la versión instalada y, sin mirar en GitHub, no sabe de la nueva"
visto="$(panel POST /system/update/check || true)"
comprobar "$(echo "$visto" | campo pending.count) $(echo "$visto" | campo pending.version) $(echo "$visto" | campo pending.changes.0.title)" "1 9.9.9 Versión de ensayo" "Al buscar actualizaciones ve la versión nueva y lo que trae"
comprobar "$(panel POST /system/update/apply '{"password":"no es la contraseña"}' | campo errors.0.message)" "La contraseña no es correcta" "Sin la contraseña no se puede pedir la actualización"
if vigilante "$D/sin-aviso.txt"; then sin_aviso=1; else sin_aviso=0; fi
comprobar "$sin_aviso" 0 "…y sin aviso, el servidor no hace nada"
comprobar "$(panel POST /system/update/apply "{\"password\":\"$CLAVE_DE_JOSE\"}" | campo requestedAt | grep -c 'T')" 1 "Con la contraseña, el panel deja el aviso para el servidor"
comprobar "$(wc -c < "$D/datos/solicitudes/actualizar" | tr -d ' ')" 0 "El aviso no lleva nada dentro: ni versión, ni dirección, ni órdenes"
vigilante "$D/actualizar.txt" || { tail -n 30 "$D/actualizar.txt"; exit 1; }
comprobar "$(grep -c 'Actualizado. Versión 9.9.9' "$D/actualizar.txt")" 1 "El servidor recoge el aviso, baja la versión nueva, la compila y arranca"
comprobar "$(ls "$D/copias" | grep -c '\.dump$')" 3 "Antes de actualizar hizo una copia de seguridad"
comprobar "$([ -e "$D/datos/solicitudes/actualizar" ] && echo sigue || echo quitado)" quitado "El aviso se quita al recogerlo: no se actualiza dos veces"
esperar_al_panel
despues="$(panel GET /system/update || true)"
comprobar "$(echo "$despues" | campo installed.version) $(echo "$despues" | campo pending.count) $(echo "$despues" | campo run.state) $(echo "$despues" | campo run.origin)" "9.9.9 0 done panel" "Con la sesión de antes, el panel ya es el nuevo y cuenta que la actualización se hizo"
comprobar "$(pedir "http://127.0.0.1:$PUERTO_API/api/v1/salud" | grep -c '"estado":"bien"')" 1 "ZOCO queda arrancado y funcionando con la versión nueva"
comprobar "$(sql "SELECT count(*) FROM audit_logs WHERE action = 'sistema.actualizar'")" 1 "En la actividad queda quién pidió actualizar"
comprobar "$([ -f "$D/datos/novedades.git/HEAD" ] && echo aparte) $(stat -c %U "$D/datos/novedades.git")" "aparte ensayo-zoco" "Para mirar si hay versión nueva, el programa bajó las novedades a una copia aparte, en sus datos"
comprobar "$(node -p 'require(process.argv[1]).commit' "$D/sistema/version.json") $(diff -r "$D/ordenes/infrastructure/servidor" "$S" | wc -l)" "$(gitr -C "$D/zoco" rev-parse HEAD) 0" "Después de actualizar, la versión apuntada y las órdenes del administrador son las de la versión nueva"
comprobar "$(como ensayo-zoco find "$D/zoco" "$D/ordenes" "$D/sistema" -writable 2>/dev/null | wc -l) $(stat -c %U "$D/zoco/apps/api/dist/main.js")" "0 ensayo-obra" "…y lo recién compilado sigue sin poder cambiarlo quien lo ejecuta"
# Dos a la vez no: mientras una tiene el cerrojo, la otra lo dice y no toca nada (ni lo apuntado).
( flock 9; sleep 4 ) 9>"$D/sistema/actualizar.cerrojo" &
sleep 1
comprobar "$(bash "$S/actualizar.sh" 2>&1 | grep -c 'ya hay una actualización en marcha')" 1 "Si ya hay una actualización en marcha, otra no empieza"
wait $!
comprobar "$(apunte state origin)" "done panel" "…y no pisa lo que la primera tiene apuntado"

echo "── Un servidor instalado cuando todo era de un solo usuario: al actualizar desde el panel pasa solo al reparto nuevo"
# Se deja como estaba un servidor de antes: el programa y su almacén de paquetes son de quien lo ejecuta, no hay copia de las
# órdenes ni versión apuntada, y el vigilante lanza la orden de la carpeta del programa.
bash "$D/servicios.sh" stop
mkdir -p "$D/datos/.local/share"; mv "$D/casa-de-obra/.local/share/pnpm" "$D/datos/.local/share/pnpm"
sed -i "s|$D/casa-de-obra/|$D/datos/|g" "$D/zoco/node_modules/.modules.yaml"
chown -R ensayo-zoco: "$D/zoco" "$D/datos/.local"
rm -rf "$D/ordenes" "$D/sistema/version.json" "$D/casa-de-obra" "$D/datos/novedades.git"
sed -i "s|$D/ordenes/|$D/zoco/|" "$D/unidades/zoco-actualizar.service" "$D/unidades/zoco-copia.service" "$D/unidades/zoco-caddy.service"
bash "$D/servicios.sh" start
( for i in $(seq 1 60); do curl -fs -m 2 "http://127.0.0.1:$PUERTO_API/api/v1/salud" >/dev/null && break; sleep 1; done ); esperar_al_panel
comprobar "$(grep -c "storeDir: $D/datos/.local/share/pnpm" "$D/zoco/node_modules/.modules.yaml") $(stat -c %U "$D/zoco")" "1 ensayo-zoco" "(El ensayo deja el servidor como uno de antes: programa y paquetes de quien lo ejecuta)"
(cd "$D/otra" && node -e 'const fs = require("node:fs"), p = JSON.parse(fs.readFileSync("package.json", "utf8")); p.version = "9.9.10"; fs.writeFileSync("package.json", JSON.stringify(p, null, 2) + "\n")')
novedad "Segunda versión de ensayo"
visto="$(panel POST /system/update/check || true)"
comprobar "$(echo "$visto" | campo available) $(echo "$visto" | campo pending.count) $(echo "$visto" | campo pending.version)" "true 1 9.9.10" "En un servidor de antes, el panel sigue viendo las versiones nuevas (mirando en la carpeta del programa, que aún es suya)"
panel POST /system/update/apply "{\"password\":\"$CLAVE_DE_JOSE\"}" >/dev/null
vigilante "$D/actualizar-reparto.txt" || { tail -n 40 "$D/actualizar-reparto.txt"; exit 1; }
comprobar "$(grep -c 'Actualizado. Versión 9.9.10' "$D/actualizar-reparto.txt")" 1 "La actualización termina bien"
comprobar "$(stat -c %U "$D/zoco") $(stat -c %U "$D/zoco/node_modules") $(stat -c %U "$D/zoco/apps/admin/.next") $(stat -c %U "$D/datos")" "ensayo-obra ensayo-obra ensayo-obra ensayo-zoco" "…y deja el programa en manos de quien lo compila y los datos en las de quien lo ejecuta"
comprobar "$([ -d "$D/casa-de-obra/.local/share/pnpm" ] && echo llevado) $([ -e "$D/datos/.local/share/pnpm" ] && echo sigue || echo quitado) $(grep -c "storeDir: $D/casa-de-obra/.local/share/pnpm" "$D/zoco/node_modules/.modules.yaml")" "llevado quitado 1" "El almacén de paquetes pasa a quien compila, y el programa se vuelve a montar con él"
comprobar "$(como ensayo-zoco find "$D/zoco" "$D/ordenes" "$D/sistema" -writable 2>/dev/null | wc -l)" 0 "Quien ejecuta el programa ya no puede escribir en su carpeta ni en las órdenes del servidor"
comprobar "$(grep -h '^ExecStart=' "$D/unidades/zoco-copia.service" "$D/unidades/zoco-caddy.service" "$D/unidades/zoco-actualizar.service" | grep -c "^ExecStart=/bin/bash $D/ordenes/infrastructure/servidor/") $(diff -r "$D/ordenes/infrastructure/servidor" "$S" | wc -l)" "3 0" "Lo que el servidor lanza por su cuenta pasa a salir de la carpeta del administrador"
esperar_al_panel
despues="$(panel POST /system/update/check || true)"
comprobar "$(echo "$despues" | campo installed.version) $(echo "$despues" | campo pending.count) $(echo "$despues" | campo run.state) $([ -f "$D/datos/novedades.git/HEAD" ] && echo aparte)" "9.9.10 0 done aparte" "El panel pasa a mirar las versiones sin tocar la carpeta del programa"
comprobar "$(grep -il 'EACCES\|EPERM\|EROFS\|permission denied' "$D"/api.log "$D"/trabajador.log "$D"/panel.log "$D"/tienda.log | wc -l)" 0 "…y ningún servicio se queja de no poder escribir"

echo "── Una versión que no compila: vuelve sola a la que había"
buena="$(gitr -C "$D/zoco" rev-parse HEAD)"
cp "$D/otra/apps/api/src/main.ts" "$D/main.ts.bueno"
echo "esto no es un programa {" >> "$D/otra/apps/api/src/main.ts"
novedad "Versión que no compila"
if bash "$S/actualizar.sh" > "$D/actualizar-mala.txt" 2>&1; then mala=0; else mala=1; fi
comprobar "$mala $(grep -c 'La versión nueva no compila' "$D/actualizar-mala.txt")" "1 1" "Con una versión que no compila, la actualización dice que ha fallado"
comprobar "$(gitr -C "$D/zoco" rev-parse HEAD)" "$buena" "…y vuelve sola a la versión que había"
comprobar "$(pedir "http://127.0.0.1:$PUERTO_API/api/v1/salud" | grep -c '"estado":"bien"')" 1 "…que queda arrancada y funcionando, sin que nadie la arranque a mano"
esperar_al_panel
fallida="$(panel GET /system/update || true)"
comprobar "$(echo "$fallida" | campo run.state) $(echo "$fallida" | campo run.message | grep -c 'La versión nueva no compila. ZOCO sigue con la versión anterior') $(echo "$fallida" | campo run.detail | grep -q 'main.ts' && echo sale)" "failed 1 sale" "El panel cuenta que falló, por qué, y enseña las últimas líneas de la compilación"
comprobar "$(echo "$fallida" | campo run.message | grep -c "$D")" 0 "…sin rutas del servidor en el mensaje"

echo "── Una versión que compila pero no arranca, y que además cambia la base de datos: vuelve atrás también con los datos"
cp "$D/main.ts.bueno" "$D/otra/apps/api/src/main.ts"
echo 'process.exit(3);' >> "$D/otra/apps/api/src/main.ts"
mkdir -p "$D/otra/packages/database/prisma/migrations/20990101000000_ensayo_de_vuelta_atras"
echo 'CREATE TABLE "ensayo_de_vuelta_atras" ("id" integer); ALTER TABLE "products" ADD COLUMN "ensayo" text;' > "$D/otra/packages/database/prisma/migrations/20990101000000_ensayo_de_vuelta_atras/migration.sql"
novedad "Versión que no arranca y cambia la base de datos"
pedidos_de_antes="$(sql "SELECT count(*) FROM orders")"; copias_de_antes="$(ls "$D/copias" | grep -c '\.dump$')"
if bash "$S/actualizar.sh" > "$D/actualizar-no-arranca.txt" 2>&1; then mala=0; else mala=1; fi
comprobar "$mala $(grep -c 'La versión nueva no arranca' "$D/actualizar-no-arranca.txt")" "1 1" "Con una versión que no arranca, la actualización lo nota y dice que ha fallado"
comprobar "$(gitr -C "$D/zoco" rev-parse HEAD)" "$buena" "…vuelve sola a la versión que había"
comprobar "$(sql "SELECT count(*) FROM information_schema.tables WHERE table_name = 'ensayo_de_vuelta_atras'") $(sql "SELECT count(*) FROM information_schema.columns WHERE table_name = 'products' AND column_name = 'ensayo'") $(sql "SELECT count(*) FROM _prisma_migrations WHERE migration_name LIKE '%ensayo_de_vuelta_atras'")" "0 0 0" "…y deja la base de datos como estaba antes de actualizar, sin los cambios de la versión que falló"
comprobar "$(sql "SELECT count(*) FROM orders") $(sql "SELECT title FROM products LIMIT 1")" "$pedidos_de_antes Timbre clásico" "…con los pedidos y los productos de antes"
comprobar "$(( $(ls "$D/copias" | grep -c '\.dump$') - copias_de_antes ))" 2 "Quedan la copia de antes de actualizar y otra de justo antes de volver atrás"
comprobar "$(sql "SELECT pg_get_userbyid(proowner) FROM pg_proc WHERE proname = 'acceso_administra_la_instalacion'")" zoco_acceso "Las operaciones internas conservan su dueño después de volver atrás"
comprobar "$(pedir "http://127.0.0.1:$PUERTO_API/api/v1/salud" | grep -c '"estado":"bien"')" 1 "…y ZOCO queda arrancado y funcionando con la versión anterior"
esperar_al_panel
no_arranca="$(panel GET /system/update || true)"
comprobar "$(echo "$no_arranca" | campo run.message | grep -c 'La versión nueva no arranca. ZOCO sigue con la versión anterior') $(echo "$no_arranca" | campo run.detail | grep -c 'no ha contestado en un minuto')" "1 1" "El panel, con la sesión de antes, cuenta lo que ha pasado"
comprobar "$(pedir -o /dev/null -w '%{http_code}' --resolve tiendas.zoco.test:443:127.0.0.1 "https://tiendas.zoco.test/$(sed -n 's/.*"tienda": "\(.*\)".*/\1/p' "$D/navegador.txt")")" 200 "La tienda se sigue viendo"

echo
echo "Comprobaciones del ensayo: $hechas · con fallos: $fallos (más las del navegador, arriba)"
[ "$fallos" = 0 ]
