import type { Tienda } from "../../../componentes/tiendas";
import { leerDatos, leerSesion } from "../../servidor";

export interface Elegida { tiendas: Tienda[]; tienda: Tienda | null; ver: boolean; puedo: boolean; permisos: string[] }

/** La tienda sobre la que se trabaja en el catálogo o en los clientes: la de la dirección (?tienda=…) o, si no viene, la primera en uso. */
export async function tiendaElegida(pedida?: string, permiso = "productos.ver"): Promise<Elegida | null> {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  const ver = s.sesion.permissions.includes(permiso) && s.sesion.permissions.includes("tiendas.ver");
  if (!ver) return { tiendas: [], tienda: null, ver: false, puedo: false, permisos: s.sesion.permissions };
  const tiendas = (await leerDatos<{ data: Tienda[] }>("/stores?limit=100"))?.data ?? [];
  const tienda = tiendas.find((t) => t.id === pedida) ?? tiendas[0] ?? null;
  return { tiendas, tienda, ver, puedo: s.sesion.permissions.includes("productos.gestionar"), permisos: s.sesion.permissions };
}
