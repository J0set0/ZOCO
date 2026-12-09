// ZOCO · El aspecto de cada tienda: qué plantilla usa. Una tienda puede tener varios temas guardados, pero solo uno activo,
// que es el que ve el público. Sin ninguno activo, la tienda se pinta con la plantilla de partida (Lujo sereno).
import { Injectable } from "@nestjs/common";
import { Modelos, type Tx } from "@zoco/database";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, anunciar } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio } from "../tiendas/tiendas.servicio.js";
import { ANIMACIONES, fotosDe, type AjustesDeTema, type SeccionDeInicio } from "./ajustes.js";
export { fotosDe, LETRAS, type AjustesDeTema, type SeccionDeInicio } from "./ajustes.js";

/**
 * Las plantillas que sabe pintar la aplicación de las tiendas. Cada una tiene su archivo en apps/tienda/plantillas; de él salen
 * también (y una prueba de la tienda comprueba que coinciden) los textos de su portada, sus colores y letras y cómo son sus
 * botones, que el constructor visual necesita para empezar desde lo que ya se ve.
 */
export const PLANTILLAS = {
  "lujo-sereno": { nombre: "Lujo sereno", para: "Piezas caras hechas con calma: piel, joyería, cerámica, perfumes", boton: "Ver la colección", destacados: "Lo más querido", cantidad: 4, categorias: 3, fondo: "#F5F1EA", texto: "#221E1A", acento: "#8A5A3B", titulos: "Cormorant Garamond", letra: "Jost", botonFondo: "#221E1A", botonTexto: "#FBF8F3", botonRadio: 0, botonMayus: true },
  "vende-rapido": { nombre: "Vende rápido", para: "Ofertas y productos que se compran sin pensarlo mucho", boton: "Comprar ahora", destacados: "Lo más vendido", cantidad: 4, categorias: 3, fondo: "#FFFFFF", texto: "#111111", acento: "#C8370E", titulos: "Archivo", letra: "Archivo", botonFondo: "#C8370E", botonTexto: "#FFFFFF", botonRadio: 12, botonMayus: false },
  "gran-catalogo": { nombre: "Gran catálogo", para: "Tiendas con muchos productos y muchas categorías", boton: "Ver todo el catálogo", destacados: "Novedades", cantidad: 8, categorias: 3, fondo: "#F7F7F5", texto: "#1B1F23", acento: "#0B5FCC", titulos: "Manrope", letra: "Manrope", botonFondo: "#0B5FCC", botonTexto: "#FFFFFF", botonRadio: 8, botonMayus: false },
  "moda-editorial": { nombre: "Moda editorial", para: "Ropa y complementos, con fotos que mandan", boton: "Descubrir la colección", destacados: "Recién llegado", cantidad: 4, categorias: 3, fondo: "#FFFFFF", texto: "#141414", acento: "#7A2E1F", titulos: "Instrument Serif", letra: "Inter Tight", botonFondo: "#141414", botonTexto: "#F4F1EC", botonRadio: 0, botonMayus: true },
  "imagen-y-movimiento": { nombre: "Imagen y movimiento", para: "Marcas con mucha imagen: deporte, montaña, música", boton: "Ver la colección", destacados: "Lo nuevo", cantidad: 4, categorias: 3, fondo: "#0E0F0F", texto: "#F2F1EC", acento: "#D9F24B", titulos: "Anton", letra: "Inter", botonFondo: "#D9F24B", botonTexto: "#0E0F0F", botonRadio: 0, botonMayus: true },
  belleza: { nombre: "Belleza", para: "Cosmética, cuidado personal y bienestar", boton: "Descubrir", destacados: "Los favoritos", cantidad: 4, categorias: 3, fondo: "#FBF6F1", texto: "#2B2420", acento: "#9C4A55", titulos: "DM Serif Display", letra: "DM Sans", botonFondo: "#2B2420", botonTexto: "#FFFFFF", botonRadio: 64, botonMayus: false },
  tecnologia: { nombre: "Tecnología", para: "Electrónica y aparatos con datos técnicos", boton: "Ver los productos", destacados: "Destacados", cantidad: 4, categorias: 3, fondo: "#F5F6F8", texto: "#0D1117", acento: "#2952CC", titulos: "Space Grotesk", letra: "Inter", botonFondo: "#0D1117", botonTexto: "#FFFFFF", botonRadio: 10, botonMayus: false },
  "alegre-y-de-barrio": { nombre: "Alegre y de barrio", para: "Tiendas de barrio, alimentación y regalos", boton: "Ver lo que tenemos", destacados: "Lo que más se lleva", cantidad: 4, categorias: 3, fondo: "#FFF8EC", texto: "#1F1A14", acento: "#1F7A4D", titulos: "Bricolage Grotesque", letra: "Inter", botonFondo: "#1F7A4D", botonTexto: "#FFFFFF", botonRadio: 64, botonMayus: false },
} as const;
export type ClaveDePlantilla = keyof typeof PLANTILLAS;
export const PLANTILLA_DE_PARTIDA: ClaveDePlantilla = "lujo-sereno";
/** Quita lo vacío: un texto en blanco es «lo que diga la plantilla». */
function limpiar(a: AjustesDeTema): AjustesDeTema {
  const vacio = (x: string | null | undefined) => (x === undefined || x === null || x.trim() === "" ? undefined : x.trim());
  const portada = a.portada ? { titular: vacio(a.portada.titular), boton: vacio(a.portada.boton), foto: a.portada.foto ?? undefined } : undefined;
  const colores = a.colores ? { fondo: a.colores.fondo?.toUpperCase() ?? undefined, texto: a.colores.texto?.toUpperCase() ?? undefined } : undefined;
  const letras = a.letras ? { titulos: a.letras.titulos ?? undefined, texto: a.letras.texto ?? undefined } : undefined;
  // En las secciones, un texto en blanco tampoco se guarda: la sección pone el suyo (o no lo enseña).
  const inicio = a.inicio?.map((x) => ({ ...x, props: Object.fromEntries(Object.entries(x.props).map(([k, v]) => [k, typeof v === "string" ? vacio(v) : v ?? undefined])) })) as SeccionDeInicio[] | undefined;
  const b = a.botones ?? {};
  const botones = { forma: b.forma ?? undefined, estilo: b.estilo ?? undefined, grosor: b.grosor ?? undefined, fondo: b.fondo?.toUpperCase() ?? undefined, texto: b.texto?.toUpperCase() ?? undefined,
    borde: b.borde?.toUpperCase() ?? undefined, mayusculas: b.mayusculas ?? undefined };
  const r: AjustesDeTema = { acento: a.acento ? a.acento.toUpperCase() : undefined, logo: a.logo ?? undefined, intro: vacio(a.intro), anuncio: a.anuncio,
    // Del espaciado solo se guarda el que se sale de lo de costumbre.
    espaciado: a.espaciado === "amplio" ? "amplio" : undefined,
    botones: Object.values(botones).some((x) => x !== undefined) ? botones : undefined,
    // De las animaciones solo se guarda lo que se sale de lo de costumbre (la primera de cada lista).
    animaciones: (() => { const m = Object.fromEntries(Object.entries(a.animaciones ?? {}).filter(([zona, v]) => v && v !== ANIMACIONES[zona as keyof typeof ANIMACIONES]?.[0])); return Object.keys(m).length ? m : undefined; })(),
    portada: portada && Object.values(portada).some((x) => x !== undefined) ? JSON.parse(JSON.stringify(portada)) : undefined,
    inicio, colores: colores && (colores.fondo || colores.texto) ? colores : undefined, letras: letras && (letras.titulos || letras.texto) ? letras : undefined };
  return JSON.parse(JSON.stringify(r));
}
export function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
export const contraste = (a: string, b: string): number => { const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m); return (x! + 0.05) / (y! + 0.05); };

const TEMA = { id: true, name: true, templateKey: true, designTokens: true, draftTokens: true, draftUpdatedAt: true, isActive: true, libraryTemplateId: true, libraryVersion: true, createdAt: true, updatedAt: true } as const;
const ver = <T extends { templateKey: string }>(t: T) => ({ ...t, templateName: PLANTILLAS[t.templateKey as ClaveDePlantilla]?.nombre ?? t.templateKey });

@Injectable()
export class TemasServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio) {}

  /** Las plantillas que se pueden elegir, en su orden. */
  plantillas() {
    return { data: Object.entries(PLANTILLAS).map(([key, p]) => ({ key, name: p.nombre, description: p.para,
      // La portada tal como la trae la plantilla, y sus colores y letras: de aquí parte el constructor visual.
      home: { boton: p.boton, destacados: p.destacados, cantidad: p.cantidad, categorias: p.categorias },
      style: { fondo: p.fondo, texto: p.texto, acento: p.acento, titulos: p.titulos, letra: p.letra,
        boton: { fondo: p.botonFondo, texto: p.botonTexto, radio: p.botonRadio, mayusculas: p.botonMayus } } })) };
  }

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
      const t = await tx.theme.findFirst({ where: { id, storeId: tiendaId }, select: { id: true, templateKey: true } });
      if (!t) throw noEncontrado("Ese tema");
      const ajustes = datos.designTokens ? await this.comprobar(tx, tiendaId, t.templateKey, datos.designTokens) : undefined;
      const nuevo = await tx.theme.update({ where: { id }, data: { ...(datos.name ? { name: datos.name } : {}), ...(ajustes ? { designTokens: ajustes as object } : {}), updatedAt: new Date() }, select: TEMA });
      await anotar(tx, quien, "tema.cambiar", "tema", id, { apartados: Object.keys(datos) }, tiendaId);
      return ver(nuevo);
    });
  }

  /** Limpia los ajustes y comprueba lo que no se puede comprobar solo con su forma: colores que se lean, fotos y categorías de esta tienda. */
  async comprobar(tx: Tx, tiendaId: string, plantilla: string, datos: AjustesDeTema, prefijo = "designTokens."): Promise<AjustesDeTema> {
    const ajustes = limpiar(datos);
    const errores: { field: string; message: string }[] = [];
    if (ajustes.acento && contraste(ajustes.acento, "#FFFFFF") < 4.5) errores.push({ field: prefijo + "acento", message: "Ese color no se lee bien con letra blanca encima: elige uno más oscuro" });
    const { fondo, texto } = ajustes.colores ?? {};
    if (fondo && texto && contraste(fondo, texto) < 4.5) errores.push({ field: prefijo + "colores.texto", message: "El texto no se lee bien sobre ese fondo: elige colores más distintos" });
    if ((fondo && !texto) || (!fondo && texto)) errores.push({ field: `${prefijo}colores.${fondo ? "texto" : "fondo"}`, message: "Elige el color del fondo y el del texto juntos, para que siempre se lea" });
    if (ajustes.acento && fondo && contraste(ajustes.acento, fondo) < 4.5) errores.push({ field: prefijo + "acento", message: "Ese color no se lee bien sobre el fondo elegido" });
    // Los botones: su color y el de su letra van juntos y tienen que leerse; y con solo borde, el botón tiene que distinguirse del fondo.
    const b = ajustes.botones, p = PLANTILLAS[plantilla as ClaveDePlantilla] ?? PLANTILLAS[PLANTILLA_DE_PARTIDA];
    if (b) {
      if ((b.fondo && !b.texto) || (!b.fondo && b.texto)) errores.push({ field: `${prefijo}botones.${b.fondo ? "texto" : "fondo"}`, message: "Elige el color del botón y el de su letra juntos, para que siempre se lea" });
      else if (b.fondo && b.texto && contraste(b.fondo, b.texto) < 4.5) errores.push({ field: prefijo + "botones.texto", message: "La letra no se lee bien sobre ese color de botón: elige colores más distintos" });
      if (b.estilo === "borde" && contraste(b.fondo ?? p.botonFondo, fondo ?? p.fondo) < 4.5)
        errores.push({ field: prefijo + "botones.estilo", message: "Con solo borde, el botón no se distingue bien del fondo de la tienda: cambia su color o déjalo relleno" });
    }
    for (const { campo, id } of fotosDe(ajustes)) {
      const a = await tx.asset.findFirst({ where: { id, storeId: tiendaId, deletedAt: null }, select: { kind: true, uploadedAt: true } });
      if (!a || a.kind !== "image" || !a.uploadedAt) errores.push({ field: prefijo + campo, message: "Esa foto no existe en esta tienda o todavía no ha terminado de subir" });
    }
    for (const [n, x] of (ajustes.inicio ?? []).entries()) {
      const categoria = x.tipo === "rejilla-productos" ? x.props.categoria : null;
      if (categoria && !(await tx.productCategory.findFirst({ where: { storeId: tiendaId, slug: categoria }, select: { id: true } })))
        errores.push({ field: `${prefijo}inicio.${n}.props.categoria`, message: "Esa categoría no existe en esta tienda" });
    }
    if (errores.length) throw noValido(errores);
    return ajustes;
  }

  // ───────────── El borrador del constructor visual ─────────────
  /** Guarda lo que se está cambiando en el constructor. El público no lo ve hasta publicarlo; la vista previa, sí. */
  async guardarBorrador(quien: Quien, tiendaId: string, id: string, datos: AjustesDeTema) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const tema = await tx.theme.findFirst({ where: { id, storeId: tiendaId }, select: { templateKey: true } });
      if (!tema) throw noEncontrado("Ese tema");
      const ajustes = await this.comprobar(tx, tiendaId, tema.templateKey, datos, "");
      const ahora = new Date();
      return ver(await tx.theme.update({ where: { id }, data: { draftTokens: ajustes as object, draftUpdatedAt: ahora, updatedAt: ahora }, select: TEMA }));
    });
  }

  /** Publica el borrador: desde ese momento lo ve el público (si el tema es el activo) y el borrador se vacía. */
  async publicarBorrador(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await tx.$queryRaw`SELECT id FROM themes WHERE id = ${id}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const t = await tx.theme.findFirst({ where: { id, storeId: tiendaId }, select: { draftTokens: true, isActive: true, templateKey: true } });
      if (!t) throw noEncontrado("Ese tema");
      if (!t.draftTokens) throw choca("No hay cambios sin publicar");
      // Se vuelve a comprobar: entre guardar y publicar se puede haber borrado una foto o una categoría.
      const ajustes = await this.comprobar(tx, tiendaId, t.templateKey, t.draftTokens as AjustesDeTema, "");
      const nuevo = await tx.theme.update({ where: { id }, data: { designTokens: ajustes as object, draftTokens: Modelos.Prisma.DbNull, draftUpdatedAt: null, updatedAt: new Date() }, select: TEMA });
      await anotar(tx, quien, "tema.publicar", "tema", id, { plantilla: t.templateKey, secciones: ajustes.inicio?.length ?? null }, tiendaId);
      if (t.isActive) await anunciar(tx, quien, "theme.published", "theme", id, { template: t.templateKey }, tiendaId);
      return ver(nuevo);
    });
  }

  /** Tira el borrador: el tema se queda como lo ve el público. */
  async descartarBorrador(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      if (!(await tx.theme.findFirst({ where: { id, storeId: tiendaId }, select: { id: true } }))) throw noEncontrado("Ese tema");
      const nuevo = await tx.theme.update({ where: { id }, data: { draftTokens: Modelos.Prisma.DbNull, draftUpdatedAt: null, updatedAt: new Date() }, select: TEMA });
      await anotar(tx, quien, "tema.descartar_borrador", "tema", id, {}, tiendaId);
      return ver(nuevo);
    });
  }

  /** Activar un tema cambia lo que ve el público al momento: el que estaba activo deja de estarlo. */
  async activar(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      return this.activarEn(tx, quien, tiendaId, id);
    });
  }

  /** Lo mismo, dentro de una operación ya abierta y con la tienda ya comprobada (lo usa también la biblioteca de plantillas). */
  async activarEn(tx: Tx, quien: Quien, tiendaId: string, id: string) {
    const t = await tx.theme.findFirst({ where: { id, storeId: tiendaId }, select: TEMA });
    if (!t) throw noEncontrado("Ese tema");
    if (t.isActive) return ver(t);
    await tx.theme.updateMany({ where: { storeId: tiendaId, isActive: true }, data: { isActive: false, updatedAt: new Date() } });
    const activo = await tx.theme.update({ where: { id }, data: { isActive: true, updatedAt: new Date() }, select: TEMA });
    await anotar(tx, quien, "tema.activar", "tema", id, { plantilla: t.templateKey }, tiendaId);
    await anunciar(tx, quien, "theme.activated", "theme", id, { template: t.templateKey }, tiendaId);
    return ver(activo);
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
