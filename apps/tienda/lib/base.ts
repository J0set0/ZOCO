// La dirección base de una tienda: por la dirección de ZOCO es /<número de la tienda>; por su dominio propio, la raíz. Si se está
// viendo en un idioma que no es el principal, detrás va su código (/en, /fr): así todos los enlaces siguen en ese idioma.
import "server-only";
import { headers } from "next/headers";

export async function baseDe(tiendaId: string): Promise<string> {
  const h = await headers(), idioma = h.get("x-zoco-idioma");
  return `${h.get("x-zoco-tienda") === tiendaId ? "" : `/${tiendaId}`}${idioma ? `/${idioma}` : ""}`;
}
/** El enlace a la portada: con dominio propio la base está vacía y la portada es «/». */
export const inicio = (base: string): string => base || "/";
