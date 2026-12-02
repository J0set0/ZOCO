// ZOCO · No repetir operaciones: la misma petición con la misma clave se hace una sola vez y devuelve la misma respuesta.
import { Injectable } from "@nestjs/common";
import { contextoDe, type Quien } from "./acceso.js";
import { huella } from "./criptografia.js";
import { choca, noValido } from "./errores.js";
import { Bd } from "./servicios.js";

const UN_DIA = 24 * 3600_000;
const CABECERA = "Idempotency-Key";

@Injectable()
export class Idempotencia {
  constructor(private readonly bd: Bd) {}

  /**
   * Hace la tarea una sola vez por clave. Sin clave, la hace sin más.
   * La clave vale un día y es de la organización: otra organización puede usar la misma sin chocar.
   * Con «paraGuardar» se elige qué parte de la respuesta se guarda: lo que solo debe verse una vez (el código de una tarjeta
   * regalo) no se guarda, y quien repita la petición recibe la respuesta sin ello.
   */
  async unaVez<T>(quien: Quien, ambito: string, clave: string | undefined, cuerpo: unknown, tarea: () => Promise<T>, paraGuardar: (respuesta: T) => unknown = (r) => r): Promise<T> {
    if (clave === undefined || clave === "") return tarea();
    if (!/^[\x21-\x7e]{8,200}$/.test(clave)) throw noValido([{ field: CABECERA, message: "La clave para no repetir la operación debe tener entre 8 y 200 caracteres, sin espacios" }]);
    const organizationId = quien.organizacionId!;
    const donde = { organizationId_scope_key: { organizationId, scope: ambito, key: clave } };
    const requestHash = huella(JSON.stringify(cuerpo ?? null));

    for (let intento = 0; intento < 2; intento++) {
      try {
        await this.bd.con(contextoDe(quien), (tx) => tx.idempotencyKey.create({ data: { organizationId, scope: ambito, key: clave, requestHash, expiresAt: new Date(Date.now() + UN_DIA) } }));
        break; // la clave es nuestra: se hace la tarea
      } catch (error) {
        if ((error as { code?: string }).code !== "P2002") throw error;
        const previa = await this.bd.con(contextoDe(quien), (tx) => tx.idempotencyKey.findUnique({ where: donde }));
        if (!previa || previa.expiresAt < new Date()) { // caducada: se olvida y se vuelve a empezar
          await this.bd.con(contextoDe(quien), (tx) => tx.idempotencyKey.deleteMany({ where: { organizationId, scope: ambito, key: clave } }));
          continue;
        }
        if (previa.requestHash !== requestHash) throw noValido([{ field: CABECERA, message: "Esa clave ya se usó con otros datos. Usa una clave nueva para una operación distinta" }]);
        if (!previa.completedAt) throw choca("Esa operación ya está en marcha", "Espera unos segundos y vuelve a intentarlo.");
        return previa.responseBody as T;
      }
    }

    try {
      const respuesta = await tarea();
      await this.bd.con(contextoDe(quien), (tx) => tx.idempotencyKey.update({ where: donde, data: { completedAt: new Date(), responseStatus: 200, responseBody: JSON.parse(JSON.stringify(paraGuardar(respuesta) ?? null)) as object, updatedAt: new Date() } }));
      return respuesta;
    } catch (error) {
      // Si la tarea falla no ha quedado nada hecho: se suelta la clave para que se pueda reintentar.
      await this.bd.con(contextoDe(quien), (tx) => tx.idempotencyKey.deleteMany({ where: { organizationId, scope: ambito, key: clave } })).catch(() => undefined);
      throw error;
    }
  }
}
