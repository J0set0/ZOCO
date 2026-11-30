import type { Metadata } from "next";
import Link from "next/link";
import { Cabecera, SinPermiso, Vacio } from "../../../../componentes/piezas";
import { leerDatos } from "../../../servidor";
import { BarraDelCatalogo } from "../Barra";
import { tiendaElegida } from "../elegida";
import { Existencias, type Almacen, type Linea, type Movimiento } from "./Existencias";

export const metadata: Metadata = { title: "Existencias" };
export const dynamic = "force-dynamic";

export default async function PaginaDeExistencias({ searchParams }: { searchParams: Promise<{ tienda?: string; q?: string; ver?: string; cursor?: string }> }) {
  const { tienda: pedida, q = "", ver, cursor } = await searchParams;
  const e = await tiendaElegida(pedida);
  if (!e) return null;
  if (!e.ver || !e.permisos.includes("existencias.ver")) return <><Cabecera titulo="Productos" /><SinPermiso /></>;
  if (!e.tienda) return <><Cabecera titulo="Productos" /><section className="tarjeta"><Vacio titulo="Primero necesitas una tienda" icono="tienda" accion={<Link className="btn principal" href="/tiendas">Ir a Tiendas</Link>}>Las existencias son de cada tienda.</Vacio></section></>;
  const t = e.tienda, pocas = ver === "pocas";
  const consulta = new URLSearchParams({ limit: "30", ...(q.trim() ? { q: q.trim() } : {}), ...(pocas ? { low: "true" } : {}), ...(cursor ? { cursor } : {}) });
  const [lista, almacenes, movimientos] = await Promise.all([
    leerDatos<{ data: Linea[]; nextCursor: string | null; warehouses: { id: string; name: string }[] }>(`/stores/${t.id}/inventory?${consulta.toString()}`),
    leerDatos<{ data: Almacen[] }>("/warehouses?limit=100"), leerDatos<{ data: Movimiento[] }>(`/stores/${t.id}/inventory/movements?limit=15`),
  ]);
  return (
    <>
      <Cabecera titulo="Productos" />
      <BarraDelCatalogo tiendas={e.tiendas} tienda={t} />
      <Existencias tienda={t} lineas={lista?.data ?? []} siguiente={lista?.nextCursor ?? null} deLaTienda={lista?.warehouses ?? []} almacenes={almacenes?.data ?? []} movimientos={movimientos?.data ?? []}
        busca={q.trim()} pocas={pocas} conCursor={Boolean(cursor)} puedo={e.permisos.includes("existencias.gestionar") && t.status !== "archived"} />
    </>
  );
}
