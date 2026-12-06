import { Pagina } from "../../../componentes/secciones";
import { contexto, conTitulo } from "../../../lib/contexto";
import { n } from "../../../lib/marcar";

export const dynamic = "force-dynamic";
export const generateMetadata = (p: { params: Promise<{ tienda: string }> }) => conTitulo(p.params, n("Tu cesta"), { robots: { index: false } });
export default async function Pagina_({ params }: { params: Promise<{ tienda: string }> }) {
  return <Pagina id="cesta" c={await contexto(params)} />;
}
