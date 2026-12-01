// ZOCO · Facturas: se emiten solas al cobrar un pedido, y las rectificativas al devolver dinero.
// Una factura no se modifica nunca: la base de datos solo deja leerlas y añadirlas. Cada factura guarda su propia copia
// de los datos del vendedor y del comprador, así que cambiar esos datos después no altera ninguna factura ya emitida.
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { choca, noEncontrado } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio, pais as nombreDePais } from "../tiendas/tiendas.servicio.js";
import { completos, faltan, type DatosFiscales } from "./fiscal.js";

type Decimal = { toFixed(n: number): string };
/** Una línea de factura. Los importes van en texto con dos decimales; en una rectificativa son negativos. */
export interface LineaDeFactura { orderItemId: string | null; description: string; sku: string | null; quantity: number; unitPrice: string; taxRate: string; base: string; tax: string; total: string;
  /** Lo rebajado en la línea (en la misma forma que el precio), si tuvo descuento. La base y el impuesto ya van sobre lo rebajado. */
  discount?: string }
const centimos = (importe: string | Decimal): number => Math.round(Number(typeof importe === "string" ? importe : importe.toFixed(2)) * 100);
const euros = (c: number): string => (c / 100).toFixed(2);
const FACTURA = { id: true, kind: true, series: true, number: true, issuedAt: true, currency: true, subtotal: true, taxTotal: true, total: true, seller: true, buyer: true, lines: true, reason: true,
  orderId: true, rectifiesId: true, order: { select: { number: true } }, rectifies: { select: { series: true, number: true } } } as const;
type Fila = { series: string; number: bigint; subtotal: Decimal; taxTotal: Decimal; total: Decimal; lines: unknown; order: { number: bigint }; rectifies: { series: string; number: bigint } | null };
/** Cómo se escribe el número de una factura: serie y número con cuatro cifras, por ejemplo «BS-2026-0001». */
export const numeroDeFactura = (serie: string, numero: bigint | number): string => `${serie}-${String(numero).padStart(4, "0")}`;

@Injectable()
export class FacturasServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio) {}

  private ver<F extends Fila>({ order, rectifies, number, subtotal, taxTotal, total, lines, ...f }: F) {
    const lineas = lines as LineaDeFactura[];
    // El desglose por tipo de impuesto que la ley pide en cada factura.
    const tipos = [...new Set(lineas.map((l) => l.taxRate))].sort((a, b) => Number(b) - Number(a));
    const taxes = tipos.map((rate) => ({ rate, base: euros(lineas.filter((l) => l.taxRate === rate).reduce((n, l) => n + centimos(l.base), 0)), tax: euros(lineas.filter((l) => l.taxRate === rate).reduce((n, l) => n + centimos(l.tax), 0)) }));
    return { ...f, number: Number(number), name: numeroDeFactura(f.series, number), orderName: "#" + String(order.number), rectifiesName: rectifies ? numeroDeFactura(rectifies.series, rectifies.number) : null,
      subtotal: subtotal.toFixed(2), taxTotal: taxTotal.toFixed(2), total: total.toFixed(2), lines: lineas, taxes };
  }

  // ───────────── Quién factura ─────────────
  /** Los datos fiscales con los que factura una tienda: los suyos propios si los tiene completos, o los de la organización. */
  async emisor(tx: Tx, quien: Quien, tiendaId: string): Promise<{ datos: DatosFiscales | null; propios: boolean; faltan: string[]; prefijo: string | null }> {
    const [org, ajustes] = await Promise.all([
      tx.organization.findUnique({ where: { id: quien.organizacionId! }, select: { billing: true } }),
      tx.storeSettings.findUnique({ where: { storeId: tiendaId }, select: { billing: true } }),
    ]);
    const deTienda = (ajustes?.billing ?? {}) as { prefix?: string; own?: DatosFiscales };
    if (deTienda.own) return { datos: completos(deTienda.own) ? deTienda.own : null, propios: true, faltan: faltan(deTienda.own), prefijo: deTienda.prefix ?? null };
    const deOrg = (org?.billing ?? {}) as Partial<DatosFiscales>;
    return { datos: completos(deOrg) ? deOrg : null, propios: false, faltan: faltan(deOrg), prefijo: deTienda.prefix ?? null };
  }
  /** Si la tienda puede facturar ya, y si no, qué le falta. */
  async listo(tx: Tx, quien: Quien, tiendaId: string) {
    const e = await this.emisor(tx, quien, tiendaId);
    return { ready: e.datos !== null, missing: e.faltan, ownData: e.propios };
  }

  /**
   * El prefijo de las facturas de una tienda. Si no tiene, se le pone uno la primera vez que factura: las iniciales de su nombre
   * (por ejemplo «BS» para Bici Sur), con un número detrás si otra tienda de la organización ya lo usa. Desde entonces no cambia.
   */
  private async prefijo(tx: Tx, quien: Quien, tienda: { id: string; name: string }, actual: string | null): Promise<string> {
    if (actual) return actual;
    const palabras = tienda.name.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
    let base = palabras.slice(0, 3).map((p) => p[0]).join("");
    if (base.length < 2) base = (palabras[0] ?? "T").slice(0, 3);
    const usados = new Set((await tx.storeSettings.findMany({ where: { organizationId: quien.organizacionId!, storeId: { not: tienda.id } }, select: { billing: true } }))
      .map((a) => (a.billing as { prefix?: string }).prefix).filter(Boolean));
    let elegido = base, n = 2;
    while (usados.has(elegido)) elegido = `${base}${n++}`;
    const antes = await tx.storeSettings.findUnique({ where: { storeId: tienda.id }, select: { billing: true } });
    const billing = { ...((antes?.billing ?? {}) as object), prefix: elegido };
    await tx.storeSettings.upsert({ where: { storeId: tienda.id }, create: { organizationId: quien.organizacionId!, storeId: tienda.id, billing }, update: { billing, updatedAt: new Date() } });
    return elegido;
  }
  /** El siguiente número de una serie. Se pide turno para que dos facturas a la vez no cojan el mismo. */
  private async siguiente(tx: Tx, quien: Quien, serie: string): Promise<bigint> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"zoco.factura." + quien.organizacionId! + "." + serie}))`;
    const ultima = await tx.invoice.findFirst({ where: { organizationId: quien.organizacionId!, series: serie }, orderBy: { number: "desc" }, select: { number: true } });
    return (ultima?.number ?? 0n) + 1n;
  }
  private async serie(tx: Tx, quien: Quien, tiendaId: string, rectificativa: boolean, prefijoActual: string | null) {
    const t = await tx.store.findUniqueOrThrow({ where: { id: tiendaId }, select: { id: true, name: true, timezone: true } });
    const prefijo = await this.prefijo(tx, quien, t, prefijoActual);
    const anio = new Intl.DateTimeFormat("en-CA", { timeZone: t.timezone, year: "numeric" }).format(new Date());
    return { serie: `${rectificativa ? "R-" : ""}${prefijo}-${anio}`, nombreDeTienda: t.name };
  }

  // ───────────── Emitir ─────────────
  /**
   * Emite la factura de un pedido cobrado. Se llama sola al cobrar. Si faltan los datos fiscales no emite nada y devuelve null:
   * el pedido queda cobrado igualmente y la factura se puede emitir a mano cuando estén los datos.
   */
  async emitir(tx: Tx, quien: Quien, tiendaId: string, pedidoId: string) {
    const e = await this.emisor(tx, quien, tiendaId);
    if (!e.datos) return null;
    if (await tx.invoice.findFirst({ where: { orderId: pedidoId, kind: "invoice" }, select: { id: true } })) return null;
    const p = await tx.order.findUniqueOrThrow({ where: { id: pedidoId }, select: { number: true, email: true, currency: true, pricesIncludeTax: true, shippingTotal: true, shippingMethodName: true, taxTotal: true,
      customer: { select: { firstName: true, lastName: true, anonymizedAt: true } },
      orderItems: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, productTitle: true, variantTitle: true, sku: true, quantity: true, unitPrice: true, taxRate: true, taxAmount: true, total: true, discountAmount: true } },
      orderAddresses: { select: { kind: true, name: true, company: true, taxId: true, line1: true, line2: true, city: true, region: true, postalCode: true, country: true } } } });

    const lineas: LineaDeFactura[] = p.orderItems.map((l) => ({ orderItemId: l.id, description: l.variantTitle ? `${l.productTitle} · ${l.variantTitle}` : l.productTitle, sku: l.sku, quantity: l.quantity,
      unitPrice: l.unitPrice.toFixed(2), taxRate: l.taxRate.toFixed(4), base: euros(centimos(l.total) - centimos(l.taxAmount)), tax: l.taxAmount.toFixed(2), total: l.total.toFixed(2),
      ...(centimos(l.discountAmount) > 0 ? { discount: l.discountAmount.toFixed(2) } : {}) }));
    // Los gastos de envío: una línea por cada tipo de impuesto del pedido, repartida como se repartió su impuesto al crearlo.
    const portes = centimos(p.shippingTotal);
    if (portes > 0) {
      const impuestoDelEnvio = centimos(p.taxTotal) - p.orderItems.reduce((n, l) => n + centimos(l.taxAmount), 0);
      const pesos = new Map<string, number>();
      for (const l of p.orderItems) pesos.set(l.taxRate.toFixed(4), (pesos.get(l.taxRate.toFixed(4)) ?? 0) + centimos(l.unitPrice) * l.quantity);
      const tipos = [...pesos.entries()], peso = tipos.reduce((n, [, w]) => n + w, 0);
      let quedaImporte = portes, quedaImpuesto = impuestoDelEnvio;
      tipos.forEach(([tipo, w], i) => {
        const ultimo = i === tipos.length - 1;
        const importe = ultimo ? quedaImporte : Math.round((portes * w) / peso), impuesto = ultimo ? quedaImpuesto : Math.round((impuestoDelEnvio * w) / peso);
        quedaImporte -= importe; quedaImpuesto -= impuesto;
        const total = p.pricesIncludeTax ? importe : importe + impuesto;
        lineas.push({ orderItemId: null, description: `Gastos de envío${p.shippingMethodName ? `: ${p.shippingMethodName}` : ""}`, sku: null, quantity: 1, unitPrice: euros(importe), taxRate: tipo, base: euros(total - impuesto), tax: euros(impuesto), total: euros(total) });
      });
    }
    const d = p.orderAddresses.find((x) => x.kind === "billing") ?? p.orderAddresses.find((x) => x.kind === "shipping") ?? null;
    const nombre = p.customer && !p.customer.anonymizedAt ? [p.customer.firstName, p.customer.lastName].filter(Boolean).join(" ") : "";
    const buyer = d ? { name: d.company || d.name, taxId: d.taxId, line1: d.line1, line2: d.line2, postalCode: d.postalCode, city: d.city, region: d.region, country: d.country, countryName: nombreDePais(d.country) ?? d.country, email: p.email }
      : { name: nombre || null, taxId: null, email: p.email };
    const { serie, nombreDeTienda } = await this.serie(tx, quien, tiendaId, false, e.prefijo);
    const suma = (campo: "base" | "tax" | "total") => euros(lineas.reduce((n, l) => n + centimos(l[campo]), 0));
    const f = await tx.invoice.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, orderId: pedidoId, kind: "invoice", series: serie, number: await this.siguiente(tx, quien, serie), currency: p.currency,
      subtotal: suma("base"), taxTotal: suma("tax"), total: suma("total"), seller: { ...e.datos, countryName: nombreDePais(e.datos.country) ?? e.datos.country, storeName: nombreDeTienda }, buyer, lines: lineas as object[] }, select: FACTURA });
    await anotar(tx, quien, "factura.emitir", "factura", f.id, { numero: numeroDeFactura(f.series, f.number), pedido: Number(p.number) }, tiendaId);
    return this.ver(f);
  }

  /**
   * Emite la rectificativa de la factura de un pedido cuando se devuelve dinero: entera si se anula la venta, o solo las unidades
   * devueltas, por el importe devuelto. Si el pedido no tenía factura, no hay nada que rectificar.
   */
  async rectificar(tx: Tx, quien: Quien, tiendaId: string, pedidoId: string, que: { todo: true } | { unidades: { orderItemId: string; quantity: number }[]; importe: number }, motivo: string | null) {
    const original = await tx.invoice.findFirst({ where: { orderId: pedidoId, kind: "invoice" }, orderBy: { createdAt: "desc" }, select: { id: true, seller: true, buyer: true, lines: true, currency: true, series: true, number: true } });
    if (!original) return null;
    const lineas = original.lines as unknown as LineaDeFactura[];
    const negativa = (l: LineaDeFactura, cantidad: number, total: number, impuesto: number): LineaDeFactura => ({ ...l, quantity: -cantidad, base: euros(-(total - impuesto)), tax: euros(-impuesto), total: euros(-total) });
    let nuevas: LineaDeFactura[];
    if ("todo" in que) nuevas = lineas.map((l) => negativa(l, l.quantity, centimos(l.total), centimos(l.tax)));
    else {
      const partes = que.unidades.flatMap((u) => {
        const l = lineas.find((x) => x.orderItemId === u.orderItemId);
        return l ? [{ l, cantidad: u.quantity, total: Math.round((centimos(l.total) * u.quantity) / l.quantity), impuesto: Math.round((centimos(l.tax) * u.quantity) / l.quantity) }] : [];
      });
      // Si lo devuelto es menos que lo que valen esas unidades (porque ya se había devuelto algo antes), se ajusta en proporción.
      const suma = partes.reduce((n, x) => n + x.total, 0);
      if (suma > 0 && suma !== que.importe) {
        let queda = que.importe;
        partes.forEach((x, i) => {
          const total = i === partes.length - 1 ? queda : Math.round((x.total * que.importe) / suma);
          x.impuesto = Math.round((x.impuesto * total) / (x.total || 1)); x.total = total; queda -= total;
        });
      }
      nuevas = partes.map((x) => negativa(x.l, x.cantidad, x.total, x.impuesto));
    }
    if (nuevas.length === 0) return null;
    const e = await this.emisor(tx, quien, tiendaId);
    const { serie } = await this.serie(tx, quien, tiendaId, true, e.prefijo);
    const suma = (campo: "base" | "tax" | "total") => euros(nuevas.reduce((n, l) => n + centimos(l[campo]), 0));
    const motivoEscrito = motivo ? `${"todo" in que ? "Anulación de la venta" : "Devolución de productos"}: ${motivo}` : "todo" in que ? "Anulación de la venta" : "Devolución de productos";
    const f = await tx.invoice.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, orderId: pedidoId, rectifiesId: original.id, kind: "credit_note", series: serie, number: await this.siguiente(tx, quien, serie),
      currency: original.currency, subtotal: suma("base"), taxTotal: suma("tax"), total: suma("total"), seller: original.seller as object, buyer: original.buyer as object, lines: nuevas as object[], reason: motivoEscrito }, select: FACTURA });
    await anotar(tx, quien, "factura.rectificar", "factura", f.id, { numero: numeroDeFactura(f.series, f.number), rectifica: numeroDeFactura(original.series, original.number) }, tiendaId);
    return this.ver(f);
  }

  /** Emite a mano la factura de un pedido cobrado que se quedó sin ella (por ejemplo, porque al cobrarlo faltaban los datos fiscales). */
  async emitirAMano(quien: Quien, tiendaId: string, pedidoId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${pedidoId}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const p = await tx.order.findFirst({ where: { id: pedidoId, storeId: tiendaId }, select: { paymentStatus: true, status: true } });
      if (!p) throw noEncontrado("Ese pedido");
      if (await tx.invoice.findFirst({ where: { orderId: pedidoId, kind: "invoice" }, select: { id: true } })) throw choca("Ese pedido ya tiene factura");
      if (p.paymentStatus !== "paid" && p.paymentStatus !== "partially_refunded") throw choca("Ese pedido no está cobrado", "La factura se emite cuando el pedido está cobrado.");
      const e = await this.emisor(tx, quien, tiendaId);
      if (!e.datos) throw choca("Faltan los datos fiscales", `Para facturar falta ${e.faltan.join(", ")}. ${e.propios ? "Complétalos en los ajustes de la tienda." : "Complétalos en Configuración, apartado Organización."}`);
      return (await this.emitir(tx, quien, tiendaId, pedidoId))!;
    });
  }

  // ───────────── Consultar ─────────────
  async dePedido(quien: Quien, tiendaId: string, pedidoId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      if (!(await tx.order.findFirst({ where: { id: pedidoId, storeId: tiendaId }, select: { id: true } }))) throw noEncontrado("Ese pedido");
      return { data: (await tx.invoice.findMany({ where: { orderId: pedidoId }, orderBy: [{ issuedAt: "asc" }, { id: "asc" }], select: FACTURA })).map((f) => this.ver(f)) };
    });
  }
  async deTienda(quien: Quien, tiendaId: string, pagina: Pagina, clase?: "invoice" | "credit_note") {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const filas = await tx.invoice.findMany({ where: { storeId: tiendaId, ...(clase ? { kind: clase } : {}) }, orderBy: [{ issuedAt: "desc" }, { id: "desc" }], ...trozo(pagina), select: FACTURA });
      return enPagina(filas.map((f) => this.ver(f)), pagina);
    });
  }
  async una(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const f = await tx.invoice.findFirst({ where: { id, storeId: tiendaId }, select: FACTURA });
      if (!f) throw noEncontrado("Esa factura");
      return this.ver(f);
    });
  }
  /** Para la ficha del pedido: sus facturas en corto y si la tienda puede facturar. */
  async resumen(tx: Tx, quien: Quien, tiendaId: string, pedidoId: string) {
    const [facturas, listo] = await Promise.all([
      tx.invoice.findMany({ where: { orderId: pedidoId }, orderBy: [{ issuedAt: "asc" }, { id: "asc" }], select: { id: true, kind: true, series: true, number: true, issuedAt: true, total: true } }),
      this.listo(tx, quien, tiendaId),
    ]);
    return { invoices: facturas.map(({ series, number, total, ...f }) => ({ ...f, name: numeroDeFactura(series, number), total: total.toFixed(2) })), invoicing: listo };
  }
}
