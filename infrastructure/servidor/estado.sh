#!/usr/bin/env bash
# ZOCO · Cómo está todo, de un vistazo: versión, servicios, base de datos, última copia y sitio libre en el disco.
#
#   sudo bash infrastructure/servidor/estado.sh
. "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
solo_administrador
cargar_ajustes

di "ZOCO · versión $(version_instalada)"
di "Panel:   $ZOCO_URL_PANEL"
di "Tiendas: $ZOCO_URL_TIENDA"
di
if [ "$PRUEBA" != 1 ]; then
  # Los dos últimos son el reloj de la copia de cada noche y el vigilante que actualiza cuando el panel lo pide.
  for s in "${SERVICIOS[@]}" caddy postgresql redis-server zoco-copia.timer zoco-actualizar.path; do
    if systemctl is-active --quiet "$s"; then di "  en marcha   $s"; else di "  PARADO      $s   (míralo con: sudo journalctl -u $s -n 50)"; fi
  done
  di
fi
if grep -qF "import $(dirname "$CADDYFILE")/zoco.caddy" "$CADDYFILE" 2>/dev/null; then di "Caddy: ZOCO está en su configuración."
else di "Caddy: ZOCO NO está en su configuración, así que no se ve desde fuera. Se arregla con: sudo bash $RAIZ/infrastructure/servidor/caddy.sh"; fi
if salud="$(curl -fsS --max-time 5 "http://127.0.0.1:${PUERTO_API}/api/v1/salud" 2>/dev/null)"; then di "La API contesta: $salud"; else di "La API NO contesta."; fi
[ -n "${SMTP_URL:-}" ] && di "Correo saliente: puesto." || di "Correo saliente: SIN PONER. Los correos de los pedidos no salen. Se pone con ajustar.sh SMTP_URL …"
ultima="$(ls -1t "$COPIAS"/zoco-*.dump 2>/dev/null | head -n 1 || true)"
if [ -n "$ultima" ]; then
  horas=$(( ($(date +%s) - $(stat -c %Y "$ultima")) / 3600 ))
  di "Última copia: $(basename "$ultima") (hace $horas h, $(du -h "$ultima" | cut -f1)). Hay $(ls -1 "$COPIAS"/zoco-*.dump | wc -l) guardadas en $COPIAS."
  [ "$horas" -lt 30 ] || di "  AVISO: hace más de un día que no se hace copia."
else
  di "Última copia: NINGUNA todavía. Haz una con: sudo bash $RAIZ/infrastructure/servidor/copia.sh"
fi
di "Disco: $(df -h --output=avail,pcent "$DATOS" | tail -n 1 | awk '{ print $1 " libres (" $2 " ocupado)" }')"
