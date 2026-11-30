import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { CompraEntera } from "../../../../../../componentes/compras";
import { Cabecera, SinPermiso } from "../../../../../../componentes/piezas";
import { leerDatos } from "../../../../../servidor";
import { ID, paraElFormulario } from "../../datos";
import { Formulario } from "../../Formulario";

export const metadata: Metadata = { title: "Cambiar el pedido de compra" };
export const dynamic = "force-dynamic";

export default async function CambiarPedidoDeCompra({ params, searchParams }: { params: Promise<{ compraId: string }>; searchParams: Promise<{ tienda?: string }> }) {
  const { compraId } = await params;
  if (!ID.test(compraId)) notFound();
  const pedida = (await searchParams).tienda, d = await paraElFormulario(pedida);
  if (!d) return null;
  if (!d.permiso) return <><Cabecera titulo="Cambiar el pedido de compra"><Link className="btn" href="/productos/compras">Salir</Link></Cabecera><SinPermiso /></>;
  const compra = await leerDatos<CompraEntera>("/purchase-orders/" + compraId);
  if (!compra) notFound();
  const ficha = `/productos/compras/${compra.id}?tienda=${d.tienda.id}`;
  if (compra.status !== "draft") redirect(ficha);
  return (
    <>
      <Cabecera titulo={`Cambiar el pedido ${compra.number}`} sub="Sigue en borrador hasta que lo des por enviado"><Link className="btn" href={ficha}>Salir</Link></Cabecera>
      <Formulario tienda={d.tienda} proveedores={d.proveedores} almacenes={d.almacenes} disponibles={d.disponibles} antes={compra} />
    </>
  );
}
