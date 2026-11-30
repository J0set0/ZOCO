import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ESTADOS_DE_COMPRA, type CompraEntera } from "../../../../../componentes/compras";
import { Cabecera, Pildora, SinPermiso } from "../../../../../componentes/piezas";
import { leerDatos, leerSesion } from "../../../../servidor";
import { ID } from "../datos";
import { Ficha } from "./Ficha";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ compraId: string }>; searchParams: Promise<{ tienda?: string }> };

async function leer(compraId: string) {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  if (!s.sesion.permissions.includes("existencias.ver")) return { permiso: false as const };
  if (!ID.test(compraId)) notFound();
  const compra = await leerDatos<CompraEntera>("/purchase-orders/" + compraId);
  if (!compra) notFound();
  return { permiso: true as const, compra, puedo: s.sesion.permissions.includes("compras.gestionar") };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = await leer((await params).compraId);
  return { title: d?.permiso ? `Pedido de compra ${d.compra.number}` : "Compras" };
}

export default async function PaginaDeCompra({ params, searchParams }: Props) {
  const d = await leer((await params).compraId);
  if (!d) return null;
  if (!d.permiso) return <><Cabecera titulo="Compras" /><SinPermiso /></>;
  const pedida = (await searchParams).tienda, c = d.compra;
  const tiendaId = pedida && ID.test(pedida) ? pedida : (c.items[0]?.storeId ?? "");
  const lista = "/productos/compras" + (tiendaId ? `?tienda=${tiendaId}` : "");
  return (
    <>
      <Cabecera titulo={`Pedido de compra ${c.number}`} sub={`A ${c.supplierName}`}>
        <Pildora tono={ESTADOS_DE_COMPRA[c.status].tono} punto>{ESTADOS_DE_COMPRA[c.status].nombre}</Pildora>
        <Link className="btn solo-ordenador" href={lista}>Volver a compras</Link>
      </Cabecera>
      <Ficha compra={c} tiendaId={tiendaId} lista={lista} puedo={d.puedo} />
    </>
  );
}
