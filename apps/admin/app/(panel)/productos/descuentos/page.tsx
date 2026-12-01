import type { Metadata } from "next";
import Link from "next/link";
import { Cabecera, SinPermiso, Vacio } from "../../../../componentes/piezas";
import { leerDatos } from "../../../servidor";
import { BarraDelCatalogo } from "../Barra";
import { tiendaElegida } from "../elegida";
import type { Descuento } from "./comun";
import { Descuentos } from "./Descuentos";

export const metadata: Metadata = { title: "Descuentos" };
export const dynamic = "force-dynamic";

export default async function PaginaDeDescuentos({ searchParams }: { searchParams: Promise<{ tienda?: string }> }) {
  const e = await tiendaElegida((await searchParams).tienda);
  if (!e) return null;
  if (!e.ver) return <><Cabecera titulo="Productos" /><SinPermiso /></>;
  if (!e.tienda) return <><Cabecera titulo="Productos" /><section className="tarjeta"><Vacio titulo="Primero necesitas una tienda" icono="tienda" accion={<Link className="btn principal" href="/tiendas">Ir a Tiendas</Link>}>Los descuentos son de cada tienda.</Vacio></section></>;
  const lista = await leerDatos<{ data: Descuento[] }>(`/stores/${e.tienda.id}/discounts`);
  return (
    <>
      <Cabecera titulo="Productos" />
      <BarraDelCatalogo tiendas={e.tiendas} tienda={e.tienda} />
      <Descuentos tiendaId={e.tienda.id} descuentos={lista?.data ?? []} puedo={e.permisos.includes("descuentos.gestionar") && e.tienda.status !== "archived"} />
    </>
  );
}
