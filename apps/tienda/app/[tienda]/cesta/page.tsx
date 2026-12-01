import type { Metadata } from "next";
import { Pagina } from "../../../componentes/secciones";
import { contexto } from "../../../lib/contexto";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tu cesta", robots: { index: false } };
export default async function Pagina_({ params }: { params: Promise<{ tienda: string }> }) {
  return <Pagina id="cesta" c={await contexto(params)} />;
}
