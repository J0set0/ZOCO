// El navegador habla siempre con el panel, y el panel pasa aquí las peticiones a la API.
// Así las cookies de sesión son del propio panel y la API no tiene que abrirse a otros orígenes.
// La dirección de la API se lee al atender cada petición (variable API_URL), no al compilar.
import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

const PASAN_DE_IDA = ["cookie", "content-type", "content-length", "if-none-match", "x-zoco-csrf", "user-agent", "accept", "accept-language", "idempotency-key", "authorization"];
const PASAN_DE_VUELTA = ["content-type", "content-length", "retry-after", "x-request-id", "cache-control", "content-disposition", "etag", "content-security-policy", "x-content-type-options"];

async function pasar(peticion: NextRequest, { params }: { params: Promise<{ ruta: string[] }> }): Promise<Response> {
  const base = process.env.API_URL ?? "http://localhost:4000";
  const { ruta } = await params;
  const destino = `${base}/api/v1/${ruta.map(encodeURIComponent).join("/")}${peticion.nextUrl.search}`;
  const cabeceras = new Headers();
  for (const nombre of PASAN_DE_IDA) {
    const valor = peticion.headers.get(nombre);
    if (valor) cabeceras.set(nombre, valor);
  }
  // La dirección de internet de quien llama, para que la API cuente bien los intentos de cada uno.
  const origen = peticion.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (origen) cabeceras.set("x-forwarded-for", origen);

  let respuesta: Response;
  // Al subir un archivo, su contenido pasa a la API según llega, sin guardarlo entero en memoria, y con tiempo de sobra.
  const subida = (peticion.method === "PUT" && ruta.at(-1) === "content") || (peticion.method === "POST" && ruta.join("/") === "library/templates/import");
  const reloj = new AbortController();
  const tope = setTimeout(() => reloj.abort(), subida ? 30 * 60_000 : 30_000);
  try {
    const conCuerpo = !["GET", "HEAD"].includes(peticion.method);
    respuesta = await fetch(destino, {
      method: peticion.method, headers: cabeceras, body: !conCuerpo ? undefined : subida ? peticion.body : await peticion.arrayBuffer(),
      redirect: "manual", cache: "no-store", signal: reloj.signal, ...(subida ? { duplex: "half" } : {}),
    } as RequestInit);
  } catch {
    clearTimeout(tope);
    return new Response(JSON.stringify({ type: "about:blank", status: 503, code: "servicio_no_disponible", title: "ZOCO no responde", detail: "Inténtalo dentro de un momento." }),
      { status: 503, headers: { "content-type": "application/problem+json; charset=utf-8", "cache-control": "no-store" } });
  }
  // La respuesta ya ha empezado: un archivo grande puede tardar en bajar lo que haga falta.
  clearTimeout(tope);
  const vuelta = new Headers();
  for (const nombre of PASAN_DE_VUELTA) {
    const valor = respuesta.headers.get(nombre);
    if (valor) vuelta.set(nombre, valor);
  }
  for (const cookie of respuesta.headers.getSetCookie()) vuelta.append("set-cookie", cookie);
  return new Response(respuesta.status === 204 || respuesta.status === 304 ? null : respuesta.body, { status: respuesta.status, headers: vuelta });
}

export { pasar as GET, pasar as POST, pasar as PUT, pasar as PATCH, pasar as DELETE };
