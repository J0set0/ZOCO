// ZOCO · Tarjetas regalo de cada tienda: saldo para gastar en ella. Del código solo se guarda la huella y sus cuatro últimos
// caracteres; el código entero se enseña una sola vez, al crear la tarjeta. Cada carga y cada gasto queda apuntado como movimiento.
import { Inject, Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { createHmac, hkdfSync, randomInt } from "node:crypto";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { noEncontrado, noValido } from "../nucleo/errores.js";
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
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio, @Inject(CONFIGURACION) cfg: Configuracion) {
    this.clave = Buffer.from(hkdfSync("sha256", cfg.secreto, "zoco", "tarjeta-regalo", 32));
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
