"use client";

// Cuenta una página vista, para la analítica de la tienda. No usa cookies ni guarda nada en el navegador: solo dice qué clase de
// página se ha visto y, si se viene de otra web, de cuál. Si falla, no pasa nada: una visita sin contar no es un error para quien compra.
import { useEffect } from "react";

export function Visita({ base, clase, producto }: { base: string; clase: string; producto?: string }) {
  useEffect(() => {
    try {
      // De dónde se viene solo interesa si es otra web: pasar de una página a otra de la tienda no es «venir de».
      let referencia: string | null = null;
      if (document.referrer) { try { if (new URL(document.referrer).host !== window.location.host) referencia = document.referrer; } catch { /* no es una dirección */ } }
      const datos = JSON.stringify({ kind: clase, productId: producto ?? null, referrer: referencia });
      const donde = `${base}/visita`;
      if (!navigator.sendBeacon?.(donde, new Blob([datos], { type: "application/json" })))
        void fetch(donde, { method: "POST", body: datos, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => undefined);
    } catch { /* sin contar */ }
  }, [base, clase, producto]);
  return null;
}
