// Cabeceras de seguridad de todas las pantallas del panel. Se ponen en cada petición (y no al compilar) porque dependen de
// la dirección de las tiendas, que es la única web de fuera que el panel puede enseñar dentro de su pantalla (el constructor visual).
import { NextResponse } from "next/server";

/** El origen de las tiendas (https://tiendas.ejemplo.es), si está configurado y bien escrito. */
const tiendas = (): string => { try { const u = new URL(process.env.ZOCO_URL_TIENDA ?? "http://localhost:3100"); return u.protocol === "https:" || u.protocol === "http:" ? u.origin : ""; } catch { return ""; } };
const DESARROLLO = process.env.NODE_ENV !== "production";

/**
 * La política de contenido del panel: todo sale del propio panel. Nadie puede meterlo en un marco, no carga programas ni estilos
 * de otras webs, no envía formularios fuera y solo habla con su propia dirección (la API va por detrás, a través del panel).
 * Los programas en línea se permiten porque el propio Next.js los necesita para arrancar cada pantalla.
 */
export function politica(): string {
  const t = tiendas();
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${DESARROLLO ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${t ? " " + t : ""}`,
    "font-src 'self' data:",
    `connect-src 'self'${DESARROLLO ? " ws: wss:" : ""}`,
    `frame-src 'self'${t ? " " + t : ""}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function proxy() {
  const r = NextResponse.next();
  r.headers.set("Content-Security-Policy", politica());
  r.headers.set("X-Frame-Options", "DENY");
  r.headers.set("X-Content-Type-Options", "nosniff");
  r.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  r.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return r;
}

// La API que pasa por el panel (/api/…) pone sus propias cabeceras: las de un archivo descargado no son las de una pantalla.
export const config = { matcher: ["/((?!api/|_next/static|_next/image).*)"] };
