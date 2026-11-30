// ZOCO · Piezas que usan todos los módulos de la API: listas por páginas y registro de actividad.
import type { Tx } from "@zoco/database";
import type { Quien } from "./acceso.js";
import { z } from "./validar.js";

export const Identificador = z.uuid("Ese identificador no es válido");
export const Pagina = z.object({
  limit: z.coerce.number({ error: "El límite debe ser un número" }).int().min(1, "El límite mínimo es 1").max(100, "El límite máximo es 100").default(50),
  cursor: z.uuid("El cursor no es válido").optional(),
});
export type Pagina = z.infer<typeof Pagina>;

/** Argumentos de búsqueda para pedir una página: una fila de más, para saber si quedan. */
export const trozo = (p: Pagina) => ({ take: p.limit + 1, ...(p.cursor ? { cursor: { id: p.cursor }, skip: 1 } : {}) });

/** Convierte las filas pedidas con «trozo» en la respuesta de una lista por páginas. */
export function enPagina<F extends { id: string }>(filas: F[], p: Pagina): { data: F[]; nextCursor: string | null } {
  const quedan = filas.length > p.limit;
  const data = quedan ? filas.slice(0, p.limit) : filas;
  return { data, nextCursor: quedan ? data[data.length - 1]!.id : null };
}

/** Apunta en el registro de actividad quién hizo qué. Va en la misma transacción que el cambio: o quedan los dos o ninguno. */
export async function anotar(tx: Tx, quien: Quien, accion: string, tipo: string, id: string | null, datos: Record<string, unknown> = {}, tiendaId: string | null = null): Promise<void> {
  await tx.auditLog.create({
    data: {
      organizationId: quien.organizacionId!, storeId: tiendaId, actorUserId: quien.usuarioId, actorType: quien.claveDeApiId ? "system" : "user",
      action: accion, entityType: tipo, entityId: id, data: (quien.claveDeApiId ? { ...datos, claveDeApi: quien.claveDeApiId } : datos) as object,
    },
  });
}

/** Apunta que ha pasado algo, para que otras partes de la plataforma reaccionen. También va en la misma transacción. */
export async function anunciar(tx: Tx, quien: Quien, suceso: string, tipo: string, id: string, datos: Record<string, unknown> = {}, tiendaId: string | null = null): Promise<void> {
  await tx.domainEvent.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, type: suceso, entityType: tipo, entityId: id, payload: datos as object } });
}
