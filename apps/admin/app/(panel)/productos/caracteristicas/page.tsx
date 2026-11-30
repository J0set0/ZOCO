import type { Metadata } from "next";
import Link from "next/link";
import type { Caracteristica } from "../../../../componentes/catalogo";
import { Cabecera, SinPermiso, Vacio } from "../../../../componentes/piezas";
import { leerDatos } from "../../../servidor";
import { BarraDelCatalogo } from "../Barra";
import { tiendaElegida } from "../elegida";
import { Caracteristicas } from "./Caracteristicas";

export const metadata: Metadata = { title: "Características" };
export const dynamic = "force-dynamic";

export default async function PaginaDeCaracteristicas({ searchParams }: { searchParams: Promise<{ tienda?: string }> }) {
  const e = await tiendaElegida((await searchParams).tienda);
  if (!e) return null;
  if (!e.ver) return <><Cabecera titulo="Productos" /><SinPermiso /></>;
  if (!e.tienda) return <><Cabecera titulo="Productos" /><section className="tarjeta"><Vacio titulo="Primero necesitas una tienda" icono="tienda" accion={<Link className="btn principal" href="/tiendas">Ir a Tiendas</Link>}>Las características son de cada tienda.</Vacio></section></>;
  const lista = await leerDatos<{ data: Caracteristica[] }>(`/stores/${e.tienda.id}/attributes?limit=100`);
  return (
    <>
      <Cabecera titulo="Productos" />
      <BarraDelCatalogo tiendas={e.tiendas} tienda={e.tienda} />
      <Caracteristicas tiendaId={e.tienda.id} caracteristicas={lista?.data ?? []} puedo={e.puedo && e.tienda.status !== "archived"} />
    </>
  );
}
