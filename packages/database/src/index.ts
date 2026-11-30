// ZOCO · Acceso a datos con separación entre organizaciones.
// Toda consulta de la aplicación pasa por «conOrganizacion», que abre una transacción
// y fija la organización y la persona. Las reglas de la base de datos hacen el resto.
import pg from "pg";

export interface Contexto {
  /** Organización con la que se trabaja. Sin ella, las tablas protegidas no devuelven nada. */
  organizationId?: string;
  /** Persona que ha entrado. Permite ver sus propias pertenencias al elegir organización. */
  userId?: string;
}

export function crearConexion(url: string, maximo = 10): pg.Pool {
  return new pg.Pool({ connectionString: url, max: maximo, options: "-c TimeZone=UTC" });
}

export async function conOrganizacion<T>(
  conexion: pg.Pool,
  contexto: Contexto,
  tarea: (cliente: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const cliente = await conexion.connect();
  try {
    await cliente.query("BEGIN");
    // «true» = el valor solo vive dentro de esta transacción; no se queda pegado a la conexión.
    await cliente.query(
      "SELECT set_config('app.organization_id', $1, true), set_config('app.user_id', $2, true)",
      [contexto.organizationId ?? "", contexto.userId ?? ""],
    );
    const resultado = await tarea(cliente);
    await cliente.query("COMMIT");
    return resultado;
  } catch (error) {
    await cliente.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    cliente.release();
  }
}

// ───────────────────────── Cliente con tipos (Prisma) ─────────────────────────
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generado/prisma/client.js";

export * as Modelos from "./generado/prisma/client.js";

/**
 * Crea el cliente de la aplicación. Nunca devuelve contraseñas, secretos del doble paso ni huellas de claves:
 * esas columnas se omiten siempre (y además el usuario de la base de datos no tiene permiso para leerlas).
 */
export function crearCliente(url: string, maximo = 10) {
  return new PrismaClient({
    // La sesión de la base de datos va siempre en UTC: así una fecha enviada sin zona no se desplaza
    // aunque el servidor esté configurado en otra zona horaria.
    adapter: new PrismaPg({ connectionString: url, max: maximo, options: "-c TimeZone=UTC" }),
    omit: {
      user: { passwordHash: true, mfaSecret: true },
      session: { tokenHash: true },
    },
  });
}

export type Cliente = ReturnType<typeof crearCliente>;
/** El cliente dentro de una transacción con la organización y la persona ya fijadas. */
export type Tx = Parameters<Parameters<Cliente["$transaction"]>[0]>[0];

/**
 * Ejecuta una tarea dentro de una transacción con la organización y la persona fijadas.
 * Es la única puerta de la aplicación a los datos: sin organización, las tablas protegidas no devuelven nada.
 */
export function conContexto<T>(cliente: Cliente, contexto: Contexto, tarea: (tx: Tx) => Promise<T>): Promise<T> {
  return cliente.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.organization_id', ${contexto.organizationId ?? ""}, true), set_config('app.user_id', ${contexto.userId ?? ""}, true)`;
    return tarea(tx);
  });
}
