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
/**
 * El idioma en la dirección: el principal de la tienda va sin nada y los demás, con su código detrás de la tienda (/<tienda>/en/producto/…
 * o, con dominio propio, /en/producto/…). Aquí se quita de la dirección y se pasa a las páginas en una cabecera; que la tienda tenga
 * ese idioma lo comprueba la página con los datos de la tienda.
 */
const IDIOMAS = "es|ca|gl|eu|en|fr|pt-PT|de|it";
const CON_TIENDA_E_IDIOMA = new RegExp(`^(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/(${IDIOMAS})(/.*)?$`);
const CON_IDIOMA = new RegExp(`^/(${IDIOMAS})(/.*)?$`);
/** La dirección con la que el constructor visual del panel enseña una tienda dentro de su pantalla: lleva la clave de vista previa. */
const DE_CONSTRUCTOR = /^\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/constructor\/([0-9a-f]{32}\.[0-9a-z]{1,10}\.[0-9a-z]{1,10}\.[A-Za-z0-9_-]{43})\/?$/i;
/** El origen del panel (https://panel.ejemplo.es), si está configurado y bien escrito. */
const panel = (): string | null => { try { const u = new URL(process.env.ZOCO_URL_PANEL ?? ""); return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null; } catch { return null; } };

/**
 * Quién puede meter esta página en un marco. Lo normal es que nadie de fuera (así nadie puede engañar a un cliente poniendo la tienda
 * debajo de otra página). La única excepción es la dirección del constructor visual, que solo puede enmarcar el panel de ZOCO.
 */
function conMarco(r: NextResponse, deConstructor: boolean): NextResponse {
  const origen = deConstructor ? panel() : null;
  if (origen) r.headers.set("Content-Security-Policy", `frame-ancestors 'self' ${origen}`);
  else { r.headers.set("Content-Security-Policy", "frame-ancestors 'self'"); r.headers.set("X-Frame-Options", "SAMEORIGIN"); }
  // La dirección lleva la clave: no se guarda ni se le dice a nadie de fuera de dónde se viene. A la propia tienda sí (same-origin),
  // porque así las fotos que pide esta página pueden enseñar de dónde vienen y verse aunque la tienda no esté publicada.
  if (deConstructor) { r.headers.set("Cache-Control", "no-store"); r.headers.set("Referrer-Policy", "same-origin"); r.headers.set("X-Robots-Tag", "noindex, nofollow"); }
  return r;
}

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
  cabeceras.delete("x-zoco-constructor");
  cabeceras.delete("x-zoco-idioma");
  cabeceras.delete("x-zoco-ruta");
  const host = (peticion.headers.get("x-forwarded-host") ?? peticion.headers.get("host") ?? "").split(",")[0]!.trim().toLowerCase().replace(/:\d+$/, "");
  let ruta = peticion.nextUrl.pathname, conIdioma = false;
  const deTienda = CON_TIENDA_E_IDIOMA.exec(ruta);
  if (deTienda) { cabeceras.set("x-zoco-idioma", deTienda[2]!); ruta = deTienda[1]! + (deTienda[3] ?? ""); conIdioma = true; }
  /** Sigue con la página de siempre o, si la dirección traía el idioma, con la misma página sin él. */
  const seguir = () => {
    if (!conIdioma) return NextResponse.next({ request: { headers: cabeceras } });
    const dentro = peticion.nextUrl.clone();
    dentro.pathname = ruta;
    return NextResponse.rewrite(dentro, { request: { headers: cabeceras } });
  };
  // La página dentro de la tienda (/producto/…), para decir a los buscadores dónde está en cada idioma.
  const dentroDeLaTienda = (r: string) => cabeceras.set("x-zoco-ruta", r.replace(ES_UUID, "/").replace(/\/$/, ""));
  if (!host || propios().has(host)) {
    // El constructor visual solo entra por la dirección de ZOCO. Su clave se pasa a la página en una cabecera, porque dentro del
    // marco del panel no se puede contar con las cookies. Que la clave valga lo decide la API, como con cualquier vista previa.
    const c = DE_CONSTRUCTOR.exec(ruta);
    if (c) cabeceras.set("x-zoco-constructor", `${c[1]!.toLowerCase()} ${c[2]!}`);
    dentroDeLaTienda(ruta);
    return conMarco(seguir(), Boolean(c));
  }
  const t = await tiendaDe(host);
  if (t === undefined) return conMarco(new NextResponse("La tienda no responde. Inténtalo dentro de un momento.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "30" } }), false);
  if (!t) return conMarco(new NextResponse("Esta tienda no existe", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } }), false);
  // Si hay un dominio principal y se entra por otro, se lleva al principal (mejor para los buscadores y para el candado).
  if (t.primary && t.primary !== host) {
    const destino = new URL(peticion.nextUrl.pathname + peticion.nextUrl.search, `https://${t.primary}`);
    return conMarco(NextResponse.redirect(destino, 308), false);
  }
  cabeceras.set("x-zoco-tienda", t.storeId);
  // Lo que ya va con el número de una tienda o es de la propia aplicación (fotos, estáticos) no se toca.
  if (ES_UUID.test(ruta) || ruta.startsWith("/api/") || ruta.startsWith("/_next/")) { dentroDeLaTienda(ruta); return conMarco(seguir(), false); }
  const propia = CON_IDIOMA.exec(ruta);
  if (propia) { cabeceras.set("x-zoco-idioma", propia[1]!); ruta = propia[2] ?? "/"; }
  dentroDeLaTienda(ruta);
  const dentro = peticion.nextUrl.clone();
  dentro.pathname = `/${t.storeId}${ruta === "/" ? "" : ruta}`;
  return conMarco(NextResponse.rewrite(dentro, { request: { headers: cabeceras } }), false);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
