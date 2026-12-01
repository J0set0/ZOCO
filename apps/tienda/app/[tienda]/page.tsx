import { Pagina } from "../../componentes/secciones";
import { contexto } from "../../lib/contexto";

export const dynamic = "force-dynamic";
export default async function Inicio({ params }: { params: Promise<{ tienda: string }> }) {
  return <Pagina id="inicio" c={await contexto(params)} />;
}
