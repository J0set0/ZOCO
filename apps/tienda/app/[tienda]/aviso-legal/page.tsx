import { Pagina } from "../../../componentes/secciones";
import { contexto, conTitulo } from "../../../lib/contexto";
import { n } from "../../../lib/marcar";

export const dynamic = "force-dynamic";
export const generateMetadata = (p: { params: Promise<{ tienda: string }> }) => conTitulo(p.params, n("Aviso legal"));
export default async function Pagina_({ params }: { params: Promise<{ tienda: string }> }) {
  return <Pagina id="aviso-legal" c={await contexto(params)} />;
}
