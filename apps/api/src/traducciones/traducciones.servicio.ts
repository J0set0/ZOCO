// ZOCO · Traducciones de los textos de una tienda a sus otros idiomas. La IA propone y quien lleva la tienda revisa: en la tienda
// solo se enseña una traducción cuando alguien la ha dado por buena y mientras el original siga diciendo lo mismo.
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio } from "../tiendas/tiendas.servicio.js";
import { Ia } from "./ia.js";
import { AVISOS } from "./avisos.js";
import { TEXTOS_DE_LA_TIENDA, TEXTOS_DE_LOS_CORREOS } from "./fijos.js";
import { INGLES } from "./ingles.js";
import { claveDe, conPatrones, GRUPOS, huella, IDIOMAS, partirClave, rellenar, textosDe, traducible, traducirJson, type Fuente, type Grupo } from "./textos.js";

export type Estado = "missing" | "proposed" | "reviewed" | "stale";
interface Guardada { value: string; isMachine: boolean; reviewedAt: Date | null; sourceHash: string; deSerie?: boolean }
const conLetras = (v: string | null | undefined): v is string => traducible(v);
const estadoDe = (f: Fuente, g: Guardada | undefined): Estado => !g ? "missing" : g.sourceHash !== huella(f.texto) ? "stale" : g.reviewedAt ? "reviewed" : "proposed";
/** Los grupos de textos fijos: están escritos en español y son los mismos en todas las tiendas. */
const esFijo = (g: Grupo): boolean => g === "fijos" || g === "correos";
/**
 * Lo que hay de un texto en un idioma: lo guardado por la tienda o, si no ha guardado nada y es un texto fijo en inglés, el inglés
 * de serie, que cuenta como revisado.
 */
const loQueHay = (f: Fuente, guardadas: Map<string, Guardada>, idioma: string): Guardada | undefined =>
  guardadas.get(claveDe(f)) ?? (idioma === "en" && f.tipo === "ui" && INGLES[f.texto] ? { value: INGLES[f.texto]!, isMachine: false, reviewedAt: new Date(0), sourceHash: huella(f.texto), deSerie: true } : undefined);
/** Cuántos textos se le piden a la IA de una vez: los suficientes para avanzar y pocos para que la petición no tarde. */
const POR_PETICION = 60;

/** Con lo que la tienda pública cambia un texto por su traducción revisada. Si no la hay, devuelve el original. */
export interface Traductor {
  /** El idioma al que traduce los textos de la tienda, o null si es el principal (y entonces esos no cambian). */
  idioma: string | null;
  /** El idioma en el que sale todo: el pedido, si la tienda lo tiene; si no, el principal. */
  lengua: string;
  de(tipo: string, id: string, campo: string, original: string): string;
  de(tipo: string, id: string, campo: string, original: string | null): string | null;
  /** Un contenido guardado como JSON (una página, el tema), con sus textos traducidos. */
  json<T>(tipo: string, id: string, contenido: T): T;
  /** Los textos fijos (botones, avisos, correos) que tienen traducción a «lengua»: de su original en español al traducido. */
  fijos: Record<string, string>;
  /** Un texto fijo en «lengua», con sus huecos rellenos: u("Quedan {n}", { n: 3 }). */
  u(texto: string, valores?: Record<string, string | number>): string;
  /** Un aviso ya escrito en español («De «Bolso» solo quedan 2»), dicho en «lengua» si se sabe cómo. */
  aviso(texto: string): string;
  aviso(texto: string | null | undefined): string | null;
}
const igual = ((_t: string, _i: string, _c: string, original: string | null) => original) as Traductor["de"];
const sinTraducir = (lengua: string): Traductor => ({ idioma: null, lengua, de: igual, json: (_t, _i, contenido) => contenido, fijos: {}, u: rellenar, aviso: ((texto: string | null | undefined) => texto ?? null) as Traductor["aviso"] });
/** Todos los textos fijos: los de la tienda pública y los avisos y correos que la API manda a quien compra. Están escritos en español. */
export const FIJOS: readonly string[] = [...new Set([...TEXTOS_DE_LA_TIENDA, ...AVISOS, ...TEXTOS_DE_LOS_CORREOS])];
/** Cómo los enseña el panel: los de la tienda y sus avisos por un lado y, por otro, los que solo salen en los correos. */
const DE_LA_TIENDA: readonly string[] = [...new Set([...TEXTOS_DE_LA_TIENDA, ...AVISOS])], DE_LOS_CORREOS: readonly string[] = TEXTOS_DE_LOS_CORREOS.filter((t) => !DE_LA_TIENDA.includes(t));
/** El idioma en el que están escritos los textos fijos. */
const DE_LOS_FIJOS = "es";

@Injectable()
export class TraduccionesServicio {
  /** Las traducciones revisadas de cada tienda e idioma, recordadas unos segundos: la tienda pública las pide en cada página. */
  private readonly recordadas = new Map<string, { hasta: number; traductor: Traductor | null }>();
  /** De qué tienda es cada número y cuál es su idioma principal, recordado igual. */
  private readonly tiendasVistas = new Map<string, { hasta: number; tienda: { id: string; organizationId: string; defaultLanguage: string } | null }>();

  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio, private readonly ia: Ia) {}

  // ───────────── Para la tienda pública ─────────────
  /**
   * El traductor de una tienda a un idioma. Si el idioma pedido es el principal, o no es uno de los suyos, los textos de la tienda no
   * cambian; los fijos (que están en español) salen en el principal si este no es el español y tienen traducción.
   */
  async para(tx: Tx, tienda: { id: string; defaultLanguage: string }, pedido: string | null | undefined): Promise<Traductor> {
    const otro = pedido && pedido !== tienda.defaultLanguage && IDIOMAS[pedido] ? pedido : null;
    if (otro) { const t = await this.cargar(tx, tienda, otro); if (t) return t; }
    return (await this.cargar(tx, tienda, tienda.defaultLanguage)) ?? sinTraducir(tienda.defaultLanguage);
  }
  private async cargar(tx: Tx, tienda: { id: string; defaultLanguage: string }, lengua: string): Promise<Traductor | null> {
    const nombre = `${tienda.id}:${lengua}`, ya = this.recordadas.get(nombre);
    if (ya && ya.hasta > Date.now()) return ya.traductor;
    const principal = lengua === tienda.defaultLanguage;
    let traductor: Traductor | null = null;
    if (principal && lengua === DE_LOS_FIJOS) traductor = sinTraducir(lengua); // todo está ya en su idioma
    else if (principal || (await tx.storeLanguage.findFirst({ where: { storeId: tienda.id, language: lengua }, select: { id: true } }))) {
      const filas = await tx.translation.findMany({ where: { storeId: tienda.id, language: lengua, reviewedAt: { not: null } }, select: { entityType: true, entityId: true, field: true, value: true, sourceHash: true } });
      const mapa = new Map(filas.map((f) => [`${f.entityType}:${f.entityId}:${f.field}`, { v: f.value, h: f.sourceHash }]));
      // Los fijos: la traducción revisada de la tienda; si no la tiene y la lengua es el inglés, el de serie.
      const fijos: Record<string, string> = {};
      for (const texto of FIJOS) { const t = mapa.get(`ui:${tienda.id}:u:${huella(texto)}`)?.v ?? (lengua === "en" ? INGLES[texto] : undefined); if (t) fijos[texto] = t; }
      const dicho = conPatrones(AVISOS, (fuente) => fijos[fuente]);
      const de = (tipo: string, id: string, campo: string, original: string | null) => {
        if (!original) return original;
        const t = mapa.get(`${tipo}:${id}:${campo}`);
        return t && t.h === huella(original) ? t.v : original;
      };
      traductor = {
        idioma: principal ? null : lengua, lengua, fijos,
        de: principal ? igual : (de as Traductor["de"]),
        json: principal ? (_t, _i, contenido) => contenido : (tipo, id, contenido) => traducirJson(contenido, (texto) => mapa.get(`${tipo}:${id}:t:${huella(texto)}`)?.v ?? texto),
        u: (texto, valores) => rellenar(fijos[texto] ?? texto, valores),
        aviso: ((texto: string | null | undefined) => (texto ? dicho(texto) : null)) as Traductor["aviso"],
      };
    }
    if (this.recordadas.size > 2000) this.recordadas.clear();
    this.recordadas.set(nombre, { hasta: Date.now() + 20_000, traductor });
    return traductor;
  }
  /**
   * El traductor para una petición de la tienda pública, antes de abrir la tienda: así también salen en su idioma los avisos de los
   * datos mal escritos, que se dan antes de mirar nada más. Si la tienda no existe, no traduce (y la petición dirá que no existe).
   */
  async publico(tiendaId: string, pedido: string | null | undefined): Promise<Traductor> {
    let vista = this.tiendasVistas.get(tiendaId);
    if (!vista || vista.hasta < Date.now()) {
      const [fila] = await this.bd.cliente.$queryRaw<{ organization_id: string }[]>`SELECT * FROM tienda_publica(${tiendaId}::uuid)`;
      const tienda = fila ? await this.bd.con({ organizationId: fila.organization_id }, (tx) => tx.store.findFirst({ where: { id: tiendaId, deletedAt: null }, select: { id: true, organizationId: true, defaultLanguage: true } })) : null;
      if (this.tiendasVistas.size > 5000) this.tiendasVistas.clear();
      this.tiendasVistas.set(tiendaId, (vista = { hasta: Date.now() + 20_000, tienda }));
    }
    const tienda = vista.tienda;
    if (!tienda) return sinTraducir(DE_LOS_FIJOS);
    // Lo normal es tenerlo recordado y no tocar la base de datos.
    const otro = pedido && pedido !== tienda.defaultLanguage && IDIOMAS[pedido] ? pedido : null;
    for (const lengua of otro ? [otro, tienda.defaultLanguage] : [tienda.defaultLanguage]) { const r = this.recordadas.get(`${tienda.id}:${lengua}`); if (r && r.hasta > Date.now()) { if (r.traductor) return r.traductor; } else return this.bd.con({ organizationId: tienda.organizationId }, (tx) => this.para(tx, tienda, pedido)); }
    return sinTraducir(tienda.defaultLanguage);
  }
  private olvidar(tiendaId: string): void { for (const k of this.recordadas.keys()) if (k.startsWith(tiendaId + ":")) this.recordadas.delete(k); this.tiendasVistas.delete(tiendaId); }

  // ───────────── Qué se puede traducir ─────────────
  /** Todos los textos traducibles de una tienda, de los grupos pedidos, en el orden en que los enseña el panel. */
  private async fuentes(tx: Tx, tiendaId: string, grupos: readonly Grupo[]): Promise<Fuente[]> {
    const salida: Fuente[] = [];
    const pon = (grupo: Grupo, tipo: string, id: string, campo: string, de: string, que: string, texto: string | null | undefined) => { if (conLetras(texto)) salida.push({ grupo, tipo, id, campo, de, que, texto }); };
    const delJson = (grupo: Grupo, tipo: string, id: string, de: string, contenido: unknown) => { for (const t of textosDe(contenido)) salida.push({ grupo, tipo, id, campo: "t:" + huella(t), de, que: "Texto", texto: t }); };
    for (const grupo of GRUPOS) {
      if (!grupos.includes(grupo)) continue;
      if (grupo === "productos") {
        const productos = await tx.product.findMany({ where: { storeId: tiendaId, deletedAt: null, status: { not: "archived" } }, orderBy: [{ title: "asc" }, { id: "asc" }],
          select: { id: true, title: true, description: true, seoTitle: true, seoDescription: true, productVariants: { where: { deletedAt: null }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, title: true } } } });
        for (const p of productos) {
          pon(grupo, "product", p.id, "title", p.title, "Título", p.title);
          pon(grupo, "product", p.id, "description", p.title, "Descripción", p.description);
          pon(grupo, "product", p.id, "seoTitle", p.title, "Título para buscadores", p.seoTitle);
          pon(grupo, "product", p.id, "seoDescription", p.title, "Descripción para buscadores", p.seoDescription);
          // El nombre de cada variante, si tiene uno propio: «Coñac / 85», «Edición de lujo». El de la variante única («Única») no se enseña en la tienda.
          for (const v of p.productVariants) if (p.productVariants.length > 1 || v.title !== "Única") pon(grupo, "variant", v.id, "title", p.title, "Variante", v.title);
        }
      } else if (grupo === "categorias") {
        for (const c of await tx.productCategory.findMany({ where: { storeId: tiendaId }, orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true, description: true, seoTitle: true, seoDescription: true } })) {
          pon(grupo, "category", c.id, "name", c.name, "Nombre", c.name);
          pon(grupo, "category", c.id, "description", c.name, "Descripción", c.description);
          pon(grupo, "category", c.id, "seoTitle", c.name, "Título para buscadores", c.seoTitle);
          pon(grupo, "category", c.id, "seoDescription", c.name, "Descripción para buscadores", c.seoDescription);
        }
      } else if (grupo === "opciones") {
        const opciones = await tx.productAttribute.findMany({ where: { storeId: tiendaId }, orderBy: [{ position: "asc" }, { name: "asc" }, { id: "asc" }],
          select: { id: true, name: true, productAttributeValues: { orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, value: true } } } });
        for (const o of opciones) {
          pon(grupo, "attribute", o.id, "name", o.name, "Nombre de la opción", o.name);
          for (const v of o.productAttributeValues) pon(grupo, "attribute_value", v.id, "value", o.name, "Valor", v.value);
        }
      } else if (grupo === "menus") {
        const menus = await tx.navigationMenu.findMany({ where: { storeId: tiendaId }, orderBy: { key: "asc" }, select: { name: true, navigationItems: { orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, label: true } } } });
        for (const m of menus) for (const i of m.navigationItems) pon(grupo, "menu_item", i.id, "label", m.name, "Enlace", i.label);
      } else if (grupo === "paginas") {
        const paginas = await tx.page.findMany({ where: { storeId: tiendaId, deletedAt: null, kind: "custom" }, orderBy: [{ title: "asc" }, { id: "asc" }],
          select: { id: true, title: true, seoTitle: true, seoDescription: true, publishedVersion: { select: { content: true } } } });
        for (const p of paginas) {
          pon(grupo, "page", p.id, "title", p.title, "Título", p.title);
          pon(grupo, "page", p.id, "seoTitle", p.title, "Título para buscadores", p.seoTitle);
          pon(grupo, "page", p.id, "seoDescription", p.title, "Descripción para buscadores", p.seoDescription);
          // Lo que dice la página: solo lo publicado, que es lo que se ve en la tienda.
          if (p.publishedVersion) delJson(grupo, "page", p.id, p.title, p.publishedVersion.content);
        }
      } else if (grupo === "portada") {
        const [tema, ajustes] = await Promise.all([
          tx.theme.findFirst({ where: { storeId: tiendaId, isActive: true }, select: { id: true, designTokens: true } }),
          tx.storeSettings.findUnique({ where: { storeId: tiendaId }, select: { seo: true } }),
        ]);
        if (tema) delJson(grupo, "theme", tema.id, "Portada y textos del tema", tema.designTokens);
        const seo = (ajustes?.seo ?? {}) as { title?: string; description?: string };
        pon(grupo, "store", tiendaId, "seoTitle", "La tienda en los buscadores", "Título", seo.title);
        pon(grupo, "store", tiendaId, "seoDescription", "La tienda en los buscadores", "Descripción", seo.description);
      } else if (grupo === "compra") {
        for (const e of await tx.shippingMethod.findMany({ where: { storeId: tiendaId }, orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true } })) pon(grupo, "shipping_method", e.id, "name", "Formas de envío", "Nombre", e.name);
        for (const f of await tx.paymentMethod.findMany({ where: { storeId: tiendaId, isEnabled: true }, orderBy: [{ displayName: "asc" }, { id: "asc" }], select: { id: true, displayName: true, config: true } })) {
          pon(grupo, "payment_method", f.id, "displayName", "Formas de pago", "Nombre", f.displayName);
          pon(grupo, "payment_method", f.id, "instructions", f.displayName, "Instrucciones para pagar", (f.config as { instructions?: string } | null)?.instructions);
        }
      } else if (grupo === "fijos") {
        // Los botones y avisos de la tienda pública, iguales para todas las tiendas. Cada tienda guarda su traducción.
        for (const t of DE_LA_TIENDA) salida.push({ grupo, tipo: "ui", id: tiendaId, campo: "u:" + huella(t), de: "Botones y avisos de la tienda", que: "Texto", texto: t });
      } else if (grupo === "correos") {
        // Los correos que recibe quien compra: el del pedido, el del pago, el del paquete y el del código para entrar en su cuenta.
        for (const t of DE_LOS_CORREOS) salida.push({ grupo, tipo: "ui", id: tiendaId, campo: "u:" + huella(t), de: "Correos a quien compra", que: "Texto", texto: t });
      }
    }
    return salida;
  }
  private async guardadas(tx: Tx, tiendaId: string, idioma: string): Promise<Map<string, Guardada>> {
    const filas = await tx.translation.findMany({ where: { storeId: tiendaId, language: idioma }, select: { entityType: true, entityId: true, field: true, value: true, isMachine: true, reviewedAt: true, sourceHash: true } });
    return new Map(filas.map((f) => [`${f.entityType}:${f.entityId}:${f.field}`, f]));
  }
  /** La tienda y sus idiomas. El idioma pedido tiene que ser uno de los suyos, y no el principal (que es el original). */
  private async abrir(tx: Tx, quien: Quien, tiendaId: string, idioma: string | null, viva = false) {
    const t = await this.tiendas.abrir(tx, quien, tiendaId, viva);
    const idiomas = (await tx.storeLanguage.findMany({ where: { storeId: tiendaId }, orderBy: { language: "asc" }, select: { language: true } })).map((i) => i.language);
    if (idioma !== null) {
      if (!idiomas.includes(idioma)) throw noEncontrado("Ese idioma en esta tienda");
      if (!this.gruposDe(t, idioma).length) throw noValido([{ field: "language", message: "Ese es el idioma principal de la tienda: es el original, no se traduce" }]);
    }
    // El principal, primero (si tiene algo que traducir); los demás, por orden.
    return { tienda: t, idiomas: [t.defaultLanguage, ...idiomas.filter((i) => i !== t.defaultLanguage)].filter((i) => this.gruposDe(t, i).length > 0) };
  }
  /**
   * Qué grupos de textos se traducen a cada idioma. Los de la tienda (productos, páginas…) están en su idioma principal y se traducen a
   * los demás. Los fijos están en español: se traducen a todos los idiomas menos al español, también al principal si no es el español.
   */
  private gruposDe(tienda: { defaultLanguage: string }, idioma: string): Grupo[] {
    return GRUPOS.filter((g) => (esFijo(g) ? idioma !== DE_LOS_FIJOS : idioma !== tienda.defaultLanguage));
  }
  /** Los grupos pedidos (o todos), quitando los que no se traducen a ese idioma. */
  private gruposPara(tienda: { defaultLanguage: string }, idioma: string, pedidos?: readonly Grupo[]): Grupo[] {
    const validos = this.gruposDe(tienda, idioma);
    return pedidos ? pedidos.filter((g) => validos.includes(g)) : validos;
  }

  // ───────────── Panel ─────────────
  /** De un vistazo: en cada idioma de la tienda, cuánto hay traducido, por revisar y sin traducir, grupo a grupo. */
  async resumen(quien: Quien, tiendaId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const { tienda, idiomas } = await this.abrir(tx, quien, tiendaId, null);
      const fuentes = idiomas.length ? await this.fuentes(tx, tiendaId, GRUPOS) : [];
      const languages = [];
      for (const idioma of idiomas) {
        const guardadas = await this.guardadas(tx, tiendaId, idioma), validos = this.gruposDe(tienda, idioma);
        const grupos = GRUPOS.map((g) => ({ group: g, total: 0, reviewed: 0, proposed: 0, missing: 0, stale: 0 }));
        for (const f of fuentes) { if (!validos.includes(f.grupo)) continue; const g = grupos[GRUPOS.indexOf(f.grupo)]!; g.total++; g[estadoDe(f, loQueHay(f, guardadas, idioma))]++; }
        const de = (campo: "total" | "reviewed" | "proposed" | "missing" | "stale") => grupos.reduce((n, g) => n + g[campo], 0);
        languages.push({ language: idioma, name: IDIOMAS[idioma]?.nombre ?? idioma, isDefault: idioma === tienda.defaultLanguage, total: de("total"), reviewed: de("reviewed"), proposed: de("proposed"), missing: de("missing"), stale: de("stale"), groups: grupos.filter((g) => g.total > 0) });
      }
      return { defaultLanguage: tienda.defaultLanguage, defaultLanguageName: IDIOMAS[tienda.defaultLanguage]?.nombre ?? tienda.defaultLanguage, ai: { connected: this.ia.conectada, model: this.ia.conectada ? this.ia.modelo : null }, languages };
    });
  }

  /** Los textos de un grupo en un idioma, cada uno con su original, su traducción (si la hay) y en qué estado está. */
  async lista(quien: Quien, tiendaId: string, idioma: string, filtro: { group: Grupo; state?: Estado; q?: string; limit: number; cursor?: string }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const { tienda } = await this.abrir(tx, quien, tiendaId, idioma);
      const [fuentes, guardadas] = await Promise.all([this.fuentes(tx, tiendaId, this.gruposPara(tienda, idioma, [filtro.group])), this.guardadas(tx, tiendaId, idioma)]);
      const q = filtro.q?.trim().toLocaleLowerCase("es");
      const todas = fuentes.map((f) => { const g = loQueHay(f, guardadas, idioma); return { key: claveDe(f), group: f.grupo, of: f.de, what: f.que, source: f.texto, value: g?.value ?? null, state: estadoDe(f, g), isMachine: g?.isMachine ?? false, builtIn: g?.deSerie === true }; })
        .filter((x) => (!filtro.state || x.state === filtro.state) && (!q || x.source.toLocaleLowerCase("es").includes(q) || x.of.toLocaleLowerCase("es").includes(q) || (x.value ?? "").toLocaleLowerCase("es").includes(q)));
      const desde = Math.max(0, Number(filtro.cursor ?? 0) || 0);
      return { data: todas.slice(desde, desde + filtro.limit), nextCursor: desde + filtro.limit < todas.length ? String(desde + filtro.limit) : null, total: todas.length };
    });
  }

  /** Busca los textos de unas claves entre los que hoy tiene la tienda. Una clave que ya no existe (se borró el producto) no vale. */
  private async porClaves(tx: Tx, tiendaId: string, claves: string[], grupos: readonly Grupo[] = GRUPOS): Promise<Fuente[]> {
    const partes = claves.map((c) => ({ clave: c, p: partirClave(c) }));
    const mala = partes.find((x) => !x.p);
    if (mala) throw noValido([{ field: "keys", message: "Ese texto no existe en esta tienda" }]);
    const fuentes = new Map((await this.fuentes(tx, tiendaId, grupos)).map((f) => [claveDe(f), f]));
    return partes.map((x) => { const f = fuentes.get(x.clave); if (!f) throw noValido([{ field: "keys", message: "Ese texto ya no existe en esta tienda: puede que se haya borrado o cambiado" }]); return f; });
  }
  private async poner(tx: Tx, quien: Quien, tiendaId: string, idioma: string, f: Fuente, valor: string, deLaIa: boolean): Promise<void> {
    const datos = { value: valor, isMachine: deLaIa, reviewedAt: deLaIa ? null : new Date(), sourceHash: huella(f.texto), updatedAt: new Date() };
    await tx.translation.upsert({
      where: { storeId_entityType_entityId_field_language: { storeId: tiendaId, entityType: f.tipo, entityId: f.id, field: f.campo, language: idioma } },
      create: { organizationId: quien.organizacionId!, storeId: tiendaId, entityType: f.tipo, entityId: f.id, field: f.campo, language: idioma, ...datos }, update: datos,
    });
  }

  /** Escribir (o corregir) una traducción a mano. Queda revisada: es lo que se verá en la tienda. */
  async guardar(quien: Quien, tiendaId: string, idioma: string, clave: string, valor: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const { tienda } = await this.abrir(tx, quien, tiendaId, idioma, true);
      const [f] = await this.porClaves(tx, tiendaId, [clave], this.gruposPara(tienda, idioma));
      await this.poner(tx, quien, tiendaId, idioma, f!, valor.trim(), false);
      await anotar(tx, quien, "translation.saved", "store", tiendaId, { language: idioma, key: clave }, tiendaId);
      this.olvidar(tiendaId);
      return { key: clave, group: f!.grupo, of: f!.de, what: f!.que, source: f!.texto, value: valor.trim(), state: "reviewed" as Estado, isMachine: false };
    });
  }

  /** Dar por buenas las propuestas de la IA: las que se digan, o todas las de un grupo. Lo que el original ha dejado atrás no se aprueba. */
  async aprobar(quien: Quien, tiendaId: string, idioma: string, que: { keys?: string[]; group?: Grupo }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const { tienda } = await this.abrir(tx, quien, tiendaId, idioma, true);
      const grupos = this.gruposPara(tienda, idioma, que.group ? [que.group] : undefined);
      const fuentes = que.keys ? await this.porClaves(tx, tiendaId, que.keys, grupos) : await this.fuentes(tx, tiendaId, grupos);
      const guardadas = await this.guardadas(tx, tiendaId, idioma);
      const buenas = fuentes.filter((f) => estadoDe(f, guardadas.get(claveDe(f))) === "proposed");
      for (const f of buenas) await tx.translation.update({ where: { storeId_entityType_entityId_field_language: { storeId: tiendaId, entityType: f.tipo, entityId: f.id, field: f.campo, language: idioma } }, data: { reviewedAt: new Date(), updatedAt: new Date() } });
      if (buenas.length) await anotar(tx, quien, "translation.reviewed", "store", tiendaId, { language: idioma, count: buenas.length }, tiendaId);
      this.olvidar(tiendaId);
      return { reviewed: buenas.length };
    });
  }

  /** Quitar unas traducciones: esos textos vuelven a verse en el idioma principal. */
  async quitar(quien: Quien, tiendaId: string, idioma: string, claves: string[]) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.abrir(tx, quien, tiendaId, idioma, true);
      let quitadas = 0;
      for (const c of claves) {
        const p = partirClave(c);
        if (!p) throw noValido([{ field: "keys", message: "Ese texto no existe en esta tienda" }]);
        quitadas += (await tx.translation.deleteMany({ where: { storeId: tiendaId, language: idioma, entityType: p.tipo, entityId: p.id, field: p.campo } })).count;
      }
      if (quitadas) await anotar(tx, quien, "translation.removed", "store", tiendaId, { language: idioma, count: quitadas }, tiendaId);
      this.olvidar(tiendaId);
      return { removed: quitadas };
    });
  }

  /**
   * Pedir a la IA que proponga traducciones: de los textos que se digan o de los que faltan (o se han quedado viejos) en un grupo.
   * Lo que propone queda «por revisar» y no se ve en la tienda hasta que alguien lo dé por bueno. No pisa lo ya revisado.
   */
  async proponer(quien: Quien, tiendaId: string, idioma: string, que: { keys?: string[]; group?: Grupo }) {
    if (!this.ia.conectada) throw choca("La IA no está conectada", "Para que proponga traducciones hace falta una clave de la API de Anthropic en el servidor (ZOCO_IA_CLAVE). Mientras tanto, se pueden escribir a mano.");
    const antes = await this.bd.con(contextoDe(quien), async (tx) => {
      const { tienda } = await this.abrir(tx, quien, tiendaId, idioma, true);
      const grupos = this.gruposPara(tienda, idioma, que.group ? [que.group] : undefined);
      const fuentes = que.keys ? await this.porClaves(tx, tiendaId, que.keys, grupos) : await this.fuentes(tx, tiendaId, grupos);
      const guardadas = await this.guardadas(tx, tiendaId, idioma);
      // Si se piden textos concretos, se vuelven a proponer aunque ya tuvieran propuesta; nunca los que ya están revisados y al día.
      const pendientes = fuentes.filter((f) => { const e = estadoDe(f, loQueHay(f, guardadas, idioma)); return e === "missing" || e === "stale" || (que.keys !== undefined && e === "proposed"); });
      return { tienda, pendientes };
    });
    const lote = antes.pendientes.slice(0, POR_PETICION);
    if (!lote.length) return { proposed: 0, failed: 0, remaining: 0 };
    // La llamada a la IA va fuera de la base de datos: puede tardar, y no hay por qué tener nada bloqueado mientras tanto.
    // Un mismo texto repetido (el mismo título en dos sitios) se pide una sola vez.
    // Los textos de la tienda están en su idioma principal y los fijos, en español: se piden por separado, cada cosa desde su idioma.
    const traducidos = new Map<string, string>();
    for (const [origen, suyos] of [[antes.tienda.defaultLanguage, lote.filter((f) => f.tipo !== "ui")], [DE_LOS_FIJOS, lote.filter((f) => f.tipo === "ui")]] as const) {
      const unicos = new Map<string, string>();
      for (const f of suyos) if (!unicos.has(huella(f.texto))) unicos.set(huella(f.texto), f.texto);
      if (!unicos.size) continue;
      for (const [id, valor] of await this.ia.traducir([...unicos].map(([id, texto]) => ({ id, texto })), origen, idioma, antes.tienda.name)) traducidos.set(`${origen === DE_LOS_FIJOS && origen !== antes.tienda.defaultLanguage ? "ui" : "de"}:${id}`, valor);
    }
    const propuesta = (f: Fuente) => traducidos.get(`${f.tipo === "ui" && DE_LOS_FIJOS !== antes.tienda.defaultLanguage ? "ui" : "de"}:${huella(f.texto)}`);
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.abrir(tx, quien, tiendaId, idioma, true);
      // Entre tanto pudo cambiar algo: solo se guarda sobre lo que sigue sin revisar.
      const guardadas = await this.guardadas(tx, tiendaId, idioma);
      let propuestas = 0;
      for (const f of lote) {
        const valor = propuesta(f), g = guardadas.get(claveDe(f));
        if (!valor || (g && g.reviewedAt && g.sourceHash === huella(f.texto))) continue;
        await this.poner(tx, quien, tiendaId, idioma, f, valor.slice(0, 20000), true);
        propuestas++;
      }
      if (propuestas) await anotar(tx, quien, "translation.proposed", "store", tiendaId, { language: idioma, count: propuestas, model: this.ia.modelo }, tiendaId);
      this.olvidar(tiendaId);
      return { proposed: propuestas, failed: lote.length - propuestas, remaining: antes.pendientes.length - lote.length };
    });
  }
}
