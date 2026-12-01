// ZOCO · Pedidos: se crean a mano desde el panel (los de la tienda pública llegan en la fase 2), apartan género, se cobran y se cancelan.
import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, anunciar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { ExistenciasServicio } from "../existencias/existencias.servicio.js";
import { ArchivosServicio } from "../archivos/archivos.servicio.js";
import { FacturasServicio } from "../facturas/facturas.servicio.js";
import { DescuentosServicio, type DescuentoElegido } from "../descuentos/descuentos.servicio.js";
import { PROVEEDORES, TiendasServicio, pais as nombreDePais } from "../tiendas/tiendas.servicio.js";

type Decimal = { toFixed(n: number): string };
export interface DireccionDePedido { name: string; company?: string | null; taxId?: string | null; line1: string; line2?: string | null; city: string; region?: string | null; postalCode: string; country: string; phone?: string | null }
export interface DatosDePedido {
  customerId?: string; email?: string; items: { variantId: string; quantity: number; unitPrice?: string }[];
  shippingAddress?: DireccionDePedido; billingAddress?: DireccionDePedido; customerNote?: string | null; shippingMethodId?: string;
}
const PEDIDO = { id: true, number: true, email: true, status: true, paymentStatus: true, fulfillmentStatus: true, currency: true, pricesIncludeTax: true, subtotal: true, discountTotal: true, shippingTotal: true, taxTotal: true, total: true,
  customerId: true, customerNote: true, shippingMethodName: true, source: true, placedAt: true, paidAt: true, cancelledAt: true, cancelReason: true, customer: { select: { firstName: true, lastName: true, anonymizedAt: true } } } as const;
const PAGO = { id: true, provider: true, status: true, amount: true, currency: true, capturedAt: true, createdAt: true, paymentMethod: { select: { displayName: true } },
  refunds: { where: { status: "succeeded" }, orderBy: { createdAt: "asc" }, select: { amount: true, reason: true, createdAt: true } } } as const;
const ENVIO = { id: true, carrier: true, trackingNumber: true, trackingUrl: true, status: true, shippedAt: true, deliveredAt: true, warehouse: { select: { name: true } },
  shipmentItems: { select: { orderItemId: true, quantity: true } } } as const;
const ABIERTOS = ["pending", "confirmed", "processing"] as const;
const centimos = (importe: string | Decimal): number => Math.round(Number(typeof importe === "string" ? importe : importe.toFixed(2)) * 100);
const euros = (c: number): string => (c / 100).toFixed(2);
const enOrden = () => { let t = Date.now(); return () => new Date(t++); };
type Fila = { id: string; number: bigint; subtotal: Decimal; discountTotal: Decimal; shippingTotal: Decimal; taxTotal: Decimal; total: Decimal; customer: { firstName: string | null; lastName: string | null; anonymizedAt: Date | null } | null };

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
    private readonly descuentos: DescuentosServicio) {}

  private ver<P extends Fila>({ customer, number, subtotal, discountTotal, shippingTotal, taxTotal, total, ...p }: P) {
    const nombre = customer && !customer.anonymizedAt ? [customer.firstName, customer.lastName].filter(Boolean).join(" ") : "";
    return { ...p, number: Number(number), name: "#" + String(number), customerName: nombre || null, subtotal: subtotal.toFixed(2), discountTotal: discountTotal.toFixed(2), shippingTotal: shippingTotal.toFixed(2), taxTotal: taxTotal.toFixed(2), total: total.toFixed(2) };
  }
  private verPago<G extends { amount: Decimal; provider: string; paymentMethod: { displayName: string } | null; refunds: { amount: Decimal; reason: string | null; createdAt: Date }[] }>({ paymentMethod, amount, refunds, ...g }: G) {
    return { ...g, amount: amount.toFixed(2), methodName: paymentMethod?.displayName ?? PROVEEDORES[g.provider]?.nombre ?? g.provider, refunds: refunds.map((d) => ({ ...d, amount: d.amount.toFixed(2) })) };
  }

  private async entero(tx: Tx, tiendaId: string, id: string, quien?: Quien) {
    const p = await tx.order.findFirst({ where: { id, storeId: tiendaId }, select: PEDIDO });
    if (!p) throw noEncontrado("Ese pedido");
    const [lineas, direcciones, pagos, canje, apartado, envios, devoluciones, facturacion, descargas] = await Promise.all([
      tx.orderItem.findMany({ where: { orderId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, variantId: true, productTitle: true, variantTitle: true, sku: true, delivery: true, quantity: true, unitPrice: true, taxRate: true, taxAmount: true, total: true, discountAmount: true } }),
      tx.orderAddress.findMany({ where: { orderId: id }, select: { kind: true, name: true, company: true, taxId: true, line1: true, line2: true, city: true, region: true, postalCode: true, country: true, phone: true } }),
      tx.payment.findMany({ where: { orderId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: PAGO }),
      tx.discountRedemption.findFirst({ where: { orderId: id }, select: { amount: true, discount: { select: { id: true, name: true } }, coupon: { select: { code: true } } } }),
      tx.stockReservation.findMany({ where: { orderId: id, status: "active" }, select: { variantId: true, quantity: true, warehouse: { select: { name: true } } } }),
      tx.shipment.findMany({ where: { orderId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: ENVIO }),
      tx.return.findMany({ where: { orderId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, status: true, reason: true, receivedAt: true, returnItems: { select: { orderItemId: true, quantity: true, restock: true } }, refunds: { where: { status: "succeeded" }, select: { amount: true } } } }),
      quien ? this.facturas.resumen(tx, quien, tiendaId, id) : Promise.resolve({ invoices: [], invoicing: null }),
      this.archivos.enlacesDe(tx, id),
    ]);
    const devuelto = (linea: string) => devoluciones.reduce((n, d) => n + d.returnItems.filter((x) => x.orderItemId === linea).reduce((m, x) => m + x.quantity, 0), 0);
    const direccion = (clase: "shipping" | "billing") => { const d = direcciones.find((x) => x.kind === clase); if (!d) return null; const { kind: _clase, ...resto } = d; return resto; };
    return { ...this.ver(p), items: lineas.map(({ unitPrice, taxRate, taxAmount, total, discountAmount, ...l }) => ({ ...l, unitPrice: unitPrice.toFixed(2), taxRate: taxRate.toFixed(4), taxAmount: taxAmount.toFixed(2), total: total.toFixed(2), discountAmount: discountAmount.toFixed(2),
        returned: devuelto(l.id), shipped: envios.reduce((n, e) => n + e.shipmentItems.filter((x) => x.orderItemId === l.id).reduce((m, x) => m + x.quantity, 0), 0), reserved: apartado.filter((a) => a.variantId === l.variantId).map((a) => ({ warehouseName: a.warehouse.name, quantity: a.quantity })) })),
      // El descuento que usó (si lo usó): cuál, con qué cupón y cuánto ahorró en total (con el envío si lo regalaba).
      discount: canje ? { id: canje.discount.id, name: canje.discount.name, code: canje.coupon?.code ?? null, saved: canje.amount.toFixed(2) } : null,
      shippingAddress: direccion("shipping"), billingAddress: direccion("billing"), payments: pagos.map((g) => this.verPago(g)),
      shipments: envios.map(({ warehouse, shipmentItems, ...e }) => ({ ...e, warehouseName: warehouse?.name ?? null, items: shipmentItems })),
      returns: devoluciones.map(({ returnItems, refunds, ...d }) => ({ ...d, items: returnItems, refunded: refunds.length ? euros(refunds.reduce((n, x) => n + centimos(x.amount), 0)) : null })), downloads: descargas, ...facturacion };
  }

  async lista(quien: Quien, tiendaId: string, pagina: Pagina, filtro: { status?: string; q?: string; customerId?: string } = {}) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      if (filtro.customerId && !(await tx.customer.findFirst({ where: { id: filtro.customerId, storeId: tiendaId, deletedAt: null }, select: { id: true } }))) throw noEncontrado("Ese cliente");
      const q = filtro.q?.replace(/^#/, "").trim();
      const filas = await tx.order.findMany({
        where: { storeId: tiendaId, ...(filtro.customerId ? { customerId: filtro.customerId } : {}), ...(filtro.status === "open" ? { status: { in: [...ABIERTOS] } } : filtro.status ? { status: filtro.status as "pending" } : {}),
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
        select: { id: true, title: true, sku: true, trackInventory: true, weightGrams: true, product: { select: { id: true, title: true, status: true, delivery: true, taxClassId: true } } } });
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
        const precio = precios.find((p) => p.variantId === v.id);
        if (l.unitPrice === undefined && !precio) { errores.push({ field: `items.${i}.unitPrice`, message: `«${nombre}» no tiene precio en ${tienda.defaultCurrency}: escribe a cuánto se vende` }); return []; }
        const unidad = centimos(l.unitPrice ?? precio!.amount), bruto = unidad * l.quantity;
        const tipo = Number(tipos.find((t) => t.taxClassId === v.product.taxClassId)?.rate.toFixed(4) ?? 0);
        const impuesto = tienda.pricesIncludeTax ? Math.round(bruto - bruto / (1 + tipo)) : Math.round(bruto * tipo);
        return [{ i, v, nombre, unidad, bruto, tipo, impuesto, total: tienda.pricesIncludeTax ? bruto : bruto + impuesto, coste: precio?.costAmount ?? null, cantidad: l.quantity, descuento: 0 }];
      });
      if (errores.length) throw noValido(errores);
      let envio = datos.shippingMethodId ? await this.gastosDeEnvio(tx, tiendaId, datos.shippingMethodId, datos.shippingAddress?.country, lineas, tienda.pricesIncludeTax) : null;
      // El descuento (de la tienda online): se vuelve a comprobar aquí, con el paso cerrado a otros pedidos, y rebaja cada línea con
      // los impuestos dentro; el impuesto de la línea se recalcula sobre lo que de verdad se paga. Si regala el envío, el envío queda a cero.
      let rebaja: DescuentoElegido | null = null, ahorroEnvio = 0;
      if (como.descuento) {
        const categorias = await this.descuentos.categoriasDe(tx, tiendaId, [...new Set(lineas.map((l) => l.v.product.id))]);
        rebaja = await this.descuentos.paraPedido(tx, tiendaId, como.descuento,
          lineas.map((l) => ({ clave: String(l.i), producto: l.v.product.id, categorias: categorias.get(l.v.product.id) ?? [], importe: l.total, cantidad: l.cantidad })), datos.customerId ?? null);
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
        discountAmount: euros(tienda.pricesIncludeTax ? l.descuento : Math.round(l.descuento / (1 + l.tipo))), createdAt: alta() })) });
      if (rebaja) await this.descuentos.canjear(tx, quien, tiendaId, rebaja, { id: p.id, number: numero }, datos.customerId ?? null, suma("descuento") + ahorroEnvio);
      for (const [clase, d] of [["shipping", datos.shippingAddress], ["billing", datos.billingAddress ?? datos.shippingAddress]] as const)
        if (d) await tx.orderAddress.create({ data: { ...base, orderId: p.id, kind: clase, name: d.name, company: d.company ?? null, taxId: d.taxId ?? null, line1: d.line1, line2: d.line2 ?? null, city: d.city, region: d.region ?? null, postalCode: d.postalCode, country: d.country, phone: d.phone ?? null } });
      for (const l of lineas) if (l.v.trackInventory) await this.apartar(tx, quien, tiendaId, p.id, l.i, l.v.id, l.cantidad, l.nombre);
      await this.apuntar(tx, quien, tiendaId, p.id, null, "pending", como.nota);
      await anunciar(tx, quien, "order.created", "order", p.id, { number: Number(numero), source: como.origen }, tiendaId);
      return { id: p.id, number: numero, total };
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
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const antes = await tx.order.findFirst({ where: { id, storeId: tiendaId }, select: { status: true, paymentStatus: true, fulfillmentStatus: true, number: true } });
      if (!antes) throw noEncontrado("Ese pedido");
      if (antes.status === "cancelled") return this.entero(tx, tiendaId, id, quien);
      if (antes.fulfillmentStatus !== "unfulfilled") throw choca("Ese pedido ya ha salido", "Lo que ya se ha entregado se gestiona como una devolución.");
      if (antes.paymentStatus !== "unpaid" && antes.paymentStatus !== "failed" && antes.paymentStatus !== "refunded") throw choca("Ese pedido está cobrado", "Devuelve antes el dinero al cliente.");
      await this.soltar(tx, id);
      await tx.payment.updateMany({ where: { orderId: id, status: "pending" }, data: { status: "cancelled", updatedAt: new Date() } });
      await tx.order.update({ where: { id }, data: { status: "cancelled", cancelledAt: new Date(), cancelReason: motivo, updatedAt: new Date() } });
      await this.archivos.anularEnlaces(tx, id);
      await this.apuntar(tx, quien, tiendaId, id, antes.status, "cancelled", motivo);
      await anotar(tx, quien, "pedido.cancelar", "pedido", id, { numero: Number(antes.number) }, tiendaId);
      await anunciar(tx, quien, "order.cancelled", "order", id, { number: Number(antes.number) }, tiendaId);
      return this.entero(tx, tiendaId, id, quien);
    });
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
        shipmentItems: { select: { quantity: true } } } });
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
        if (!l.variantId) continue;
        let quedan = d.quantity;
        const apartado = await tx.stockReservation.findMany({ where: { orderId: id, variantId: l.variantId, status: "active" }, orderBy: { createdAt: "asc" }, select: { id: true, warehouseId: true, quantity: true } });
        for (const a of apartado) {
          if (quedan <= 0) break;
          const toma = Math.min(a.quantity, quedan);
          // Primero deja de estar apartado y después sale: así el almacén nunca queda con más apartado que género.
          await tx.$executeRaw`UPDATE stock_items SET reserved = GREATEST(reserved - ${toma}, 0), updated_at = now() WHERE variant_id = ${l.variantId}::uuid AND warehouse_id = ${a.warehouseId}::uuid`;
          await this.existencias.mover(tx, quien, { tiendaId, almacenId: a.warehouseId, varianteId: l.variantId, cantidad: -toma, motivo: "sale", nota: "Pedido " + nombre, referencia: { tipo: "pedido", id } });
          await tx.stockReservation.update({ where: { id: a.id }, data: toma === a.quantity ? { status: "consumed", updatedAt: ahora } : { quantity: a.quantity - toma, updatedAt: ahora } });
          almacenes.add(a.warehouseId);
          quedan -= toma;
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
    await anunciar(tx, quien, "order.paid", "order", pedido.id, { number: Number(pedido.number) }, tiendaId);
  }
  /**
   * Empieza el cobro de un pedido con una forma de pago de la tienda. El pago de prueba se cobra al momento; la transferencia y el
   * contra reembolso quedan a la espera hasta que se confirma que el dinero ha llegado. Los proveedores de tarjeta aún no están conectados.
   */
  async cobrar(quien: Quien, tiendaId: string, id: string, formaId: string, clave: string | undefined) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const pedido = await tx.order.findFirst({ where: { id, storeId: tiendaId }, select: { id: true, status: true, paymentStatus: true, fulfillmentStatus: true, number: true, total: true, currency: true } });
      if (!pedido) throw noEncontrado("Ese pedido");
      if (pedido.status === "cancelled") throw choca("Ese pedido está cancelado");
      if (pedido.paymentStatus !== "unpaid" && pedido.paymentStatus !== "failed") throw choca("Ese pedido ya está cobrado");
      if (await tx.payment.findFirst({ where: { orderId: id, status: "pending" }, select: { id: true } })) throw choca("Ese pedido ya tiene un cobro a la espera", "Confirma que ha llegado el dinero, o cancela el pedido.");
      const forma = await tx.paymentMethod.findFirst({ where: { id: formaId, storeId: tiendaId }, select: { id: true, provider: true, displayName: true, isEnabled: true } });
      if (!forma) throw noValido([{ field: "paymentMethodId", message: "Esa forma de pago no existe en esta tienda" }]);
      if (!forma.isEnabled) throw noValido([{ field: "paymentMethodId", message: `«${forma.displayName}» está desactivada en esta tienda` }]);
      if (!PROVEEDORES[forma.provider]) throw noValido([{ field: "paymentMethodId", message: `«${forma.displayName}» todavía no está conectada: no se puede cobrar con ella` }]);
      const alMomento = forma.provider === "prueba", ahora = new Date();
      const g = await tx.payment.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, orderId: id, paymentMethodId: forma.id, provider: forma.provider, methodType: forma.provider, amount: pedido.total, currency: pedido.currency,
        idempotencyKey: clave ? `${id}:${clave}` : randomUUID(), status: alMomento ? "captured" : "pending", ...(alMomento ? { authorizedAt: ahora, capturedAt: ahora } : {}) }, select: PAGO });
      if (alMomento) await this.darPorCobrado(tx, quien, tiendaId, pedido, forma.displayName);
      return this.verPago(g);
    });
  }
  /** Confirma que el dinero de un cobro a la espera (transferencia, contra reembolso) ha llegado. */
  async confirmar(quien: Quien, tiendaId: string, pagoId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await tx.$queryRaw`SELECT id FROM payments WHERE id = ${pagoId}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const g = await tx.payment.findFirst({ where: { id: pagoId, storeId: tiendaId }, select: { ...PAGO, orderId: true } });
      if (!g) throw noEncontrado("Ese cobro");
      if (g.status === "captured") { const { orderId: _pedido, ...igual } = g; return this.verPago(igual); }
      if (g.status !== "pending") throw choca("Ese cobro ya no está a la espera", g.status === "cancelled" ? "Se anuló al cancelar el pedido." : undefined);
      const pedido = await tx.order.findFirst({ where: { id: g.orderId }, select: { id: true, status: true, fulfillmentStatus: true, number: true } });
      const ahora = new Date();
      const { orderId: _pedido, ...hecho } = await tx.payment.update({ where: { id: pagoId }, data: { status: "captured", authorizedAt: ahora, capturedAt: ahora, updatedAt: ahora }, select: { ...PAGO, orderId: true } });
      await this.darPorCobrado(tx, quien, tiendaId, pedido!, g.paymentMethod?.displayName ?? g.provider);
      return this.verPago(hecho);
    });
  }

  /**
   * Apunta que se ha devuelto al cliente el dinero de un cobro, entero. Con el pago de prueba no se mueve nada; con transferencia
   * o contra reembolso, el dinero lo devuelve quien lleva la tienda y aquí queda constancia. Solo antes de que el pedido salga:
   * después es una devolución de género, que va por otro camino.
   */
  async devolver(quien: Quien, tiendaId: string, pagoId: string, motivo: string | null, clave: string | undefined) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await tx.$queryRaw`SELECT id FROM payments WHERE id = ${pagoId}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const g = await tx.payment.findFirst({ where: { id: pagoId, storeId: tiendaId }, select: { id: true, status: true, amount: true, currency: true, provider: true, orderId: true, paymentMethod: { select: { displayName: true } }, refunds: { where: { status: "succeeded" }, select: { id: true } } } });
      if (!g) throw noEncontrado("Ese cobro");
      if (g.refunds.length === 0) {
        if (g.status !== "captured") throw choca("Ese cobro no llegó a cobrarse", "No hay dinero que devolver.");
        const pedido = await tx.order.findFirst({ where: { id: g.orderId }, select: { status: true, fulfillmentStatus: true, number: true } });
        if (pedido!.fulfillmentStatus !== "unfulfilled") throw choca("Ese pedido ya ha salido", "Devolver el dinero de algo ya entregado es una devolución de género.");
        await tx.refund.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, paymentId: g.id, orderId: g.orderId, createdById: quien.usuarioId, amount: g.amount, currency: g.currency, reason: motivo, status: "succeeded", idempotencyKey: clave ? `${pagoId}:${clave}` : randomUUID() } });
        await tx.order.update({ where: { id: g.orderId }, data: { paymentStatus: "refunded", updatedAt: new Date() } });
        await this.apuntar(tx, quien, tiendaId, g.orderId, pedido!.status, "refunded", motivo);
        await this.facturas.rectificar(tx, quien, tiendaId, g.orderId, { todo: true }, motivo);
        await this.archivos.anularEnlaces(tx, g.orderId);
        await anotar(tx, quien, "pedido.devolver", "pedido", g.orderId, { numero: Number(pedido!.number), forma: g.paymentMethod?.displayName ?? g.provider }, tiendaId);
        await anunciar(tx, quien, "order.refunded", "order", g.orderId, { number: Number(pedido!.number) }, tiendaId);
      }
      return this.verPago((await tx.payment.findFirst({ where: { id: pagoId }, select: PAGO }))!);
    });
  }

  /**
   * Apunta una devolución de género ya entregado: lo que vuelve entra otra vez en el almacén (si está para venderse) y, si se pide,
   * queda apuntado que se ha devuelto al cliente el importe de esas unidades. Los gastos de envío no se devuelven. ZOCO no mueve el dinero.
   */
  async devolverGenero(quien: Quien, tiendaId: string, id: string, datos: { items: { orderItemId: string; quantity: number; restock?: boolean }[]; reason?: string | null; refund: boolean }, clave: string | undefined) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const p = await tx.order.findFirst({ where: { id, storeId: tiendaId }, select: { status: true, paymentStatus: true, fulfillmentStatus: true, number: true, currency: true } });
      if (!p) throw noEncontrado("Ese pedido");
      if (p.fulfillmentStatus === "unfulfilled") throw choca("Ese pedido todavía no ha salido", "Si no sigue adelante, devuelve el dinero y cancélalo.");
      const lineas = await tx.orderItem.findMany({ where: { orderId: id }, select: { id: true, variantId: true, quantity: true, total: true, productTitle: true, variantTitle: true, delivery: true,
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
        if (d.restock === false || l.delivery !== "shipped" || !l.variantId || !l.variant || l.variant.deletedAt || !l.variant.trackInventory || !almacen) continue;
        await this.existencias.mover(tx, quien, { tiendaId, almacenId: almacen, varianteId: l.variantId, cantidad: d.quantity, motivo: "return", nota: "Devolución del pedido " + nombre, referencia: { tipo: "devolucion", id: dev.id } });
      }

      // El dinero: el importe de las unidades devueltas, sin pasar nunca de lo que queda cobrado.
      let devueltoAhora = 0;
      if (datos.refund) {
        const cobro = await tx.payment.findFirst({ where: { orderId: id, status: "captured" }, orderBy: { createdAt: "asc" }, select: { id: true, amount: true, refunds: { where: { status: "succeeded" }, select: { amount: true } } } });
        if (!cobro) throw noValido([{ field: "refund", message: "Este pedido no está cobrado: no hay dinero que devolver" }]);
        const queda = centimos(cobro.amount) - cobro.refunds.reduce((n, x) => n + centimos(x.amount), 0);
        devueltoAhora = Math.min(queda, datos.items.reduce((n, d) => { const l = lineas.find((x) => x.id === d.orderItemId)!; return n + Math.round((centimos(l.total) * d.quantity) / l.quantity); }, 0));
        if (devueltoAhora > 0) {
          await tx.refund.create({ data: { ...base, paymentId: cobro.id, orderId: id, returnId: dev.id, createdById: quien.usuarioId, amount: euros(devueltoAhora), currency: p.currency, reason: datos.reason ?? null, status: "succeeded", idempotencyKey: clave ? `${dev.id}:${clave}` : randomUUID() } });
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
