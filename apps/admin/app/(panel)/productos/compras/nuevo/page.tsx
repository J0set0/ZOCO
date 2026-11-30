import type { Metadata } from "next";
import Link from "next/link";
import { Cabecera, SinPermiso } from "../../../../../componentes/piezas";
import { paraElFormulario } from "../datos";
import { Formulario } from "../Formulario";

export const metadata: Metadata = { title: "Nuevo pedido de compra" };
export const dynamic = "force-dynamic";

export default async function NuevoPedidoDeCompra({ searchParams }: { searchParams: Promise<{ tienda?: string }> }) {
  const pedida = (await searchParams).tienda, d = await paraElFormulario(pedida);
  if (!d) return null;
  if (!d.permiso) return <><Cabecera titulo="Nuevo pedido de compra"><Link className="btn" href="/productos/compras">Salir</Link></Cabecera><SinPermiso /></>;
  return (
    <>
      <Cabecera titulo="Nuevo pedido de compra" sub={d.varias ? `Género para la tienda «${d.tienda.name}»` : undefined}><Link className="btn" href={`/productos/compras?tienda=${d.tienda.id}`}>Salir</Link></Cabecera>
      <Formulario tienda={d.tienda} proveedores={d.proveedores} almacenes={d.almacenes} disponibles={d.disponibles} />
    </>
  );
}
