// ZOCO · Descuentos y cupones de cada tienda. Un descuento rebaja un porcentaje o un importe (de todo o de unos productos o
// categorías) o regala el envío; se aplica solo (automático) o con un código de cupón. En cada pedido se usa uno como mucho:
// el cupón que escribe quien compra o, si no escribe ninguno, el automático que más ahorra.
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, anunciar } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido, Problema } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio } from "../tiendas/tiendas.servicio.js";
import { calcular, type LineaParaDescuento, type ReglaDeDescuento, type TipoDeDescuento } from "./calculo.js";

const euros = (c: number): string => (c / 100).toFixed(2);
const centimos = (d: { toFixed(n: number): string } | string): number => Math.round(Number(typeof d === "string" ? d : d.toFixed(2)) * 100);

export interface DatosDeDescuento {
  name?: string; kind?: TipoDeDescuento; percent?: string | null; amount?: string | null; automatic?: boolean; code?: string | null;
  minOrderAmount?: string | null; buyQuantity?: number | null; getQuantity?: number | null; startsAt?: Date | null; endsAt?: Date | null; usageLimit?: number | null; usageLimitPerCustomer?: number | null;
  productIds?: string[]; categoryIds?: string[]; isEnabled?: boolean;
}

const DESCUENTO = {
  id: true, name: true, kind: true, percent: true, amount: true, currency: true, minOrderAmount: true, buyQuantity: true, getQuantity: true, isAutomatic: true, isEnabled: true, usageLimit: true,
  usageLimitPerCustomer: true, timesUsed: true, startsAt: true, endsAt: true, createdAt: true, updatedAt: true,
  discountTargets: { select: { productId: true, categoryId: true, product: { select: { title: true } }, category: { select: { name: true } } } },
  coupons: { orderBy: { createdAt: "asc" }, select: { id: true, code: true, usageLimit: true, timesUsed: true, expiresAt: true, isEnabled: true, createdAt: true } },
} as const;
type Fila = { id: string; name: string; kind: TipoDeDescuento; percent: { toFixed(n: number): string } | null; amount: { toFixed(n: number): string } | null; minOrderAmount: { toFixed(n: number): string } | null; buyQuantity: number | null; getQuantity: number | null;
  isAutomatic: boolean; isEnabled: boolean; usageLimit: number | null; usageLimitPerCustomer: number | null; timesUsed: number; startsAt: Date | null; endsAt: Date | null;
  discountTargets: { productId: string | null; categoryId: string | null }[] };

/** En qué está un descuento ahora mismo. */
export function estadoDe(d: Pick<Fila, "isEnabled" | "startsAt" | "endsAt" | "usageLimit" | "timesUsed">, ahora = new Date()): "active" | "paused" | "scheduled" | "expired" | "used_up" {
  if (!d.isEnabled) return "paused";
  if (d.startsAt && d.startsAt > ahora) return "scheduled";
  if (d.endsAt && d.endsAt <= ahora) return "expired";
  if (d.usageLimit !== null && d.timesUsed >= d.usageLimit) return "used_up";
  return "active";
}
const MOTIVO: Record<string, string> = { paused: "Ese cupón no está activo", scheduled: "Ese cupón aún no vale", expired: "Ese cupón ha caducado", used_up: "Ese cupón ya se ha usado todas las veces que se podía" };

const regla = (d: Fila): ReglaDeDescuento => ({
  tipo: d.kind, porcentaje: d.percent ? Number(d.percent.toFixed(4)) : null, importe: d.amount ? centimos(d.amount) : null, pagadas: d.buyQuantity, gratis: d.getQuantity, minimo: d.minOrderAmount ? centimos(d.minOrderAmount) : null,
  productos: d.discountTargets.flatMap((x) => (x.productId ? [x.productId] : [])), categorias: d.discountTargets.flatMap((x) => (x.categoryId ? [x.categoryId] : [])),
});

/** El descuento elegido para un carrito o un pedido, con lo que rebaja. */
export interface DescuentoElegido { discountId: string; couponId: string | null; nombre: string; codigo: string | null; porLinea: Map<string, number>; envioGratis: boolean; ahorroEnProductos: number }

@Injectable()
export class DescuentosServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio) {}

  // ───────────── En el panel ─────────────
  private ver(d: Omit<Fila, "discountTargets"> & { currency: string | null; createdAt: Date; updatedAt: Date; discountTargets: { productId: string | null; categoryId: string | null; product: { title: string } | null; category: { name: string } | null }[];
    coupons: { id: string; code: string; usageLimit: number | null; timesUsed: number; expiresAt: Date | null; isEnabled: boolean; createdAt: Date }[] }) {
    return {
      id: d.id, name: d.name, kind: d.kind, percent: d.percent ? (Number(d.percent.toFixed(4)) * 100).toFixed(2).replace(/\.?0+$/, "") : null, amount: d.amount?.toFixed(2) ?? null, currency: d.currency,
      minOrderAmount: d.minOrderAmount?.toFixed(2) ?? null, buyQuantity: d.buyQuantity, getQuantity: d.getQuantity, automatic: d.isAutomatic, isEnabled: d.isEnabled, status: estadoDe(d), usageLimit: d.usageLimit, usageLimitPerCustomer: d.usageLimitPerCustomer,
      timesUsed: d.timesUsed, startsAt: d.startsAt, endsAt: d.endsAt, createdAt: d.createdAt, updatedAt: d.updatedAt,
      products: d.discountTargets.flatMap((x) => (x.productId ? [{ id: x.productId, title: x.product?.title ?? "" }] : [])),
      categories: d.discountTargets.flatMap((x) => (x.categoryId ? [{ id: x.categoryId, name: x.category?.name ?? "" }] : [])),
      coupons: d.coupons.map((c) => ({ id: c.id, code: c.code, usageLimit: c.usageLimit, timesUsed: c.timesUsed, expiresAt: c.expiresAt, isEnabled: c.isEnabled, createdAt: c.createdAt })),
    };
  }
  private async uno_(tx: Tx, tiendaId: string, id: string) {
    const d = await tx.discount.findFirst({ where: { id, storeId: tiendaId, deletedAt: null }, select: DESCUENTO });
    if (!d) throw noEncontrado("Ese descuento");
    return d;
  }

  async lista(quien: Quien, tiendaId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const filas = await tx.discount.findMany({ where: { storeId: tiendaId, deletedAt: null }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 200, select: DESCUENTO });
      return { data: filas.map((d) => this.ver(d as never)) };
    });
  }

  async uno(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => { await this.tiendas.abrir(tx, quien, tiendaId); return this.ver((await this.uno_(tx, tiendaId, id)) as never); });
  }

  /** Comprueba que los productos y categorías son de esta tienda y que los datos casan con el tipo. */
  private async comprobar(tx: Tx, tiendaId: string, datos: DatosDeDescuento, tipo: TipoDeDescuento) {
    const errores: { field: string; message: string }[] = [];
    if (tipo === "percentage" && !datos.percent) errores.push({ field: "percent", message: "Escribe el porcentaje, por ejemplo 10" });
    if (tipo === "percentage" && datos.percent && (Number(datos.percent) <= 0 || Number(datos.percent) > 100)) errores.push({ field: "percent", message: "Entre 1 y 100" });
    if (tipo === "fixed_amount" && (!datos.amount || Number(datos.amount) <= 0)) errores.push({ field: "amount", message: "Escribe cuánto se descuenta, por ejemplo 10,00" });
    if (tipo === "buy_x_get_y") {
      if (!datos.buyQuantity) errores.push({ field: "buyQuantity", message: "Escribe cuántas se pagan, por ejemplo 2" });
      if (!datos.getQuantity) errores.push({ field: "getQuantity", message: "Escribe cuántas salen gratis, por ejemplo 1" });
    }
    if (datos.startsAt && datos.endsAt && datos.endsAt <= datos.startsAt) errores.push({ field: "endsAt", message: "Tiene que acabar después de empezar" });
    if (datos.productIds?.length) {
      const hay = await tx.product.count({ where: { id: { in: datos.productIds }, storeId: tiendaId, deletedAt: null } });
      if (hay !== new Set(datos.productIds).size) errores.push({ field: "productIds", message: "Algún producto no existe en esta tienda" });
    }
    if (datos.categoryIds?.length) {
      const hay = await tx.productCategory.count({ where: { id: { in: datos.categoryIds }, storeId: tiendaId } });
      if (hay !== new Set(datos.categoryIds).size) errores.push({ field: "categoryIds", message: "Alguna categoría no existe en esta tienda" });
    }
    if (errores.length) throw noValido(errores);
  }
  private async codigoLibre(tx: Tx, tiendaId: string, codigo: string, salvo?: string) {
    if (await tx.coupon.findFirst({ where: { storeId: tiendaId, code: { equals: codigo, mode: "insensitive" }, ...(salvo ? { id: { not: salvo } } : {}) }, select: { id: true } }))
      throw noValido([{ field: "code", message: "Ese código ya lo usa otro cupón de esta tienda" }]);
  }
  private async destinos(tx: Tx, quien: Quien, tiendaId: string, id: string, datos: DatosDeDescuento) {
    if (datos.productIds === undefined && datos.categoryIds === undefined) return;
    const base = { organizationId: quien.organizacionId!, storeId: tiendaId, discountId: id };
    const actuales = await tx.discountTarget.findMany({ where: { discountId: id }, select: { productId: true, categoryId: true } });
    const productos = datos.productIds ?? actuales.flatMap((x) => (x.productId ? [x.productId] : []));
    const categorias = datos.categoryIds ?? actuales.flatMap((x) => (x.categoryId ? [x.categoryId] : []));
    await tx.discountTarget.deleteMany({ where: { discountId: id } });
    await tx.discountTarget.createMany({ data: [...new Set(productos)].map((productId) => ({ ...base, productId })).concat([...new Set(categorias)].map((categoryId) => ({ ...base, categoryId }) as never)) });
  }

  async crear(quien: Quien, tiendaId: string, datos: DatosDeDescuento & { name: string; kind: TipoDeDescuento }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const t = await this.tiendas.abrir(tx, quien, tiendaId, true);
      await this.comprobar(tx, tiendaId, datos, datos.kind);
      const automatico = datos.automatic === true;
      if (!automatico && !datos.code) throw noValido([{ field: "code", message: "Escribe el código del cupón, o haz que se aplique solo" }]);
      if (!automatico) await this.codigoLibre(tx, tiendaId, datos.code!);
      const d = await tx.discount.create({ data: {
        organizationId: quien.organizacionId!, storeId: tiendaId, name: datos.name, kind: datos.kind, isAutomatic: automatico,
        percent: datos.kind === "percentage" ? (Number(datos.percent) / 100).toFixed(4) : null, amount: datos.kind === "fixed_amount" ? datos.amount! : null,
        currency: datos.kind === "fixed_amount" ? t.defaultCurrency : null,
        buyQuantity: datos.kind === "buy_x_get_y" ? datos.buyQuantity! : null, getQuantity: datos.kind === "buy_x_get_y" ? datos.getQuantity! : null, minOrderAmount: datos.minOrderAmount ?? null, startsAt: datos.startsAt ?? null, endsAt: datos.endsAt ?? null,
        usageLimit: datos.usageLimit ?? null, usageLimitPerCustomer: datos.usageLimitPerCustomer ?? null, isEnabled: datos.isEnabled ?? true,
      }, select: { id: true } });
      await this.destinos(tx, quien, tiendaId, d.id, { productIds: datos.productIds ?? [], categoryIds: datos.categoryIds ?? [] });
      if (!automatico) await tx.coupon.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, discountId: d.id, code: datos.code!.toUpperCase() } });
      await anotar(tx, quien, "descuento.crear", "descuento", d.id, { nombre: datos.name }, tiendaId);
      return this.ver((await this.uno_(tx, tiendaId, d.id)) as never);
    });
  }

  async cambiar(quien: Quien, tiendaId: string, id: string, datos: DatosDeDescuento) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const antes = await this.uno_(tx, tiendaId, id);
      const tipo = datos.kind ?? antes.kind;
      const porcentaje = datos.percent !== undefined ? datos.percent : antes.percent ? (Number(antes.percent.toFixed(4)) * 100).toString() : null;
      const importe = datos.amount !== undefined ? datos.amount : antes.amount?.toFixed(2) ?? null;
      const pagadas = datos.buyQuantity !== undefined ? datos.buyQuantity : antes.buyQuantity, gratis = datos.getQuantity !== undefined ? datos.getQuantity : antes.getQuantity;
      await this.comprobar(tx, tiendaId, { ...datos, percent: porcentaje, amount: importe, buyQuantity: pagadas, getQuantity: gratis, startsAt: datos.startsAt !== undefined ? datos.startsAt : antes.startsAt, endsAt: datos.endsAt !== undefined ? datos.endsAt : antes.endsAt }, tipo);
      const t = await tx.store.findUniqueOrThrow({ where: { id: tiendaId }, select: { defaultCurrency: true } });
      await tx.discount.update({ where: { id }, data: {
        ...(datos.name !== undefined ? { name: datos.name } : {}), kind: tipo,
        percent: tipo === "percentage" ? (Number(porcentaje) / 100).toFixed(4) : null, amount: tipo === "fixed_amount" ? importe : null, currency: tipo === "fixed_amount" ? t.defaultCurrency : null,
        buyQuantity: tipo === "buy_x_get_y" ? pagadas : null, getQuantity: tipo === "buy_x_get_y" ? gratis : null,
        ...(datos.minOrderAmount !== undefined ? { minOrderAmount: datos.minOrderAmount } : {}), ...(datos.startsAt !== undefined ? { startsAt: datos.startsAt } : {}),
        ...(datos.endsAt !== undefined ? { endsAt: datos.endsAt } : {}), ...(datos.usageLimit !== undefined ? { usageLimit: datos.usageLimit } : {}),
        ...(datos.usageLimitPerCustomer !== undefined ? { usageLimitPerCustomer: datos.usageLimitPerCustomer } : {}), ...(datos.isEnabled !== undefined ? { isEnabled: datos.isEnabled } : {}),
        updatedAt: new Date() } });
      await this.destinos(tx, quien, tiendaId, id, datos);
      // Pasar de cupón a «se aplica solo» apaga sus cupones; al revés, hace falta un código.
      const automatico = datos.automatic ?? antes.isAutomatic;
      if (automatico !== antes.isAutomatic) {
        await tx.discount.update({ where: { id }, data: { isAutomatic: automatico } });
        if (automatico) await tx.coupon.updateMany({ where: { discountId: id }, data: { isEnabled: false, updatedAt: new Date() } });
        else {
          if (!datos.code) throw noValido([{ field: "code", message: "Escribe el código del cupón, o haz que se aplique solo" }]);
          const mismo = antes.coupons.find((c) => c.code.toUpperCase() === datos.code!.toUpperCase());
          if (mismo) await tx.coupon.update({ where: { id: mismo.id }, data: { isEnabled: true, updatedAt: new Date() } });
          else {
            await this.codigoLibre(tx, tiendaId, datos.code);
            await tx.coupon.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, discountId: id, code: datos.code.toUpperCase() } });
          }
        }
      } else if (!antes.isAutomatic && datos.code) {
        const primero = antes.coupons[0];
        if (primero && primero.code.toUpperCase() !== datos.code.toUpperCase()) {
          if (primero.timesUsed > 0) throw noValido([{ field: "code", message: "Ese cupón ya se ha usado: crea otro código en vez de cambiarlo" }]);
          await this.codigoLibre(tx, tiendaId, datos.code, primero.id);
          await tx.coupon.update({ where: { id: primero.id }, data: { code: datos.code.toUpperCase(), updatedAt: new Date() } });
        }
      }
      await anotar(tx, quien, datos.isEnabled === false ? "descuento.pausar" : datos.isEnabled === true && !antes.isEnabled ? "descuento.activar" : "descuento.cambiar", "descuento", id, { nombre: datos.name ?? antes.name }, tiendaId);
      return this.ver((await this.uno_(tx, tiendaId, id)) as never);
    });
  }

  /** Borrar deja de aplicarlo; los pedidos que ya lo usaron conservan lo que ahorraron. */
  async borrar(quien: Quien, tiendaId: string, id: string) {
    await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const d = await this.uno_(tx, tiendaId, id);
      await tx.discount.update({ where: { id }, data: { deletedAt: new Date(), isEnabled: false, updatedAt: new Date() } });
      await tx.coupon.updateMany({ where: { discountId: id }, data: { isEnabled: false, updatedAt: new Date() } });
      await anotar(tx, quien, "descuento.borrar", "descuento", id, { nombre: d.name }, tiendaId);
    });
  }

  // ───────────── En el carrito y en el pedido ─────────────
  /** Las categorías de cada producto, con las que las contienen (un descuento a «Bolsos» vale para lo que hay dentro de sus subcategorías). */
  async categoriasDe(tx: Tx, tiendaId: string, productos: string[]): Promise<Map<string, string[]>> {
    if (!productos.length) return new Map();
    const [enlaces, todas] = await Promise.all([
      tx.productCategoryLink.findMany({ where: { storeId: tiendaId, productId: { in: productos } }, select: { productId: true, categoryId: true } }),
      tx.productCategory.findMany({ where: { storeId: tiendaId }, select: { id: true, parentId: true } }),
    ]);
    const padre = new Map(todas.map((c) => [c.id, c.parentId]));
    const r = new Map<string, string[]>();
    for (const e of enlaces) {
      const lista = r.get(e.productId) ?? [];
      for (let c: string | null | undefined = e.categoryId, n = 0; c && n < 20; c = padre.get(c), n++) if (!lista.includes(c)) lista.push(c);
      r.set(e.productId, lista);
    }
    return r;
  }

  private vigentes(tx: Tx, tiendaId: string) {
    const ahora = new Date();
    return tx.discount.findMany({ where: { storeId: tiendaId, deletedAt: null, isEnabled: true, isAutomatic: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: ahora } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: ahora } }] }] },
      select: DESCUENTO, take: 50 });
  }

  /** Busca un cupón por su código, sin distinguir mayúsculas. */
  async cupon(tx: Tx, tiendaId: string, codigo: string) {
    return tx.coupon.findFirst({ where: { storeId: tiendaId, code: { equals: codigo.trim(), mode: "insensitive" }, discount: { deletedAt: null } },
      select: { id: true, code: true, usageLimit: true, timesUsed: true, expiresAt: true, isEnabled: true, discount: { select: DESCUENTO } } });
  }

  /** Por qué un cupón no vale ahora mismo (o null si vale), sin mirar el pedido. */
  motivoDelCupon(c: NonNullable<Awaited<ReturnType<DescuentosServicio["cupon"]>>>, ahora = new Date()): string | null {
    if (!c.isEnabled) return MOTIVO.paused!;
    if (c.expiresAt && c.expiresAt <= ahora) return MOTIVO.expired!;
    if (c.usageLimit !== null && c.timesUsed >= c.usageLimit) return MOTIVO.used_up!;
    const e = estadoDe(c.discount, ahora);
    return e === "active" ? null : MOTIVO[e]!;
  }

  /**
   * El descuento de un carrito o un pedido: el del cupón si lo hay (y vale), o el automático que más ahorra.
   * Si hay cupón y no vale, se dice por qué y no se aplica ningún otro: quien lo escribió quiere ese.
   */
  async elegir(tx: Tx, tiendaId: string, lineas: LineaParaDescuento[], couponId: string | null, clienteId?: string | null): Promise<{ elegido: DescuentoElegido | null; motivo: string | null }> {
    if (couponId) {
      const c = await tx.coupon.findFirst({ where: { id: couponId, storeId: tiendaId, discount: { deletedAt: null } },
        select: { id: true, code: true, usageLimit: true, timesUsed: true, expiresAt: true, isEnabled: true, discount: { select: DESCUENTO } } });
      if (!c) return { elegido: null, motivo: "Ese cupón ya no existe" };
      const motivo = this.motivoDelCupon(c) ?? (await this.porCliente(tx, c.discount as Fila, clienteId));
      if (motivo) return { elegido: null, motivo };
      const r = calcular(regla(c.discount as Fila), lineas);
      if (!r.aplica) return { elegido: null, motivo: r.motivo };
      return { elegido: { discountId: c.discount.id, couponId: c.id, nombre: c.discount.name, codigo: c.code, porLinea: r.porLinea, envioGratis: r.envioGratis, ahorroEnProductos: r.ahorroEnProductos }, motivo: null };
    }
    let mejor: DescuentoElegido | null = null;
    for (const d of await this.vigentes(tx, tiendaId)) {
      if (estadoDe(d) !== "active" || (await this.porCliente(tx, d as Fila, clienteId))) continue;
      const r = calcular(regla(d as Fila), lineas);
      if (!r.aplica) continue;
      // Gana el que más ahorra en productos; a igualdad, el de envío gratis; después, el más antiguo.
      if (!mejor || r.ahorroEnProductos > mejor.ahorroEnProductos || (r.ahorroEnProductos === mejor.ahorroEnProductos && r.envioGratis && !mejor.envioGratis))
        mejor = { discountId: d.id, couponId: null, nombre: d.name, codigo: null, porLinea: r.porLinea, envioGratis: r.envioGratis, ahorroEnProductos: r.ahorroEnProductos };
    }
    return { elegido: mejor, motivo: null };
  }

  private async porCliente(tx: Tx, d: Fila, clienteId?: string | null): Promise<string | null> {
    if (!d.usageLimitPerCustomer || !clienteId) return null;
    const usos = await tx.discountRedemption.count({ where: { discountId: d.id, customerId: clienteId } });
    return usos >= d.usageLimitPerCustomer ? (d.usageLimitPerCustomer === 1 ? "Ya has usado este descuento" : `Ya has usado este descuento ${d.usageLimitPerCustomer} veces`) : null;
  }

  /**
   * Al crear el pedido: se cierra el paso a los demás pedidos sobre ese descuento (y su cupón), se vuelve a comprobar que vale y
   * se calcula con las líneas del pedido. Si ya no vale, el pedido no se crea y se dice por qué: nunca se cobra de más sin avisar.
   */
  async paraPedido(tx: Tx, tiendaId: string, que: { discountId: string; couponId: string | null }, lineas: LineaParaDescuento[], clienteId: string | null): Promise<DescuentoElegido> {
    await tx.$queryRaw`SELECT id FROM discounts WHERE id = ${que.discountId}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
    if (que.couponId) await tx.$queryRaw`SELECT id FROM coupons WHERE id = ${que.couponId}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
    const { elegido, motivo } = que.couponId ? await this.elegir(tx, tiendaId, lineas, que.couponId, clienteId) : await this.unoAutomatico(tx, tiendaId, que.discountId, lineas, clienteId);
    if (!elegido) throw new Problema(409, "compra.descuento_no_vale", "El descuento ya no vale", motivo ?? "Revisa el pedido y vuelve a confirmarlo.", [{ field: "coupon", message: motivo ?? "El descuento ya no vale" }]);
    return elegido;
  }
  private async unoAutomatico(tx: Tx, tiendaId: string, id: string, lineas: LineaParaDescuento[], clienteId: string | null) {
    const d = (await this.vigentes(tx, tiendaId)).find((x) => x.id === id);
    if (!d || estadoDe(d) !== "active") return { elegido: null, motivo: "El descuento que se aplicaba ya no está activo" };
    const otro = await this.porCliente(tx, d as Fila, clienteId);
    if (otro) return { elegido: null, motivo: otro };
    const r = calcular(regla(d as Fila), lineas);
    if (!r.aplica) return { elegido: null, motivo: r.motivo };
    return { elegido: { discountId: d.id, couponId: null, nombre: d.name, codigo: null, porLinea: r.porLinea, envioGratis: r.envioGratis, ahorroEnProductos: r.ahorroEnProductos }, motivo: null };
  }

  /** Apunta que un pedido ha usado el descuento: cuánto ahorró y una vez más de uso del descuento y de su cupón. */
  async canjear(tx: Tx, quien: Quien, tiendaId: string, e: DescuentoElegido, pedido: { id: string; number: bigint }, clienteId: string | null, ahorro: number) {
    await tx.discountRedemption.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, discountId: e.discountId, couponId: e.couponId, orderId: pedido.id, customerId: clienteId, amount: euros(ahorro) } });
    await tx.discount.update({ where: { id: e.discountId }, data: { timesUsed: { increment: 1 } } });
    if (e.couponId) await tx.coupon.update({ where: { id: e.couponId }, data: { timesUsed: { increment: 1 } } });
    await anunciar(tx, quien, "discount.redeemed", "discount", e.discountId, { order: Number(pedido.number), amount: euros(ahorro), code: e.codigo }, tiendaId);
  }

}
