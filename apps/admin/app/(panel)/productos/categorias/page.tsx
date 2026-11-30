import type { Metadata } from "next";
import Link from "next/link";
import type { Categoria } from "../../../../componentes/catalogo";
import { Cabecera, SinPermiso, Vacio } from "../../../../componentes/piezas";
import { leerDatos } from "../../../servidor";
import { BarraDelCatalogo } from "../Barra";
import { tiendaElegida } from "../elegida";
import { Categorias } from "./Categorias";

export const metadata: Metadata = { title: "Categorías" };
export const dynamic = "force-dynamic";

export default async function PaginaDeCategorias({ searchParams }: { searchParams: Promise<{ tienda?: string }> }) {
  const e = await tiendaElegida((await searchParams).tienda);
  if (!e) return null;
  if (!e.ver) return <><Cabecera titulo="Productos" /><SinPermiso /></>;
  if (!e.tienda) return <><Cabecera titulo="Productos" /><section className="tarjeta"><Vacio titulo="Primero necesitas una tienda" icono="tienda" accion={<Link className="btn principal" href="/tiendas">Ir a Tiendas</Link>}>Las categorías son de cada tienda.</Vacio></section></>;
  const categorias = await leerDatos<{ data: Categoria[] }>(`/stores/${e.tienda.id}/categories?limit=100`);
  return (
    <>
      <Cabecera titulo="Productos" />
      <BarraDelCatalogo tiendas={e.tiendas} tienda={e.tienda} />
      <Categorias tiendaId={e.tienda.id} categorias={categorias?.data ?? []} puedo={e.puedo && e.tienda.status !== "archived"} />
    </>
  );
}
