import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { Categoria, ProductoEnLista } from "../../../../../componentes/catalogo";
import { Cabecera, SinPermiso } from "../../../../../componentes/piezas";
import { leerDatos } from "../../../../servidor";
import { BarraDelCatalogo } from "../../Barra";
import { tiendaElegida } from "../../elegida";
import type { Descuento } from "../comun";
import { Formulario } from "./Formulario";

export const metadata: Metadata = { title: "Descuento" };
export const dynamic = "force-dynamic";

export default async function PaginaDeDescuento({ params, searchParams }: { params: Promise<{ descuentoId: string }>; searchParams: Promise<{ tienda?: string }> }) {
  const [{ descuentoId }, { tienda }] = await Promise.all([params, searchParams]);
  const e = await tiendaElegida(tienda);
  if (!e) return null;
  if (!e.ver) return <><Cabecera titulo="Productos" /><SinPermiso /></>;
  if (!e.tienda) notFound();
  if (descuentoId !== "nuevo" && !/^[0-9a-f-]{36}$/i.test(descuentoId)) notFound();
  const t = e.tienda.id;
  const [d, productos, categorias] = await Promise.all([
    descuentoId === "nuevo" ? null : leerDatos<Descuento>(`/stores/${t}/discounts/${descuentoId}`),
    leerDatos<{ data: ProductoEnLista[] }>(`/stores/${t}/products?limit=100`),
    leerDatos<{ data: Categoria[] }>(`/stores/${t}/categories?limit=100`),
  ]);
  if (descuentoId !== "nuevo" && !d) notFound();
  return (
    <>
      <Cabecera titulo="Productos" />
      <BarraDelCatalogo tiendas={e.tiendas} tienda={e.tienda} />
      <Formulario tiendaId={t} d={d} puedo={e.permisos.includes("descuentos.gestionar") && e.tienda.status !== "archived"}
        productos={(productos?.data ?? []).filter((p) => p.status !== "archived").map((p) => ({ id: p.id, nombre: p.title }))} categorias={(categorias?.data ?? []).map((c) => ({ id: c.id, nombre: c.name }))} />
    </>
  );
}
