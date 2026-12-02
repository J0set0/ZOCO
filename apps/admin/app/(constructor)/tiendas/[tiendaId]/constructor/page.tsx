import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { Plantilla, Temas } from "../../../../../componentes/aspecto";
import type { Categoria } from "../../../../../componentes/catalogo";
import type { Tienda } from "../../../../../componentes/tiendas";
import { leerDatos, leerSesion } from "../../../../servidor";
import { Constructor } from "./Constructor";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Constructor visual" };

/** El constructor visual de una tienda. Solo para quien puede editar el diseño, y no en una tienda archivada. */
export default async function PaginaDelConstructor({ params }: { params: Promise<{ tiendaId: string }> }) {
  const { tiendaId } = await params, s = await leerSesion();
  if (s.estado !== "dentro" || !s.sesion.permissions.includes("tiendas.ver")) return null;
  const tienda = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tiendaId) ? await leerDatos<Tienda>("/stores/" + tiendaId) : null;
  if (!tienda) notFound();
  if (!s.sesion.permissions.includes("diseno.editar") || tienda.status === "archived") redirect(`/tiendas/${tienda.id}/aspecto`);
  const [plantillas, temas, categorias, paginas] = await Promise.all([
    leerDatos<{ data: Plantilla[] }>("/templates"), leerDatos<Temas>(`/stores/${tienda.id}/themes`),
    leerDatos<{ data: Categoria[] }>(`/stores/${tienda.id}/categories?limit=100`), leerDatos<{ data: { title: string; slug: string; status: string }[] }>(`/stores/${tienda.id}/pages`),
  ]);
  const plantilla = plantillas?.data.find((p) => p.key === (temas?.activeTemplate ?? "lujo-sereno")) ?? plantillas?.data[0];
  if (!plantilla) notFound();
  const lista = categorias?.data ?? [];
  // Adónde puede llevar el botón de una sección: la colección entera, una categoría o una página propia ya publicada.
  const destinos = [
    { valor: "/coleccion", nombre: "Toda la colección" },
    ...lista.map((c) => ({ valor: `/coleccion/${c.slug}`, nombre: `La categoría «${c.name}»` })),
    ...(paginas?.data ?? []).filter((p) => p.status === "published").map((p) => ({ valor: `/pagina/${p.slug}`, nombre: `La página «${p.title}»` })),
  ];
  return <Constructor tienda={tienda} plantilla={plantilla} tema={temas?.data.find((x) => x.isActive) ?? null} categorias={lista.map((c) => ({ name: c.name, slug: c.slug }))} destinos={destinos}
    puedeSubir={s.sesion.permissions.includes("productos.gestionar")} />;
}
