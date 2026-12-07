#!/usr/bin/env bash
# ZOCO · Cambiar un ajuste de la instalación y volver a arrancar con él.
#
#   sudo bash infrastructure/servidor/ajustar.sh SMTP_URL 'smtp://usuario:clave@servidor.de.correo:587'
#   sudo bash infrastructure/servidor/ajustar.sh CORREO_REMITENTE 'Mi Tienda <pedidos@mitienda.es>'
#   sudo bash infrastructure/servidor/ajustar.sh ZOCO_IA_CLAVE 'sk-ant-…'      (conecta la IA: el asistente y las traducciones; vacío la desconecta)
#   sudo bash infrastructure/servidor/ajustar.sh ZOCO_IA_PRECIO '0.10/0.50'    (lo que cuesta el modelo, en dólares por millón de tokens de entrada/salida; vacío, el que ZOCO conoce)
#
# Solo deja cambiar los ajustes de esta lista. Las claves de pago no van aquí: cada tienda pone las suyas en el panel.
. "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
solo_administrador
cargar_ajustes

PERMITIDOS="SMTP_URL CORREO_REMITENTE ZOCO_IA_CLAVE ZOCO_IA_MODELO ZOCO_IA_PRECIO ZOCO_MINUTOS_PARA_PAGAR ZOCO_TIENDAS_IP ZOCO_TIENDAS_DESTINO ZOCO_COPIAS_DIAS"
nombre="${1:-}"
[ $# -eq 2 ] || fallo "hacen falta el nombre del ajuste y su valor, el valor entre comillas simples. Se pueden cambiar: $PERMITIDOS"
valor="$2"
case " $PERMITIDOS " in *" $nombre "*) ;; *) fallo "«$nombre» no es un ajuste que se cambie así. Se pueden cambiar: $PERMITIDOS" ;; esac
case "$valor" in *$'\n'*|*'"'*|*'`'*|*'$'*|*'\'*) fallo "el valor no puede llevar comillas dobles, el signo del dólar, acentos graves, barras invertidas ni saltos de línea." ;; esac
case "$nombre" in
  SMTP_URL) [ -z "$valor" ] || [[ "$valor" =~ ^smtps?://[^[:space:]]+$ ]] || fallo "la dirección del correo tiene esta forma: smtp://usuario:clave@servidor:587" ;;
  ZOCO_IA_CLAVE) [ -z "$valor" ] || [[ "$valor" =~ ^sk-ant-[A-Za-z0-9_-]{20,}$ ]] || fallo "la clave de Anthropic empieza por sk-ant- y no lleva espacios. Se crea en console.anthropic.com, en «API keys»." ;;
  ZOCO_IA_MODELO) [[ "$valor" =~ ^claude-[a-z0-9.-]{3,60}$ ]] || fallo "el modelo se escribe como lo llama Anthropic, por ejemplo claude-haiku-5-5." ;;
  ZOCO_IA_PRECIO) [ -z "$valor" ] || [[ "$valor" =~ ^[0-9]+(\.[0-9]+)?/[0-9]+(\.[0-9]+)?$ ]] || fallo "el precio se escribe «entrada/salida» en dólares por millón de tokens, con punto para los decimales. Por ejemplo: 0.10/0.50" ;;
  ZOCO_MINUTOS_PARA_PAGAR|ZOCO_COPIAS_DIAS) [[ "$valor" =~ ^[0-9]{1,5}$ ]] || fallo "ese ajuste es un número." ;;
esac

cp "$ENV" "$ENV.anterior"
node -e '
const fs = require("node:fs"), [ruta, nombre, valor] = process.argv.slice(1);
const linea = nombre + "=" + (/[\s<>#]/.test(valor) ? JSON.stringify(valor) : valor);
let texto = fs.readFileSync(ruta, "utf8");
texto = new RegExp("^" + nombre + "=.*$", "m").test(texto) ? texto.replace(new RegExp("^" + nombre + "=.*$", "m"), () => linea) : texto.replace(/\n?$/, "\n" + linea + "\n");
fs.writeFileSync(ruta, texto);
' "$ENV" "$nombre" "$valor"
[ "$PRUEBA" = 1 ] || { chown root:zoco "$ENV" "$ENV.anterior"; chmod 640 "$ENV" "$ENV.anterior"; }

servicios restart
if [ "$PRUEBA" != 1 ]; then esperar_a_la_api || { cp "$ENV.anterior" "$ENV"; servicios restart; fallo "con ese valor ZOCO no arranca. Se ha vuelto al valor anterior."; }; fi
di "Hecho: $nombre cambiado y ZOCO arrancado otra vez."
