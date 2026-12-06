import { Pagina } from "../../../../componentes/secciones";
import { contexto, conTitulo } from "../../../../lib/contexto";
import { n } from "../../../../lib/marcar";

type Props = { params: Promise<{ tienda: string; clave: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export const dynamic = "force-dynamic";
// El enlace del pedido lleva su clave: no se indexa y no se manda a otras webs al salir de aquí.
export const generateMetadata = (p: { params: Promise<{ tienda: string }> }) => conTitulo(p.params, n("Tu pedido"), { robots: { index: false, follow: false }, referrer: "no-referrer" });

export default async function Pedido({ params, searchParams }: Props) {
  const q = await searchParams;
  const pago = q.pago === "vuelta" || q.pago === "cancelado" || q.pago === "error" ? q.pago : null;
  return <Pagina id="pedido" c={await contexto(params)} d={{ clave: (await params).clave, nuevo: q.nuevo === "1", pago }} />;
}
