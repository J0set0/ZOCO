// ZOCO · El aspecto de cada tienda: qué plantilla usa. Una tienda puede tener varios temas guardados, pero solo uno activo,
// que es el que ve el público. Sin ninguno activo, la tienda se pinta con la plantilla de partida (Lujo sereno).
import { Injectable } from "@nestjs/common";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, anunciar } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio } from "../tiendas/tiendas.servicio.js";

/** Las plantillas que sabe pintar la aplicación de las tiendas. Cada una tiene su archivo en apps/tienda/plantillas. */
export const PLANTILLAS = {
  "lujo-sereno": { nombre: "Lujo sereno", para: "Piezas caras hechas con calma: piel, joyería, cerámica, perfumes" },
  "vende-rapido": { nombre: "Vende rápido", para: "Ofertas y productos que se compran sin pensarlo mucho" },
  "gran-catalogo": { nombre: "Gran catálogo", para: "Tiendas con muchos productos y muchas categorías" },
  "moda-editorial": { nombre: "Moda editorial", para: "Ropa y complementos, con fotos que mandan" },
  "imagen-y-movimiento": { nombre: "Imagen y movimiento", para: "Marcas con mucha imagen: deporte, montaña, música" },
  belleza: { nombre: "Belleza", para: "Cosmética, cuidado personal y bienestar" },
  tecnologia: { nombre: "Tecnología", para: "Electrónica y aparatos con datos técnicos" },
  "alegre-y-de-barrio": { nombre: "Alegre y de barrio", para: "Tiendas de barrio, alimentación y regalos" },
} as const;
export type ClaveDePlantilla = keyof typeof PLANTILLAS;
export const PLANTILLA_DE_PARTIDA: ClaveDePlantilla = "lujo-sereno";
const TEMA = { id: true, name: true, templateKey: true, designTokens: true, isActive: true, createdAt: true, updatedAt: true } as const;
const ver = <T extends { templateKey: string }>(t: T) => ({ ...t, templateName: PLANTILLAS[t.templateKey as ClaveDePlantilla]?.nombre ?? t.templateKey });

@Injectable()
export class TemasServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio) {}

  /** Las plantillas que se pueden elegir, en su orden. */
  plantillas() { return { data: Object.entries(PLANTILLAS).map(([key, p]) => ({ key, name: p.nombre, description: p.para })) }; }

  async lista(quien: Quien, tiendaId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const temas = await tx.theme.findMany({ where: { storeId: tiendaId }, orderBy: [{ isActive: "desc" }, { createdAt: "asc" }, { id: "asc" }], select: TEMA });
      return { data: temas.map(ver), activeTemplate: temas.find((t) => t.isActive)?.templateKey ?? PLANTILLA_DE_PARTIDA };
    });
  }

  async uno(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const t = await tx.theme.findFirst({ where: { id, storeId: tiendaId }, select: TEMA });
      if (!t) throw noEncontrado("Ese tema");
      return ver(t);
    });
  }

  async crear(quien: Quien, tiendaId: string, datos: { templateKey: string; name?: string }) {
    const plantilla = PLANTILLAS[datos.templateKey as ClaveDePlantilla];
    if (!plantilla) throw noValido([{ field: "templateKey", message: "Esa plantilla no existe" }]);
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      if ((await tx.theme.count({ where: { storeId: tiendaId } })) >= 20) throw choca("Esta tienda ya tiene 20 temas guardados", "Borra alguno que no uses.");
      const t = await tx.theme.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, name: datos.name ?? plantilla.nombre, templateKey: datos.templateKey }, select: TEMA });
      await anotar(tx, quien, "tema.crear", "tema", t.id, { plantilla: datos.templateKey }, tiendaId);
      return ver(t);
    });
  }

  async cambiar(quien: Quien, tiendaId: string, id: string, datos: { name: string }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const { count } = await tx.theme.updateMany({ where: { id, storeId: tiendaId }, data: { name: datos.name, updatedAt: new Date() } });
      if (!count) throw noEncontrado("Ese tema");
      return ver(await tx.theme.findFirstOrThrow({ where: { id }, select: TEMA }));
    });
  }

  /** Activar un tema cambia lo que ve el público al momento: el que estaba activo deja de estarlo. */
  async activar(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const t = await tx.theme.findFirst({ where: { id, storeId: tiendaId }, select: TEMA });
      if (!t) throw noEncontrado("Ese tema");
      if (t.isActive) return ver(t);
      await tx.theme.updateMany({ where: { storeId: tiendaId, isActive: true }, data: { isActive: false, updatedAt: new Date() } });
      const activo = await tx.theme.update({ where: { id }, data: { isActive: true, updatedAt: new Date() }, select: TEMA });
      await anotar(tx, quien, "tema.activar", "tema", id, { plantilla: t.templateKey }, tiendaId);
      await anunciar(tx, quien, "theme.activated", "theme", id, { template: t.templateKey }, tiendaId);
      return ver(activo);
    });
  }

  async borrar(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const t = await tx.theme.findFirst({ where: { id, storeId: tiendaId }, select: { isActive: true, templateKey: true } });
      if (!t) throw noEncontrado("Ese tema");
      if (t.isActive) throw choca("Ese tema es el que ve el público", "Activa otro antes de borrarlo.");
      await tx.theme.delete({ where: { id } });
      await anotar(tx, quien, "tema.borrar", "tema", id, { plantilla: t.templateKey }, tiendaId);
    });
  }
}
