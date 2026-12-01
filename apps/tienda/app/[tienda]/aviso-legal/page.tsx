import type { Metadata } from "next";
import { Pagina } from "../../../componentes/secciones";
import { contexto } from "../../../lib/contexto";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Aviso legal" };
export default async function Pagina_({ params }: { params: Promise<{ tienda: string }> }) {
  return <Pagina id="aviso-legal" c={await contexto(params)} />;
}
