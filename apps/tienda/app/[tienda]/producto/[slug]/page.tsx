import type { Metadata } from "next";
import { Pagina } from "../../../../componentes/secciones";
import { leerProducto } from "../../../../componentes/secciones/Producto";
import { contexto } from "../../../../lib/contexto";

type Props = { params: Promise<{ tienda: string; slug: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tienda, slug } = await params;
  const p = await leerProducto(tienda, slug);
  if (!p) return { title: "Producto" };
  return { title: p.seo.title, description: p.seo.description ?? undefined, openGraph: { title: p.seo.title, images: p.images[0] ? [{ url: p.images[0].url, alt: p.images[0].alt ?? p.title }] : [] } };
}
export default async function Producto({ params }: Props) {
  return <Pagina id="producto" c={await contexto(params)} d={{ slug: (await params).slug }} />;
}
