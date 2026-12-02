// ZOCO · Tarjetas regalo de cada tienda: saldo para gastar en ella. Del código solo se guarda la huella y sus cuatro últimos
// caracteres; el código entero se enseña una sola vez, al crear la tarjeta. Cada carga y cada gasto queda apuntado como movimiento.
import { Inject, Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { createHmac, hkdfSync, randomInt } from "node:crypto";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, anunciar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { cifrar, descifrar } from "../nucleo/criptografia.js";
import { choca, noEncontrado, noValido } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio } from "../tiendas/tiendas.servicio.js";

/** Letras y números que no se confunden al leerlos o dictarlos: sin 0 ni O, sin 1 ni I ni L. */
const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LARGO = 16, MAXIMO = 5_000;
export interface DatosDeTarjeta { amount: string; expiresAt?: Date | null; customerId?: string | null; note?: string | null }
export type EstadoDeTarjeta = "active" | "used_up" | "expired" | "disabled";

/** El código tal como lo escribe alguien (con guiones, espacios o minúsculas), dejado en sus letras y números. */
export const limpiarCodigo = (codigo: string): string => codigo.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** El código como se enseña: de cuatro en cuatro. */
export const conGuiones = (codigo: string): string => codigo.match(/.{1,4}/g)!.join("-");
export function nuevoCodigo(): string {
  let c = "";
  for (let i = 0; i < LARGO; i++) c += LETRAS[randomInt(LETRAS.length)];
  return c;
}
/** En qué está una tarjeta ahora mismo. Anulada gana a caducada, y caducada a gastada. */
export function estadoDe(t: { disabledAt: Date | null; expiresAt: Date | null; balanceAmount: { toFixed(n: number): string } }, ahora = new Date()): EstadoDeTarjeta {
  if (t.disabledAt) return "disabled";
  if (t.expiresAt && t.expiresAt <= ahora) return "expired";
  if (Number(t.balanceAmount.toFixed(2)) <= 0) return "used_up";
  return "active";
}

const TARJETA = {
  id: true, codeLast4: true, currency: true, initialAmount: true, balanceAmount: true, expiresAt: true, disabledAt: true, note: true, createdAt: true, updatedAt: true,
  customer: { select: { id: true, email: true, firstName: true, lastName: true, anonymizedAt: true } },
} as const;
type Fila = { id: string; codeLast4: string; currency: string; initialAmount: { toFixed(n: number): string }; balanceAmount: { toFixed(n: number): string }; expiresAt: Date | null; disabledAt: Date | null;
  note: string | null; createdAt: Date; updatedAt: Date; customer: { id: string; email: string; firstName: string | null; lastName: string | null; anonymizedAt: Date | null } | null };

@Injectable()
export class TarjetasServicio {
  private readonly clave: Buffer;
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio, @Inject(CONFIGURACION) private readonly cfg: Configuracion) {
    this.clave = Buffer.from(hkdfSync("sha256", cfg.secreto, "zoco", "tarjeta-regalo", 32));
  }

  // ───────────── Canjear: lo usan la cesta y los pedidos, dentro de su propia transacción ─────────────
  /** La tarjeta de un código, si existe en esta tienda. */
  porCodigo(tx: Tx, tiendaId: string, codigo: string) {
    return tx.giftCard.findFirst({ where: { codeHash: this.huella(tiendaId, codigo), storeId: tiendaId }, select: { id: true, codeLast4: true, currency: true, balanceAmount: true, expiresAt: true, disabledAt: true } });
  }
  /** Por qué una tarjeta no vale ahora mismo para pagar, o nada si vale. */
  motivo(t: { disabledAt: Date | null; expiresAt: Date | null; balanceAmount: { toFixed(n: number): string }; currency: string }, moneda: string): string | null {
    const estado = estadoDe(t);
    if (estado === "disabled") return "Esa tarjeta regalo está anulada";
    if (estado === "expired") return "Esa tarjeta regalo ha caducado";
    if (estado === "used_up") return "A esa tarjeta regalo ya no le queda saldo";
    return t.currency === moneda ? null : "Esa tarjeta regalo es de otra moneda";
  }
  /**
   * Gasta saldo de una tarjeta en un pedido: como mucho «hasta» céntimos, y nunca más de lo que le queda. Devuelve lo gastado.
   * La fila se bloquea, así dos compras a la vez con la misma tarjeta no gastan el mismo saldo.
   */
  async gastar(tx: Tx, quien: Quien, tiendaId: string, tarjetaId: string, pedido: { id: string; number: bigint }, hasta: number): Promise<number> {
    await tx.$queryRaw`SELECT id FROM gift_cards WHERE id = ${tarjetaId}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
    const t = await tx.giftCard.findFirst({ where: { id: tarjetaId, storeId: tiendaId }, select: { id: true, currency: true, balanceAmount: true, expiresAt: true, disabledAt: true, codeLast4: true } });
    if (!t) throw noEncontrado("Esa tarjeta regalo");
    if (estadoDe(t) !== "active") throw noValido([{ field: "giftCard", message: this.motivo(t, t.currency) ?? "Esa tarjeta regalo no vale" }], "La tarjeta regalo no vale para este pedido");
    const saldo = Math.round(Number(t.balanceAmount.toFixed(2)) * 100), gasto = Math.min(saldo, hasta);
    if (gasto <= 0) return 0;
    const ahora = new Date();
    await tx.giftCard.update({ where: { id: t.id }, data: { balanceAmount: ((saldo - gasto) / 100).toFixed(2), updatedAt: ahora } });
    await tx.giftCardTransaction.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, giftCardId: t.id, orderId: pedido.id, amount: (-gasto / 100).toFixed(2), note: `Pedido #${pedido.number}` } });
    await anunciar(tx, quien, "gift_card.redeemed", "gift_card", t.id, { orderNumber: Number(pedido.number), amount: (gasto / 100).toFixed(2) }, tiendaId);
    return gasto;
  }
  /** Cuánto de lo que pagó la tarjeta en un pedido sigue gastado (lo pagado menos lo ya devuelto a la tarjeta), en céntimos. */
  async gastadoEn(tx: Tx, pedidoId: string): Promise<number> {
    const m = await tx.giftCardTransaction.aggregate({ where: { orderId: pedidoId }, _sum: { amount: true } });
    return Math.max(0, -Math.round(Number((m._sum.amount ?? 0).toFixed(2)) * 100));
  }
  /**
   * Devuelve a la tarjeta saldo gastado en un pedido (al cancelarlo o al devolver el dinero): como mucho «hasta» céntimos y nunca
   * más de lo que sigue gastado. Vuelve aunque la tarjeta esté anulada o caducada: el saldo es suyo, y quien lleva la tienda decide.
   */
  async reponer(tx: Tx, quien: Quien, tiendaId: string, pedido: { id: string; number: bigint }, hasta: number, nota: string, devolucionId: string | null = null): Promise<number> {
    const p = await tx.order.findFirst({ where: { id: pedido.id, storeId: tiendaId }, select: { giftCardId: true } });
    if (!p?.giftCardId) return 0;
    await tx.$queryRaw`SELECT id FROM gift_cards WHERE id = ${p.giftCardId}::uuid FOR UPDATE`;
    const vuelve = Math.min(hasta, await this.gastadoEn(tx, pedido.id));
    if (vuelve <= 0) return 0;
    const t = await tx.giftCard.findFirstOrThrow({ where: { id: p.giftCardId }, select: { balanceAmount: true, initialAmount: true } });
    const saldo = Math.min(Math.round(Number(t.initialAmount.toFixed(2)) * 100), Math.round(Number(t.balanceAmount.toFixed(2)) * 100) + vuelve);
    await tx.giftCard.update({ where: { id: p.giftCardId }, data: { balanceAmount: (saldo / 100).toFixed(2), updatedAt: new Date() } });
    await tx.giftCardTransaction.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, giftCardId: p.giftCardId, orderId: pedido.id, returnId: devolucionId, amount: (vuelve / 100).toFixed(2), note: nota } });
    return vuelve;
  }

  // ───────────── Vender: las tarjetas que salen de un pedido cobrado ─────────────
  /**
   * Crea las tarjetas de un pedido recién cobrado: una por cada unidad de cada producto «tarjeta regalo», con su precio como saldo.
   * Su código se guarda cifrado para poder enseñárselo a quien la ha comprado en la página de su pedido. No repite las ya creadas.
   */
  async emitir(tx: Tx, quien: Quien, tiendaId: string, pedidoId: string): Promise<number> {
    const p = await tx.order.findFirstOrThrow({ where: { id: pedidoId, storeId: tiendaId }, select: { customerId: true, currency: true, number: true,
      orderItems: { where: { isGiftCard: true }, select: { id: true, quantity: true, total: true, _count: { select: { giftCards: true } } } } } });
    let creadas = 0;
    for (const l of p.orderItems) {
      const saldo = (Math.round((Number(l.total.toFixed(2)) * 100) / l.quantity) / 100).toFixed(2);
      for (let n = l._count.giftCards; n < l.quantity; n++) {
        const codigo = nuevoCodigo(), base = { organizationId: quien.organizacionId!, storeId: tiendaId };
        const t = await tx.giftCard.create({ data: { ...base, codeHash: this.huella(tiendaId, codigo), codeLast4: codigo.slice(-4), codeEncrypted: cifrar(this.cfg.secreto, codigo), currency: p.currency,
          initialAmount: saldo, balanceAmount: saldo, customerId: p.customerId, orderItemId: l.id, note: `Comprada en el pedido #${p.number}` }, select: { id: true } });
        await tx.giftCardTransaction.create({ data: { ...base, giftCardId: t.id, amount: saldo, note: `Saldo inicial (pedido #${p.number})` } });
        creadas++;
      }
    }
    return creadas;
  }
  /** Las tarjetas compradas en un pedido, con su código, para enseñárselas a quien las compró. Las anuladas salen sin código. */
  async dePedido(tx: Tx, pedidoId: string) {
    const filas = await tx.giftCard.findMany({ where: { orderItem: { orderId: pedidoId } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { codeEncrypted: true, codeLast4: true, initialAmount: true, balanceAmount: true, expiresAt: true, disabledAt: true, currency: true } });
    return filas.map((t) => ({ code: t.disabledAt || !t.codeEncrypted ? null : conGuiones(descifrar(this.cfg.secreto, t.codeEncrypted)), last4: t.codeLast4, amount: t.initialAmount.toFixed(2), balance: t.balanceAmount.toFixed(2),
      status: estadoDe(t), expiresAt: t.expiresAt }));
  }
  /**
   * Al devolver entero un pedido que vendió tarjetas, esas tarjetas dejan de valer. Si alguna ya se ha gastado, no se puede: el
   * dinero de esa tarjeta ya está en otro pedido.
   */
  async anularLasDe(tx: Tx, pedidoId: string): Promise<void> {
    const filas = await tx.giftCard.findMany({ where: { orderItem: { orderId: pedidoId }, disabledAt: null }, select: { id: true, initialAmount: true, balanceAmount: true, codeLast4: true } });
    const gastada = filas.find((t) => t.balanceAmount.toFixed(2) !== t.initialAmount.toFixed(2));
    if (gastada) throw choca("Una tarjeta regalo de este pedido ya se ha usado", `La que termina en ${gastada.codeLast4} ya ha pagado parte de otro pedido. Anúlala a mano en «Tarjetas regalo» si procede y devuelve solo lo que corresponda.`);
    if (filas.length) await tx.giftCard.updateMany({ where: { id: { in: filas.map((t) => t.id) } }, data: { disabledAt: new Date(), updatedAt: new Date() } });
  }

  /** La huella lleva el secreto de la instalación y la tienda: quien leyera la base de datos no podría sacar ni probar códigos, y un código solo vale en su tienda. */
  huella(tiendaId: string, codigo: string): string {
    return createHmac("sha256", this.clave).update(`${tiendaId}|${limpiarCodigo(codigo)}`).digest("hex");
  }

  private ver(t: Fila) {
    return {
      id: t.id, last4: t.codeLast4, currency: t.currency, initialAmount: t.initialAmount.toFixed(2), balance: t.balanceAmount.toFixed(2), status: estadoDe(t),
      expiresAt: t.expiresAt, disabledAt: t.disabledAt, note: t.note, createdAt: t.createdAt, updatedAt: t.updatedAt,
      customer: t.customer && !t.customer.anonymizedAt ? { id: t.customer.id, name: [t.customer.firstName, t.customer.lastName].filter(Boolean).join(" ") || t.customer.email, email: t.customer.email } : null,
    };
  }
  private async una(tx: Tx, tiendaId: string, id: string): Promise<Fila> {
    const t = await tx.giftCard.findFirst({ where: { id, storeId: tiendaId }, select: TARJETA });
    if (!t) throw noEncontrado("Esa tarjeta regalo");
    return t;
  }

  async lista(quien: Quien, tiendaId: string, pagina: Pagina) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const filas = await tx.giftCard.findMany({ where: { storeId: tiendaId }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], ...trozo(pagina), select: TARJETA });
      const p = enPagina(filas, pagina);
      return { data: p.data.map((t) => this.ver(t)), nextCursor: p.nextCursor };
    });
  }

  async uno(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const t = await this.una(tx, tiendaId, id);
      const movimientos = await tx.giftCardTransaction.findMany({ where: { giftCardId: id, storeId: tiendaId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200,
        select: { id: true, amount: true, note: true, createdAt: true, order: { select: { id: true, number: true } } } });
      return { ...this.ver(t), transactions: movimientos.map((m) => ({ id: m.id, amount: m.amount.toFixed(2), note: m.note, createdAt: m.createdAt, order: m.order ? { id: m.order.id, number: Number(m.order.number), name: "#" + String(m.order.number) } : null })) };
    });
  }

  /** Crea una tarjeta con su saldo. La respuesta lleva el código entero: es la única vez que se ve. */
  async crear(quien: Quien, tiendaId: string, datos: DatosDeTarjeta) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const tienda = await this.tiendas.abrir(tx, quien, tiendaId, true);
      const errores: { field: string; message: string }[] = [];
      const importe = Number(datos.amount);
      if (!(importe > 0)) errores.push({ field: "amount", message: "Escribe el saldo de la tarjeta, por ejemplo 50,00" });
      else if (importe > MAXIMO) errores.push({ field: "amount", message: `Como mucho ${MAXIMO.toLocaleString("es-ES")},00 por tarjeta` });
      if (datos.expiresAt && datos.expiresAt <= new Date()) errores.push({ field: "expiresAt", message: "La fecha de caducidad tiene que ser futura" });
      if (datos.customerId && !(await tx.customer.findFirst({ where: { id: datos.customerId, storeId: tiendaId, deletedAt: null, anonymizedAt: null }, select: { id: true } })))
        errores.push({ field: "customerId", message: "Ese cliente no existe en esta tienda" });
      if (errores.length) throw noValido(errores);

      const codigo = nuevoCodigo(), base = { organizationId: quien.organizacionId!, storeId: tiendaId };
      const t = await tx.giftCard.create({ data: { ...base, codeHash: this.huella(tiendaId, codigo), codeLast4: codigo.slice(-4), currency: tienda.defaultCurrency, initialAmount: datos.amount, balanceAmount: datos.amount,
        expiresAt: datos.expiresAt ?? null, customerId: datos.customerId ?? null, note: datos.note?.trim() || null }, select: TARJETA });
      await tx.giftCardTransaction.create({ data: { ...base, giftCardId: t.id, amount: datos.amount, note: "Saldo inicial" } });
      // En el registro de actividad queda quién la creó y por cuánto, nunca el código.
      await anotar(tx, quien, "tarjeta_regalo.crear", "tarjeta_regalo", t.id, { importe: t.initialAmount.toFixed(2), termina: t.codeLast4 }, tiendaId);
      return { ...this.ver(t), code: conGuiones(codigo) };
    });
  }

  /** Anula una tarjeta: deja de valer, con el saldo que tuviera. No se puede deshacer. Anularla dos veces no cambia nada. */
  async anular(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const t = await this.una(tx, tiendaId, id);
      if (t.disabledAt) return this.ver(t);
      const ahora = new Date();
      const anulada = await tx.giftCard.update({ where: { id }, data: { disabledAt: ahora, updatedAt: ahora }, select: TARJETA });
      await anotar(tx, quien, "tarjeta_regalo.anular", "tarjeta_regalo", id, { saldo: t.balanceAmount.toFixed(2), termina: t.codeLast4 }, tiendaId);
      return this.ver(anulada);
    });
  }
}
