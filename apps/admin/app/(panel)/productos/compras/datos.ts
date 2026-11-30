import { redirect } from "next/navigation";
import type { Disponible, Proveedor } from "../../../../componentes/compras";
import { TIPOS, type Tienda } from "../../../../componentes/tiendas";
import { leerDatos, leerSesion } from "../../../servidor";
import { tiendaElegida } from "../elegida";

export const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type ParaElFormulario = { permiso: false } | { permiso: true; tienda: Tienda; varias: boolean; proveedores: Proveedor[]; almacenes: { id: string; name: string }[]; disponibles: Disponible[] };

/** Lo que necesita el formulario de un pedido de compra. Si falta algo para poder pedir, vuelve a la lista, que explica qué falta. */
export async function paraElFormulario(pedida?: string): Promise<ParaElFormulario | null> {
  const e = await tiendaElegida(pedida), s = await leerSesion();
  if (!e || s.estado !== "dentro") return null;
  if (!e.ver || !e.permisos.includes("existencias.ver") || !e.permisos.includes("compras.gestionar")) return { permiso: false };
  const t = e.tienda, lista = "/productos/compras" + (t ? `?tienda=${t.id}` : "");
  if (!t || t.status === "archived" || !TIPOS[t.kind].envia || s.sesion.storeId) redirect(lista);
  const [proveedores, existencias] = await Promise.all([leerDatos<{ data: Proveedor[] }>("/suppliers?limit=100"), leerDatos<{ data: Disponible[]; warehouses: { id: string; name: string }[] }>(`/stores/${t.id}/inventory?limit=100`)]);
  if (!proveedores?.data.length || !existencias?.warehouses.length) redirect(lista);
  return { permiso: true, tienda: t, varias: e.tiendas.length > 1, proveedores: proveedores.data, almacenes: existencias.warehouses, disponibles: existencias.data };
}
