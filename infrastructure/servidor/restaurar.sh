#!/usr/bin/env bash
# ZOCO · Volver a una copia de seguridad: deja la base de datos y los archivos como estaban en ese momento.
#
#   sudo bash infrastructure/servidor/restaurar.sh              (enseña las copias que hay)
#   sudo bash infrastructure/servidor/restaurar.sh 20261202-033000
#
# Antes de tocar nada hace una copia de cómo está ahora, por si hay que deshacerlo. Lo hecho después de la copia elegida se pierde.
. "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
solo_administrador
cargar_ajustes

marca="${1:-}"
if [ -z "$marca" ]; then
  di "Copias que hay en $COPIAS (la más reciente, la última):"
  ls -1 "$COPIAS" 2>/dev/null | sed -n 's/^zoco-\([0-9]\{8\}-[0-9]\{6\}\)\.dump$/  \1/p'
  di; di "Para volver a una:  sudo bash $RAIZ/infrastructure/servidor/restaurar.sh <fecha-hora>"
  exit 0
fi
base="$COPIAS/zoco-$marca"
[ -f "$base.dump" ] || fallo "no hay ninguna copia con la fecha «$marca» en $COPIAS. Lanza esta orden sin nada detrás para ver las que hay."
pg_restore --list "$base.dump" >/dev/null || fallo "esa copia está dañada y no se puede leer."

if [ "${ZOCO_SI:-}" != 1 ]; then
  di "Vas a dejar ZOCO como estaba el ${marca:6:2}/${marca:4:2}/${marca:0:4} a las ${marca:9:2}:${marca:11:2}."
  di "Todo lo hecho después (pedidos, productos, clientes) se pierde. Antes se guarda una copia de cómo está ahora."
  read -r -p "Escribe SI en mayúsculas para seguir: " respuesta
  [ "$respuesta" = SI ] || fallo "no se ha tocado nada."
fi

paso "1 de 4 · Copia de cómo está ahora"
bash "$(dirname "${BASH_SOURCE[0]}")/copia.sh"

paso "2 de 4 · Parando ZOCO"
servicios stop

paso "3 de 4 · Restaurando la base de datos y los archivos"
pg psql -q -d postgres -c "DROP DATABASE IF EXISTS \"${BD}\" WITH (FORCE)" >/dev/null
pg psql -q -d postgres -c "CREATE DATABASE \"${BD}\" ENCODING 'UTF8' TEMPLATE template0" >/dev/null
pg pg_restore --exit-on-error --dbname "$BD" < "$base.dump"
# El secreto de la copia tiene que ser el de la instalación: con otro no se leen las claves de pago ni el doble paso guardados.
if [ -f "$base.ajustes" ]; then
  de_la_copia="$(sed -n 's/^ZOCO_SECRETO=//p' "$base.ajustes")"
  if [ -n "$de_la_copia" ] && [ "$de_la_copia" != "$ZOCO_SECRETO" ]; then
    cp "$ENV" "$ENV.antes-de-restaurar-$(date +%Y%m%d-%H%M%S)"
    node -e 'const fs = require("node:fs"), [ruta, secreto] = process.argv.slice(1); fs.writeFileSync(ruta, fs.readFileSync(ruta, "utf8").replace(/^ZOCO_SECRETO=.*$/m, () => "ZOCO_SECRETO=" + secreto));' "$ENV" "$de_la_copia"
    di "La copia venía de otra instalación: se ha puesto su secreto en los ajustes (el anterior queda guardado al lado)."
    cargar_ajustes
  fi
fi
poner_clave_de_la_aplicacion
if [ -f "$base.archivos.tar.gz" ] && [ "${ZOCO_ALMACEN:-local}" = local ]; then
  carpeta="$ZOCO_CARPETA_DE_ARCHIVOS"
  [ -d "$carpeta" ] && mv "$carpeta" "$carpeta.antes-de-restaurar-$(date +%Y%m%d-%H%M%S)"
  tar -C "$(dirname "$carpeta")" -xzf "$base.archivos.tar.gz"
  [ "$PRUEBA" = 1 ] || chown -R zoco:zoco "$carpeta"
fi
# Si la copia es de una versión anterior del programa, se le aplican las novedades de la base de datos.
migrar >/dev/null 2>&1 || fallo "la copia se ha restaurado, pero no se le han podido aplicar las novedades de la base de datos. Lánzalo otra vez o mira: sudo journalctl -u zoco-api -n 50"

paso "4 de 4 · Arrancando"
servicios start
if [ "$PRUEBA" != 1 ]; then esperar_a_la_api || fallo "la API no contesta después de restaurar. Mira:  sudo journalctl -u zoco-api -n 50"; fi
di "Restaurado. ZOCO está como el ${marca:6:2}/${marca:4:2}/${marca:0:4} a las ${marca:9:2}:${marca:11:2}."
