#!/usr/bin/env bash
# ZOCO · Actualizar a la última versión guardada en GitHub.
#
#   sudo bash infrastructure/servidor/actualizar.sh
#
# Es también lo que lanza el servidor cuando alguien pulsa «Actualizar ahora» en el panel (Configuración › Actualizaciones).
# Para ZOCO, hace una copia de seguridad, baja lo nuevo, lo compila y vuelve a arrancar. ZOCO está parado unos minutos.
# Si la versión nueva no compila o no arranca, vuelve sola a la que había, con los datos tal como estaban.
. "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
solo_administrador
cargar_ajustes
cd "$RAIZ"

export ACT_ORIGEN=terminal
[ "${1:-}" = "--desde-el-panel" ] && ACT_ORIGEN=panel
# Cada cosa con su dueño, las órdenes del administrador en su carpeta y la versión instalada apuntada (también pone al día
# un servidor instalado antes de que existiera todo esto).
preparar_servidor
rm -f "$SOLICITUD"
REGISTRO="$SISTEMA/actualizacion.log"
# Si falla, las últimas líneas de lo que falló (no las de volver atrás, que van después en el registro): es lo que enseña el panel.
MOTIVO="$SISTEMA/actualizacion.motivo"

# De una en una: si ya hay una en marcha (lanzada desde el panel o desde aquí), esta no hace nada.
exec 9>"$SISTEMA/actualizar.cerrojo"
flock -n 9 || fallo "ya hay una actualización en marcha. Espera a que termine."

export ACT_EMPEZADA ACT_DESDE="" ACT_HASTA="" ACT_VERSION_ANTES ACT_VERSION_DESPUES=""
ACT_EMPEZADA="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
ACT_VERSION_ANTES="$(version_instalada)"
PASO=1; PARADO=0; TERMINADA=0; MENSAJE=""
rm -f "$MOTIVO"

# Desde aquí, todo lo que pase queda apuntado para el panel: en qué paso va y, si falla, por qué.
# El primer texto es el motivo (lo ve también el panel); el segundo, si lo hay, solo sirve a quien está en el servidor.
fallo() { MENSAJE="$1"; printf '\nNo se ha podido: %s\n' "$1${2:+ $2}" >&2; exit 1; }
al_salir() {
  [ "$TERMINADA" = 1 ] && return
  # Pase lo que pase, ZOCO no se queda parado.
  if [ "$PARADO" = 1 ]; then servicios start || true; fi
  anotar_actualizacion failed "$PASO" "${MENSAJE:-la actualización se ha interrumpido antes de terminar. Hay que mirar cómo está todo en el servidor, con la orden «estado.sh».}" || true
}
trap al_salir EXIT
avanzar() { PASO="$1"; paso "$1 de 5 · $2"; anotar_actualizacion running "$1" "$2"; }

rama="$(como_obra git rev-parse --abbrev-ref HEAD)"
antes="$(como_obra git rev-parse HEAD)"
ACT_DESDE="$antes"

avanzar 1 "Mirando si hay versión nueva"
[ -z "$(como_obra git status --porcelain --untracked-files=no)" ] || fallo "hay archivos del programa cambiados a mano en el servidor, y actualizar los pisaría. No se ha tocado nada." "Mira cuáles con:  git -C $RAIZ status"
como_obra git fetch --quiet origin "$rama" || fallo "no se ha podido mirar en GitHub si hay versión nueva. Comprueba que el servidor tiene internet y vuelve a intentarlo. No se ha tocado nada."
nuevo="$(como_obra git rev-parse "origin/$rama")"
ACT_HASTA="$nuevo"
if [ "$antes" = "$nuevo" ]; then
  TERMINADA=1
  anotar_actualizacion unchanged 1 "Ya tienes la última versión: $ACT_VERSION_ANTES."
  di "Ya tienes la última versión: $ACT_VERSION_ANTES."
  if [ "$AJUSTES_NUEVOS" = 1 ]; then
    di "Se ha dejado preparado el botón «Actualizar» del panel. ZOCO se reinicia un momento para enterarse."
    servicios restart
  fi
  exit 0
fi
ACT_VERSION_DESPUES="$(como_obra git show "origin/$rama:package.json" | node -e 'let t = ""; process.stdin.on("data", (d) => (t += d)).on("end", () => process.stdout.write(JSON.parse(t).version))' 2>/dev/null || true)"
di "Hay $(como_obra git rev-list --count "$antes..$nuevo") cambios nuevos."

# Primero se para y después se copia: así la copia tiene hasta el último pedido, y volver a ella no pierde nada.
avanzar 2 "Parando ZOCO y haciendo una copia de seguridad"
servicios stop; PARADO=1
bash "$AQUI/copia.sh"
copia="$(ls -1 "$COPIAS"/zoco-*.dump | tail -n 1)"

avanzar 3 "Bajando lo nuevo"
como_obra git merge --quiet --ff-only "origin/$rama" || fallo "no se ha podido bajar lo nuevo. ZOCO sigue con la versión que tenía, funcionando."

# Vuelve a la versión que había: el programa y, si la nueva cambiaba la base de datos, también los datos (los de la copia).
volver_atras() {
  di; di "$1 Volviendo a la versión que había…"
  if [ "$PARADO" != 1 ]; then servicios stop; PARADO=1; fi
  como_obra git reset --quiet --hard "$antes"
  if ! como_obra git diff --quiet "$antes" "$nuevo" -- packages/database/prisma/migrations; then
    di "La versión nueva cambiaba la base de datos: se deja como estaba en la copia de antes de actualizar."
    # Antes se guarda cómo está ahora, por si en este rato hubiera entrado algo.
    bash "$AQUI/copia.sh" >>"$REGISTRO" 2>&1 || true
    restaurar_base_de_datos "$copia" >>"$REGISTRO" 2>&1 || fallo "la versión nueva ha fallado y no se ha podido dejar la base de datos como estaba. Hay que volver a la copia de antes de actualizar desde el servidor." "La copia está en $copia. Vuelve a ella con:  sudo bash $RAIZ/infrastructure/servidor/restaurar.sh $(basename "$copia" .dump | sed 's/^zoco-//')"
  fi
  compilar_todo >>"$REGISTRO" 2>&1 || fallo "la versión nueva ha fallado y tampoco compila la anterior. ZOCO está parado: hay que mirarlo en el servidor." "El detalle está en $REGISTRO. La copia de antes de actualizar está en $copia."
  apuntar_version
  servicios start; PARADO=0
  if hay_servicios; then esperar_a_la_api || fallo "la versión nueva ha fallado y la anterior tampoco arranca. ZOCO está parado: hay que mirarlo en el servidor." "Mira:  sudo journalctl -u zoco-api -n 50   La copia de antes de actualizar está en $copia."; fi
}

avanzar 4 "Compilando la versión nueva (entre 5 y 15 minutos)"
if ! compilar_todo >"$REGISTRO" 2>&1; then
  tail -n 30 "$REGISTRO" >&2
  tail -n 40 "$REGISTRO" > "$MOTIVO"; chmod 640 "$MOTIVO"
  volver_atras "La versión nueva no compila."
  fallo "la versión nueva no compila. ZOCO sigue con la versión anterior, funcionando y con sus datos como estaban." "El detalle está en $REGISTRO"
fi

avanzar 5 "Arrancando y comprobando que funciona"
servicios start; PARADO=0
if hay_servicios && ! esperar_a_la_api; then
  { di "La API de la versión nueva no ha contestado en un minuto. Lo último que dijo:"
    if [ "$PRUEBA" != 1 ]; then journalctl -u zoco-api -n 40 --no-pager -o cat 2>/dev/null || true; fi; } > "$MOTIVO"; chmod 640 "$MOTIVO"
  volver_atras "La versión nueva no arranca."
  fallo "la versión nueva no arranca. ZOCO sigue con la versión anterior, funcionando y con sus datos como estaban." "Mira por qué con:  sudo journalctl -u zoco-api -n 50"
fi

# Con la versión nueva funcionando, sus órdenes pasan a ser las que lanza el servidor por su cuenta.
copiar_ordenes
apuntar_version
TERMINADA=1
ACT_VERSION_DESPUES="$(version_instalada)"
anotar_actualizacion done 5 "Actualizado. Versión $ACT_VERSION_DESPUES."
di "Actualizado. Versión $ACT_VERSION_DESPUES."
