// ZOCO · La biblioteca de plantillas de la organización. Una plantilla de la biblioteca es un aspecto guardado con nombre: la
// plantilla de serie de la que parte y lo que se ha cambiado sobre ella (colores, letras, botones, animaciones y la portada).
// No lleva nada que sea de una tienda concreta —ni fotos, ni logotipo, ni categorías—, así que sirve para cualquiera.
// Cada vez que se guarda queda una versión nueva; las anteriores no se tocan y se puede volver a cualquiera.
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido, sinPermiso } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio } from "../tiendas/tiendas.servicio.js";
import type { AjustesDeTema, SeccionDeInicio } from "./ajustes.js";
import type { ArchivoDePlantilla, Informe } from "./importar-plantilla.js";
import { PLANTILLAS, TemasServicio, type ClaveDePlantilla } from "./temas.servicio.js";

export const MAX_PLANTILLAS = 100;
export const MAX_VERSIONES = 50;
const MAX_TEMAS = 20;

export interface Fuera { photos: number; sections: number; categories: number }

/**
 * Lo que una plantilla de la biblioteca guarda de un tema: todo menos lo que es de una tienda concreta. Se quitan el logotipo y
 * las fotos, las categorías a las que apuntan las rejillas de productos y las secciones que no existen sin su foto (el banner).
 * Devuelve también cuánto se ha quedado fuera, para decirlo.
 */
export function paraLaBiblioteca(a: AjustesDeTema): { diseno: AjustesDeTema; fuera: Fuera } {
  const fuera: Fuera = { photos: 0, sections: 0, categories: 0 };
  const d = JSON.parse(JSON.stringify(a ?? {})) as AjustesDeTema;
  if (d.logo) { delete d.logo; fuera.photos++; }
  if (d.portada?.foto) { delete d.portada.foto; fuera.photos++; }
  if (d.portada && Object.keys(d.portada).length === 0) delete d.portada;
  if (d.inicio) {
    d.inicio = d.inicio.filter((x) => { if (x.tipo !== "banner") return true; fuera.sections++; fuera.photos++; return false; });
    for (const x of d.inicio) {
      const p = x.props as { foto?: string | null; categoria?: string | null };
      if (p.foto) { delete p.foto; fuera.photos++; }
      if (x.tipo === "visor") for (const pestana of x.props.pestanas ?? []) if (pestana.foto) { delete pestana.foto; fuera.photos++; }
      if (x.tipo === "rejilla-productos" && p.categoria) { delete p.categoria; fuera.categories++; }
    }
  }
  return { diseno: d, fuera };
}

/**
 * Al poner una plantilla en una tienda que ya tenía ese tema, lo que es de la tienda se queda: su logotipo, la foto de su portada
 * y, sección por sección (las que siguen existiendo), sus fotos y la categoría que enseñaban.
 */
export function conLoDeLaTienda(diseno: AjustesDeTema, actual: AjustesDeTema | null, logo: string | null): AjustesDeTema {
  const d = JSON.parse(JSON.stringify(diseno)) as AjustesDeTema;
  const suLogo = actual?.logo ?? logo;
  if (suLogo) d.logo = suLogo;
  if (actual?.portada?.foto) d.portada = { ...(d.portada ?? {}), foto: actual.portada.foto };
  const antes = new Map((actual?.inicio ?? []).map((x) => [x.id, x]));
  for (const x of d.inicio ?? []) {
    const suya = antes.get(x.id);
    if (!suya || suya.tipo !== x.tipo) continue;
    const p = x.props as { foto?: string | null; categoria?: string | null }, q = suya.props as { foto?: string | null; categoria?: string | null };
    if (q.foto && (x.tipo === "heroe" || x.tipo === "texto-y-foto")) p.foto = q.foto;
    if (x.tipo === "rejilla-productos" && q.categoria) p.categoria = q.categoria;
    // Las fotos de las pestañas del visor se quedan, pestaña a pestaña, mientras siga habiendo la misma cantidad.
    if (x.tipo === "visor" && suya.tipo === "visor" && x.props.pestanas.length === suya.props.pestanas.length) x.props.pestanas.forEach((pestana, i) => { const f = suya.props.pestanas[i]?.foto; if (f) pestana.foto = f; });
  }
  return d;
}

/** Cómo se ve una plantilla de la biblioteca: lo de su plantilla de serie con lo que cambia encima. Para pintarla en pequeño en el panel. */
function estilo(base: ClaveDePlantilla, d: AjustesDeTema) {
  const p = PLANTILLAS[base], b = d.botones ?? {};
  const forma = b.forma ?? (p.botonRadio >= 40 ? "pildora" : p.botonRadio >= 4 ? "redondeadas" : "rectas");
  return { fondo: d.colores?.fondo ?? p.fondo, texto: d.colores?.texto ?? p.texto, acento: d.acento ?? p.acento, titulos: d.letras?.titulos ?? p.titulos, letra: d.letras?.texto ?? p.letra,
    boton: { fondo: b.fondo ?? p.botonFondo, texto: b.texto ?? p.botonTexto, borde: b.borde ?? b.fondo ?? p.botonFondo, forma, estilo: b.estilo ?? "relleno", grosor: b.grosor ?? 1, mayusculas: b.mayusculas ?? p.botonMayus } };
}

const NOMBRE_DE_SECCION: Record<SeccionDeInicio["tipo"], string> = { heroe: "Portada con foto", intro: "Presentación", categorias: "Categorías", "rejilla-productos": "Productos", promesa: "Garantías",
  "texto-y-foto": "Texto con foto", banner: "Banner", preguntas: "Preguntas frecuentes", comparador: "Comparador", visor: "Visor por pestañas", test: "Test", cifras: "Cifras" };

const PLANTILLA = { id: true, name: true, description: true, baseKey: true, origin: true, source: true, license: true, importReport: true, currentVersion: true, createdAt: true, updatedAt: true } as const;
type Fila = { id: string; name: string; description: string | null; baseKey: string; origin: string; source: string | null; license: string | null; importReport: unknown; currentVersion: number; createdAt: Date; updatedAt: Date };

@Injectable()
export class BibliotecaServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio, private readonly temas: TemasServicio) {}

  /** La biblioteca es de toda la organización: la cambia quien llega a todas sus tiendas. Quien solo lleva una puede usarla en la suya. */
  private exigirTodas(quien: Quien): void {
    if (quien.tiendaUnica) throw sinPermiso("La biblioteca es de toda la organización: la cambia quien llega a todas sus tiendas. Tú puedes usar sus plantillas en tu tienda.");
  }

  private ver(p: Fila, diseno: AjustesDeTema, usos: { storeId: string; storeName: string; themeId: string; version: number | null; isActive: boolean }[]) {
    const base = (p.baseKey in PLANTILLAS ? p.baseKey : "lujo-sereno") as ClaveDePlantilla;
    return { id: p.id, name: p.name, description: p.description, baseKey: p.baseKey, baseName: PLANTILLAS[base].nombre, origin: p.origin, source: p.source, license: p.license, version: p.currentVersion,
      /** Si vino de un archivo: qué se entendió de él y qué se quedó fuera. */
      importReport: (p.importReport ?? null) as Informe | null,
      style: estilo(base, diseno),
      /** La portada, sección por sección; vacía si es la de la plantilla de serie. */
      sections: (diseno.inicio ?? []).filter((x) => x.visible !== false).map((x) => NOMBRE_DE_SECCION[x.tipo] ?? x.tipo),
      usedIn: usos, createdAt: p.createdAt, updatedAt: p.updatedAt };
  }

  private async usos(tx: Tx, quien: Quien, ids: string[]) {
    const temas = ids.length ? await tx.theme.findMany({
      where: { libraryTemplateId: { in: ids }, store: { deletedAt: null }, ...(quien.tiendaUnica ? { storeId: quien.tiendaUnica } : {}) },
      orderBy: [{ store: { createdAt: "asc" } }, { id: "asc" }], select: { id: true, storeId: true, libraryTemplateId: true, libraryVersion: true, isActive: true, store: { select: { name: true } } },
    }) : [];
    const porPlantilla = new Map<string, { storeId: string; storeName: string; themeId: string; version: number | null; isActive: boolean }[]>();
    for (const t of temas) porPlantilla.set(t.libraryTemplateId!, [...(porPlantilla.get(t.libraryTemplateId!) ?? []), { storeId: t.storeId, storeName: t.store.name, themeId: t.id, version: t.libraryVersion, isActive: t.isActive }]);
    return porPlantilla;
  }

  private async abrir(tx: Tx, id: string): Promise<Fila> {
    const p = await tx.libraryTemplate.findFirst({ where: { id, deletedAt: null }, select: PLANTILLA });
    if (!p) throw noEncontrado("Esa plantilla");
    return p;
  }
  private async disenoDe(tx: Tx, p: { id: string; currentVersion: number }, numero = p.currentVersion): Promise<AjustesDeTema> {
    const v = await tx.libraryTemplateVersion.findFirst({ where: { templateId: p.id, number: numero }, select: { design: true } });
    if (!v) throw noEncontrado("Esa versión");
    return (v.design ?? {}) as AjustesDeTema;
  }

  async lista(quien: Quien) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const filas = await tx.libraryTemplate.findMany({ where: { deletedAt: null }, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], take: MAX_PLANTILLAS, select: PLANTILLA });
      const [usos, versiones] = await Promise.all([this.usos(tx, quien, filas.map((p) => p.id)),
        filas.length ? tx.libraryTemplateVersion.findMany({ where: { OR: filas.map((p) => ({ templateId: p.id, number: p.currentVersion })) }, select: { templateId: true, design: true } }) : []]);
      const disenos = new Map(versiones.map((v) => [v.templateId, (v.design ?? {}) as AjustesDeTema]));
      return { data: filas.map((p) => this.ver(p, disenos.get(p.id) ?? {}, usos.get(p.id) ?? [])), canManage: !quien.tiendaUnica && quien.permisos.has("diseno.editar") };
    });
  }

  async una(quien: Quien, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const p = await this.abrir(tx, id);
      const [diseno, usos, versiones] = await Promise.all([this.disenoDe(tx, p), this.usos(tx, quien, [id]),
        tx.libraryTemplateVersion.findMany({ where: { templateId: id }, orderBy: { number: "desc" }, select: { number: true, note: true, createdAt: true, createdBy: { select: { name: true } } } })]);
      return { ...this.ver(p, diseno, usos.get(id) ?? []), design: diseno,
        versions: versiones.map((v) => ({ number: v.number, note: v.note, createdAt: v.createdAt, createdBy: v.createdBy?.name ?? null, current: v.number === p.currentVersion })),
        canManage: !quien.tiendaUnica && quien.permisos.has("diseno.editar") };
    });
  }

  /** El aspecto publicado de un tema de una tienda, listo para la biblioteca. */
  private async deUnTema(tx: Tx, quien: Quien, de: { storeId: string; themeId: string }) {
    await this.tiendas.abrir(tx, quien, de.storeId);
    const tema = await tx.theme.findFirst({ where: { id: de.themeId, storeId: de.storeId }, select: { templateKey: true, designTokens: true } });
    if (!tema) throw noValido([{ field: "from.themeId", message: "Ese tema no existe en esa tienda" }]);
    return { base: tema.templateKey, ...paraLaBiblioteca((tema.designTokens ?? {}) as AjustesDeTema) };
  }

  /** Una plantilla nueva: en blanco sobre una de serie, o con el aspecto que tiene ahora un tema de una tienda. */
  async crear(quien: Quien, datos: { name: string; description?: string | null; baseKey?: string; from?: { storeId: string; themeId: string } }) {
    this.exigirTodas(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      if ((await tx.libraryTemplate.count({ where: { deletedAt: null } })) >= MAX_PLANTILLAS) throw choca(`La biblioteca ya tiene ${MAX_PLANTILLAS} plantillas`, "Borra alguna que no uses.");
      const origen = datos.from ? await this.deUnTema(tx, quien, datos.from) : { base: datos.baseKey!, diseno: {} as AjustesDeTema, fuera: { photos: 0, sections: 0, categories: 0 } };
      if (!(origen.base in PLANTILLAS)) throw noValido([{ field: "baseKey", message: "Esa plantilla de serie no existe" }]);
      const p = await tx.libraryTemplate.create({ data: { organizationId: quien.organizacionId!, createdById: quien.usuarioId, name: datos.name, description: datos.description || null, baseKey: origen.base }, select: PLANTILLA });
      await tx.libraryTemplateVersion.create({ data: { organizationId: quien.organizacionId!, templateId: p.id, createdById: quien.usuarioId, number: 1, design: origen.diseno as object, note: datos.from ? "Guardada desde una tienda" : null } });
      await anotar(tx, quien, "plantilla.crear", "plantilla", p.id, { nombre: p.name, base: p.baseKey, desdeUnaTienda: Boolean(datos.from) }, datos.from?.storeId ?? null);
      return { ...this.ver(p, origen.diseno, []), left: origen.fuera };
    });
  }

  /**
   * Guarda una plantilla que viene de un archivo, ya convertida al formato de ZOCO y con su aspecto comprobado. Quien la importa
   * declara que tiene derecho a usarla; queda apuntado de dónde vino, con qué licencia y qué se entendió de ella.
   */
  async guardarImportada(quien: Quien, datos: { name: string; description: string | null; baseKey: string; design: AjustesDeTema; source: string; license: string | null; report: Informe }) {
    this.exigirTodas(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      if ((await tx.libraryTemplate.count({ where: { deletedAt: null } })) >= MAX_PLANTILLAS) throw choca(`La biblioteca ya tiene ${MAX_PLANTILLAS} plantillas`, "Borra alguna que no uses.");
      // Lo que es de una tienda (fotos, logotipo, categorías) no entra tampoco por aquí.
      const { diseno, fuera } = paraLaBiblioteca(datos.design);
      const p = await tx.libraryTemplate.create({ data: { organizationId: quien.organizacionId!, createdById: quien.usuarioId, name: datos.name, description: datos.description, baseKey: datos.baseKey,
        origin: "imported", source: datos.source, license: datos.license, importReport: datos.report as object }, select: PLANTILLA });
      await tx.libraryTemplateVersion.create({ data: { organizationId: quien.organizacionId!, templateId: p.id, createdById: quien.usuarioId, number: 1, design: diseno as object, note: `Importada de «${datos.report.file}»`.slice(0, 200) } });
      await anotar(tx, quien, "plantilla.importar", "plantilla", p.id, { nombre: p.name, base: p.baseKey, de: datos.source, archivo: datos.report.file });
      return { ...this.ver(p, diseno, []), left: fuera };
    });
  }

  /** Una plantilla que ha preparado un agente de IA y que una persona ha aprobado. Entra como cualquier otra: sin nada de una tienda concreta. */
  async guardarDeLaIa(quien: Quien, datos: { name: string; description: string | null; baseKey: string; design: AjustesDeTema; agente: string }) {
    this.exigirTodas(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      if ((await tx.libraryTemplate.count({ where: { deletedAt: null } })) >= MAX_PLANTILLAS) throw choca(`La biblioteca ya tiene ${MAX_PLANTILLAS} plantillas`, "Borra alguna que no uses.");
      const { diseno } = paraLaBiblioteca(datos.design);
      const p = await tx.libraryTemplate.create({ data: { organizationId: quien.organizacionId!, createdById: quien.usuarioId, name: datos.name, description: datos.description, baseKey: datos.baseKey, origin: "ai", source: datos.agente }, select: PLANTILLA });
      await tx.libraryTemplateVersion.create({ data: { organizationId: quien.organizacionId!, templateId: p.id, createdById: quien.usuarioId, number: 1, design: diseno as object, note: "Preparada por la IA" } });
      await anotar(tx, quien, "plantilla.crear", "plantilla", p.id, { nombre: p.name, base: p.baseKey, de: "ia", agente: datos.agente });
      return { id: p.id, name: p.name };
    });
  }

  /** La plantilla en un archivo, para guardarla o llevarla a otra instalación de ZOCO. Lleva solo el aspecto: ni fotos ni datos de ninguna tienda. */
  async exportar(quien: Quien, id: string): Promise<{ nombre: string; archivo: ArchivoDePlantilla }> {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const p = await this.abrir(tx, id);
      const diseno = await this.disenoDe(tx, p);
      await anotar(tx, quien, "plantilla.exportar", "plantilla", id, { nombre: p.name, version: p.currentVersion });
      const nombre = p.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "plantilla";
      return { nombre: `${nombre}.plantilla-zoco.json`, archivo: { zoco: "plantilla", formato: 1, nombre: p.name, descripcion: p.description, base: p.baseKey, diseno, origen: p.origin, licencia: p.license, version: p.currentVersion, exportada: new Date().toISOString() } };
    });
  }

  async cambiar(quien: Quien, id: string, datos: { name?: string; description?: string | null }) {
    this.exigirTodas(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.abrir(tx, id);
      const p = await tx.libraryTemplate.update({ where: { id }, data: { ...(datos.name ? { name: datos.name } : {}), ...(datos.description !== undefined ? { description: datos.description || null } : {}), updatedAt: new Date() }, select: PLANTILLA });
      await anotar(tx, quien, "plantilla.cambiar", "plantilla", id, { apartados: Object.keys(datos) });
      return this.ver(p, await this.disenoDe(tx, p), (await this.usos(tx, quien, [id])).get(id) ?? []);
    });
  }

  /** Añade una versión y la deja como la vigente. De las antiguas se guardan las últimas. */
  private async anadirVersion(tx: Tx, quien: Quien, p: Fila, diseno: AjustesDeTema, nota: string | null): Promise<Fila> {
    await tx.$queryRaw`SELECT id FROM library_templates WHERE id = ${p.id}::uuid FOR UPDATE`;
    const ultima = (await tx.libraryTemplateVersion.aggregate({ where: { templateId: p.id }, _max: { number: true } }))._max.number ?? 0;
    await tx.libraryTemplateVersion.create({ data: { organizationId: quien.organizacionId!, templateId: p.id, createdById: quien.usuarioId, number: ultima + 1, design: diseno as object, note: nota } });
    await tx.libraryTemplateVersion.deleteMany({ where: { templateId: p.id, number: { lte: ultima + 1 - MAX_VERSIONES } } });
    return tx.libraryTemplate.update({ where: { id: p.id }, data: { currentVersion: ultima + 1, updatedAt: new Date() }, select: PLANTILLA });
  }

  /** Guarda como versión nueva el aspecto que tiene ahora un tema de una tienda. Tiene que partir de la misma plantilla de serie. */
  async nuevaVersion(quien: Quien, id: string, datos: { from: { storeId: string; themeId: string }; note?: string | null }) {
    this.exigirTodas(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      const p = await this.abrir(tx, id);
      const origen = await this.deUnTema(tx, quien, datos.from);
      if (origen.base !== p.baseKey) throw choca("Ese tema parte de otra plantilla de serie", `Esta plantilla parte de «${PLANTILLAS[p.baseKey as ClaveDePlantilla]?.nombre ?? p.baseKey}». Guarda ese tema como una plantilla nueva.`);
      const nueva = await this.anadirVersion(tx, quien, p, origen.diseno, datos.note || "Guardada desde una tienda");
      await anotar(tx, quien, "plantilla.version", "plantilla", id, { version: nueva.currentVersion }, datos.from.storeId);
      return { ...this.ver(nueva, origen.diseno, (await this.usos(tx, quien, [id])).get(id) ?? []), left: origen.fuera };
    });
  }

  /** Volver a una versión anterior es guardar otra igual que aquella: nada se pierde. */
  async restaurar(quien: Quien, id: string, numero: number) {
    this.exigirTodas(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      const p = await this.abrir(tx, id);
      if (numero === p.currentVersion) throw choca("Esa ya es la versión vigente");
      const diseno = await this.disenoDe(tx, p, numero);
      const nueva = await this.anadirVersion(tx, quien, p, diseno, `Vuelta a la versión ${numero}`);
      await anotar(tx, quien, "plantilla.restaurar", "plantilla", id, { de: numero, version: nueva.currentVersion });
      return this.ver(nueva, diseno, (await this.usos(tx, quien, [id])).get(id) ?? []);
    });
  }

  async duplicar(quien: Quien, id: string) {
    this.exigirTodas(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      const p = await this.abrir(tx, id);
      if ((await tx.libraryTemplate.count({ where: { deletedAt: null } })) >= MAX_PLANTILLAS) throw choca(`La biblioteca ya tiene ${MAX_PLANTILLAS} plantillas`, "Borra alguna que no uses.");
      const diseno = await this.disenoDe(tx, p);
      const copia = await tx.libraryTemplate.create({ data: { organizationId: quien.organizacionId!, createdById: quien.usuarioId, name: `Copia de ${p.name}`.slice(0, 80), description: p.description, baseKey: p.baseKey, origin: p.origin, source: p.source, license: p.license,
        ...(p.importReport ? { importReport: p.importReport as object } : {}) }, select: PLANTILLA });
      await tx.libraryTemplateVersion.create({ data: { organizationId: quien.organizacionId!, templateId: copia.id, createdById: quien.usuarioId, number: 1, design: diseno as object, note: `Copia de «${p.name}»` } });
      await anotar(tx, quien, "plantilla.duplicar", "plantilla", copia.id, { de: id });
      return this.ver(copia, diseno, []);
    });
  }

  /** Borrar una plantilla no cambia ninguna tienda: los temas que salieron de ella se quedan como están, ya sin apuntar a ella. */
  async borrar(quien: Quien, id: string): Promise<void> {
    this.exigirTodas(quien);
    await this.bd.con(contextoDe(quien), async (tx) => {
      const p = await this.abrir(tx, id);
      await tx.theme.updateMany({ where: { libraryTemplateId: id }, data: { libraryTemplateId: null, libraryVersion: null } });
      await tx.libraryTemplate.update({ where: { id }, data: { deletedAt: new Date(), updatedAt: new Date() } });
      await anotar(tx, quien, "plantilla.borrar", "plantilla", id, { nombre: p.name });
    });
  }

  /**
   * Pone la plantilla en una o varias tiendas, como un tema guardado de cada una. Si la tienda ya tenía el tema de esta plantilla, se
   * actualiza (conservando su logotipo y sus fotos); si no, se crea. Solo cambia lo que ve el público si se pide activarla.
   * O entra en todas o en ninguna: si una tienda no puede, se dice cuál y por qué.
   */
  async aplicar(quien: Quien, id: string, datos: { storeIds: string[]; activate: boolean; version?: number }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const p = await this.abrir(tx, id);
      const numero = datos.version ?? p.currentVersion, diseno = await this.disenoDe(tx, p, numero);
      const hechos: { storeId: string; storeName: string; themeId: string; version: number; isActive: boolean; created: boolean }[] = [];
      for (const [n, tiendaId] of [...new Set(datos.storeIds)].entries()) {
        const tienda = await this.tiendas.abrir(tx, quien, tiendaId, true).catch((e: unknown) => { throw e instanceof Error && "status" in e && (e as { status: number }).status === 404 ? noValido([{ field: `storeIds.${n}`, message: "Esa tienda no existe" }]) : e; });
        await tx.$queryRaw`SELECT id FROM stores WHERE id = ${tiendaId}::uuid FOR UPDATE`;
        const [ya, activo] = await Promise.all([
          tx.theme.findFirst({ where: { storeId: tiendaId, libraryTemplateId: id }, select: { id: true, designTokens: true, draftTokens: true, isActive: true } }),
          tx.theme.findFirst({ where: { storeId: tiendaId, isActive: true }, select: { designTokens: true } }),
        ]);
        if (ya?.draftTokens) throw choca(`«${tienda.name}» tiene cambios sin publicar en este tema`, "Publícalos o descártalos en su constructor visual antes de actualizarlo desde la biblioteca.");
        if (!ya && (await tx.theme.count({ where: { storeId: tiendaId } })) >= MAX_TEMAS) throw choca(`«${tienda.name}» ya tiene ${MAX_TEMAS} temas guardados`, "Borra alguno que no use.");
        const suyo = conLoDeLaTienda(diseno, (ya?.designTokens ?? null) as AjustesDeTema | null, ((activo?.designTokens ?? {}) as AjustesDeTema).logo ?? null);
        const ajustes = await this.temas.comprobar(tx, tiendaId, p.baseKey, suyo, `storeIds.${n}.`);
        const ahora = new Date();
        const tema = ya
          ? await tx.theme.update({ where: { id: ya.id }, data: { name: p.name, templateKey: p.baseKey, designTokens: ajustes as object, libraryVersion: numero, updatedAt: ahora }, select: { id: true, isActive: true } })
          : await tx.theme.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, name: p.name, templateKey: p.baseKey, designTokens: ajustes as object, libraryTemplateId: id, libraryVersion: numero }, select: { id: true, isActive: true } });
        await anotar(tx, quien, ya ? "tema.actualizar_de_plantilla" : "tema.crear", "tema", tema.id, { plantilla: p.baseKey, deLaBiblioteca: p.name, version: numero }, tiendaId);
        const activado = datos.activate && !tema.isActive ? (await this.temas.activarEn(tx, quien, tiendaId, tema.id), true) : tema.isActive;
        hechos.push({ storeId: tiendaId, storeName: tienda.name, themeId: tema.id, version: numero, isActive: activado, created: !ya });
      }
      return { data: hechos };
    });
  }
}
