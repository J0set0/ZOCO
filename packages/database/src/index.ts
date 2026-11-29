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
  return new pg.Pool({ connectionString: url, max: maximo });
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
