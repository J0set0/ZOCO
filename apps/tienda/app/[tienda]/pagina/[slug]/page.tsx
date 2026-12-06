import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Pagina } from "../../../../componentes/secciones";
import { leerPagina } from "../../../../componentes/secciones/Pagina";
import { contexto } from "../../../../lib/contexto";
import { u } from "../../../../lib/textos";
import { leerTienda } from "../../../../lib/api";

type Props = { params: Promise<{ tienda: string; slug: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tienda, slug } = await params;
  await leerTienda(tienda); // al leer la tienda se apunta el idioma en el que se pinta
  const p = await leerPagina(tienda, slug);
  return p ? { title: p.seo.title, description: p.seo.description ?? undefined } : { title: u("Página") };
}
export default async function PaginaPropia({ params }: Props) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) notFound();
  return <Pagina id="pagina" c={await contexto(params)} d={{ slug }} />;
}
