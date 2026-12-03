#!/usr/bin/env bash
# ZOCO · Actualizar a la última versión guardada en GitHub.
#
#   sudo bash infrastructure/servidor/actualizar.sh
#
# Hace una copia de seguridad, baja lo nuevo, lo compila y vuelve a arrancar. ZOCO está parado mientras compila (unos minutos).
# Si algo falla al compilar, vuelve sola a la versión que había.
. "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
solo_administrador
cargar_ajustes
cd "$RAIZ"

rama="$(como_zoco git rev-parse --abbrev-ref HEAD)"
antes="$(como_zoco git rev-parse HEAD)"
[ -z "$(como_zoco git status --porcelain --untracked-files=no)" ] || fallo "hay archivos del programa cambiados a mano en $RAIZ. Mira cuáles con:  git -C $RAIZ status"

paso "1 de 5 · Mirando si hay versión nueva"
como_zoco git fetch --quiet origin "$rama"
nuevo="$(como_zoco git rev-parse "origin/$rama")"
if [ "$antes" = "$nuevo" ]; then di "Ya tienes la última versión: $(version_instalada)."; exit 0; fi
di "Hay $(como_zoco git rev-list --count "$antes..$nuevo") cambios nuevos."

paso "2 de 5 · Copia de seguridad antes de tocar nada"
bash "$RAIZ/infrastructure/servidor/copia.sh"

paso "3 de 5 · Parando ZOCO y bajando lo nuevo"
servicios stop
como_zoco git merge --quiet --ff-only "origin/$rama" || { servicios start; fallo "no se ha podido bajar lo nuevo. ZOCO sigue con la versión que tenía."; }

paso "4 de 5 · Compilando (entre 5 y 15 minutos)"
if ! compilar_todo >"$DATOS/actualizacion.log" 2>&1; then
  tail -n 30 "$DATOS/actualizacion.log" >&2
  di; di "La versión nueva no compila. Volviendo a la que había…"
  como_zoco git reset --quiet --hard "$antes"
  compilar_todo >>"$DATOS/actualizacion.log" 2>&1 || fallo "tampoco compila la versión anterior. El detalle está en $DATOS/actualizacion.log. La copia de antes de actualizar está en $COPIAS."
  servicios start
  fallo "la versión nueva no compila. ZOCO sigue con la versión anterior, funcionando. El detalle está en $DATOS/actualizacion.log"
fi

paso "5 de 5 · Arrancando"
servicios start
if [ "$PRUEBA" != 1 ]; then esperar_a_la_api || fallo "la API no contesta con la versión nueva. Mira:  sudo journalctl -u zoco-api -n 50   Para volver atrás:  sudo bash $RAIZ/infrastructure/servidor/restaurar.sh"; fi
di "Actualizado. Versión $(version_instalada)."
