// Cada tienda: sus datos, sus colores, la cabecera con su menú y su cesta, y el pie.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import { Cabecera, Pie } from "../../componentes/Armazon";
import { leerCategorias, leerCesta, leerTienda } from "../../lib/api";
import { variables } from "../../lib/plantilla";

type Props = { params: Promise<{ tienda: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await leerTienda((await params).tienda);
  if (!t) return { title: "Tienda no encontrada" };
  return {
    title: { default: t.seo.title ?? t.name, template: `%s · ${t.name}` },
    description: t.seo.description ?? undefined,
    robots: { index: true, follow: true },
    openGraph: { siteName: t.name, locale: "es_ES", type: "website" },
  };
}

export default async function LayoutDeTienda({ children, params }: Props & { children: ReactNode }) {
  const id = (await params).tienda;
  const t = await leerTienda(id);
  if (!t) notFound();
  const [categorias, cesta] = await Promise.all([leerCategorias(t.id), leerCesta(t.id)]);
  const base = `/${t.id}`;
  return (
    <div className="raiz" style={variables(t.branding.accentColor ?? t.branding.primaryColor) as CSSProperties} lang={t.language}>
      <Cabecera t={t} base={base} categorias={categorias} unidades={cesta?.itemCount ?? 0} />
      <main id="contenido">{children}</main>
      <Pie t={t} base={base} categorias={categorias} />
    </div>
  );
}
