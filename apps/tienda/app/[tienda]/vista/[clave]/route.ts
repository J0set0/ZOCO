// El enlace privado de vista previa: guarda su clave en una cookie de esta tienda y lleva a la portada. Si la clave no tiene
// forma de serlo, ni se guarda; si no vale (caducada, anulada), la tienda sencillamente no aparece.
// Con «?tema=…» enseña un tema guardado de la tienda en lugar del que ve el público (para probarlo antes de activarlo); sin él,
// vuelve a enseñar el del público.
import { NextResponse } from "next/server";
import { CLAVE_DE_VISTA, COOKIE_DE_TEMA, COOKIE_DE_VISTA, ES_UUID } from "../../../../lib/api";

export async function GET(peticion: Request, { params }: { params: Promise<{ tienda: string; clave: string }> }): Promise<Response> {
  const { tienda, clave } = await params;
  if (!ES_UUID.test(tienda) || !CLAVE_DE_VISTA.test(clave) || clave.slice(0, 32) !== tienda.replaceAll("-", "").toLowerCase()) return new NextResponse("Este enlace no vale", { status: 404 });
  const caduca = parseInt(clave.split(".")[2]!, 36) * 1000;
  const segundos = Math.floor((caduca - Date.now()) / 1000);
  if (!(segundos > 0)) return new NextResponse("Este enlace ha caducado", { status: 404 });
  // La vuelta va sin servidor («/<tienda>»), para que el navegador siga en la dirección por la que entró. Detrás del servidor web,
  // la dirección que ve esta aplicación es la de dentro (localhost): con ella, el enlace acababa llevando a «localhost».
  const r = new NextResponse(null, { status: 303, headers: { Location: `/${tienda}` } });
  const segura = peticion.headers.get("x-forwarded-proto") === "https" || process.env.ZOCO_URL_TIENDA?.startsWith("https://") === true;
  r.cookies.set(`${COOKIE_DE_VISTA}_${tienda.replaceAll("-", "")}`, clave, { httpOnly: true, sameSite: "lax", secure: segura, path: "/", maxAge: Math.min(segundos, 7 * 86_400) });
  const tema = new URL(peticion.url).searchParams.get("tema"), cookieDeTema = `${COOKIE_DE_TEMA}_${tienda.replaceAll("-", "")}`;
  if (tema && ES_UUID.test(tema)) r.cookies.set(cookieDeTema, tema.toLowerCase(), { httpOnly: true, sameSite: "lax", secure: segura, path: "/", maxAge: Math.min(segundos, 7 * 86_400) });
  else r.cookies.set(cookieDeTema, "", { httpOnly: true, sameSite: "lax", secure: segura, path: "/", maxAge: 0 });
  r.headers.set("Cache-Control", "no-store");
  r.headers.set("Referrer-Policy", "no-referrer");
  return r;
}
