// Aquí llega el aviso de «página vista» que manda cada página de la tienda. Se pasa a la API con la dirección y el navegador de
// quien visita (que la API usa para no contarlo dos veces y no guarda), y con su petición de que no se le siga, si la ha hecho.
// Responde siempre lo mismo: quien visita no tiene por qué saber si se le ha contado.
import { ES_UUID, pedir } from "../../../lib/api";

const CLASES = new Set(["inicio", "producto", "categoria", "pagina", "carrito", "pago", "otra"]);
const nada = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(peticion: Request, { params }: { params: Promise<{ tienda: string }> }): Promise<Response> {
  const { tienda } = await params;
  if (!ES_UUID.test(tienda)) return nada();
  let cuerpo: { kind?: unknown; productId?: unknown; referrer?: unknown };
  try { cuerpo = JSON.parse((await peticion.text()).slice(0, 4000)) as typeof cuerpo; } catch { return nada(); }
  if (typeof cuerpo?.kind !== "string" || !CLASES.has(cuerpo.kind)) return nada();
  await pedir("POST", `/storefront/${tienda.toLowerCase()}/visits`, {
    kind: cuerpo.kind,
    productId: typeof cuerpo.productId === "string" && ES_UUID.test(cuerpo.productId) ? cuerpo.productId : null,
    referrer: typeof cuerpo.referrer === "string" ? cuerpo.referrer.slice(0, 2000) : null,
  }, {}, 4);
  return nada();
}
