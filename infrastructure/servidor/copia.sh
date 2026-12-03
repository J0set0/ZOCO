#!/usr/bin/env bash
# ZOCO · Copia de seguridad: la base de datos, las fotos y archivos, y los ajustes (con el secreto, sin el que no se leen las claves guardadas).
#
#   sudo bash infrastructure/servidor/copia.sh
#
# Se lanza sola cada noche. Deja tres archivos con la misma fecha en /var/backups/zoco y borra las copias de más de 14 días.
# Una copia en el mismo servidor no basta: si el servidor se pierde, se pierde con él. Llévatelas fuera.
. "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
solo_administrador
cargar_ajustes

mkdir -p "$COPIAS"; chmod 700 "$COPIAS"
umask 077
marca="$(date +%Y%m%d-%H%M%S)"
base="$COPIAS/zoco-$marca"

pg pg_dump --format=custom "$BD" > "$base.dump.parcial"
# Una copia que no se puede leer no es una copia: se comprueba antes de darla por buena.
pg_restore --list "$base.dump.parcial" >/dev/null || { rm -f "$base.dump.parcial"; fallo "la copia de la base de datos ha salido dañada. No se ha guardado."; }
mv "$base.dump.parcial" "$base.dump"

if [ "${ZOCO_ALMACEN:-local}" = local ] && [ -d "${ZOCO_CARPETA_DE_ARCHIVOS:-}" ]; then
  tar -C "$(dirname "$ZOCO_CARPETA_DE_ARCHIVOS")" -czf "$base.archivos.tar.gz" "$(basename "$ZOCO_CARPETA_DE_ARCHIVOS")"
fi
cp "$ENV" "$base.ajustes"

# Las copias antiguas se van borrando. Las de antes de una restauración o de una actualización se guardan igual de tiempo.
find "$COPIAS" -maxdepth 1 -name 'zoco-*' -type f -mtime "+${ZOCO_COPIAS_DIAS:-14}" -delete

di "Copia hecha: $base.dump ($(du -h "$base.dump" | cut -f1))$([ -f "$base.archivos.tar.gz" ] && printf ', archivos (%s)' "$(du -h "$base.archivos.tar.gz" | cut -f1)") y ajustes."
di "Para volver a ella:  sudo bash $RAIZ/infrastructure/servidor/restaurar.sh $marca"
