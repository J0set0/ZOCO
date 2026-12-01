import type { Metadata } from "next";
import { Pagina } from "../../../../componentes/secciones";
import { contexto } from "../../../../lib/contexto";

type Props = { params: Promise<{ tienda: string; clave: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export const dynamic = "force-dynamic";
// El enlace del pedido lleva su clave: no se indexa y no se manda a otras webs al salir de aquí.
export const metadata: Metadata = { title: "Tu pedido", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Pedido({ params, searchParams }: Props) {
  const q = await searchParams;
  const pago = q.pago === "vuelta" || q.pago === "cancelado" || q.pago === "error" ? q.pago : null;
  return <Pagina id="pedido" c={await contexto(params)} d={{ clave: (await params).clave, nuevo: q.nuevo === "1", pago }} />;
}
