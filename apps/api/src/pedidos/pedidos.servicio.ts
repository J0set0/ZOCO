// ZOCO · Pedidos: se crean a mano desde el panel (los de la tienda pública llegan en la fase 2), apartan género, se cobran y se cancelan.
import { POR_COBRAR, POR_PREPARAR } from "../resumen/resumen.servicio.js";
import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { packsQueSalen, partesDe, type Parte, type ParteVendida } from "../catalogo/packs.js";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, anunciar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { ExistenciasServicio } from "../existencias/existencias.servicio.js";
import { ArchivosServicio } from "../archivos/archivos.servicio.js";
import { FacturasServicio } from "../facturas/facturas.servicio.js";
import { DescuentosServicio, type DescuentoElegido } from "../descuentos/descuentos.servicio.js";
import { PROVEEDORES, TiendasServicio, pais as nombreDePais } from "../tiendas/tiendas.servicio.js";
import { Pasarelas } from "../pagos/pasarelas.servicio.js";
import { TarjetasServicio } from "../tarjetas/tarjetas.servicio.js";
import type { Resultado } from "../pagos/pasarelas.js";

type Decimal = { toFixed(n: number): string };
export interface DireccionDePedido { name: string; company?: string | null; taxId?: string | null; line1: string; line2?: string | null; city: string; region?: string | null; postalCode: string; country: string; phone?: string | null }
export interface DatosDePedido {
  customerId?: string; email?: string; items: { variantId: string; quantity: number; unitPrice?: string }[];
  shippingAddress?: DireccionDePedido; billingAddress?: DireccionDePedido; customerNote?: string | null; shippingMethodId?: string;
}
const PEDIDO = { id: true, number: true, email: true, status: true, paymentStatus: true, fulfillmentStatus: true, currency: true, pricesIncludeTax: true, subtotal: true, discountTotal: true, shippingTotal: true, taxTotal: true, total: true, giftCardAmount: true, giftCard: { select: { id: true, codeLast4: true } },
  customerId: true, customerNote: true, shippingMethodName: true, source: true, placedAt: true, paidAt: true, cancelledAt: true, cancelReason: true, customer: { select: { firstName: true, lastName: true, anonymizedAt: true } } } as const;
const PAGO = { id: true, provider: true, status: true, amount: true, currency: true, capturedAt: true, createdAt: true, cardBrand: true, cardLast4: true, providerPaymentId: true, errorMessage: true, paymentMethod: { select: { displayName: true } },
  refunds: { where: { status: "succeeded" }, orderBy: { createdAt: "asc" }, select: { amount: true, reason: true, createdAt: true } } } as const;
const ENVIO = { id: true, carrier: true, trackingNumber: true, trackingUrl: true, status: true, shippedAt: true, deliveredAt: true, warehouse: { select: { name: true } },
  shipmentItems: { select: { orderItemId: true, quantity: true } } } as const;
const ABIERTOS = ["pending", "confirmed", "processing"] as const;
const centimos = (importe: string | Decimal): number => Math.round(Number(typeof importe === "string" ? importe : importe.toFixed(2)) * 100);
const euros = (c: number): string => (c / 100).toFixed(2);
const enOrden = () => { let t = Date.now(); return () => new Date(t++); };
type Fila = { id: string; number: bigint; subtotal: Decimal; discountTotal: Decimal; shippingTotal: Decimal; taxTotal: Decimal; total: Decimal; giftCardAmount: Decimal; giftCard: { id: string; codeLast4: string } | null; customer: { firstName: string | null; lastName: string | null; anonymizedAt: Date | null } | null };

export type LineaParaEnvio = { bruto: number; tipo: number; cantidad: number; v: { weightGrams: number | null; product: { delivery: string } } };
export const FORMA_DE_ENVIO = { id: true, name: true, carrier: true, price: true, freeOver: true, minOrderAmount: true, maxOrderAmount: true, minWeightGrams: true, maxWeightGrams: true, minDays: true, maxDays: true, isEnabled: true, zone: { select: { countries: true } } } as const;
type FormaDeEnvio = { name: string; price: Decimal; freeOver: Decimal | null; minOrderAmount: Decimal | null; maxOrderAmount: Decimal | null; minWeightGrams: number | null; maxWeightGrams: number | null; isEnabled: boolean; zone: { countries: string[] } };
/**
 * Lo que cuesta mandar unas líneas con una forma de envío, y el impuesto que lleva ese importe (en céntimos), o por qué no vale.
 * El envío sigue al género: lleva el mismo impuesto que los productos y, si los hay con tipos distintos, se reparte en proporción a lo que pesa cada uno en el pedido.
 */
export function costeDeEnvio(f: FormaDeEnvio, pais: string | undefined, lineas: LineaParaEnvio[], conImpuestos: boolean): { importe: number; impuesto: number } | { motivo: string } {
  if (!f.isEnabled) return { motivo: `«${f.name}» está desactivada en esta tienda` };
  if (!pais) return { motivo: "Para cobrar un envío hace falta la dirección adonde va" };
  if (!f.zone.countries.includes(pais)) return { motivo: `«${f.name}» no llega a ${nombreDePais(pais) ?? pais}` };
  const queSeEnvia = lineas.filter((l) => l.v.product.delivery === "shipped");
  if (queSeEnvia.length === 0) return { motivo: "Este pedido no lleva nada que se envíe" };
  const productos = lineas.reduce((n, l) => n + l.bruto, 0), gramos = queSeEnvia.reduce((n, l) => n + (l.v.weightGrams ?? 0) * l.cantidad, 0);
  const [min, max] = [f.minOrderAmount ? centimos(f.minOrderAmount) : null, f.maxOrderAmount ? centimos(f.maxOrderAmount) : null];
  if ((min !== null && productos < min) || (max !== null && productos > max)) return { motivo: `«${f.name}» es para pedidos ${min !== null && max !== null ? `de entre ${euros(min)} y ${euros(max)}` : min !== null ? `desde ${euros(min)}` : `de hasta ${euros(max!)}`}`.replaceAll(".", ",") };
  if ((f.minWeightGrams !== null && gramos < f.minWeightGrams) || (f.maxWeightGrams !== null && gramos > f.maxWeightGrams)) return { motivo: `«${f.name}» no admite un paquete de ${gramos.toLocaleString("es-ES")} g` };
  const importe = f.freeOver && productos >= centimos(f.freeOver) ? 0 : centimos(f.price);
  return { importe, impuesto: impuestoQueLleva(importe, lineas, conImpuestos) };
}
/** El impuesto de un importe que acompaña al género (envío, recargo), repartido según lo que pesa cada línea en el pedido. */
export function impuestoQueLleva(importe: number, lineas: { bruto: number; tipo: number }[], conImpuestos: boolean): number {
  const productos = lineas.reduce((n, l) => n + l.bruto, 0);
  return productos === 0 ? 0 : Math.round(lineas.reduce((n, l) => { const parte = importe * (l.bruto / productos); return n + (conImpuestos ? parte - parte / (1 + l.tipo) : parte * l.tipo); }, 0));
}

@Injectable()
export class PedidosServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio, private readonly existencias: ExistenciasServicio, private readonly facturas: FacturasServicio, private readonly archivos: ArchivosServicio,
    private readonly descuentos: DescuentosServicio, private readonly pasarelas: Pasarelas, private readonly tarjetas: TarjetasServicio) {}

  private ver<P extends Fila>({ customer, number, subtotal, discountTotal, shippingTotal, taxTotal, total, giftCardAmount, giftCard, ...p }: P) {
    const nombre = customer && !customer.anonymizedAt ? [customer.firstName, customer.lastName].filter(Boolean).join(" ") : "";
    return { ...p, number: Number(number), name: "#" + String(number), customerName: nombre || null, subtotal: subtotal.toFixed(2), discountTotal: discountTotal.toFixed(2), shippingTotal: shippingTotal.toFixed(2), taxTotal: taxTotal.toFixed(2), total: total.toFixed(2),
      // Lo que pagó una tarjeta regalo (si la hubo) y lo que queda por cobrar con otra forma de pago.
      giftCard: giftCard ? { id: giftCard.id, last4: giftCard.codeLast4, amount: giftCardAmount.toFixed(2) } : null, amountDue: euros(centimos(total) - centimos(giftCardAmount)) };
  }
  private verPago<G extends { amount: Decimal; provider: string; paymentMethod: { displayName: string } | null; refunds: { amount: Decimal; reason: string | null; createdAt: Date }[] }>({ paymentMethod, amount, refunds, ...g }: G) {
    return { ...g, amount: amount.toFixed(2), methodName: paymentMethod?.displayName ?? PROVEEDORES[g.provider]?.nombre ?? g.provider, refunds: refunds.map((d) => ({ ...d, amount: d.amount.toFixed(2) })) };
  }

  private async entero(tx: Tx, tiendaId: string, id: string, quien?: Quien) {
    const p = await tx.order.findFirst({ where: { id, storeId: tiendaId }, select: PEDIDO });
    if (!p) throw noEncontrado("Ese pedido");
    const [lineas, direcciones, pagos, canje, apartado, envios, devoluciones, facturacion, descargas] = await Promise.all([
      tx.orderItem.findMany({ where: { orderId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, variantId: true, productTitle: true, variantTitle: true, sku: true, delivery: true, quantity: true, unitPrice: true, taxRate: true, taxAmount: true, total: true, discountAmount: true, bundleItems: true } }),
      tx.orderAddress.findMany({ where: { orderId: id }, select: { kind: true, name: true, company: true, taxId: true, line1: true, line2: true, city: true, region: true, postalCode: true, country: true, phone: true } }),
      tx.payment.findMany({ where: { orderId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: PAGO }),
      tx.discountRedemption.findFirst({ where: { orderId: id }, select: { amount: true, discount: { select: { id: true, name: true } }, coupon: { select: { code: true } } } }),
      tx.stockReservation.findMany({ where: { orderId: id, status: "active" }, select: { variantId: true, quantity: true, warehouse: { select: { name: true } } } }),
      tx.shipment.findMany({ where: { orderId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: ENVIO }),
      tx.return.findMany({ where: { orderId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, status: true, reason: true, receivedAt: true, returnItems: { select: { orderItemId: true, quantity: true, restock: true } }, refunds: { where: { status: "succeeded" }, select: { amount: true } },
        giftCardTransactions: { select: { amount: true } } } }),
      quien ? this.facturas.resumen(tx, quien, tiendaId, id) : Promise.resolve({ invoices: [], invoicing: null }),
      this.archivos.enlacesDe(tx, id),
    ]);
    const devuelto = (linea: string) => devoluciones.reduce((n, d) => n + d.returnItems.filter((x) => x.orderItemId === linea).reduce((m, x) => m + x.quantity, 0), 0);
    const direccion = (clase: "shipping" | "billing") => { const d = direcciones.find((x) => x.kind === clase); if (!d) return null; const { kind: _clase, ...resto } = d; return resto; };
    const visto = this.ver(p), aLaTarjeta = p.giftCard ? centimos(p.giftCardAmount) - (await this.tarjetas.gastadoEn(tx, id)) : 0;
    return { ...visto, giftCard: visto.giftCard ? { ...visto.giftCard, returned: euros(aLaTarjeta) } : null, items: lineas.map(({ unitPrice, taxRate, taxAmount, total, discountAmount, bundleItems, ...l }) => ({ ...l, bundleItems: (bundleItems as unknown as ParteVendida[] | null) ?? null, unitPrice: unitPrice.toFixed(2), taxRate: taxRate.toFixed(4), taxAmount: taxAmount.toFixed(2), total: total.toFixed(2), discountAmount: discountAmount.toFixed(2),
        returned: devuelto(l.id), shipped: envios.reduce((n, e) => n + e.shipmentItems.filter((x) => x.orderItemId === l.id).reduce((m, x) => m + x.quantity, 0), 0), reserved: bundleItems ? [] : apartado.filter((a) => a.variantId === l.variantId).map((a) => ({ warehouseName: a.warehouse.name, quantity: a.quantity })) })),
      // El descuento que usó (si lo usó): cuál, con qué cupón y cuánto ahorró en total (con el envío si lo regalaba).
      discount: canje ? { id: canje.discount.id, name: canje.discount.name, code: canje.coupon?.code ?? null, saved: canje.amount.toFixed(2) } : null,
      shippingAddress: direccion("shipping"), billingAddress: direccion("billing"), payments: pagos.map((g) => this.verPago(g)),
      shipments: envios.map(({ warehouse, shipmentItems, ...e }) => ({ ...e, warehouseName: warehouse?.name ?? null, items: shipmentItems })),
      // Lo devuelto en cada devolución: lo que volvió por el cobro y lo que volvió a la tarjeta regalo.
      returns: devoluciones.map(({ returnItems, refunds, giftCardTransactions, ...d }) => ({ ...d, items: returnItems,
        refunded: refunds.length + giftCardTransactions.length ? euros(refunds.reduce((n, x) => n + centimos(x.amount), 0) + giftCardTransactions.reduce((n, x) => n + centimos(x.amount), 0)) : null })), downloads: descargas, ...facturacion };
  }

  async lista(quien: Quien, tiendaId: string, pagina: Pagina, filtro: { status?: string; q?: string; customerId?: string } = {}) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      if (filtro.customerId && !(await tx.customer.findFirst({ where: { id: filtro.customerId, storeId: tiendaId, deletedAt: null }, select: { id: true } }))) throw noEncontrado("Ese cliente");
      const q = filtro.q?.replace(/^#/, "").trim();
      const filas = await tx.order.findMany({
        where: { storeId: tiendaId, ...(filtro.customerId ? { customerId: filtro.customerId } : {}), ...(filtro.status === "open" ? { status: { in: [...ABIERTOS] } } : filtro.status === "to_ship" ? POR_PREPARAR : filtro.status === "to_collect" ? POR_COBRAR : filtro.status ? { status: filtro.status as "pending" } : {}),
          ...(q ? (/^\d{1,15}$/.test(q) ? { number: BigInt(q) } : { email: { contains: q, mode: "insensitive" as const } }) : {}) },
        orderBy: [{ placedAt: "desc" }, { id: "desc" }], ...trozo(pagina), select: { ...PEDIDO, orderItems: { select: { quantity: true } } } });
      return enPagina(filas.map(({ orderItems, ...p }) => ({ ...this.ver(p), units: orderItems.reduce((n, l) => n + l.quantity, 0) })), pagina);
    });
  }
  async uno(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => { await this.tiendas.abrir(tx, quien, tiendaId); return this.entero(tx, tiendaId, id, quien); });
  }
  async historial(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      if (!(await tx.order.findFirst({ where: { id, storeId: tiendaId }, select: { id: true } }))) throw noEncontrado("Ese pedido");
      const filas = await tx.orderStatusHistory.findMany({ where: { orderId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, fromStatus: true, toStatus: true, note: true, actorType: true, createdAt: true, actorUser: { select: { name: true } } } });
      return { data: filas.map(({ actorUser, ...h }) => ({ ...h, by: actorUser?.name ?? null })) };
    });
  }
  private apuntar(tx: Tx, quien: Quien, tiendaId: string, pedidoId: string, de: string | null, a: string, nota: string | null, cuando?: Date) {
    return tx.orderStatusHistory.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, orderId: pedidoId, actorUserId: quien.usuarioId, fromStatus: de, toStatus: a, note: nota, ...(cuando ? { createdAt: cuando } : {}) } });
  }

  /** Aparta género para un pedido, repartiéndolo entre los almacenes de la tienda por su orden. Si no hay bastante, no aparta nada. */
  private async apartar(tx: Tx, quien: Quien, tiendaId: string, pedidoId: string, linea: number, varianteId: string, cantidad: number, nombre: string): Promise<void> {
    const almacenes = await tx.storeWarehouse.findMany({ where: { storeId: tiendaId }, orderBy: [{ priority: "asc" }, { createdAt: "asc" }], select: { warehouseId: true } });
    const ids = almacenes.map((a) => a.warehouseId);
    const hay = ids.length ? await tx.$queryRaw<{ warehouse_id: string; libre: number }[]>`SELECT warehouse_id, on_hand - reserved AS libre FROM stock_items WHERE variant_id = ${varianteId}::uuid AND warehouse_id = ANY(${ids}::uuid[]) FOR UPDATE` : [];
    const libre = hay.reduce((n, h) => n + Math.max(0, h.libre), 0);
    if (libre < cantidad) throw noValido([{ field: `items.${linea}.quantity`, message: libre === 0 ? `De «${nombre}» no queda ninguna disponible` : `De «${nombre}» solo ${libre === 1 ? "queda 1 disponible" : `quedan ${libre} disponibles`}` }]);
    let falta = cantidad;
    for (const almacen of ids) {
      const aqui = Math.min(falta, Math.max(0, hay.find((h) => h.warehouse_id === almacen)?.libre ?? 0));
      if (aqui === 0) continue;
      await tx.$executeRaw`UPDATE stock_items SET reserved = reserved + ${aqui}, updated_at = now() WHERE variant_id = ${varianteId}::uuid AND warehouse_id = ${almacen}::uuid`;
      await tx.stockReservation.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, warehouseId: almacen, variantId: varianteId, orderId: pedidoId, quantity: aqui, expiresAt: new Date(Date.now() + 3650 * 86_400_000) } });
      falta -= aqui;
      if (falta === 0) break;
    }
  }
  /** Para un pack se aparta lo que lleva. Antes se mira cuántos packs salen, para decirlo en packs y no en piezas sueltas. */
  private async apartarPack(tx: Tx, quien: Quien, tiendaId: string, pedidoId: string, linea: number, partes: Parte[], cantidad: number, nombre: string): Promise<void> {
    const contadas = partes.filter((x) => x.trackInventory);
    if (!contadas.length) return;
    const almacenes = (await tx.storeWarehouse.findMany({ where: { storeId: tiendaId }, select: { warehouseId: true } })).map((a) => a.warehouseId);
    const ids = contadas.map((x) => x.variantId);
    const filas = almacenes.length ? await tx.$queryRaw<{ variant_id: string; libre: number }[]>`SELECT variant_id, on_hand - reserved AS libre FROM stock_items
      WHERE variant_id = ANY(${ids}::uuid[]) AND warehouse_id = ANY(${almacenes}::uuid[]) ORDER BY variant_id, warehouse_id FOR UPDATE` : [];
    const libres = new Map<string, number>();
    for (const f of filas) libres.set(f.variant_id, (libres.get(f.variant_id) ?? 0) + Math.max(0, f.libre));
    const salen = packsQueSalen(contadas, libres);
    if (salen < cantidad) throw noValido([{ field: `items.${linea}.quantity`, message: salen === 0 ? `De «${nombre}» no queda ninguno disponible` : `De «${nombre}» solo ${salen === 1 ? "queda 1 disponible" : `quedan ${salen} disponibles`}` }]);
    for (const x of contadas) await this.apartar(tx, quien, tiendaId, pedidoId, linea, x.variantId, x.quantity * cantidad, x.title);
  }
  /** Devuelve a la venta lo que un pedido tenía apartado. */
  private async soltar(tx: Tx, pedidoId: string): Promise<void> {
    const apartado = await tx.stockReservation.findMany({ where: { orderId: pedidoId, status: "active" }, select: { id: true, warehouseId: true, variantId: true, quantity: true } });
    for (const a of apartado) await tx.$executeRaw`UPDATE stock_items SET reserved = GREATEST(reserved - ${a.quantity}, 0), updated_at = now() WHERE variant_id = ${a.variantId}::uuid AND warehouse_id = ${a.warehouseId}::uuid`;
    if (apartado.length) await tx.stockReservation.updateMany({ where: { id: { in: apartado.map((a) => a.id) } }, data: { status: "released", releasedAt: new Date(), updatedAt: new Date() } });
  }

  async crear(quien: Quien, tiendaId: string, datos: DatosDePedido) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const tienda = await this.tiendas.abrir(tx, quien, tiendaId, true);
      const p = await this.montar(tx, quien, tiendaId, tienda, datos, { origen: "manual", nota: "Pedido creado a mano desde el panel" });
      await anotar(tx, quien, "pedido.crear", "pedido", p.id, { numero: Number(p.number), total: p.total }, tiendaId);
      return this.entero(tx, tiendaId, p.id, quien);
    });
  }

  /**
   * Monta un pedido dentro de una transacción ya abierta: comprueba productos y precios, calcula impuestos y envío, le da número,
   * guarda líneas y direcciones y aparta el género. Lo usan el panel (pedido a mano) y la tienda pública (al pagar el carrito).
   */
  async montar(tx: Tx, quien: Quien, tiendaId: string, tienda: { defaultCurrency: string; country: string; pricesIncludeTax: boolean }, datos: DatosDePedido,
    como: { origen: "manual" | "web"; nota: string; cartId?: string; ip?: string | null; claveDeAcceso?: string; soloALaVenta?: boolean; recargo?: { nombre: string; importe: number };
      descuento?: { discountId: string; couponId: string | null } }) {
    {
      let correo = datos.email ?? "";
      if (datos.customerId) {
        const c = await tx.customer.findFirst({ where: { id: datos.customerId, storeId: tiendaId, deletedAt: null, anonymizedAt: null }, select: { email: true } });
        if (!c) throw noValido([{ field: "customerId", message: "Ese cliente no existe" }]);
        correo = c.email;
      } else if (!correo) throw noValido([{ field: "email", message: "Elige un cliente o escribe el correo de quien compra" }]);

      const variantes = await tx.productVariant.findMany({ where: { storeId: tiendaId, id: { in: datos.items.map((l) => l.variantId) }, deletedAt: null, product: { deletedAt: null } },
        select: { id: true, title: true, sku: true, trackInventory: true, weightGrams: true, product: { select: { id: true, title: true, status: true, delivery: true, taxClassId: true, isBundle: true, isGiftCard: true } } } });
      // Lo que lleva cada pack, tal como es ahora: se guarda en su línea para que la salida y las devoluciones no cambien después.
      const packs = await partesDe(tx, variantes.filter((v) => v.product.isBundle).map((v) => v.id));
      const precios = await tx.productPrice.findMany({ where: { variantId: { in: variantes.map((v) => v.id) }, currency: tienda.defaultCurrency, validFrom: { lte: new Date() } }, orderBy: [{ validFrom: "desc" }, { createdAt: "desc" }], select: { variantId: true, amount: true, costAmount: true } });
      const pais = datos.shippingAddress?.country ?? datos.billingAddress?.country ?? tienda.country;
      const clases = [...new Set(variantes.map((v) => v.product.taxClassId).filter((c): c is string => c !== null))];
      const tipos = clases.length ? await tx.taxRate.findMany({ where: { storeId: tiendaId, taxClassId: { in: clases }, country: pais, region: null }, select: { taxClassId: true, rate: true } }) : [];
      const errores: { field: string; message: string }[] = [];
      const lineas = datos.items.flatMap((l, i) => {
        const v = variantes.find((x) => x.id === l.variantId);
        if (!v) { errores.push({ field: `items.${i}.variantId`, message: "Ese producto no existe en esta tienda" }); return []; }
        const nombre = v.title === "Única" ? v.product.title : `${v.product.title} · ${v.title}`;
        if (v.product.status === "archived") { errores.push({ field: `items.${i}.variantId`, message: como.soloALaVenta ? `«${nombre}» ya no está a la venta` : `«${nombre}» está archivado: recupéralo para venderlo` }); return []; }
        if (como.soloALaVenta && v.product.status !== "active") { errores.push({ field: `items.${i}.variantId`, message: `«${nombre}» ya no está a la venta` }); return []; }
        const lleva = v.product.isBundle ? (packs.get(v.id) ?? []) : null;
        if (lleva && (!lleva.length || lleva.some((x) => !x.vendible))) { errores.push({ field: `items.${i}.variantId`, message: `Algo de lo que lleva «${nombre}» ya no se vende` }); return []; }
        const precio = precios.find((p) => p.variantId === v.id);
        if (l.unitPrice === undefined && !precio) { errores.push({ field: `items.${i}.unitPrice`, message: `«${nombre}» no tiene precio en ${tienda.defaultCurrency}: escribe a cuánto se vende` }); return []; }
        const unidad = centimos(l.unitPrice ?? precio!.amount), bruto = unidad * l.quantity;
        const tipo = Number(tipos.find((t) => t.taxClassId === v.product.taxClassId)?.rate.toFixed(4) ?? 0);
        const impuesto = tienda.pricesIncludeTax ? Math.round(bruto - bruto / (1 + tipo)) : Math.round(bruto * tipo);
        return [{ i, v, nombre, unidad, bruto, tipo, impuesto, total: tienda.pricesIncludeTax ? bruto : bruto + impuesto, coste: precio?.costAmount ?? null, cantidad: l.quantity, descuento: 0, lleva }];
      });
      if (errores.length) throw noValido(errores);
      let envio = datos.shippingMethodId ? await this.gastosDeEnvio(tx, tiendaId, datos.shippingMethodId, datos.shippingAddress?.country, lineas, tienda.pricesIncludeTax) : null;
      // El descuento (de la tienda online): se vuelve a comprobar aquí, con el paso cerrado a otros pedidos, y rebaja cada línea con
      // los impuestos dentro; el impuesto de la línea se recalcula sobre lo que de verdad se paga. Si regala el envío, el envío queda a cero.
      let rebaja: DescuentoElegido | null = null, ahorroEnvio = 0;
      if (como.descuento) {
        const categorias = await this.descuentos.categoriasDe(tx, tiendaId, [...new Set(lineas.map((l) => l.v.product.id))]);
        // Las tarjetas regalo no entran en ningún descuento: son dinero, y rebajarlas sería regalarlo.
        rebaja = await this.descuentos.paraPedido(tx, tiendaId, como.descuento,
          lineas.filter((l) => !l.v.product.isGiftCard).map((l) => ({ clave: String(l.i), producto: l.v.product.id, categorias: categorias.get(l.v.product.id) ?? [], importe: l.total, cantidad: l.cantidad })), datos.customerId ?? null);
        for (const l of lineas) {
          const d = rebaja.porLinea.get(String(l.i)) ?? 0;
          if (!d) continue;
          l.descuento = d; l.total -= d; l.impuesto = Math.round(l.total - l.total / (1 + l.tipo));
        }
        if (rebaja.envioGratis && envio) { ahorroEnvio = envio.importe + (tienda.pricesIncludeTax ? 0 : envio.impuesto); envio = { ...envio, importe: 0, impuesto: 0 }; }
      }
      // El recargo de una forma de pago (el del contra reembolso) va con el envío y lleva su mismo impuesto.
      if (envio && como.recargo && como.recargo.importe > 0)
        envio = { nombre: `${envio.nombre} · ${como.recargo.nombre}`, importe: envio.importe + como.recargo.importe, impuesto: envio.impuesto + impuestoQueLleva(como.recargo.importe, lineas, tienda.pricesIncludeTax) };

      // Los números van seguidos dentro de la tienda: se pide turno para que dos pedidos a la vez no cojan el mismo.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"zoco.pedido." + tiendaId}))`;
      const ultimo = await tx.order.findFirst({ where: { storeId: tiendaId }, orderBy: { number: "desc" }, select: { number: true } });
      const numero = (ultimo?.number ?? 1000n) + 1n, base = { organizationId: quien.organizacionId!, storeId: tiendaId }, alta = enOrden();
      const suma = (campo: "bruto" | "impuesto" | "total" | "descuento") => lineas.reduce((n, l) => n + l[campo], 0);
      const total = euros(suma("total") + (envio ? envio.importe + (tienda.pricesIncludeTax ? 0 : envio.impuesto) : 0));
      const p = await tx.order.create({ data: { ...base, customerId: datos.customerId ?? null, number: numero, email: correo, currency: tienda.defaultCurrency, pricesIncludeTax: tienda.pricesIncludeTax,
        subtotal: euros(suma("bruto")), discountTotal: euros(suma("descuento")), taxTotal: euros(suma("impuesto") + (envio?.impuesto ?? 0)), shippingTotal: euros(envio?.importe ?? 0), shippingMethodName: envio?.nombre ?? null, total,
        customerNote: datos.customerNote ?? null, source: como.origen, cartId: como.cartId ?? null, ip: como.ip ?? null, accessKeyHash: como.claveDeAcceso ?? null }, select: { id: true } });
      await tx.orderItem.createMany({ data: lineas.map((l) => ({ ...base, orderId: p.id, variantId: l.v.id, productTitle: l.v.product.title, variantTitle: l.v.title === "Única" ? null : l.v.title, sku: l.v.sku, delivery: l.v.product.delivery,
        quantity: l.cantidad, unitPrice: euros(l.unidad), unitCost: l.coste, taxRate: l.tipo.toFixed(4), taxAmount: euros(l.impuesto), total: euros(l.total),
        // Lo rebajado, en la misma forma que el precio de la línea (con o sin impuestos, como los guarde la tienda).
        discountAmount: euros(tienda.pricesIncludeTax ? l.descuento : Math.round(l.descuento / (1 + l.tipo))),
        ...(l.lleva ? { bundleItems: l.lleva.map((x) => ({ variantId: x.variantId, quantity: x.quantity, title: x.title })) } : {}), isGiftCard: l.v.product.isGiftCard, createdAt: alta() })) });
      if (rebaja) await this.descuentos.canjear(tx, quien, tiendaId, rebaja, { id: p.id, number: numero }, datos.customerId ?? null, suma("descuento") + ahorroEnvio);
      for (const [clase, d] of [["shipping", datos.shippingAddress], ["billing", datos.billingAddress ?? datos.shippingAddress]] as const)
        if (d) await tx.orderAddress.create({ data: { ...base, orderId: p.id, kind: clase, name: d.name, company: d.company ?? null, taxId: d.taxId ?? null, line1: d.line1, line2: d.line2 ?? null, city: d.city, region: d.region ?? null, postalCode: d.postalCode, country: d.country, phone: d.phone ?? null } });
      for (const l of lineas) {
        if (l.lleva) await this.apartarPack(tx, quien, tiendaId, p.id, l.i, l.lleva, l.cantidad, l.nombre);
        else if (l.v.trackInventory) await this.apartar(tx, quien, tiendaId, p.id, l.i, l.v.id, l.cantidad, l.nombre);
      }
      await this.apuntar(tx, quien, tiendaId, p.id, null, "pending", como.nota);
      await anunciar(tx, quien, "order.created", "order", p.id, { number: Number(numero), source: como.origen }, tiendaId);
      // Lo que suman las tarjetas regalo del pedido: eso no lo puede pagar otra tarjeta regalo.
      return { id: p.id, number: numero, total, enTarjetas: lineas.filter((l) => l.v.product.isGiftCard).reduce((n, l) => n + l.total, 0) };
    }
  }

  /**
   * Lo que cuesta mandar un pedido con una forma de envío de la tienda (ver costeDeEnvio).
   */
  private async gastosDeEnvio(tx: Tx, tiendaId: string, formaId: string, pais: string | undefined, lineas: LineaParaEnvio[], conImpuestos: boolean) {
    const f = await tx.shippingMethod.findFirst({ where: { id: formaId, storeId: tiendaId }, select: FORMA_DE_ENVIO });
    if (!f) throw noValido([{ field: "shippingMethodId", message: "Esa forma de envío no existe en esta tienda" }]);
    const r = costeDeEnvio(f, pais, lineas, conImpuestos);
    if ("motivo" in r) throw noValido([{ field: "shippingMethodId", message: r.motivo }]);
    return { nombre: f.name, ...r };
  }

  /** Cancelar suelta el género apartado. Un pedido cobrado no se cancela sin devolver antes el dinero. */
  async cancelar(quien: Quien, tiendaId: string, id: string, motivo: string | null) {
    const { como, pedido } = await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const como = await this.cancelarEn(tx, quien, tiendaId, id, motivo);
      return { como, pedido: await this.entero(tx, tiendaId, id, quien) };
    });
    // Lo que se ha sabido del proveedor ya está guardado; ahora se cuenta por qué no se ha cancelado.
    if (como === "cobrado") throw choca("Ese pedido se acaba de pagar", "El cobro ha llegado justo ahora. Si no sigue adelante, devuelve antes el dinero.");
    if (como === "en_camino") throw choca("El pago de ese pedido está en camino", "El banco lo está confirmando. Espera unos minutos y vuelve a mirarlo.");
    return pedido;
  }
  /**
   * Cancela un pedido dentro de una transacción ya abierta (también lo usa el barrido de los pedidos sin pagar). Antes, cierra en su
   * proveedor los intentos de pago en línea que sigan abiertos: si alguno resulta que se acaba de pagar, el pedido queda cobrado y no se cancela.
   */
  async cancelarEn(tx: Tx, quien: Quien, tiendaId: string, id: string, motivo: string | null): Promise<"cancelado" | "cobrado" | "en_camino"> {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
    const antes = await tx.order.findFirst({ where: { id, storeId: tiendaId }, select: { status: true, paymentStatus: true, fulfillmentStatus: true, number: true } });
    if (!antes) throw noEncontrado("Ese pedido");
    if (antes.status === "cancelled") return "cancelado";
    if (antes.fulfillmentStatus !== "unfulfilled") throw choca("Ese pedido ya ha salido", "Lo que ya se ha entregado se gestiona como una devolución.");
    if (antes.paymentStatus !== "unpaid" && antes.paymentStatus !== "failed" && antes.paymentStatus !== "refunded") throw choca("Ese pedido está cobrado", "Devuelve antes el dinero al cliente.");
    // Si al cerrar los intentos resulta que está pagado o que el pago está en camino, no se cancela (y lo sabido queda guardado).
    const intentos = await this.cerrarIntentos(tx, quien, tiendaId, id);
    if (intentos !== "cerrado") return intentos;
    await this.soltar(tx, id);
    await tx.payment.updateMany({ where: { orderId: id, status: "pending" }, data: { status: "cancelled", updatedAt: new Date() } });
    await tx.order.update({ where: { id }, data: { status: "cancelled", cancelledAt: new Date(), cancelReason: motivo, updatedAt: new Date() } });
    // Lo que hubiera pagado una tarjeta regalo vuelve a la tarjeta.
    await this.tarjetas.reponer(tx, quien, tiendaId, { id, number: antes.number }, Number.MAX_SAFE_INTEGER, `Pedido #${antes.number} cancelado`);
    await this.archivos.anularEnlaces(tx, id);
    await this.apuntar(tx, quien, tiendaId, id, antes.status, "cancelled", motivo);
    await anotar(tx, quien, "pedido.cancelar", "pedido", id, { numero: Number(antes.number) }, tiendaId);
    await anunciar(tx, quien, "order.cancelled", "order", id, { number: Number(antes.number) }, tiendaId);
    return "cancelado";
  }
  /**
   * Cierra en su proveedor los intentos de pago en línea de un pedido que siguen abiertos, para que nadie pueda pagar algo que ya no
   * sigue adelante. Si el proveedor dice que alguno ya está pagado, se apunta el cobro; si el dinero ya está en camino (el banco lo
   * está confirmando), ese intento se deja abierto. Devuelve cómo ha quedado.
   */
  async cerrarIntentos(tx: Tx, quien: Quien, tiendaId: string, pedidoId: string, salvo?: string): Promise<"cerrado" | "cobrado" | "en_camino"> {
    const abiertos = await tx.payment.findMany({ where: { orderId: pedidoId, status: "pending", providerPaymentId: { not: null }, ...(salvo ? { id: { not: salvo } } : {}) },
      select: { id: true, provider: true, providerPaymentId: true, paymentMethod: { select: { credentialsRef: true } } } });
    let como: "cerrado" | "cobrado" | "en_camino" = "cerrado";
    for (const g of abiertos) {
      const p = this.pasarelas.de(g.provider), claves = this.pasarelas.claves(g.paymentMethod?.credentialsRef ?? null);
      // Redsys no deja cerrar una página de pago abierta: el intento se da por cerrado aquí (si aun así se pagara, llegaría como cobro de más).
      const r = p?.anular && claves ? await p.anular(claves, g.providerPaymentId!) : { estado: "cancelado" as const, motivo: "Se cerró al abrir otro intento de pago o al cancelar el pedido" };
      await this.cobroEnLinea(tx, quien, tiendaId, g.id, r);
      if (r.estado === "cobrado") como = "cobrado";
      else if (r.estado === "pendiente" && como !== "cobrado") como = "en_camino";
    }
    return como;
  }

  // ───────────── Salida del género ─────────────
  /**
   * Da salida a un pedido, entero o por partes: cada salida dice cuántas unidades de cada línea van en ese paquete (si no se dice,
   * todo lo que falta). Lo que sale deja de estar apartado y sale del almacén como venta. Cuando todo ha salido, el pedido queda
   * enviado; si además está cobrado, completado.
   */
  async enviar(quien: Quien, tiendaId: string, id: string, datos: { carrier?: string | null; trackingNumber?: string | null; trackingUrl?: string | null; items?: { orderItemId: string; quantity: number }[] }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const p = await tx.order.findFirst({ where: { id, storeId: tiendaId }, select: { status: true, paymentStatus: true, fulfillmentStatus: true, number: true } });
      if (!p) throw noEncontrado("Ese pedido");
      if (p.status === "cancelled") throw choca("Ese pedido está cancelado");
      if (p.fulfillmentStatus === "fulfilled" || p.fulfillmentStatus === "returned") throw choca("Ese pedido ya ha salido entero");
      if (p.paymentStatus === "refunded") throw choca("A ese pedido se le ha devuelto el dinero", "Cancélalo para que su género vuelva a estar disponible.");
      const base = { organizationId: quien.organizacionId!, storeId: tiendaId }, ahora = new Date(), nombre = "#" + String(p.number);
      const lineas = await tx.orderItem.findMany({ where: { orderId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, variantId: true, quantity: true, productTitle: true, variantTitle: true,
        bundleItems: true, shipmentItems: { select: { quantity: true } } } });
      const falta = (l: (typeof lineas)[number]) => l.quantity - l.shipmentItems.reduce((n, x) => n + x.quantity, 0);
      // Qué sale ahora: lo que se diga, o todo lo que falta.
      const salen = datos.items?.length ? datos.items : lineas.filter((l) => falta(l) > 0).map((l) => ({ orderItemId: l.id, quantity: falta(l) }));
      const errores = salen.flatMap((d, i) => {
        const l = lineas.find((x) => x.id === d.orderItemId);
        if (!l) return [{ field: `items.${i}.orderItemId`, message: "Esa línea no es de este pedido" }];
        const quedan = falta(l), nombreDeLinea = l.variantTitle ? `${l.productTitle} · ${l.variantTitle}` : l.productTitle;
        return d.quantity > quedan ? [{ field: `items.${i}.quantity`, message: quedan === 0 ? `«${nombreDeLinea}» ya ha salido entero` : `De «${nombreDeLinea}» solo ${quedan === 1 ? "falta 1 por salir" : `faltan ${quedan} por salir`}` }] : [];
      });
      if (errores.length) throw noValido(errores);
      // Lo apartado de cada variante se va gastando por almacenes, en el orden en que se apartó.
      const almacenes = new Set<string>();
      for (const d of salen) {
        const l = lineas.find((x) => x.id === d.orderItemId)!;
        // De un pack sale lo que llevaba cuando se vendió; de lo demás, la propia variante.
        const piezas = l.bundleItems ? (l.bundleItems as unknown as ParteVendida[]).map((x) => ({ varianteId: x.variantId, cantidad: x.quantity * d.quantity }))
          : l.variantId ? [{ varianteId: l.variantId, cantidad: d.quantity }] : [];
        for (const pieza of piezas) {
          let quedan = pieza.cantidad;
          const apartado = await tx.stockReservation.findMany({ where: { orderId: id, variantId: pieza.varianteId, status: "active" }, orderBy: { createdAt: "asc" }, select: { id: true, warehouseId: true, quantity: true } });
          for (const a of apartado) {
            if (quedan <= 0) break;
            const toma = Math.min(a.quantity, quedan);
            // Primero deja de estar apartado y después sale: así el almacén nunca queda con más apartado que género.
            await tx.$executeRaw`UPDATE stock_items SET reserved = GREATEST(reserved - ${toma}, 0), updated_at = now() WHERE variant_id = ${pieza.varianteId}::uuid AND warehouse_id = ${a.warehouseId}::uuid`;
            await this.existencias.mover(tx, quien, { tiendaId, almacenId: a.warehouseId, varianteId: pieza.varianteId, cantidad: -toma, motivo: "sale", nota: "Pedido " + nombre, referencia: { tipo: "pedido", id } });
            await tx.stockReservation.update({ where: { id: a.id }, data: toma === a.quantity ? { status: "consumed", updatedAt: ahora } : { quantity: a.quantity - toma, updatedAt: ahora } });
            almacenes.add(a.warehouseId);
            quedan -= toma;
          }
        }
      }
      const envio = await tx.shipment.create({ data: { ...base, orderId: id, warehouseId: almacenes.size === 1 ? [...almacenes][0]! : null, carrier: datos.carrier ?? null, trackingNumber: datos.trackingNumber ?? null,
        trackingUrl: datos.trackingUrl ?? null, status: "shipped", shippedAt: ahora }, select: { id: true } });
      await tx.shipmentItem.createMany({ data: salen.map((d) => ({ ...base, shipmentId: envio.id, orderItemId: d.orderItemId, quantity: d.quantity })) });
      const entero = lineas.every((l) => falta(l) - (salen.filter((d) => d.orderItemId === l.id).reduce((n, d) => n + d.quantity, 0)) <= 0);
      const cobrado = p.paymentStatus === "paid", estado = entero ? "fulfilled" : "partially_fulfilled";
      await tx.order.update({ where: { id }, data: { fulfillmentStatus: estado, ...(entero && cobrado ? { status: "completed" } : {}), updatedAt: ahora } });
      const unidades = salen.reduce((n, d) => n + d.quantity, 0);
      const nota = [entero ? null : `${unidades === 1 ? "1 unidad" : `${unidades} unidades`} de ${lineas.reduce((n, l) => n + l.quantity, 0)}`, datos.carrier, datos.trackingNumber ? `seguimiento ${datos.trackingNumber}` : ""].filter(Boolean).join(" · ") || null;
      await this.apuntar(tx, quien, tiendaId, id, p.status, estado, nota, ahora);
      if (entero && cobrado) await this.apuntar(tx, quien, tiendaId, id, estado, "completed", null, new Date(ahora.getTime() + 1));
      await anotar(tx, quien, "pedido.enviar", "pedido", id, { numero: Number(p.number), transportista: datos.carrier ?? null, unidades, entero }, tiendaId);
      await anunciar(tx, quien, entero ? "order.fulfilled" : "order.partially_fulfilled", "order", id, { number: Number(p.number) }, tiendaId);
      return this.entero(tx, tiendaId, id, quien);
    });
  }

  /** Cambiar el seguimiento de un envío o decir que ha llegado (o que no ha podido entregarse). */
  async cambiarEnvio(quien: Quien, tiendaId: string, pedidoId: string, envioId: string, datos: { status?: "in_transit" | "delivered" | "failed"; carrier?: string | null; trackingNumber?: string | null; trackingUrl?: string | null }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const e = await tx.shipment.findFirst({ where: { id: envioId, orderId: pedidoId, storeId: tiendaId }, select: { id: true, status: true, carrier: true, trackingNumber: true, order: { select: { status: true, number: true } } } });
      if (!e) throw noEncontrado("Ese envío");
      if (e.status === "delivered" && datos.status && datos.status !== "delivered") throw choca("Ese envío ya se entregó", "Si el cliente lo devuelve, apunta una devolución.");
      const ahora = new Date();
      await tx.shipment.update({ where: { id: envioId }, data: { ...(datos.status ? { status: datos.status, ...(datos.status === "delivered" ? { deliveredAt: ahora } : {}) } : {}),
        ...(datos.carrier !== undefined ? { carrier: datos.carrier } : {}), ...(datos.trackingNumber !== undefined ? { trackingNumber: datos.trackingNumber } : {}),
        ...(datos.trackingUrl !== undefined ? { trackingUrl: datos.trackingUrl } : {}), updatedAt: ahora } });
      // En el historial, cada cambio de un paquete queda como su propio paso, con el paquete del que se trata.
      if (datos.status && datos.status !== e.status) {
        const transportista = datos.carrier !== undefined ? datos.carrier : e.carrier, numero = datos.trackingNumber !== undefined ? datos.trackingNumber : e.trackingNumber;
        await this.apuntar(tx, quien, tiendaId, pedidoId, e.order.status, `shipment_${datos.status}`, [transportista, numero ? `seguimiento ${numero}` : ""].filter(Boolean).join(" · ") || null, ahora);
      }
      await anotar(tx, quien, "pedido.envio.cambiar", "pedido", pedidoId, { numero: Number(e.order.number), envio: envioId, estado: datos.status ?? null }, tiendaId);
      if (datos.status === "delivered") await anunciar(tx, quien, "shipment.delivered", "order", pedidoId, { number: Number(e.order.number) }, tiendaId);
      return this.entero(tx, tiendaId, pedidoId, quien);
    });
  }


  // ───────────── Cobros ─────────────
  async cobros(quien: Quien, tiendaId: string, id: string) { return { data: (await this.uno(quien, tiendaId, id)).payments }; }

  private async darPorCobrado(tx: Tx, quien: Quien, tiendaId: string, pedido: { id: string; status: string; fulfillmentStatus: string; number: bigint }, forma: string): Promise<void> {
    // Cobrado y ya entregado, el pedido está completo. Cobrado y sin salir, queda confirmado.
    const destino = pedido.fulfillmentStatus === "fulfilled" ? "completed" : pedido.status === "pending" ? "confirmed" : pedido.status;
    await tx.order.update({ where: { id: pedido.id }, data: { paymentStatus: "paid", paidAt: new Date(), status: destino as "confirmed", updatedAt: new Date() } });
    if (destino !== pedido.status) await this.apuntar(tx, quien, tiendaId, pedido.id, pedido.status, destino, `Cobrado: ${forma}`);
    await anotar(tx, quien, "pedido.cobrar", "pedido", pedido.id, { numero: Number(pedido.number), forma }, tiendaId);
    // La factura sale sola al cobrar. Si faltan los datos fiscales, el pedido queda cobrado sin factura y se emite a mano después.
    await this.facturas.emitir(tx, quien, tiendaId, pedido.id);
    // Lo que se descarga queda listo para entregar: un enlace por cada producto digital comprado.
    await this.archivos.darEnlaces(tx, quien, tiendaId, pedido.id);
    // Y si se ha comprado alguna tarjeta regalo, se crea ahora, con su saldo.
    await this.tarjetas.emitir(tx, quien, tiendaId, pedido.id);
    await anunciar(tx, quien, "order.paid", "order", pedido.id, { number: Number(pedido.number) }, tiendaId);
  }
  /** Un pedido de la tienda que una tarjeta regalo ha pagado entero: queda cobrado al hacerse, sin ningún otro cobro. */
  async cobradoConTarjeta(tx: Tx, quien: Quien, tiendaId: string, pedidoId: string): Promise<void> {
    const pedido = await tx.order.findFirstOrThrow({ where: { id: pedidoId, storeId: tiendaId }, select: { id: true, status: true, fulfillmentStatus: true, number: true } });
    await this.darPorCobrado(tx, quien, tiendaId, pedido, "Tarjeta regalo");
  }
  /**
   * Empieza el cobro de un pedido con una forma de pago de la tienda. El pago de prueba se cobra al momento; la transferencia y el
   * contra reembolso quedan a la espera hasta que se confirma que el dinero ha llegado. Con tarjeta o desde el banco paga el cliente en la tienda.
   */
  async cobrar(quien: Quien, tiendaId: string, id: string, formaId: string, clave: string | undefined) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const pedido = await tx.order.findFirst({ where: { id, storeId: tiendaId }, select: { id: true, status: true, paymentStatus: true, fulfillmentStatus: true, number: true, total: true, giftCardAmount: true, currency: true } });
      if (!pedido) throw noEncontrado("Ese pedido");
      if (pedido.status === "cancelled") throw choca("Ese pedido está cancelado");
      if (pedido.paymentStatus !== "unpaid" && pedido.paymentStatus !== "failed") throw choca("Ese pedido ya está cobrado");
      if (await tx.payment.findFirst({ where: { orderId: id, status: "pending" }, select: { id: true } })) throw choca("Ese pedido ya tiene un cobro a la espera", "Confirma que ha llegado el dinero, o cancela el pedido.");
      const forma = await tx.paymentMethod.findFirst({ where: { id: formaId, storeId: tiendaId }, select: { id: true, provider: true, displayName: true, isEnabled: true } });
      if (!forma) throw noValido([{ field: "paymentMethodId", message: "Esa forma de pago no existe en esta tienda" }]);
      if (!forma.isEnabled) throw noValido([{ field: "paymentMethodId", message: `«${forma.displayName}» está desactivada en esta tienda` }]);
      if (!PROVEEDORES[forma.provider]) throw noValido([{ field: "paymentMethodId", message: `«${forma.displayName}» todavía no está conectada: no se puede cobrar con ella` }]);
      if (this.pasarelas.de(forma.provider)) throw noValido([{ field: "paymentMethodId", message: `Con «${forma.displayName}» paga el cliente desde la tienda: el panel no puede cobrar una tarjeta ni un banco` }]);
      const alMomento = forma.provider === "prueba", ahora = new Date();
      const g = await tx.payment.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, orderId: id, paymentMethodId: forma.id, provider: forma.provider, methodType: forma.provider,
        // Se cobra lo que falta: el total menos lo que ya haya pagado una tarjeta regalo.
        amount: euros(centimos(pedido.total) - centimos(pedido.giftCardAmount)), currency: pedido.currency,
        idempotencyKey: clave ? `${id}:${clave}` : randomUUID(), status: alMomento ? "captured" : "pending", ...(alMomento ? { authorizedAt: ahora, capturedAt: ahora } : {}) }, select: PAGO });
      if (alMomento) await this.darPorCobrado(tx, quien, tiendaId, pedido, forma.displayName);
      return this.verPago(g);
    });
  }
  /**
   * Confirma que el dinero de un cobro a la espera ha llegado. Con transferencia o contra reembolso lo dice quien lleva la tienda.
   * Con Stripe o GoCardless se le pregunta al proveedor y vale lo que diga; con Redsys, que no deja preguntar, lo confirma quien lo ha
   * visto en el portal de Redsys.
   */
  async confirmar(quien: Quien, tiendaId: string, pagoId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await tx.$queryRaw`SELECT id FROM payments WHERE id = ${pagoId}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const g = await tx.payment.findFirst({ where: { id: pagoId, storeId: tiendaId }, select: { ...PAGO, orderId: true, paymentMethod: { select: { displayName: true, credentialsRef: true } } } });
      if (!g) throw noEncontrado("Ese cobro");
      const ver = () => tx.payment.findFirstOrThrow({ where: { id: pagoId }, select: PAGO }).then((x) => this.verPago(x));
      if (g.status === "captured") return ver();
      if (g.status !== "pending") throw choca("Ese cobro ya no está a la espera", g.status === "cancelled" ? "Se anuló al cancelar el pedido o al empezar otro intento de pago." : undefined);
      const p = this.pasarelas.de(g.provider);
      if (p?.consultar) {
        const claves = this.pasarelas.claves(g.paymentMethod?.credentialsRef ?? null);
        if (!claves) throw choca(`${p.nombre} está desconectada`, "Vuelve a poner sus claves en la tienda (Pagos) para poder preguntarle.");
        if (!g.providerPaymentId) throw choca("El cliente todavía no ha empezado a pagar", "Cuando pague en la tienda, el cobro se apuntará solo.");
        const r = await p.consultar(claves, g.providerPaymentId);
        await this.cobroEnLinea(tx, quien, tiendaId, g.id, r);
        if (r.estado !== "cobrado") throw choca(`${p.nombre} dice que todavía no está pagado`, r.estado === "pendiente" ? "Si el cliente acaba de pagar, espera unos minutos." : r.motivo ?? "El intento de pago no ha salido bien.");
        return ver();
      }
      const pedido = await tx.order.findFirst({ where: { id: g.orderId }, select: { id: true, status: true, fulfillmentStatus: true, number: true } });
      const ahora = new Date();
      await tx.payment.update({ where: { id: pagoId }, data: { status: "captured", authorizedAt: ahora, capturedAt: ahora, updatedAt: ahora } });
      await this.darPorCobrado(tx, quien, tiendaId, pedido!, g.paymentMethod?.displayName ?? g.provider);
      return ver();
    });
  }

  /**
   * Apunta lo que dice el proveedor de un intento de pago en línea (por su aviso o porque se le ha preguntado). Cobrado: el pedido
   * queda cobrado, con su factura y sus descargas. Si el pedido ya estaba cobrado por otro intento o se había cancelado, el dinero
   * ha llegado igual: queda apuntado para devolverlo desde el pedido. Se puede llamar varias veces con lo mismo sin repetir nada.
   */
  async cobroEnLinea(tx: Tx, quien: Quien, tiendaId: string, pagoId: string, r: Resultado): Promise<void> {
    await tx.$queryRaw`SELECT id FROM payments WHERE id = ${pagoId}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
    const g = await tx.payment.findFirst({ where: { id: pagoId, storeId: tiendaId }, select: { id: true, status: true, amount: true, currency: true, orderId: true, provider: true, providerPaymentId: true, paymentMethod: { select: { displayName: true } } } });
    if (!g) return;
    const nombre = g.paymentMethod?.displayName ?? PROVEEDORES[g.provider]?.nombre ?? g.provider, ahora = new Date();
    if (r.estado === "pendiente") {
      if (g.status === "pending" && r.referencia && r.referencia !== g.providerPaymentId) await tx.payment.update({ where: { id: g.id }, data: { providerPaymentId: r.referencia, updatedAt: ahora } });
      return;
    }
    if (r.estado === "fallido" || r.estado === "cancelado") {
      if (g.status !== "pending") return;
      await tx.payment.update({ where: { id: g.id }, data: { status: r.estado === "fallido" ? "failed" : "cancelled", errorMessage: r.motivo?.slice(0, 300) ?? null, updatedAt: ahora } });
      // Si no queda otro intento abierto ni cobrado, el pedido queda «pago fallido»: quien compra puede volver a intentarlo desde su pedido.
      const otro = await tx.payment.findFirst({ where: { orderId: g.orderId, id: { not: g.id }, status: { in: ["pending", "captured"] } }, select: { id: true } });
      if (r.estado === "fallido" && !otro) await tx.order.updateMany({ where: { id: g.orderId, paymentStatus: "unpaid" }, data: { paymentStatus: "failed", updatedAt: ahora } });
      return;
    }
    // Cobrado.
    if (g.status === "captured") return;
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${g.orderId}::uuid FOR UPDATE`;
    const pedido = (await tx.order.findFirst({ where: { id: g.orderId }, select: { id: true, status: true, paymentStatus: true, fulfillmentStatus: true, number: true } }))!;
    if (r.importe !== undefined && r.importe !== centimos(g.amount)) {
      // Lo cobrado no cuadra con el pedido: no se da por pagado, y queda a la vista para revisarlo.
      await this.apuntar(tx, quien, tiendaId, g.orderId, pedido.status, pedido.status, `${nombre} dice que se han cobrado ${euros(r.importe)} ${g.currency} y el pedido es de ${g.amount.toFixed(2)}. Revísalo en el panel del proveedor.`);
      await anotar(tx, quien, "pedido.cobro_no_cuadra", "pedido", g.orderId, { numero: Number(pedido.number), forma: nombre, cobrado: euros(r.importe) }, tiendaId);
      return;
    }
    await tx.payment.update({ where: { id: g.id }, data: { status: "captured", authorizedAt: ahora, capturedAt: ahora, providerPaymentId: r.referencia ?? g.providerPaymentId,
      cardBrand: r.marca ?? null, cardLast4: r.ultimos4 ?? null, errorMessage: null, updatedAt: ahora } });
    const yaCobrado = await tx.payment.findFirst({ where: { orderId: g.orderId, id: { not: g.id }, status: "captured" }, select: { id: true } });
    if (pedido.status === "cancelled" || yaCobrado || pedido.paymentStatus !== "unpaid" && pedido.paymentStatus !== "failed") {
      const por = pedido.status === "cancelled" ? "un pedido cancelado" : "un pedido que ya estaba cobrado";
      await this.apuntar(tx, quien, tiendaId, g.orderId, pedido.status, pedido.status, `Ha llegado un cobro de ${g.amount.toFixed(2).replace(".", ",")} ${g.currency} con ${nombre} de ${por}. Devuélvelo desde los cobros del pedido.`);
      await anotar(tx, quien, "pedido.cobro_de_mas", "pedido", g.orderId, { numero: Number(pedido.number), forma: nombre }, tiendaId);
      await anunciar(tx, quien, "payment.unexpected", "order", g.orderId, { number: Number(pedido.number) }, tiendaId);
      return;
    }
    await this.darPorCobrado(tx, quien, tiendaId, pedido, nombre);
    // Los demás intentos que quedaran abiertos ya no hacen falta (si alguno se pagara, llegaría como cobro de más).
    await tx.payment.updateMany({ where: { orderId: g.orderId, id: { not: g.id }, status: "pending" }, data: { status: "cancelled", errorMessage: "El pedido ya está pagado con otro intento", updatedAt: ahora } });
  }

  /**
   * Devuelve al cliente el dinero de un cobro, entero. Con tarjeta o desde el banco, lo devuelve el proveedor en ese momento (si no
   * puede, no se apunta nada). Con transferencia o contra reembolso, el dinero lo devuelve quien lleva la tienda y aquí queda constancia.
   * Solo antes de que el pedido salga: después es una devolución de género, que va por otro camino. Un cobro que llegó de más (de un
   * pedido cancelado o ya cobrado) se devuelve sin tocar el pedido ni su factura.
   */
  async devolver(quien: Quien, tiendaId: string, pagoId: string, motivo: string | null, clave: string | undefined) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await tx.$queryRaw`SELECT id FROM payments WHERE id = ${pagoId}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const g = await tx.payment.findFirst({ where: { id: pagoId, storeId: tiendaId }, select: { id: true, status: true, amount: true, currency: true, provider: true, providerPaymentId: true, paymentMethodId: true, orderId: true,
        paymentMethod: { select: { displayName: true } }, refunds: { where: { status: "succeeded" }, select: { amount: true } } } });
      if (!g) throw noEncontrado("Ese cobro");
      if (g.refunds.length === 0) {
        if (g.status !== "captured") throw choca("Ese cobro no llegó a cobrarse", "No hay dinero que devolver.");
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${g.orderId}::uuid FOR UPDATE`;
        const pedido = await tx.order.findFirst({ where: { id: g.orderId }, select: { status: true, fulfillmentStatus: true, number: true } });
        // ¿Es el cobro del pedido, o uno que llegó de más? El del pedido es el primero que se cobró; los demás, y cualquiera de un pedido cancelado, son de más.
        const principal = await tx.payment.findFirst({ where: { orderId: g.orderId, status: "captured" }, orderBy: [{ capturedAt: "asc" }, { id: "asc" }], select: { id: true } });
        const deMas = pedido!.status === "cancelled" || principal?.id !== g.id;
        if (!deMas && pedido!.fulfillmentStatus !== "unfulfilled") throw choca("Ese pedido ya ha salido", "Devolver el dinero de algo ya entregado es una devolución de género.");
        // Si el pedido vendió tarjetas regalo, dejan de valer; y si alguna ya se ha gastado, no se devuelve nada (se dice antes de mover dinero).
        if (!deMas) await this.tarjetas.anularLasDe(tx, g.orderId);
        const idem = clave ? `${pagoId}:${clave}` : randomUUID();
        const referencia = this.pasarelas.de(g.provider) ? await this.pasarelas.devolver(tx, g, centimos(g.amount), idem) : null;
        await tx.refund.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, paymentId: g.id, orderId: g.orderId, createdById: quien.usuarioId, amount: g.amount, currency: g.currency, reason: motivo, status: "succeeded", providerRefundId: referencia, idempotencyKey: idem } });
        const forma = g.paymentMethod?.displayName ?? g.provider;
        if (deMas) {
          await this.apuntar(tx, quien, tiendaId, g.orderId, pedido!.status, pedido!.status, `Devuelto el cobro de más (${g.amount.toFixed(2).replace(".", ",")} ${g.currency}, ${forma})`);
          await anotar(tx, quien, "pedido.devolver", "pedido", g.orderId, { numero: Number(pedido!.number), forma, deMas: true }, tiendaId);
        } else await this.devueltoEntero(tx, quien, tiendaId, { id: g.orderId, status: pedido!.status, number: pedido!.number }, motivo, forma);
      }
      return this.verPago((await tx.payment.findFirst({ where: { id: pagoId }, select: PAGO }))!);
    });
  }

  /**
   * Lo que pasa al devolver entero el dinero de un pedido que aún no ha salido: queda devuelto, con su factura rectificada y sus
   * descargas anuladas; lo que pagó una tarjeta regalo vuelve a la tarjeta, y las tarjetas que se vendieron en él dejan de valer.
   */
  private async devueltoEntero(tx: Tx, quien: Quien, tiendaId: string, pedido: { id: string; status: string; number: bigint }, motivo: string | null, forma: string): Promise<void> {
    await this.tarjetas.anularLasDe(tx, pedido.id);
    await tx.order.update({ where: { id: pedido.id }, data: { paymentStatus: "refunded", updatedAt: new Date() } });
    await this.apuntar(tx, quien, tiendaId, pedido.id, pedido.status, "refunded", motivo);
    const aLaTarjeta = await this.tarjetas.reponer(tx, quien, tiendaId, pedido, Number.MAX_SAFE_INTEGER, `Dinero devuelto del pedido #${pedido.number}`);
    if (aLaTarjeta > 0 && forma !== "Tarjeta regalo") await this.apuntar(tx, quien, tiendaId, pedido.id, "refunded", "refunded", `${euros(aLaTarjeta).replace(".", ",")} € han vuelto a la tarjeta regalo`);
    await this.facturas.rectificar(tx, quien, tiendaId, pedido.id, { todo: true }, motivo);
    await this.archivos.anularEnlaces(tx, pedido.id);
    await anotar(tx, quien, "pedido.devolver", "pedido", pedido.id, { numero: Number(pedido.number), forma }, tiendaId);
    await anunciar(tx, quien, "order.refunded", "order", pedido.id, { number: Number(pedido.number) }, tiendaId);
  }
  /**
   * Devuelve a su tarjeta regalo un pedido que la tarjeta pagó entero (no tiene ningún otro cobro que devolver). Solo antes de que
   * salga; después es una devolución de género. Hacerlo dos veces no cambia nada.
   */
  async devolverTarjeta(quien: Quien, tiendaId: string, id: string, motivo: string | null) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const p = await tx.order.findFirst({ where: { id, storeId: tiendaId }, select: { id: true, status: true, paymentStatus: true, fulfillmentStatus: true, number: true, total: true, giftCardAmount: true } });
      if (!p) throw noEncontrado("Ese pedido");
      if (p.paymentStatus === "refunded") return this.entero(tx, tiendaId, id, quien);
      if (centimos(p.giftCardAmount) === 0) throw choca("Ese pedido no se pagó con una tarjeta regalo");
      if (await tx.payment.findFirst({ where: { orderId: id, status: "captured" }, select: { id: true } })) throw choca("Ese pedido tiene además otro cobro", "Devuelve ese cobro: lo de la tarjeta regalo vuelve a la tarjeta al mismo tiempo.");
      if (p.paymentStatus !== "paid") throw choca("Ese pedido no está cobrado", "Si no sigue adelante, cancélalo: el saldo vuelve solo a la tarjeta.");
      if (p.fulfillmentStatus !== "unfulfilled") throw choca("Ese pedido ya ha salido", "Devolver el dinero de algo ya entregado es una devolución de género.");
      await this.devueltoEntero(tx, quien, tiendaId, p, motivo, "Tarjeta regalo");
      return this.entero(tx, tiendaId, id, quien);
    });
  }

  /**
   * Apunta una devolución de género ya entregado: lo que vuelve entra otra vez en el almacén (si está para venderse) y, si se pide,
   * se devuelve al cliente el importe de esas unidades: con tarjeta o desde el banco lo devuelve el proveedor; con los demás, lo devuelve
   * quien lleva la tienda y aquí queda apuntado. Los gastos de envío no se devuelven.
   */
  async devolverGenero(quien: Quien, tiendaId: string, id: string, datos: { items: { orderItemId: string; quantity: number; restock?: boolean }[]; reason?: string | null; refund: boolean }, clave: string | undefined) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const p = await tx.order.findFirst({ where: { id, storeId: tiendaId }, select: { status: true, paymentStatus: true, fulfillmentStatus: true, number: true, currency: true } });
      if (!p) throw noEncontrado("Ese pedido");
      if (p.fulfillmentStatus === "unfulfilled") throw choca("Ese pedido todavía no ha salido", "Si no sigue adelante, devuelve el dinero y cancélalo.");
      const lineas = await tx.orderItem.findMany({ where: { orderId: id }, select: { id: true, variantId: true, quantity: true, total: true, productTitle: true, variantTitle: true, delivery: true, bundleItems: true,
        variant: { select: { trackInventory: true, deletedAt: true } }, returnItems: { select: { quantity: true } }, shipmentItems: { select: { quantity: true } } } });
      const errores = datos.items.flatMap((d, i) => {
        const l = lineas.find((x) => x.id === d.orderItemId);
        if (!l) return [{ field: `items.${i}.orderItemId`, message: "Esa línea no es de este pedido" }];
        // Solo se puede devolver lo que ya ha salido (con envíos por partes, puede ser menos de lo pedido).
        const salido = l.shipmentItems.reduce((n, x) => n + x.quantity, 0), devuelto = l.returnItems.reduce((n, x) => n + x.quantity, 0);
        const quedan = salido - devuelto, nombre = l.variantTitle ? `${l.productTitle} · ${l.variantTitle}` : l.productTitle;
        if (d.quantity > quedan && salido < l.quantity && devuelto + d.quantity <= l.quantity)
          return [{ field: `items.${i}.quantity`, message: quedan === 0 ? `De «${nombre}» todavía no ha salido nada` : `De «${nombre}» solo ${quedan === 1 ? "ha salido 1 unidad que se pueda devolver" : `han salido ${quedan} unidades que se puedan devolver`}` }];
        return d.quantity > quedan ? [{ field: `items.${i}.quantity`, message: quedan === 0 ? `De «${nombre}» ya se ha devuelto todo` : `De «${nombre}» solo ${quedan === 1 ? "queda 1 por devolver" : `quedan ${quedan} por devolver`}` }] : [];
      });
      if (errores.length) throw noValido(errores);
      const base = { organizationId: quien.organizacionId!, storeId: tiendaId }, ahora = new Date(), nombre = "#" + String(p.number);
      const dev = await tx.return.create({ data: { ...base, orderId: id, status: "received", reason: datos.reason ?? null, receivedAt: ahora }, select: { id: true } });
      await tx.returnItem.createMany({ data: datos.items.map((d) => ({ ...base, returnId: dev.id, orderItemId: d.orderItemId, quantity: d.quantity, restock: d.restock !== false })) });

      // Lo que vuelve para venderse entra en el almacén del que salió (o en el primero de la tienda).
      const salida = await tx.shipment.findFirst({ where: { orderId: id, warehouseId: { not: null } }, orderBy: { createdAt: "asc" }, select: { warehouseId: true } });
      const almacen = salida?.warehouseId ?? (await tx.storeWarehouse.findFirst({ where: { storeId: tiendaId }, orderBy: [{ priority: "asc" }, { createdAt: "asc" }], select: { warehouseId: true } }))?.warehouseId ?? null;
      for (const d of datos.items) {
        const l = lineas.find((x) => x.id === d.orderItemId)!;
        if (d.restock === false || l.delivery !== "shipped" || !almacen) continue;
        if (l.bundleItems) {
          // Un pack devuelto vuelve como lo que llevaba: cada cosa a su sitio (las que siguen existiendo y cuentan existencias).
          const partes = l.bundleItems as unknown as ParteVendida[];
          const vivas = await tx.productVariant.findMany({ where: { id: { in: partes.map((x) => x.variantId) }, deletedAt: null, trackInventory: true }, select: { id: true } });
          for (const x of partes) if (vivas.some((v) => v.id === x.variantId))
            await this.existencias.mover(tx, quien, { tiendaId, almacenId: almacen, varianteId: x.variantId, cantidad: x.quantity * d.quantity, motivo: "return", nota: "Devolución del pedido " + nombre, referencia: { tipo: "devolucion", id: dev.id } });
          continue;
        }
        if (!l.variantId || !l.variant || l.variant.deletedAt || !l.variant.trackInventory) continue;
        await this.existencias.mover(tx, quien, { tiendaId, almacenId: almacen, varianteId: l.variantId, cantidad: d.quantity, motivo: "return", nota: "Devolución del pedido " + nombre, referencia: { tipo: "devolucion", id: dev.id } });
      }

      // El dinero: el importe de las unidades devueltas, sin pasar nunca de lo que queda cobrado.
      // Si parte del pedido la pagó una tarjeta regalo, el dinero vuelve primero a la tarjeta y lo que pase de ahí, al cobro: así el
      // saldo de una tarjeta no se convierte en dinero.
      let devueltoAhora = 0;
      if (datos.refund) {
        const cobro = await tx.payment.findFirst({ where: { orderId: id, status: "captured" }, orderBy: [{ capturedAt: "asc" }, { id: "asc" }], select: { id: true, amount: true, provider: true, providerPaymentId: true, currency: true, paymentMethodId: true, refunds: { where: { status: "succeeded" }, select: { amount: true } } } });
        const enTarjeta = await this.tarjetas.gastadoEn(tx, id);
        if (!cobro && enTarjeta === 0) throw noValido([{ field: "refund", message: "Este pedido no está cobrado: no hay dinero que devolver" }]);
        const delCobro = cobro ? centimos(cobro.amount) - cobro.refunds.reduce((n, x) => n + centimos(x.amount), 0) : 0, queda = enTarjeta + delCobro;
        devueltoAhora = Math.min(queda, datos.items.reduce((n, d) => { const l = lineas.find((x) => x.id === d.orderItemId)!; return n + Math.round((centimos(l.total) * d.quantity) / l.quantity); }, 0));
        if (devueltoAhora > 0) {
          const aLaTarjeta = Math.min(devueltoAhora, enTarjeta), alCobro = devueltoAhora - aLaTarjeta;
          if (alCobro > 0 && cobro) {
            // Con tarjeta o desde el banco, el dinero lo devuelve el proveedor ahora mismo; si no puede, no se apunta nada de esta devolución.
            const idem = clave ? `${id}:devolucion:${clave}` : randomUUID();
            const referencia = this.pasarelas.de(cobro.provider) ? await this.pasarelas.devolver(tx, cobro, alCobro, idem) : null;
            await tx.refund.create({ data: { ...base, paymentId: cobro.id, orderId: id, returnId: dev.id, createdById: quien.usuarioId, amount: euros(alCobro), currency: p.currency, reason: datos.reason ?? null, status: "succeeded", providerRefundId: referencia, idempotencyKey: idem } });
          }
          if (aLaTarjeta > 0) await this.tarjetas.reponer(tx, quien, tiendaId, { id, number: p.number }, aLaTarjeta, `Devolución del pedido #${p.number}`, dev.id);
          await tx.return.update({ where: { id: dev.id }, data: { status: "refunded", updatedAt: ahora } });
          await tx.order.update({ where: { id }, data: { paymentStatus: devueltoAhora === queda ? "refunded" : "partially_refunded", updatedAt: ahora } });
          await this.facturas.rectificar(tx, quien, tiendaId, id, { unidades: datos.items.map((d) => ({ orderItemId: d.orderItemId, quantity: d.quantity })), importe: devueltoAhora }, datos.reason ?? null);
        }
      }
      const todoDevuelto = lineas.every((l) => l.returnItems.reduce((n, x) => n + x.quantity, 0) + (datos.items.find((d) => d.orderItemId === l.id)?.quantity ?? 0) >= l.quantity);
      if (todoDevuelto) await tx.order.update({ where: { id }, data: { fulfillmentStatus: "returned", updatedAt: ahora } });
      await this.apuntar(tx, quien, tiendaId, id, p.status, "returned", datos.reason ?? null);
      await anotar(tx, quien, "pedido.devolucion", "pedido", id, { numero: Number(p.number), unidades: datos.items.reduce((n, d) => n + d.quantity, 0), devuelto: devueltoAhora ? euros(devueltoAhora) : null }, tiendaId);
      if (devueltoAhora > 0) await anunciar(tx, quien, "order.refunded", "order", id, { number: Number(p.number) }, tiendaId);
      return this.entero(tx, tiendaId, id, quien);
    });
  }
}
