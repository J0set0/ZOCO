// Las fotos de los productos se sirven desde la propia tienda: se piden a la API y se pasan tal cual, con su caché.
import { CLAVE_DE_VISTA, COOKIE_DE_VISTA, ES_UUID } from "../../../../../../../lib/api";

const BASE = process.env.API_URL ?? "http://localhost:4000";
const PASAN = ["content-type", "content-length", "cache-control", "etag", "last-modified", "content-security-policy", "x-content-type-options", "content-disposition"];

export async function GET(peticion: Request, { params }: { params: Promise<{ tienda: string; archivo: string }> }): Promise<Response> {
  const { tienda, archivo } = await params;
  if (!ES_UUID.test(tienda) || !ES_UUID.test(archivo)) return new Response("No existe", { status: 404 });
  const cabeceras = new Headers();
  const siCambia = peticion.headers.get("if-none-match");
  if (siCambia) cabeceras.set("if-none-match", siCambia);
  const origen = peticion.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (origen) cabeceras.set("x-forwarded-for", origen);
  // Las fotos de una tienda en vista previa también necesitan su clave.
  const nombre = `${COOKIE_DE_VISTA}_${tienda.replaceAll("-", "")}=`;
  const vista = (peticion.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(nombre))?.slice(nombre.length);
  if (vista && CLAVE_DE_VISTA.test(vista)) cabeceras.set("x-zoco-vista", vista);
  let r: Response;
  try {
    r = await fetch(`${BASE}/api/v1/storefront/${tienda}/images/${archivo}`, { headers: cabeceras, cache: "no-store", signal: AbortSignal.timeout(15000) });
  } catch {
    return new Response("La tienda no responde", { status: 503 });
  }
  const vuelta = new Headers();
  for (const n of PASAN) { const v = r.headers.get(n); if (v) vuelta.set(n, v); }
  return new Response(r.status === 200 ? r.body : null, { status: r.status, headers: vuelta });
}
