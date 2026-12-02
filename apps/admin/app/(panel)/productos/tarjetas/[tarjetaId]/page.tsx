import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Cabecera, SinPermiso } from "../../../../../componentes/piezas";
import { leerDatos } from "../../../../servidor";
import { BarraDelCatalogo } from "../../Barra";
import { tiendaElegida } from "../../elegida";
import type { Tarjeta } from "../comun";
import { Ficha } from "./Ficha";

export const metadata: Metadata = { title: "Tarjeta regalo" };
export const dynamic = "force-dynamic";

export default async function PaginaDeTarjeta({ params, searchParams }: { params: Promise<{ tarjetaId: string }>; searchParams: Promise<{ tienda?: string }> }) {
  const [{ tarjetaId }, { tienda }] = await Promise.all([params, searchParams]);
  const e = await tiendaElegida(tienda);
  if (!e) return null;
  if (!e.ver || !e.permisos.includes("pagos.ver")) return <><Cabecera titulo="Productos" /><SinPermiso /></>;
  if (!e.tienda || !/^[0-9a-f-]{36}$/i.test(tarjetaId)) notFound();
  const t = await leerDatos<Tarjeta>(`/stores/${e.tienda.id}/gift-cards/${tarjetaId}`);
  if (!t) notFound();
  return (
    <>
      <Cabecera titulo="Productos" />
      <BarraDelCatalogo tiendas={e.tiendas} tienda={e.tienda} />
      <Ficha tiendaId={e.tienda.id} t={t} puedo={e.permisos.includes("descuentos.gestionar") && e.tienda.status !== "archived"} verPedidos={e.permisos.includes("pedidos.ver")} />
    </>
  );
}
