import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Pagina } from "../../../../componentes/secciones";
import { leer, leerTienda } from "../../../../lib/api";
import { contexto } from "../../../../lib/contexto";
import { u } from "../../../../lib/textos";

type Props = { params: Promise<{ tienda: string; slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const uno = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tienda, slug } = await params;
  await leerTienda(tienda); // al leer la tienda se apunta el idioma en el que se pinta
  const c = /^[a-z0-9-]{1,120}$/.test(slug) ? await leer<{ category: { name: string; seoTitle: string | null; seoDescription: string | null; description: string | null } }>(`/storefront/${tienda}/categories/${slug}?limit=1`) : null;
  return c ? { title: c.category.seoTitle ?? c.category.name, description: c.category.seoDescription ?? c.category.description ?? undefined } : { title: u("Categoría") };
}
export default async function Categoria({ params, searchParams }: Props) {
  const { slug } = await params, b = await searchParams;
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) notFound();
  return <Pagina id="categoria" c={await contexto(params)} d={{ filtros: { categoria: slug, q: uno(b.q), orden: uno(b.orden), desde: uno(b.desde), pagina: Number(uno(b.p)) || 1 } }} />;
}
