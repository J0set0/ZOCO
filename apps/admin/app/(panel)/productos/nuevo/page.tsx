import type { Metadata } from "next";
import Link from "next/link";
import type { Categoria } from "../../../../componentes/catalogo";
import { Cabecera, SinPermiso } from "../../../../componentes/piezas";
import { leerDatos } from "../../../servidor";
import { tiendaElegida } from "../elegida";
import { Nuevo } from "./Nuevo";

export const metadata: Metadata = { title: "Crear producto" };
export const dynamic = "force-dynamic";

export default async function CrearProducto({ searchParams }: { searchParams: Promise<{ tienda?: string; tarjeta?: string }> }) {
  const pedido = await searchParams, tarjeta = pedido.tarjeta === "1";
  const e = await tiendaElegida(pedido.tienda);
  if (!e) return null;
  const t = e.tienda;
  const volver = <Link className="btn" href={t ? `/productos?tienda=${t.id}` : "/productos"}>Salir</Link>;
  if (!e.ver || !e.puedo || !t || t.status === "archived") return <><Cabecera titulo="Crear producto">{volver}</Cabecera><SinPermiso /></>;
  const [impuestos, categorias] = await Promise.all([leerDatos<{ data: { id: string; name: string }[] }>(`/stores/${t.id}/tax-classes?limit=100`), leerDatos<{ data: Categoria[] }>(`/stores/${t.id}/categories?limit=100`)]);
  return (
    <>
      <Cabecera titulo={tarjeta ? "Crear tarjeta regalo" : "Crear producto"} sub={e.tiendas.length > 1 ? `En la tienda «${t.name}»` : undefined}>{volver}</Cabecera>
      <Nuevo tienda={t} impuestos={impuestos?.data ?? []} categorias={categorias?.data ?? []} tarjeta={tarjeta} />
    </>
  );
}
