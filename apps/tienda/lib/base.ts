// La dirección base de una tienda: por la dirección de ZOCO es /<número de la tienda>; por su dominio propio, la raíz.
import "server-only";
import { headers } from "next/headers";

export async function baseDe(tiendaId: string): Promise<string> {
  return (await headers()).get("x-zoco-tienda") === tiendaId ? "" : `/${tiendaId}`;
}
/** El enlace a la portada: con dominio propio la base está vacía y la portada es «/». */
export const inicio = (base: string): string => base || "/";
