// Cada tienda: sus datos, sus colores, la cabecera con su menú y su cesta, y el pie.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import { Cabecera, Pie } from "../../componentes/Armazon";
import { leerCategorias, leerCesta, leerTienda } from "../../lib/api";
import { plantillaDe, variables } from "../../lib/plantilla";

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
  const base = `/${t.id}`, p = plantillaDe(t.theme?.template), v = variables(p, t.theme?.tokens?.acento ?? t.branding.accentColor ?? t.branding.primaryColor);
  return (
    <div className={`raiz p-${p.metadata.id}`} style={v as CSSProperties} lang={t.language}>
      {/* El fondo de la página entera, también lo que asoma al estirar la pantalla del móvil. */}
      <style>{`html,body{background:${v["--fondo"]}}`}</style>
      <Cabecera t={t} p={p} base={base} categorias={categorias} unidades={cesta?.itemCount ?? 0} />
      <main id="contenido">{children}</main>
      <Pie t={t} p={p} base={base} categorias={categorias} />
    </div>
  );
}
