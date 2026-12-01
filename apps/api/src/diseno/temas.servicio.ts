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
/** Lo que una tienda puede ajustar de su plantilla sin tocar su diseño. */
export interface AjustesDeTema {
  acento?: string | null; logo?: string | null; intro?: string | null; anuncio?: boolean;
  portada?: { titular?: string | null; boton?: string | null; foto?: string | null };
}
/** Quita lo vacío: un texto en blanco es «lo que diga la plantilla». */
function limpiar(a: AjustesDeTema): AjustesDeTema {
  const vacio = (x: string | null | undefined) => (x === undefined || x === null || x.trim() === "" ? undefined : x.trim());
  const portada = a.portada ? { titular: vacio(a.portada.titular), boton: vacio(a.portada.boton), foto: a.portada.foto ?? undefined } : undefined;
  const r: AjustesDeTema = { acento: a.acento ? a.acento.toUpperCase() : undefined, logo: a.logo ?? undefined, intro: vacio(a.intro), anuncio: a.anuncio,
    portada: portada && Object.values(portada).some((x) => x !== undefined) ? JSON.parse(JSON.stringify(portada)) : undefined };
  return JSON.parse(JSON.stringify(r));
}
function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contraste = (a: string, b: string): number => { const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m); return (x! + 0.05) / (y! + 0.05); };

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

  /**
   * Cambia el nombre del tema o sus ajustes (logo, foto y textos de la portada, presentación, color de acento y aviso de envíos).
   * Los ajustes se guardan enteros: lo que no venga vuelve a lo que diga la plantilla. Las fotos tienen que ser de esta tienda.
   */
  async cambiar(quien: Quien, tiendaId: string, id: string, datos: { name?: string; designTokens?: AjustesDeTema }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const t = await tx.theme.findFirst({ where: { id, storeId: tiendaId }, select: { id: true } });
      if (!t) throw noEncontrado("Ese tema");
      let ajustes: AjustesDeTema | undefined;
      if (datos.designTokens) {
        ajustes = limpiar(datos.designTokens);
        const errores: { field: string; message: string }[] = [];
        if (ajustes.acento && contraste(ajustes.acento, "#FFFFFF") < 4.5) errores.push({ field: "designTokens.acento", message: "Ese color no se lee bien con letra blanca encima: elige uno más oscuro" });
        for (const [campo, archivo] of [["designTokens.logo", ajustes.logo], ["designTokens.portada.foto", ajustes.portada?.foto]] as const) {
          if (!archivo) continue;
          const a = await tx.asset.findFirst({ where: { id: archivo, storeId: tiendaId, deletedAt: null }, select: { kind: true, uploadedAt: true } });
          if (!a || a.kind !== "image" || !a.uploadedAt) errores.push({ field: campo, message: "Esa foto no existe en esta tienda o todavía no ha terminado de subir" });
        }
        if (errores.length) throw noValido(errores);
      }
      const nuevo = await tx.theme.update({ where: { id }, data: { ...(datos.name ? { name: datos.name } : {}), ...(ajustes ? { designTokens: ajustes as object } : {}), updatedAt: new Date() }, select: TEMA });
      await anotar(tx, quien, "tema.cambiar", "tema", id, { apartados: Object.keys(datos) }, tiendaId);
      return ver(nuevo);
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
