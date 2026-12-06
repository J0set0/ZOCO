// ZOCO · El pago en línea de los pedidos de la tienda: mandar a quien compra a pagar, recibir los avisos firmados de los proveedores,
// preguntarles cuando hace falta y cancelar solos los pedidos que se quedan sin pagar (así el género apartado vuelve a estar a la venta).
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import type { Quien } from "../nucleo/acceso.js";
import { huella } from "../nucleo/criptografia.js";
import { choca, noEncontrado, Problema } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { direccionPublica, EscaparateServicio, type Tienda } from "../escaparate/escaparate.servicio.js";
import { PedidosServicio } from "../pedidos/pedidos.servicio.js";
import { centimos, type Inicio, type Suceso } from "./pasarelas.js";
import { esEnLinea, EN_LINEA, Pasarelas } from "./pasarelas.servicio.js";

/** Quien actúa cuando llega un aviso o pasa el barrido: el propio sistema, dentro de la organización de la tienda. */
const sistema = (organizacionId: string, tiendaId: string): Quien => ({ sesionId: null, usuarioId: null, claveDeApiId: null, organizacionId, segundoPasoPendiente: false,
  caduca: new Date(Date.now() + 60_000), rol: null, permisos: new Set(), tiendaUnica: tiendaId });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** «2 horas», «1,5 horas», «45 minutos». */
export const horas = (minutos: number): string => (minutos < 60 ? `${minutos} minutos` : minutos === 60 ? "1 hora" : `${String(Math.round((minutos / 60) * 10) / 10).replace(".", ",")} horas`);
/** Cada cuánto se miran los pedidos que se han quedado sin pagar. */
const CADA = 5 * 60_000;

/** Quién pide pagar: con el enlace secreto del pedido, o desde su cuenta (su sesión y el número del pedido). */
export type DeQuien = { clave: string } | { sesion: string; numero: number };
export type Respuesta = { type: "redirect"; url: string } | { type: "form"; action: string; fields: Record<string, string> } | { type: "paid" };

@Injectable()
export class PagosServicio implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly registro = new Logger("Pagos");
  private reloj: NodeJS.Timeout | null = null;
  constructor(private readonly bd: Bd, private readonly escaparate: EscaparateServicio, private readonly pedidos: PedidosServicio, private readonly pasarelas: Pasarelas,
    @Inject(CONFIGURACION) private readonly cfg: Configuracion) {}

  onApplicationBootstrap() {
    if (process.env.ZOCO_SIN_BARRIDO === "1") return;
    this.reloj = setInterval(() => void this.barrer().catch((e: unknown) => this.registro.error(`El barrido de pedidos sin pagar ha fallado: ${String(e)}`)), CADA);
    this.reloj.unref();
  }
  onApplicationShutdown() { if (this.reloj) clearInterval(this.reloj); }

  /**
   * El pedido de quien compra: por el enlace secreto que recibió por correo, o por su número si ha entrado en su cuenta (y es suyo).
   * También dice adónde vuelve después de pagar: a la página del pedido por la que vino.
   */
  private async pedidoDe(tx: Tx, t: Tienda, de: DeQuien) {
    const SELECT = { id: true, number: true, email: true, status: true, paymentStatus: true, total: true, giftCardAmount: true, currency: true } as const;
    let p;
    if ("clave" in de) p = await tx.order.findFirst({ where: { storeId: t.id, accessKeyHash: huella(de.clave) }, select: SELECT });
    else {
      const s = await tx.customerSession.findFirst({ where: { tokenHash: huella(de.sesion), storeId: t.id, revokedAt: null, expiresAt: { gt: new Date() } }, select: { customer: { select: { id: true, anonymizedAt: true, deletedAt: true } } } });
      if (!s || s.customer.anonymizedAt || s.customer.deletedAt) throw new Problema(401, "cliente.sin_sesion", "Tienes que entrar en tu cuenta");
      p = await tx.order.findFirst({ where: { storeId: t.id, customerId: s.customer.id, number: BigInt(de.numero) }, select: SELECT });
    }
    if (!p) throw noEncontrado("Ese pedido");
    // Lo que falta por pagar: el total menos lo que ya haya pagado una tarjeta regalo.
    const falta = Math.round(Number(p.total.toFixed(2)) * 100) - Math.round(Number(p.giftCardAmount.toFixed(2)) * 100);
    // Vuelve a la tienda en el idioma en el que la estaba viendo (el principal va sin código en la dirección).
    const enIdioma = t.tr.idioma ? `/${t.tr.idioma}` : "";
    return { ...p, falta, vuelta: "clave" in de ? `${enIdioma}/pedido/${de.clave}` : `${enIdioma}/cuenta/pedido/${de.numero}` };
  }

  // ───────────── Pagar desde la tienda ─────────────
  /**
   * Manda a quien compra a pagar su pedido en la página del proveedor. Cada vez es un intento nuevo: el anterior se cierra en el
   * proveedor (así no se puede pagar dos veces). Si al cerrarlo resulta que ya estaba pagado, se dice y no se abre otro.
   */
  async empezar(tiendaId: string, de: DeQuien): Promise<Respuesta> {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      if (t.enVista) throw choca("En la vista previa no se puede pagar");
      const p = await this.pedidoDe(tx, t, de);
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${p.id}::uuid FOR UPDATE`;
      const actual = await tx.order.findFirstOrThrow({ where: { id: p.id }, select: { status: true, paymentStatus: true } });
      if (actual.paymentStatus === "paid" || actual.paymentStatus === "partially_refunded" || actual.paymentStatus === "refunded") return { type: "paid" } as const;
      if (actual.status === "cancelled") throw choca("Este pedido está cancelado", "Si todavía lo quieres, vuelve a hacerlo desde la tienda.");
      const ultimo = await tx.payment.findFirst({ where: { orderId: p.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, status: true, provider: true, providerPaymentId: true, paymentMethodId: true, paymentMethod: { select: { id: true, provider: true, isEnabled: true, credentialsRef: true, displayName: true } } } });
      const forma = ultimo?.paymentMethod;
      const pasarela = forma ? this.pasarelas.de(forma.provider) : undefined;
      if (!ultimo || !forma || !pasarela) throw choca("Este pedido no se paga en línea", "Mira en tu pedido cómo pagarlo.");
      const claves = this.pasarelas.claves(forma.credentialsRef);
      if (!forma.isEnabled || !claves) throw choca(`${forma.displayName} no está disponible ahora mismo`, "La tienda la ha desactivado. Escríbele para ver cómo pagar.");
      const quien = sistema(t.organizationId, t.id);
      // Un intento ya empezado se cierra antes de abrir otro. Si estaba pagado, no hace falta pagar más.
      const cierre = await this.pedidos.cerrarIntentos(tx, quien, t.id, p.id, ultimo.providerPaymentId ? undefined : ultimo.id);
      if (cierre === "cobrado") return { type: "paid" } as const;
      if (cierre === "en_camino") throw choca("Tu pago está en camino", "El banco lo está confirmando. En unos minutos lo verás en tu pedido.");
      // El primer intento (el que se crea al hacer el pedido) se usa tal cual; los siguientes son cobros nuevos.
      const pago = ultimo.status === "pending" && !ultimo.providerPaymentId ? ultimo
        : await tx.payment.create({ data: { organizationId: t.organizationId, storeId: t.id, orderId: p.id, paymentMethodId: forma.id, provider: forma.provider, methodType: forma.provider,
          amount: (p.falta / 100).toFixed(2), currency: p.currency, idempotencyKey: `${p.id}:intento:${Date.now()}`, status: "pending" }, select: { id: true } });
      // Un pedido con el pago fallido vuelve a estar pendiente de pago mientras se intenta otra vez.
      await tx.order.updateMany({ where: { id: p.id, paymentStatus: "failed" }, data: { paymentStatus: "unpaid", updatedAt: new Date() } });
      const ajustes = await tx.storeSettings.findUnique({ where: { storeId: t.id }, select: { branding: true } });
      const nombre = ((ajustes?.branding ?? {}) as { displayName?: string }).displayName || t.name;
      const base = await direccionPublica(tx, t.id, this.cfg.urlTienda);
      const inicio: Inicio = await pasarela.empezar(claves, {
        pagoId: pago.id, pedido: `#${p.number}`, tienda: nombre, importe: p.falta, moneda: p.currency, correo: p.email ?? "",
        vuelta: `${base}${p.vuelta}?pago=vuelta`, cancelada: `${base}${p.vuelta}?pago=cancelado`, aviso: this.pasarelas.direccionDeAvisos(forma.provider, t.id),
      });
      await tx.payment.update({ where: { id: pago.id }, data: { providerPaymentId: inicio.referencia, updatedAt: new Date() } });
      return inicio.tipo === "redirigir" ? { type: "redirect", url: inicio.url } as const : { type: "form", action: inicio.accion, fields: inicio.campos } as const;
    });
  }

  /**
   * Al volver de la página de pago, se pregunta al proveedor cómo ha ido (si deja preguntar), por si su aviso todavía no ha llegado.
   * Devuelve el pedido como lo ve quien compra.
   */
  async comprobar(tiendaId: string, de: DeQuien): Promise<{ paymentStatus: string; status: string }> {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      const p = await this.pedidoDe(tx, t, de);
      const abierto = await tx.payment.findFirst({ where: { orderId: p.id, status: "pending", providerPaymentId: { not: null } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, provider: true, providerPaymentId: true, paymentMethod: { select: { credentialsRef: true } } } });
      const pasarela = abierto ? this.pasarelas.de(abierto.provider) : undefined;
      const claves = this.pasarelas.claves(abierto?.paymentMethod?.credentialsRef ?? null);
      if (abierto && pasarela?.consultar && claves) {
        const r = await pasarela.consultar(claves, abierto.providerPaymentId!).catch(() => null);
        if (r) await this.pedidos.cobroEnLinea(tx, sistema(t.organizationId, t.id), t.id, abierto.id, r);
      }
      return tx.order.findFirstOrThrow({ where: { id: p.id }, select: { paymentStatus: true, status: true } });
    }, true);
  }

  // ───────────── Avisos de los proveedores ─────────────
  /**
   * Un aviso de un proveedor de pagos. Primero se comprueba la firma con el secreto de la tienda: si no es suya, se descarta sin tocar
   * nada. Cada suceso se apunta una sola vez (el proveedor puede mandar el mismo aviso varias veces) y se aplica a su cobro.
   */
  async aviso(proveedor: string, tiendaId: string, cuerpo: Buffer, cabeceras: Record<string, string | undefined>): Promise<{ received: true; events: number }> {
    if (!esEnLinea(proveedor) || !UUID.test(tiendaId)) throw noEncontrado("Ese proveedor de pagos");
    const pasarela = this.pasarelas.de(proveedor)!;
    return this.escaparate.con(tiendaId, async (tx, t) => {
      const forma = await tx.paymentMethod.findFirst({ where: { storeId: t.id, provider: proveedor }, select: { credentialsRef: true } });
      const claves = this.pasarelas.claves(forma?.credentialsRef ?? null);
      if (!claves) throw choca(`Esta tienda no tiene ${pasarela.nombre} conectado`);
      const sucesos = pasarela.leerAviso(claves, cuerpo, cabeceras);
      const quien = sistema(t.organizationId, t.id);
      let aplicados = 0;
      for (const s of sucesos) if (await this.suceso(tx, quien, t, proveedor, s)) aplicados++;
      return { received: true, events: aplicados } as const;
    }, true);
  }

  private async suceso(tx: Tx, quien: Quien, t: Tienda, proveedor: string, s: Suceso): Promise<boolean> {
    // Del aviso se guarda lo justo para saber qué pasó, sin datos de quien compra.
    const resumen = { tipo: s.tipo, referencia: s.referencia ?? null, pago: s.pagoId ?? null, resultado: s.resultado ? { estado: s.resultado.estado, referencia: s.resultado.referencia ?? null } : null };
    const [nuevo] = await tx.$queryRaw<{ id: string }[]>`
      INSERT INTO webhook_events (organization_id, store_id, provider, external_id, type, payload, signature_valid)
      VALUES (${t.organizationId}::uuid, ${t.id}::uuid, ${proveedor}, ${s.id.slice(0, 200)}, ${s.tipo.slice(0, 100)}, ${JSON.stringify(resumen)}::jsonb, true)
      ON CONFLICT (provider, external_id) DO NOTHING RETURNING id`;
    if (!nuevo) return false; // ya atendido
    let error: string | null = null;
    if (s.resultado) {
      const donde = s.pagoId && UUID.test(s.pagoId) ? { id: s.pagoId } : s.referencia ? { providerPaymentId: s.referencia } : null;
      const pago = donde ? await tx.payment.findFirst({ where: { ...donde, storeId: t.id, provider: proveedor }, select: { id: true } }) : null;
      if (pago) await this.pedidos.cobroEnLinea(tx, quien, t.id, pago.id, s.resultado);
      else error = "No hay ningún cobro de esta tienda con esa referencia";
    }
    await tx.webhookEvent.update({ where: { id: nuevo.id }, data: { processedAt: new Date(), error } });
    return true;
  }

  // ───────────── Pedidos que se quedan sin pagar ─────────────
  /**
   * Cancela los pedidos pagados en línea cuyo último intento lleva más de lo configurado sin pagarse, y suelta su género. Antes de
   * cancelar, cierra el intento en el proveedor: si resulta que estaba pagado, el pedido queda cobrado y no se cancela.
   */
  async barrer(ahora = new Date()): Promise<number> {
    const antes = new Date(ahora.getTime() - this.cfg.minutosParaPagar * 60_000);
    const filas = await this.bd.cliente.$queryRaw<{ organization_id: string; store_id: string; order_id: string }[]>`SELECT * FROM pedidos_sin_pagar(${antes}, ${[...EN_LINEA]}::text[])`;
    let canceladas = 0;
    for (const f of filas) {
      try {
        // Un pedido que resulta pagado o cuyo pago está en camino no se cancela (lo que diga el proveedor queda guardado).
        const como = await this.bd.con({ organizationId: f.organization_id }, (tx) =>
          this.pedidos.cancelarEn(tx, sistema(f.organization_id, f.store_id), f.store_id, f.order_id, `Sin pagar en ${horas(this.cfg.minutosParaPagar)}: se cancela solo y el género vuelve a estar a la venta`));
        if (como === "cancelado") canceladas++;
      } catch (e) {
        // Si el proveedor no responde, se vuelve a mirar en el siguiente barrido.
        this.registro.warn(`No se ha podido cancelar el pedido sin pagar ${f.order_id}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    return canceladas;
  }
}
