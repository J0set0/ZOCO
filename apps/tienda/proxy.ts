// Los dominios propios: cuando alguien entra por tienda.com, se busca de qué tienda es y se pinta esa tienda con direcciones
// limpias (tienda.com/producto/… en vez de /<número de la tienda>/producto/…). Por la dirección de ZOCO todo sigue igual.
import { NextResponse, type NextRequest } from "next/server";

const API = process.env.API_URL ?? "http://localhost:4000";
/** Lo que dice la API de cada dominio se recuerda un minuto: un dominio no cambia de tienda a cada momento. */
const recuerdo = new Map<string, { hasta: number; tienda: { storeId: string; primary: string | null } | null }>();
const propios = (): Set<string> => {
  const s = new Set(["localhost", "127.0.0.1", "[::1]"]);
  for (const u of [process.env.ZOCO_URL_TIENDA]) { try { if (u) s.add(new URL(u).hostname); } catch { /* sin configurar */ } }
  return s;
};
const ES_UUID = /^\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\/|$)/i;

async function tiendaDe(host: string) {
  const ya = recuerdo.get(host);
  if (ya && ya.hasta > Date.now()) return ya.tienda;
  let tienda: { storeId: string; primary: string | null } | null = null;
  try {
    const r = await fetch(`${API}/api/v1/storefront/domains/lookup?host=${encodeURIComponent(host)}`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    if (r.ok) tienda = (await r.json()) as { storeId: string; primary: string | null };
    else if (r.status !== 404) return undefined; // la API no responde bien: no se recuerda nada
  } catch { return undefined; }
  if (recuerdo.size > 5000) recuerdo.clear();
  recuerdo.set(host, { hasta: Date.now() + 60_000, tienda });
  return tienda;
}

export async function proxy(peticion: NextRequest) {
  const cabeceras = new Headers(peticion.headers);
  cabeceras.delete("x-zoco-tienda"); // solo la pone este paso: nadie de fuera puede fingirla
  const host = (peticion.headers.get("x-forwarded-host") ?? peticion.headers.get("host") ?? "").split(",")[0]!.trim().toLowerCase().replace(/:\d+$/, "");
  if (!host || propios().has(host)) return NextResponse.next({ request: { headers: cabeceras } });
  const ruta = peticion.nextUrl.pathname;
  const t = await tiendaDe(host);
  if (t === undefined) return new NextResponse("La tienda no responde. Inténtalo dentro de un momento.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "30" } });
  if (!t) return new NextResponse("Esta tienda no existe", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  // Si hay un dominio principal y se entra por otro, se lleva al principal (mejor para los buscadores y para el candado).
  if (t.primary && t.primary !== host) {
    const destino = new URL(peticion.nextUrl.pathname + peticion.nextUrl.search, `https://${t.primary}`);
    return NextResponse.redirect(destino, 308);
  }
  cabeceras.set("x-zoco-tienda", t.storeId);
  // Lo que ya va con el número de una tienda o es de la propia aplicación (fotos, estáticos) no se toca.
  if (ES_UUID.test(ruta) || ruta.startsWith("/api/") || ruta.startsWith("/_next/")) return NextResponse.next({ request: { headers: cabeceras } });
  const dentro = peticion.nextUrl.clone();
  dentro.pathname = `/${t.storeId}${ruta === "/" ? "" : ruta}`;
  return NextResponse.rewrite(dentro, { request: { headers: cabeceras } });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
