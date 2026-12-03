#!/usr/bin/env bash
# ZOCO · Une ZOCO al Caddy del servidor (el que pone el https), sin tocar las otras webs que haya.
#
#   sudo bash infrastructure/servidor/caddy.sh
#
# Lo lanza el instalador, y se lanza solo cada vez que cambia el Caddyfile del servidor (por ejemplo, si el instalador de otra web
# lo vuelve a escribir y se lleva por delante lo de ZOCO). Se puede lanzar a mano las veces que haga falta: si ZOCO ya está, no cambia nada.
# Los sitios de ZOCO van en un archivo aparte (zoco.caddy); el Caddyfile solo lleva una línea que los trae y el permiso para los
# dominios propios de las tiendas. Antes de cambiarlo guarda una copia al lado y comprueba que el conjunto es válido; si no lo es, no toca nada.
. "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
solo_administrador
cargar_ajustes

DOMINIO_PANEL="${ZOCO_URL_PANEL#https://}"; DOMINIO_TIENDAS="${ZOCO_URL_TIENDA#https://}"
SITIOS="$(dirname "$CADDYFILE")/zoco.caddy"
mkdir -p "$(dirname "$CADDYFILE")"
sitios() {
  cat <<CADDY
# ZOCO · el panel, las tiendas y los dominios propios de las tiendas. Lo escribe caddy.sh: no lo cambies a mano.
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
}
cambiado=0
if [ ! -f "$SITIOS" ] || [ "$(sitios)" != "$(cat "$SITIOS")" ]; then sitios > "$SITIOS"; chmod 644 "$SITIOS"; cambiado=1; fi

hecho="$(node "$RAIZ/infrastructure/servidor/unir-caddy.mjs" "$CADDYFILE" "$SITIOS" "$PUERTO_API" "${ZOCO_CORREO_CERTIFICADOS:-}")"
no_se_puede() {
  printf 'Este servidor ya tenía otras webs en Caddy (%s) y no se ha podido añadir ZOCO sin riesgo, así que no se ha tocado.\nMotivo: %s\n' "$CADDYFILE" "$1"
  exit 3
}
case "$hecho" in
  igual) ;;
  nuevo|unido)
    if command -v caddy >/dev/null 2>&1 && ! motivo="$(caddy validate --adapter caddyfile --config "$CADDYFILE.con-zoco" 2>&1)"; then
      mv "$CADDYFILE.con-zoco" "$ETC/Caddyfile.propuesto"
      no_se_puede "Caddy no da por bueno el resultado: $(printf '%s' "$motivo" | tail -n 1)"
    fi
    if [ -s "$CADDYFILE" ]; then cp -p "$CADDYFILE" "$CADDYFILE.antes-de-zoco-$(date +%Y%m%d-%H%M%S)"; fi
    # Se escribe encima sin cambiar de archivo, para conservar su dueño y sus permisos.
    cat "$CADDYFILE.con-zoco" > "$CADDYFILE"; rm -f "$CADDYFILE.con-zoco"; cambiado=1 ;;
  a-mano:*) no_se_puede "${hecho#a-mano: }" ;;
  *) fallo "no se ha podido preparar la configuración de Caddy: $hecho" ;;
esac
# Solo se guardan las cinco últimas copias del Caddyfile.
ls -1t "$CADDYFILE".antes-de-zoco-* 2>/dev/null | tail -n +6 | while read -r vieja; do rm -f "$vieja"; done

if [ "$cambiado" = 1 ] && [ "$PRUEBA" != 1 ]; then systemctl reload caddy 2>/dev/null || systemctl restart caddy; fi
case "$hecho:$cambiado" in
  unido:*) di "Caddy: este servidor ya tenía otras webs. Se conservan, y se les ha añadido ZOCO (la copia de antes está al lado del Caddyfile)." ;;
  nuevo:*) di "Caddy: configurado para ZOCO." ;;
  igual:1) di "Caddy: los sitios de ZOCO, puestos al día." ;;
  *) di "Caddy: ZOCO ya estaba. No se ha cambiado nada." ;;
esac
