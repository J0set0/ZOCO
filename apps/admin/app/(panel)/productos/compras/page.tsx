import type { Metadata } from "next";
import Link from "next/link";
import type { Compra, Proveedor } from "../../../../componentes/compras";
import { Cabecera, SinPermiso, Vacio } from "../../../../componentes/piezas";
import { TIPOS } from "../../../../componentes/tiendas";
import { leerDatos, leerSesion } from "../../../servidor";
import { BarraDelCatalogo } from "../Barra";
import { tiendaElegida } from "../elegida";
import { Compras } from "./Compras";

export const metadata: Metadata = { title: "Compras" };
export const dynamic = "force-dynamic";

export default async function PaginaDeCompras({ searchParams }: { searchParams: Promise<{ tienda?: string; ver?: string; cursor?: string }> }) {
  const { tienda: pedida, ver, cursor } = await searchParams;
  const e = await tiendaElegida(pedida);
  if (!e) return null;
  if (!e.ver || !e.permisos.includes("existencias.ver")) return <><Cabecera titulo="Productos" /><SinPermiso /></>;
  if (!e.tienda) return <><Cabecera titulo="Productos" /><section className="tarjeta"><Vacio titulo="Primero necesitas una tienda" icono="tienda" accion={<Link className="btn principal" href="/tiendas">Ir a Tiendas</Link>}>Las compras dan entrada al género de tus tiendas.</Vacio></section></>;
  const t = e.tienda, s = await leerSesion();
  const marco = (dentro: React.ReactNode) => <><Cabecera titulo="Productos" /><BarraDelCatalogo tiendas={e.tiendas} tienda={t} />{dentro}</>;
  if (!TIPOS[t.kind].envia) return marco(<section className="tarjeta"><Vacio titulo="Esta tienda no compra género" icono="descarga">Vende productos digitales: no hay nada que pedir a un proveedor ni que guardar en un almacén.</Vacio></section>);
  if (s.estado === "dentro" && s.sesion.storeId) return marco(<section className="tarjeta"><Vacio titulo="Las compras las lleva la organización" icono="candado">Tu acceso es solo para esta tienda. Los pedidos a proveedores los lleva quien administra la organización.</Vacio></section>);
  const todos = ver === "todos";
  const consulta = new URLSearchParams({ limit: "20", ...(todos ? {} : { status: "open" }), ...(cursor ? { cursor } : {}) });
  const [lista, proveedores, existencias] = await Promise.all([
    leerDatos<{ data: Compra[]; nextCursor: string | null }>(`/purchase-orders?${consulta.toString()}`), leerDatos<{ data: Proveedor[] }>("/suppliers?limit=100"),
    leerDatos<{ warehouses: { id: string; name: string }[] }>(`/stores/${t.id}/inventory?limit=1`),
  ]);
  return marco(<Compras tienda={t} compras={lista?.data ?? []} siguiente={lista?.nextCursor ?? null} todos={todos} conCursor={Boolean(cursor)} proveedores={proveedores?.data ?? []}
    conAlmacen={(existencias?.warehouses ?? []).length > 0} puedo={e.permisos.includes("compras.gestionar")} archivada={t.status === "archived"} />);
}
