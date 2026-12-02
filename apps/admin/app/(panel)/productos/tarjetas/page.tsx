import type { Metadata } from "next";
import Link from "next/link";
import { Cabecera, SinPermiso, Vacio } from "../../../../componentes/piezas";
import { leerDatos } from "../../../servidor";
import { BarraDelCatalogo } from "../Barra";
import { tiendaElegida } from "../elegida";
import type { Tarjeta } from "./comun";
import { Tarjetas } from "./Tarjetas";

export const metadata: Metadata = { title: "Tarjetas regalo" };
export const dynamic = "force-dynamic";

export default async function PaginaDeTarjetas({ searchParams }: { searchParams: Promise<{ tienda?: string }> }) {
  const e = await tiendaElegida((await searchParams).tienda);
  if (!e) return null;
  // El saldo de las tarjetas es dinero: se ve con el permiso de ver cobros.
  if (!e.ver || !e.permisos.includes("pagos.ver")) return <><Cabecera titulo="Productos" /><SinPermiso /></>;
  if (!e.tienda) return <><Cabecera titulo="Productos" /><section className="tarjeta"><Vacio titulo="Primero necesitas una tienda" icono="tienda" accion={<Link className="btn principal" href="/tiendas">Ir a Tiendas</Link>}>Las tarjetas regalo son de cada tienda.</Vacio></section></>;
  const lista = await leerDatos<{ data: Tarjeta[]; nextCursor: string | null }>(`/stores/${e.tienda.id}/gift-cards?limit=100`);
  return (
    <>
      <Cabecera titulo="Productos" />
      <BarraDelCatalogo tiendas={e.tiendas} tienda={e.tienda} />
      <Tarjetas tiendaId={e.tienda.id} tarjetas={lista?.data ?? []} hayMas={Boolean(lista?.nextCursor)} puedo={e.permisos.includes("descuentos.gestionar") && e.tienda.status !== "archived"} puedoVender={e.puedo && e.tienda.status !== "archived"} />
    </>
  );
}
