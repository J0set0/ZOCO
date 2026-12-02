// ZOCO · Enlaces privados para ver una tienda en borrador tal como la verá el público, antes de publicarla (o, si ya está publicada,
// con los cambios del constructor visual que aún no se han publicado). No se guardan: van
// firmados. Anularlos es apuntar desde cuándo valen, y los dados antes dejan de funcionar todos a la vez.
import { Inject, Injectable } from "@nestjs/common";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar } from "../nucleo/comun.js";
import { Bd } from "../nucleo/servicios.js";
import { claveDeVista } from "../nucleo/vista-previa.js";
import { TiendasServicio } from "../tiendas/tiendas.servicio.js";

export const DIAS_DE_VISTA = 7;
export const HORAS_DE_CONSTRUCTOR = 12;
const enSegundos = (f: Date) => new Date(Math.floor(f.getTime() / 1000) * 1000);

@Injectable()
export class VistaPreviaServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio, @Inject(CONFIGURACION) private readonly cfg: Configuracion) {}

  async crear(quien: Quien, tiendaId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      // Con la tienda publicada, el enlace sirve para ver los cambios del constructor visual que todavía no ve el público.
      const ajustes = await tx.storeSettings.findUnique({ where: { storeId: tiendaId }, select: { previewsValidFrom: true } });
      // Un enlace dado justo después de anular los anteriores tiene que valer: nunca se fecha antes de la anulación.
      const ahora = enSegundos(new Date()), desde = ajustes?.previewsValidFrom;
      const emitida = desde && desde > ahora ? desde : ahora;
      const caduca = new Date(emitida.getTime() + DIAS_DE_VISTA * 86_400_000);
      const clave = claveDeVista(this.cfg.secreto, tiendaId, emitida, caduca);
      await anotar(tx, quien, "tienda.vista_previa", "tienda", tiendaId, { caduca: caduca.toISOString() }, tiendaId);
      return { url: `${this.cfg.urlTienda}/${tiendaId}/vista/${clave}`, expiresAt: caduca.toISOString() };
    });
  }

  /**
   * La dirección con la que el constructor visual del panel enseña la tienda dentro de su pantalla, con los cambios sin publicar.
   * Vale unas horas (lo que dura una sesión de trabajo), lleva la clave en la propia dirección —dentro de un marco no se puede
   * contar con las cookies— y se anula con los demás enlaces de vista previa. No se apunta en la actividad: no se le da a nadie.
   */
  async paraElConstructor(quien: Quien, tiendaId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const ajustes = await tx.storeSettings.findUnique({ where: { storeId: tiendaId }, select: { previewsValidFrom: true } });
      const ahora = enSegundos(new Date()), desde = ajustes?.previewsValidFrom;
      const emitida = desde && desde > ahora ? desde : ahora;
      const caduca = new Date(emitida.getTime() + HORAS_DE_CONSTRUCTOR * 3_600_000);
      return { url: `${this.cfg.urlTienda}/${tiendaId}/constructor/${claveDeVista(this.cfg.secreto, tiendaId, emitida, caduca)}`, origin: new URL(this.cfg.urlTienda).origin, expiresAt: caduca.toISOString() };
    });
  }

  /** Anula todos los enlaces dados hasta ahora. */
  async anular(quien: Quien, tiendaId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      // Un segundo más allá de ahora y de la anulación anterior: así también cae un enlace dado justo después de aquella
      // (que lleva su misma fecha), aunque todo pase dentro del mismo segundo.
      const antes = (await tx.storeSettings.findUnique({ where: { storeId: tiendaId }, select: { previewsValidFrom: true } }))?.previewsValidFrom;
      const desde = new Date(Math.max(enSegundos(new Date()).getTime(), antes?.getTime() ?? 0) + 1000);
      await tx.storeSettings.upsert({ where: { storeId: tiendaId }, create: { organizationId: quien.organizacionId!, storeId: tiendaId, previewsValidFrom: desde }, update: { previewsValidFrom: desde, updatedAt: new Date() } });
      await anotar(tx, quien, "tienda.vista_previa.anular", "tienda", tiendaId, {}, tiendaId);
      return { revokedBefore: desde.toISOString() };
    });
  }
}
