// ZOCO · Las tiendas: crearlas adaptadas a lo que venden, cambiarlas, duplicarlas, archivarlas y configurarlas
// (marca, idiomas, monedas, impuestos, formas de pago y envíos).
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { aTrozoDeDireccion } from "../acceso/acceso.servicio.js";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, anunciar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido, sinPermiso } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";

export type TipoDeTienda = "physical" | "dropshipping" | "digital" | "mixed";
const nombreDePais = new Intl.DisplayNames(["es"], { type: "region" });
/** El nombre en español de un país a partir de su código de dos letras, o null si el código no existe. */
const NO_SON_PAISES = new Set(["ZZ", "EU", "EZ", "UN", "QO"]); // «región desconocida», la Unión Europea, la zona euro, Naciones Unidas y Oceanía lejana
export const pais = (codigo: string): string | null => {
  if (!/^[A-Z]{2}$/.test(codigo) || NO_SON_PAISES.has(codigo)) return null;
  try { const nombre = nombreDePais.of(codigo); return nombre && nombre !== codigo ? nombre : null; } catch { return null; }
};
export const MONEDAS = new Set(Intl.supportedValuesOf("currency"));
export const ZONAS_HORARIAS = new Set([...Intl.supportedValuesOf("timeZone"), "UTC"]);
/** Tiendas que mandan paquetes: todas menos las de solo productos digitales. */
export const envia = (tipo: TipoDeTienda): boolean => tipo !== "digital";

/** Formas de pago que ZOCO sabe cobrar hoy. Las pasarelas con tarjeta llegan con las integraciones (fase 7). */
export const PROVEEDORES: Record<string, { nombre: string; soloPruebas: boolean; conEnvio: boolean }> = {
  prueba: { nombre: "Pago de prueba", soloPruebas: true, conEnvio: false },
  transferencia: { nombre: "Transferencia bancaria", soloPruebas: false, conEnvio: false },
  contra_reembolso: { nombre: "Contra reembolso", soloPruebas: false, conEnvio: true },
};
/** El IVA de España, para que una tienda nueva no empiece con los impuestos en blanco. */
const IVA_DE_ESPANA = [
  { key: "general", name: "IVA general", rate: "0.21" },
  { key: "reducido", name: "IVA reducido", rate: "0.10" },
  { key: "superreducido", name: "IVA superreducido", rate: "0.04" },
];

export const TIENDA = { id: true, name: true, slug: true, status: true, kind: true, country: true, timezone: true, defaultLanguage: true, defaultCurrency: true,
  pricesIncludeTax: true, publishedAt: true, duplicatedFromStoreId: true, createdAt: true, updatedAt: true } as const;
type Decimal = { toFixed(n: number): string };
/**
 * Fechas de alta que siempre crecen, una por llamada. Lo que se crea de golpe (al sembrar o duplicar una tienda) saldría con la misma
 * fecha, y las listas —que se ordenan por fecha de alta— cambiarían de orden de una vez a otra.
 */
const enOrden = () => { let t = Date.now(); return () => ({ createdAt: new Date(t++) }); };
const importe = (d: Decimal | null): string | null => (d === null ? null : d.toFixed(2));

export interface DatosDeTienda { name: string; kind: TipoDeTienda; country: string; timezone: string; defaultLanguage: string; defaultCurrency: string; pricesIncludeTax: boolean;
  shipping?: { price: string; freeOver?: string | null; minDays?: number | null; maxDays?: number | null } | null }
export interface DatosDeEnvio { zoneId?: string; name?: string; carrier?: string | null; price?: string; freeOver?: string | null; minOrderAmount?: string | null; maxOrderAmount?: string | null;
  minWeightGrams?: number | null; maxWeightGrams?: number | null; minDays?: number | null; maxDays?: number | null; isEnabled?: boolean; position?: number }

@Injectable()
export class TiendasServicio {
  constructor(private readonly bd: Bd) {}

  // ───────────── Ayudas ─────────────
  /** La tienda, si es de esta organización y quien llama puede verla. */
  private async tienda(tx: Tx, quien: Quien, id: string) {
    if (quien.tiendaUnica && quien.tiendaUnica !== id) throw noEncontrado("Esa tienda");
    const t = await tx.store.findFirst({ where: { id, organizationId: quien.organizacionId!, deletedAt: null }, select: TIENDA });
    if (!t) throw noEncontrado("Esa tienda");
    return t;
  }
  /** Igual, pero además exige que no esté archivada: una tienda archivada no se toca hasta recuperarla. */
  private async tiendaViva(tx: Tx, quien: Quien, id: string) {
    const t = await this.tienda(tx, quien, id);
    if (t.status === "archived") throw choca("La tienda está archivada", "Recupérala para poder cambiarla.");
    return t;
  }
  /** Para los demás módulos: la tienda sobre la que van a trabajar. Con «viva», además exige que no esté archivada. */
  abrir(tx: Tx, quien: Quien, id: string, viva = false) { return viva ? this.tiendaViva(tx, quien, id) : this.tienda(tx, quien, id); }
  private base(quien: Quien, tiendaId: string) { return { organizationId: quien.organizacionId!, storeId: tiendaId }; }

  /** Lo que una tienda nueva necesita para no empezar en blanco, según el país y lo que vende. */
  private async sembrar(tx: Tx, quien: Quien, t: { id: string; kind: TipoDeTienda; country: string; defaultLanguage: string; defaultCurrency: string }, envio: DatosDeTienda["shipping"]): Promise<void> {
    const base = this.base(quien, t.id), alta = enOrden();
    await tx.storeSettings.create({ data: base });
    await tx.storeLanguage.create({ data: { ...base, language: t.defaultLanguage, isDefault: true } });
    await tx.storeCurrency.create({ data: { ...base, currency: t.defaultCurrency, isDefault: true } });
    if (t.country === "ES") {
      for (const iva of IVA_DE_ESPANA) {
        const clase = await tx.taxClass.create({ data: { ...base, ...alta(), key: iva.key, name: iva.name }, select: { id: true } });
        await tx.taxRate.create({ data: { ...base, ...alta(), taxClassId: clase.id, country: "ES", name: iva.name, rate: iva.rate } });
      }
    } else {
      await tx.taxClass.create({ data: { ...base, key: "general", name: "Impuesto general" } });
    }
    for (const [clave, p] of Object.entries(PROVEEDORES)) {
      if (p.conEnvio && (t.kind === "digital" || t.kind === "dropshipping")) continue; // sin paquete propio no hay contra reembolso
      await tx.paymentMethod.create({ data: { ...base, ...alta(), provider: clave, displayName: p.nombre, isEnabled: p.soloPruebas, isTestMode: p.soloPruebas } });
    }
    // Una tienda con género propio necesita dónde guardarlo: usa el primer almacén de la organización o estrena uno.
    if (t.kind === "physical" || t.kind === "mixed") {
      const organizationId = quien.organizacionId!;
      let almacen = await tx.warehouse.findFirst({ where: { organizationId, deletedAt: null, isActive: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } });
      if (!almacen) {
        let code = "PRINCIPAL";
        for (let n = 2; await tx.warehouse.findFirst({ where: { organizationId, code }, select: { id: true } }); n++) code = `PRINCIPAL-${n}`;
        almacen = await tx.warehouse.create({ data: { organizationId, code, name: "Almacén principal", country: t.country }, select: { id: true } });
      }
      await tx.storeWarehouse.create({ data: { ...base, warehouseId: almacen.id, priority: 0 } });
    }
    if (envia(t.kind) && envio) {
      const zona = await tx.shippingZone.create({ data: { ...base, name: pais(t.country) ?? t.country, countries: [t.country] }, select: { id: true } });
      await tx.shippingMethod.create({ data: { ...base, zoneId: zona.id, name: "Envío estándar", price: envio.price, freeOver: envio.freeOver ?? null, minDays: envio.minDays ?? null, maxDays: envio.maxDays ?? null } });
    }
  }

  /** Crea la fila de la tienda probando direcciones hasta dar con una libre, y deja hacer el resto en la misma transacción. */
  private async conDireccionLibre<T>(quien: Quien, nombre: string, tarea: (tx: Tx, slug: string) => Promise<T>): Promise<T> {
    const raiz = aTrozoDeDireccion(nombre) || "tienda";
    for (let intento = 1; intento <= 30; intento++) {
      const slug = intento === 1 ? raiz : `${raiz.slice(0, 56)}-${intento}`;
      try {
        return await this.bd.con(contextoDe(quien), (tx) => tarea(tx, slug));
      } catch (error) {
        const e = error as { code?: string; meta?: { target?: unknown } };
        if (e.code !== "P2002" || !JSON.stringify(e.meta ?? {}).includes("slug")) throw error; // solo se reintenta si lo que choca es la dirección
      }
    }
    throw choca("No se ha podido crear la tienda", "Prueba con otro nombre.");
  }

  // ───────────── Tiendas ─────────────
  async lista(quien: Quien, pagina: Pagina, estado: "active" | "archived" | "all") {
    const filas = await this.bd.con(contextoDe(quien), (tx) =>
      tx.store.findMany({
        where: { organizationId: quien.organizacionId!, deletedAt: null, ...(quien.tiendaUnica ? { id: quien.tiendaUnica } : {}),
          ...(estado === "active" ? { status: { not: "archived" as const } } : estado === "archived" ? { status: "archived" as const } : {}) },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }], ...trozo(pagina), select: TIENDA,
      }));
    return enPagina(filas, pagina);
  }

  async ver(quien: Quien, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const t = await this.tienda(tx, quien, id);
      const [idiomas, monedas] = await Promise.all([
        tx.storeLanguage.findMany({ where: { storeId: id }, orderBy: [{ isDefault: "desc" }, { language: "asc" }], select: { language: true } }),
        tx.storeCurrency.findMany({ where: { storeId: id }, orderBy: [{ isDefault: "desc" }, { currency: "asc" }], select: { currency: true } }),
      ]);
      return { ...t, languages: idiomas.map((i) => i.language), currencies: monedas.map((m) => m.currency), ships: envia(t.kind) };
    });
  }

  async crear(quien: Quien, datos: DatosDeTienda) {
    if (quien.tiendaUnica) throw sinPermiso("Tu acceso es solo para una tienda: no puedes crear otras.");
    return this.conDireccionLibre(quien, datos.name, async (tx, slug) => {
      const t = await tx.store.create({
        data: { organizationId: quien.organizacionId!, name: datos.name, slug, kind: datos.kind, country: datos.country, timezone: datos.timezone,
          defaultLanguage: datos.defaultLanguage, defaultCurrency: datos.defaultCurrency, pricesIncludeTax: datos.pricesIncludeTax },
        select: TIENDA,
      });
      await this.sembrar(tx, quien, t, datos.shipping);
      await anotar(tx, quien, "tienda.crear", "tienda", t.id, { nombre: t.name, tipo: t.kind }, t.id);
      await anunciar(tx, quien, "tienda.creada", "tienda", t.id, { tipo: t.kind }, t.id);
      return t;
    });
  }

  async cambiar(quien: Quien, id: string, datos: Partial<Pick<DatosDeTienda, "name" | "kind" | "country" | "timezone" | "pricesIncludeTax">> & { slug?: string }) {
    try {
      return await this.bd.con(contextoDe(quien), async (tx) => {
        await this.tiendaViva(tx, quien, id);
        const t = await tx.store.update({ where: { id }, data: { ...datos, updatedAt: new Date() }, select: TIENDA });
        await anotar(tx, quien, "tienda.cambiar", "tienda", id, { nombre: t.name, cambios: Object.keys(datos) }, id);
        return t;
      });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") throw noValido([{ field: "slug", message: "Esa dirección ya la usa otra de tus tiendas" }]);
      throw error;
    }
  }

  async archivar(quien: Quien, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const antes = await this.tienda(tx, quien, id);
      if (antes.status === "archived") return antes;
      const t = await tx.store.update({ where: { id }, data: { status: "archived", updatedAt: new Date() }, select: TIENDA });
      await anotar(tx, quien, "tienda.archivar", "tienda", id, { nombre: t.name }, id);
      await anunciar(tx, quien, "tienda.archivada", "tienda", id, {}, id);
      return t;
    });
  }

  async recuperar(quien: Quien, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const antes = await this.tienda(tx, quien, id);
      if (antes.status !== "archived") return antes;
      // Vuelve como borrador: publicarla otra vez es una decisión aparte.
      const t = await tx.store.update({ where: { id }, data: { status: "draft", publishedAt: null, updatedAt: new Date() }, select: TIENDA });
      await anotar(tx, quien, "tienda.recuperar", "tienda", id, { nombre: t.name }, id);
      return t;
    });
  }

  /** Una tienda nueva con la misma configuración que otra: marca, idiomas, monedas, impuestos, formas de pago y envíos. */
  async duplicar(quien: Quien, id: string, nombre: string | undefined) {
    if (quien.tiendaUnica) throw sinPermiso("Tu acceso es solo para una tienda: no puedes crear otras.");
    const original = await this.bd.con(contextoDe(quien), (tx) => this.tienda(tx, quien, id));
    const nuevoNombre = nombre ?? `Copia de ${original.name}`.slice(0, 120);
    return this.conDireccionLibre(quien, nuevoNombre, async (tx, slug) => {
      const t = await tx.store.create({
        data: { organizationId: quien.organizacionId!, name: nuevoNombre, slug, kind: original.kind, country: original.country, timezone: original.timezone, defaultLanguage: original.defaultLanguage,
          defaultCurrency: original.defaultCurrency, pricesIncludeTax: original.pricesIncludeTax, duplicatedFromStoreId: original.id },
        select: TIENDA,
      });
      const base = this.base(quien, t.id), alta = enOrden(), orden = { orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }] };
      const ajustes = await tx.storeSettings.findUnique({ where: { storeId: id } });
      await tx.storeSettings.create({ data: { ...base, branding: (ajustes?.branding ?? {}) as object, seo: (ajustes?.seo ?? {}) as object, ai: (ajustes?.ai ?? {}) as object } });
      for (const i of await tx.storeLanguage.findMany({ where: { storeId: id } })) await tx.storeLanguage.create({ data: { ...base, language: i.language, isDefault: i.isDefault } });
      for (const m of await tx.storeCurrency.findMany({ where: { storeId: id } })) await tx.storeCurrency.create({ data: { ...base, currency: m.currency, isDefault: m.isDefault } });
      for (const c of await tx.taxClass.findMany({ where: { storeId: id }, ...orden, include: { taxRates: orden } })) {
        const clase = await tx.taxClass.create({ data: { ...base, ...alta(), key: c.key, name: c.name }, select: { id: true } });
        for (const p of c.taxRates) await tx.taxRate.create({ data: { ...base, ...alta(), taxClassId: clase.id, country: p.country, region: p.region, name: p.name, rate: p.rate } });
      }
      // Las formas de pago se copian sin sus credenciales: cada tienda conecta las suyas.
      for (const f of await tx.paymentMethod.findMany({ where: { storeId: id }, ...orden }))
        await tx.paymentMethod.create({ data: { ...base, ...alta(), provider: f.provider, displayName: f.displayName, isEnabled: f.isEnabled && !f.credentialsRef, isTestMode: f.isTestMode, config: f.config as object } });
      for (const z of await tx.shippingZone.findMany({ where: { storeId: id }, ...orden, include: { shippingMethods: orden } })) {
        const zona = await tx.shippingZone.create({ data: { ...base, ...alta(), name: z.name, countries: z.countries }, select: { id: true } });
        for (const e of z.shippingMethods)
          await tx.shippingMethod.create({ data: { ...base, ...alta(), zoneId: zona.id, name: e.name, carrier: e.carrier, price: e.price, freeOver: e.freeOver, minOrderAmount: e.minOrderAmount, maxOrderAmount: e.maxOrderAmount,
            minWeightGrams: e.minWeightGrams, maxWeightGrams: e.maxWeightGrams, minDays: e.minDays, maxDays: e.maxDays, isEnabled: e.isEnabled, position: e.position } });
      }
      for (const a of await tx.storeWarehouse.findMany({ where: { storeId: id }, orderBy: { priority: "asc" } })) await tx.storeWarehouse.create({ data: { ...base, warehouseId: a.warehouseId, priority: a.priority } });
      await anotar(tx, quien, "tienda.duplicar", "tienda", t.id, { nombre: t.name, copiaDe: original.name }, t.id);
      await anunciar(tx, quien, "tienda.creada", "tienda", t.id, { tipo: t.kind, copiaDe: original.id }, t.id);
      return t;
    });
  }

  // ───────────── Marca, SEO e IA ─────────────
  async ajustes(quien: Quien, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tienda(tx, quien, id);
      const a = await tx.storeSettings.findUnique({ where: { storeId: id }, select: { branding: true, seo: true, ai: true, billing: true, updatedAt: true } });
      return { ...(a ?? { branding: {}, seo: {}, ai: {}, billing: {}, updatedAt: null }), invoices: await tx.invoice.count({ where: { storeId: id, kind: "invoice" } }) };
    });
  }

  /** Cambia solo lo que llega; un valor vacío (null) quita ese dato. */
  async cambiarAjustes(quien: Quien, id: string, datos: { branding?: Record<string, unknown>; seo?: Record<string, unknown>; ai?: Record<string, unknown>; billing?: Record<string, unknown> }) {
    const mezclar = (antes: unknown, cambios: Record<string, unknown> | undefined): object => {
      const junto: Record<string, unknown> = { ...((antes ?? {}) as Record<string, unknown>), ...(cambios ?? {}) };
      for (const k of Object.keys(junto)) if (junto[k] === null) delete junto[k];
      return junto;
    };
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      const antes = await tx.storeSettings.findUnique({ where: { storeId: id } });
      const prefijo = datos.billing?.prefix;
      if (prefijo !== undefined && prefijo !== (antes?.billing as { prefix?: string } | undefined)?.prefix) {
        // El prefijo da nombre a la serie de facturas: una vez emitida la primera, ya no cambia.
        if (await tx.invoice.count({ where: { storeId: id } })) throw choca("Esta tienda ya ha emitido facturas", "Su prefijo ya no se puede cambiar.");
        if (prefijo && (await tx.storeSettings.findFirst({ where: { organizationId: quien.organizacionId!, storeId: { not: id }, billing: { path: ["prefix"], equals: prefijo } }, select: { storeId: true } })))
          throw noValido([{ field: "billing.prefix", message: `Otra tienda ya usa el prefijo ${prefijo}` }]);
      }
      const nuevo = { branding: mezclar(antes?.branding, datos.branding), seo: mezclar(antes?.seo, datos.seo), ai: mezclar(antes?.ai, datos.ai), billing: mezclar(antes?.billing, datos.billing), updatedAt: new Date() };
      const a = await tx.storeSettings.upsert({ where: { storeId: id }, create: { ...this.base(quien, id), ...nuevo }, update: nuevo, select: { branding: true, seo: true, ai: true, billing: true, updatedAt: true } });
      await anotar(tx, quien, "tienda.configurar", "tienda", id, { apartados: Object.keys(datos) }, id);
      return a;
    });
  }

  // ───────────── Idiomas y monedas ─────────────
  async fijarIdiomas(quien: Quien, id: string, idiomas: string[], principal: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      await tx.storeLanguage.deleteMany({ where: { storeId: id } });
      await tx.storeLanguage.createMany({ data: idiomas.map((language) => ({ ...this.base(quien, id), language, isDefault: language === principal })) });
      await tx.store.update({ where: { id }, data: { defaultLanguage: principal, updatedAt: new Date() } });
      await anotar(tx, quien, "tienda.configurar", "tienda", id, { apartados: ["idiomas"], idiomas, principal }, id);
      return { languages: [principal, ...idiomas.filter((i) => i !== principal).sort()], default: principal };
    });
  }

  async fijarMonedas(quien: Quien, id: string, monedas: string[], principal: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      await tx.storeCurrency.deleteMany({ where: { storeId: id } });
      await tx.storeCurrency.createMany({ data: monedas.map((currency) => ({ ...this.base(quien, id), currency, isDefault: currency === principal })) });
      await tx.store.update({ where: { id }, data: { defaultCurrency: principal, updatedAt: new Date() } });
      await anotar(tx, quien, "tienda.configurar", "tienda", id, { apartados: ["monedas"], monedas, principal }, id);
      return { currencies: [principal, ...monedas.filter((m) => m !== principal).sort()], default: principal };
    });
  }

  // ───────────── Impuestos ─────────────
  async tiposDeImpuesto(quien: Quien, id: string, pagina: Pagina) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tienda(tx, quien, id);
      const filas = await tx.taxClass.findMany({ where: { storeId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], ...trozo(pagina), select: { id: true, key: true, name: true, createdAt: true, _count: { select: { taxRates: true, products: true } } } });
      return enPagina(filas.map(({ _count, ...c }) => ({ ...c, rates: _count.taxRates, products: _count.products })), pagina);
    });
  }

  async crearTipoDeImpuesto(quien: Quien, id: string, nombre: string) {
    const key = aTrozoDeDireccion(nombre).replace(/-/g, "_") || "impuesto";
    try {
      return await this.bd.con(contextoDe(quien), async (tx) => {
        await this.tiendaViva(tx, quien, id);
        const c = await tx.taxClass.create({ data: { ...this.base(quien, id), key, name: nombre }, select: { id: true, key: true, name: true, createdAt: true } });
        await anotar(tx, quien, "impuesto.crear", "tipo_de_impuesto", c.id, { nombre }, id);
        return { ...c, rates: 0, products: 0 };
      });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") throw noValido([{ field: "name", message: "Ya hay un tipo de impuesto con ese nombre" }]);
      throw error;
    }
  }

  async cambiarTipoDeImpuesto(quien: Quien, id: string, tipoId: string, nombre: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      if (!(await tx.taxClass.findFirst({ where: { id: tipoId, storeId: id }, select: { id: true } }))) throw noEncontrado("Ese tipo de impuesto");
      const c = await tx.taxClass.update({ where: { id: tipoId }, data: { name: nombre, updatedAt: new Date() }, select: { id: true, key: true, name: true, createdAt: true, _count: { select: { taxRates: true, products: true } } } });
      await anotar(tx, quien, "impuesto.cambiar", "tipo_de_impuesto", tipoId, { nombre }, id);
      const { _count, ...resto } = c;
      return { ...resto, rates: _count.taxRates, products: _count.products };
    });
  }

  async borrarTipoDeImpuesto(quien: Quien, id: string, tipoId: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      const c = await tx.taxClass.findFirst({ where: { id: tipoId, storeId: id }, select: { name: true, _count: { select: { products: true } } } });
      if (!c) throw noEncontrado("Ese tipo de impuesto");
      if (c._count.products > 0) throw choca("Ese tipo de impuesto está en uso", `Lo tienen ${c._count.products} productos. Cámbialos antes a otro tipo.`);
      if ((await tx.taxClass.count({ where: { storeId: id } })) <= 1) throw choca("No se puede borrar el único tipo de impuesto", "La tienda necesita al menos uno.");
      await tx.taxClass.delete({ where: { id: tipoId } });
      await anotar(tx, quien, "impuesto.borrar", "tipo_de_impuesto", tipoId, { nombre: c.name }, id);
    });
  }

  private readonly PORCENTAJE = { id: true, taxClassId: true, country: true, region: true, name: true, rate: true, createdAt: true } as const;
  private verPorcentaje<P extends { rate: Decimal; country: string }>(p: P) { return { ...p, rate: p.rate.toFixed(4), countryName: pais(p.country) ?? p.country }; }

  async porcentajes(quien: Quien, id: string, pagina: Pagina, tipoId?: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tienda(tx, quien, id);
      const filas = await tx.taxRate.findMany({ where: { storeId: id, ...(tipoId ? { taxClassId: tipoId } : {}) }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], ...trozo(pagina), select: this.PORCENTAJE });
      return enPagina(filas.map((p) => this.verPorcentaje(p)), pagina);
    });
  }

  /** En un mismo tipo de impuesto no puede haber dos porcentajes para el mismo país y región: no se sabría cuál aplicar. */
  private async exigirPorcentajeUnico(tx: Tx, tiendaId: string, p: { taxClassId: string; country: string; region: string | null }, salvo?: string): Promise<void> {
    const otro = await tx.taxRate.findFirst({ where: { storeId: tiendaId, taxClassId: p.taxClassId, country: p.country, region: p.region, ...(salvo ? { id: { not: salvo } } : {}) }, select: { id: true } });
    if (otro) throw noValido([{ field: "country", message: `Ese tipo de impuesto ya tiene un porcentaje para ${pais(p.country) ?? p.country}${p.region ? ` (${p.region})` : ""}` }]);
  }

  async crearPorcentaje(quien: Quien, id: string, datos: { taxClassId: string; country: string; region: string | null; name: string; rate: string }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      if (!(await tx.taxClass.findFirst({ where: { id: datos.taxClassId, storeId: id }, select: { id: true } }))) throw noValido([{ field: "taxClassId", message: "Ese tipo de impuesto no existe" }]);
      await this.exigirPorcentajeUnico(tx, id, datos);
      const p = await tx.taxRate.create({ data: { ...this.base(quien, id), ...datos }, select: this.PORCENTAJE });
      await anotar(tx, quien, "impuesto.crear", "porcentaje_de_impuesto", p.id, { nombre: p.name, porcentaje: p.rate.toFixed(4), pais: p.country }, id);
      return this.verPorcentaje(p);
    });
  }

  async cambiarPorcentaje(quien: Quien, id: string, porcentajeId: string, datos: { country?: string; region?: string | null; name?: string; rate?: string }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      const antes = await tx.taxRate.findFirst({ where: { id: porcentajeId, storeId: id }, select: { taxClassId: true, country: true, region: true } });
      if (!antes) throw noEncontrado("Ese porcentaje");
      await this.exigirPorcentajeUnico(tx, id, { taxClassId: antes.taxClassId, country: datos.country ?? antes.country, region: datos.region === undefined ? antes.region : datos.region }, porcentajeId);
      const p = await tx.taxRate.update({ where: { id: porcentajeId }, data: { ...datos, updatedAt: new Date() }, select: this.PORCENTAJE });
      await anotar(tx, quien, "impuesto.cambiar", "porcentaje_de_impuesto", p.id, { nombre: p.name, porcentaje: p.rate.toFixed(4), pais: p.country }, id);
      return this.verPorcentaje(p);
    });
  }

  async borrarPorcentaje(quien: Quien, id: string, porcentajeId: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      const p = await tx.taxRate.findFirst({ where: { id: porcentajeId, storeId: id }, select: { name: true } });
      if (!p) throw noEncontrado("Ese porcentaje");
      await tx.taxRate.delete({ where: { id: porcentajeId } });
      await anotar(tx, quien, "impuesto.borrar", "porcentaje_de_impuesto", porcentajeId, { nombre: p.name }, id);
    });
  }

  // ───────────── Formas de pago ─────────────
  // Nunca se devuelve dónde están guardadas las credenciales: solo si las hay.
  private readonly PAGO = { id: true, provider: true, displayName: true, isEnabled: true, isTestMode: true, config: true, credentialsRef: true, createdAt: true } as const;
  private verPago<P extends { credentialsRef: string | null; provider: string }>({ credentialsRef, ...p }: P) {
    return { ...p, providerName: PROVEEDORES[p.provider]?.nombre ?? p.provider, connected: credentialsRef !== null };
  }

  async formasDePago(quien: Quien, id: string, pagina: Pagina) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tienda(tx, quien, id);
      const filas = await tx.paymentMethod.findMany({ where: { storeId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], ...trozo(pagina), select: this.PAGO });
      return enPagina(filas.map((p) => this.verPago(p)), pagina);
    });
  }

  async crearFormaDePago(quien: Quien, id: string, datos: { provider: string; displayName?: string; isEnabled: boolean; config: Record<string, unknown> }) {
    const proveedor = PROVEEDORES[datos.provider]!;
    try {
      return await this.bd.con(contextoDe(quien), async (tx) => {
        const t = await this.tiendaViva(tx, quien, id);
        if (proveedor.conEnvio && !envia(t.kind)) throw noValido([{ field: "provider", message: "Una tienda de productos digitales no envía paquetes: no puede cobrar contra reembolso" }]);
        const p = await tx.paymentMethod.create({ data: { ...this.base(quien, id), provider: datos.provider, displayName: datos.displayName ?? proveedor.nombre, isEnabled: datos.isEnabled, isTestMode: proveedor.soloPruebas, config: datos.config as object }, select: this.PAGO });
        await anotar(tx, quien, "forma_de_pago.crear", "forma_de_pago", p.id, { nombre: p.displayName }, id);
        return this.verPago(p);
      });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") throw noValido([{ field: "provider", message: "La tienda ya tiene esa forma de pago" }]);
      throw error;
    }
  }

  async cambiarFormaDePago(quien: Quien, id: string, formaId: string, datos: { displayName?: string; isEnabled?: boolean; config?: Record<string, unknown> }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      if (!(await tx.paymentMethod.findFirst({ where: { id: formaId, storeId: id }, select: { id: true } }))) throw noEncontrado("Esa forma de pago");
      const p = await tx.paymentMethod.update({ where: { id: formaId }, data: { ...(datos.displayName !== undefined ? { displayName: datos.displayName } : {}), ...(datos.isEnabled !== undefined ? { isEnabled: datos.isEnabled } : {}),
        ...(datos.config !== undefined ? { config: datos.config as object } : {}), updatedAt: new Date() }, select: this.PAGO });
      await anotar(tx, quien, "forma_de_pago.cambiar", "forma_de_pago", p.id, { nombre: p.displayName, activa: p.isEnabled }, id);
      return this.verPago(p);
    });
  }

  async borrarFormaDePago(quien: Quien, id: string, formaId: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      const p = await tx.paymentMethod.findFirst({ where: { id: formaId, storeId: id }, select: { displayName: true, _count: { select: { payments: true } } } });
      if (!p) throw noEncontrado("Esa forma de pago");
      if (p._count.payments > 0) throw choca("Esa forma de pago ya tiene cobros", "No se puede borrar para no perder su historial. Desactívala.");
      await tx.paymentMethod.delete({ where: { id: formaId } });
      await anotar(tx, quien, "forma_de_pago.borrar", "forma_de_pago", formaId, { nombre: p.displayName }, id);
    });
  }

  // ───────────── Envíos ─────────────
  private readonly ZONA = { id: true, name: true, countries: true, createdAt: true, _count: { select: { shippingMethods: true } } } as const;
  private verZona<Z extends { countries: string[]; _count: { shippingMethods: number } }>({ _count, ...z }: Z) {
    return { ...z, countryNames: z.countries.map((c) => pais(c) ?? c), methods: _count.shippingMethods };
  }

  /** Un país solo puede estar en una zona de la tienda: si estuviera en dos, no se sabría qué envío ofrecer. */
  private async exigirPaisesLibres(tx: Tx, tiendaId: string, paises: string[], salvo?: string): Promise<void> {
    const otras = await tx.shippingZone.findMany({ where: { storeId: tiendaId, countries: { hasSome: paises }, ...(salvo ? { id: { not: salvo } } : {}) }, select: { name: true, countries: true } });
    const primera = otras[0];
    if (primera) {
      const repetido = paises.find((c) => primera.countries.includes(c))!;
      throw noValido([{ field: "countries", message: `${pais(repetido) ?? repetido} ya está en la zona «${primera.name}»` }]);
    }
  }

  async zonas(quien: Quien, id: string, pagina: Pagina) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tienda(tx, quien, id);
      const filas = await tx.shippingZone.findMany({ where: { storeId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], ...trozo(pagina), select: this.ZONA });
      return enPagina(filas.map((z) => this.verZona(z)), pagina);
    });
  }

  async crearZona(quien: Quien, id: string, datos: { name: string; countries: string[] }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      await this.exigirPaisesLibres(tx, id, datos.countries);
      const z = await tx.shippingZone.create({ data: { ...this.base(quien, id), ...datos }, select: this.ZONA });
      await anotar(tx, quien, "envio.crear", "zona_de_envio", z.id, { nombre: z.name }, id);
      return this.verZona(z);
    });
  }

  async cambiarZona(quien: Quien, id: string, zonaId: string, datos: { name?: string; countries?: string[] }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      if (!(await tx.shippingZone.findFirst({ where: { id: zonaId, storeId: id }, select: { id: true } }))) throw noEncontrado("Esa zona de envío");
      if (datos.countries) await this.exigirPaisesLibres(tx, id, datos.countries, zonaId);
      const z = await tx.shippingZone.update({ where: { id: zonaId }, data: { ...datos, updatedAt: new Date() }, select: this.ZONA });
      await anotar(tx, quien, "envio.cambiar", "zona_de_envio", z.id, { nombre: z.name }, id);
      return this.verZona(z);
    });
  }

  async borrarZona(quien: Quien, id: string, zonaId: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      const z = await tx.shippingZone.findFirst({ where: { id: zonaId, storeId: id }, select: { name: true } });
      if (!z) throw noEncontrado("Esa zona de envío");
      await tx.shippingZone.delete({ where: { id: zonaId } }); // sus formas de envío se van con ella
      await anotar(tx, quien, "envio.borrar", "zona_de_envio", zonaId, { nombre: z.name }, id);
    });
  }

  private readonly ENVIO = { id: true, zoneId: true, name: true, carrier: true, price: true, freeOver: true, minOrderAmount: true, maxOrderAmount: true, minWeightGrams: true, maxWeightGrams: true,
    minDays: true, maxDays: true, isEnabled: true, position: true, createdAt: true } as const;
  private verEnvio<E extends { price: Decimal; freeOver: Decimal | null; minOrderAmount: Decimal | null; maxOrderAmount: Decimal | null }>(e: E) {
    return { ...e, price: e.price.toFixed(2), freeOver: importe(e.freeOver), minOrderAmount: importe(e.minOrderAmount), maxOrderAmount: importe(e.maxOrderAmount) };
  }
  /** Un mínimo nunca puede ser mayor que su máximo. Se comprueba con lo que quedará guardado, no solo con lo que llega. */
  private exigirTramos(e: { minOrderAmount?: unknown; maxOrderAmount?: unknown; minWeightGrams?: unknown; maxWeightGrams?: unknown; minDays?: unknown; maxDays?: unknown }): void {
    const n = (v: unknown): number | null => (v === null || v === undefined ? null : Number(typeof v === "object" ? (v as Decimal).toFixed(2) : v));
    const pares: [string, number | null, number | null, string][] = [
      ["maxOrderAmount", n(e.minOrderAmount), n(e.maxOrderAmount), "El importe máximo del pedido no puede ser menor que el mínimo"],
      ["maxWeightGrams", n(e.minWeightGrams), n(e.maxWeightGrams), "El peso máximo no puede ser menor que el mínimo"],
      ["maxDays", n(e.minDays), n(e.maxDays), "El plazo máximo no puede ser menor que el mínimo"],
    ];
    const errores = pares.filter(([, min, max]) => min !== null && max !== null && max < min).map(([field, , , message]) => ({ field, message }));
    if (errores.length) throw noValido(errores);
  }

  async formasDeEnvio(quien: Quien, id: string, pagina: Pagina, zonaId?: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tienda(tx, quien, id);
      const filas = await tx.shippingMethod.findMany({ where: { storeId: id, ...(zonaId ? { zoneId: zonaId } : {}) }, orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }], ...trozo(pagina), select: this.ENVIO });
      return enPagina(filas.map((e) => this.verEnvio(e)), pagina);
    });
  }

  async crearFormaDeEnvio(quien: Quien, id: string, datos: DatosDeEnvio & { zoneId: string; name: string; price: string }) {
    this.exigirTramos(datos);
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      if (!(await tx.shippingZone.findFirst({ where: { id: datos.zoneId, storeId: id }, select: { id: true } }))) throw noValido([{ field: "zoneId", message: "Esa zona de envío no existe" }]);
      const e = await tx.shippingMethod.create({ data: { ...this.base(quien, id), ...datos }, select: this.ENVIO });
      await anotar(tx, quien, "envio.crear", "forma_de_envio", e.id, { nombre: e.name, precio: e.price.toFixed(2) }, id);
      return this.verEnvio(e);
    });
  }

  async cambiarFormaDeEnvio(quien: Quien, id: string, envioId: string, datos: DatosDeEnvio) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      const antes = await tx.shippingMethod.findFirst({ where: { id: envioId, storeId: id }, select: this.ENVIO });
      if (!antes) throw noEncontrado("Esa forma de envío");
      if (datos.zoneId && !(await tx.shippingZone.findFirst({ where: { id: datos.zoneId, storeId: id }, select: { id: true } }))) throw noValido([{ field: "zoneId", message: "Esa zona de envío no existe" }]);
      this.exigirTramos({ ...antes, ...Object.fromEntries(Object.entries(datos).filter(([, v]) => v !== undefined)) });
      const e = await tx.shippingMethod.update({ where: { id: envioId }, data: { ...datos, updatedAt: new Date() }, select: this.ENVIO });
      await anotar(tx, quien, "envio.cambiar", "forma_de_envio", e.id, { nombre: e.name, precio: e.price.toFixed(2) }, id);
      return this.verEnvio(e);
    });
  }

  async borrarFormaDeEnvio(quien: Quien, id: string, envioId: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendaViva(tx, quien, id);
      const e = await tx.shippingMethod.findFirst({ where: { id: envioId, storeId: id }, select: { name: true } });
      if (!e) throw noEncontrado("Esa forma de envío");
      await tx.shippingMethod.delete({ where: { id: envioId } });
      await anotar(tx, quien, "envio.borrar", "forma_de_envio", envioId, { nombre: e.name }, id);
    });
  }
}
