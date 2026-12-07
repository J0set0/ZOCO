import { notFound } from "next/navigation";
import type { Tienda } from "../../../../componentes/tiendas";
import { leerDatos, leerSesion } from "../../../servidor";

/** Lo que necesita cada apartado de una tienda: la tienda y qué puede hacer quien mira. Da «no encontrado» si no existe o no es suya. */
export async function leerTienda(tiendaId: string): Promise<{ tienda: Tienda; puedo: boolean; puedoCrear: boolean; gestiona: boolean; publica: boolean; disena: boolean; subeFotos: boolean; importa: boolean } | null> {
  const s = await leerSesion();
  if (s.estado !== "dentro" || !s.sesion.permissions.includes("tiendas.ver")) return null;
  const tienda = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tiendaId) ? await leerDatos<Tienda>("/stores/" + tiendaId) : null;
  if (!tienda) notFound();
  const gestiona = s.sesion.permissions.includes("tiendas.gestionar");
  // Una tienda archivada se puede consultar, pero no cambiar hasta recuperarla.
  return { tienda, gestiona, publica: s.sesion.permissions.includes("tiendas.publicar"), disena: s.sesion.permissions.includes("diseno.editar"), subeFotos: s.sesion.permissions.includes("productos.gestionar"), importa: s.sesion.permissions.includes("datos.importar"), puedo: gestiona && tienda.status !== "archived", puedoCrear: gestiona && s.sesion.storeId === null };
}
