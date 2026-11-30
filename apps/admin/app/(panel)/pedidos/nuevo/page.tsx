import type { Metadata } from "next";
import Link from "next/link";
import type { ProductoEnLista } from "../../../../componentes/catalogo";
import type { ClienteEnLista } from "../../../../componentes/clientes";
import { Cabecera, SinPermiso } from "../../../../componentes/piezas";
import { leerDatos } from "../../../servidor";
import { tiendaElegida } from "../../productos/elegida";
import { Nuevo } from "./Nuevo";

export const metadata: Metadata = { title: "Crear pedido" };
export const dynamic = "force-dynamic";

export default async function CrearPedido({ searchParams }: { searchParams: Promise<{ tienda?: string }> }) {
  const e = await tiendaElegida((await searchParams).tienda, "pedidos.ver");
  if (!e) return null;
  const t = e.tienda;
  const volver = <Link className="btn" href={t ? `/pedidos?tienda=${t.id}` : "/pedidos"}>Salir</Link>;
  if (!e.ver || !e.permisos.includes("pedidos.gestionar") || !t || t.status === "archived") return <><Cabecera titulo="Crear pedido">{volver}</Cabecera><SinPermiso /></>;
  const [productos, clientes] = await Promise.all([
    e.permisos.includes("productos.ver") ? leerDatos<{ data: ProductoEnLista[] }>(`/stores/${t.id}/products?limit=100`) : null,
    e.permisos.includes("clientes.ver") ? leerDatos<{ data: ClienteEnLista[] }>(`/stores/${t.id}/customers?limit=100`) : null,
  ]);
  return (
    <>
      <Cabecera titulo="Crear pedido" sub={e.tiendas.length > 1 ? `En la tienda «${t.name}»` : "Para apuntar una venta hecha por teléfono o en el mostrador"}>{volver}</Cabecera>
      <Nuevo tienda={t} productos={productos?.data ?? []} clientes={clientes?.data ?? []} />
    </>
  );
}
