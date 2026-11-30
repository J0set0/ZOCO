import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ESTADOS_DE_PRODUCTO, type Caracteristica, type Categoria, type Producto } from "../../../../../componentes/catalogo";
import { Cabecera, Pildora, SinPermiso } from "../../../../../componentes/piezas";
import type { Tienda } from "../../../../../componentes/tiendas";
import { leerDatos, leerSesion } from "../../../../servidor";
import { Ficha } from "./Ficha";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ tiendaId: string; productoId: string }> };
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function leer(tiendaId: string, productoId: string) {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  if (!s.sesion.permissions.includes("productos.ver")) return { permiso: false as const };
  if (!ID.test(tiendaId) || !ID.test(productoId)) notFound();
  const [tienda, producto] = await Promise.all([leerDatos<Tienda>("/stores/" + tiendaId), leerDatos<Producto>(`/stores/${tiendaId}/products/${productoId}`)]);
  if (!tienda || !producto) notFound();
  return { permiso: true as const, tienda, producto, puedo: s.sesion.permissions.includes("productos.gestionar") && tienda.status !== "archived" };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tiendaId, productoId } = await params;
  const d = await leer(tiendaId, productoId);
  return { title: d?.permiso ? d.producto.title : "Productos" };
}

export default async function PaginaDeProducto({ params }: Props) {
  const { tiendaId, productoId } = await params;
  const d = await leer(tiendaId, productoId);
  if (!d) return null;
  if (!d.permiso) return <><Cabecera titulo="Productos" /><SinPermiso /></>;
  const raiz = `/stores/${tiendaId}`;
  const [impuestos, categorias, caracteristicas] = await Promise.all([
    leerDatos<{ data: { id: string; name: string }[] }>(raiz + "/tax-classes?limit=100"), leerDatos<{ data: Categoria[] }>(raiz + "/categories?limit=100"), leerDatos<{ data: Caracteristica[] }>(raiz + "/attributes?limit=100"),
  ]);
  return (
    <>
      <Cabecera titulo={d.producto.title} sub={`Producto de «${d.tienda.name}»`}>
        <Pildora tono={ESTADOS_DE_PRODUCTO[d.producto.status].tono} punto>{ESTADOS_DE_PRODUCTO[d.producto.status].nombre}</Pildora>
        <Link className="btn solo-ordenador" href={`/productos?tienda=${tiendaId}`}>Volver a productos</Link>
      </Cabecera>
      <Ficha tienda={d.tienda} producto={d.producto} impuestos={impuestos?.data ?? []} categorias={categorias?.data ?? []} caracteristicas={caracteristicas?.data ?? []} puedo={d.puedo} />
    </>
  );
}
