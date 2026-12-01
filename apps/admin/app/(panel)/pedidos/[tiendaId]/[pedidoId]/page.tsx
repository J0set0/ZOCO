import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { COBROS_DE_PEDIDO, EN_LINEA, ESTADOS_DE_PEDIDO, quienCompra, type Paso, type Pedido } from "../../../../../componentes/pedidos";
import { Cabecera, Pildora, SinPermiso } from "../../../../../componentes/piezas";
import type { Tienda } from "../../../../../componentes/tiendas";
import { leerDatos, leerSesion } from "../../../../servidor";
import { Ficha, type FormaDePago } from "./Ficha";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ tiendaId: string; pedidoId: string }> };
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function leer(tiendaId: string, pedidoId: string) {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  const permisos = s.sesion.permissions;
  if (!permisos.includes("pedidos.ver")) return { permiso: false as const };
  if (!ID.test(tiendaId) || !ID.test(pedidoId)) notFound();
  const [tienda, pedido] = await Promise.all([leerDatos<Tienda>("/stores/" + tiendaId), leerDatos<Pedido>(`/stores/${tiendaId}/orders/${pedidoId}`)]);
  if (!tienda || !pedido) notFound();
  return { permiso: true as const, tienda, pedido, permisos };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tiendaId, pedidoId } = await params;
  const d = await leer(tiendaId, pedidoId);
  return { title: d?.permiso ? `Pedido ${d.pedido.name}` : "Pedidos" };
}

export default async function PaginaDePedido({ params }: Props) {
  const { tiendaId, pedidoId } = await params;
  const d = await leer(tiendaId, pedidoId);
  if (!d) return null;
  if (!d.permiso) return <><Cabecera titulo="Pedidos" /><SinPermiso /></>;
  const p = d.pedido, viva = d.tienda.status !== "archived", cobra = viva && d.permisos.includes("pagos.reembolsar") && d.permisos.includes("tiendas.ver");
  const [historial, formas] = await Promise.all([
    leerDatos<{ data: Paso[] }>(`/stores/${tiendaId}/orders/${pedidoId}/history`),
    cobra ? leerDatos<{ data: FormaDePago[] }>(`/stores/${tiendaId}/payment-methods?limit=100`) : null,
  ]);
  return (
    <>
      <Cabecera titulo={`Pedido ${p.name}`} sub={`De ${quienCompra(p)}`}>
        {p.status === "cancelled" ? <Pildora tono="error" punto>Cancelado</Pildora> : p.fulfillmentStatus === "returned" ? <><Pildora punto>Género devuelto</Pildora><Pildora tono={COBROS_DE_PEDIDO[p.paymentStatus].tono}>{COBROS_DE_PEDIDO[p.paymentStatus].nombre}</Pildora></>
          : p.paymentStatus === "refunded" ? <Pildora punto>Dinero devuelto</Pildora> : <><Pildora tono={ESTADOS_DE_PEDIDO[p.status].tono} punto>{ESTADOS_DE_PEDIDO[p.status].nombre}</Pildora><Pildora tono={COBROS_DE_PEDIDO[p.paymentStatus].tono}>{COBROS_DE_PEDIDO[p.paymentStatus].nombre}</Pildora>{p.fulfillmentStatus === "fulfilled" && p.status !== "completed" ? <Pildora tono="bien">Entregado</Pildora> : p.fulfillmentStatus === "partially_fulfilled" ? <Pildora tono="info">Salido en parte</Pildora> : null}</>}
        <Link className="btn solo-ordenador" href={`/pedidos?tienda=${tiendaId}`}>Volver a pedidos</Link>
      </Cabecera>
      <Ficha tiendaId={tiendaId} pedido={p} historial={historial?.data ?? []} formas={(formas?.data ?? []).filter((f) => f.isEnabled && !EN_LINEA[f.provider])} puedo={viva && d.permisos.includes("pedidos.gestionar")} cobra={cobra} veCliente={d.permisos.includes("clientes.ver")}
        emite={viva && d.permisos.includes("facturas.emitir")} configura={d.permisos.includes(p.invoicing?.ownData ? "tiendas.gestionar" : "organizacion.administrar")} />
    </>
  );
}
