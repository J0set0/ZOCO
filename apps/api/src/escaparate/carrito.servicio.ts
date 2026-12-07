// ZOCO · El carrito de la tienda pública y la compra: quien visita llena un carrito sin entrar, elige envío y forma de pago, y lo convierte en pedido.
// El carrito se abre con una clave al azar que solo tiene quien lo creó; de ella solo se guarda la huella. Igual el enlace para ver el pedido.
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import type { Quien } from "../nucleo/acceso.js";
import { claveAlAzar, huella } from "../nucleo/criptografia.js";
import { choca, noEncontrado, noValido, Problema, type CampoConError } from "../nucleo/errores.js";
import { Idempotencia } from "../nucleo/idempotencia.js";
import { Bd, Correo, type Mensaje } from "../nucleo/servicios.js";
import { costeDeEnvio, FORMA_DE_ENVIO, PedidosServicio, type DireccionDePedido } from "../pedidos/pedidos.servicio.js";
import { envia, pais as nombreDePais, PROVEEDORES } from "../tiendas/tiendas.servicio.js";
import { direccionPublica, EscaparateServicio, type Tienda } from "./escaparate.servicio.js";
import { type ParteVendida } from "../catalogo/packs.js";
import { DescuentosServicio } from "../descuentos/descuentos.servicio.js";
import { cifraEn, dineroEn } from "../traducciones/textos.js";
import { TarjetasServicio } from "../tarjetas/tarjetas.servicio.js";
import { VisitasServicio } from "../analitica/visitas.servicio.js";

/** Un carrito sin tocar durante este tiempo deja de valer. */
const DIAS_DE_CARRITO = 30;
const MAX_LINEAS = 50, MAX_UNIDADES = 99;
const euros = (c: number): string => (c / 100).toFixed(2);
const centimos = (d: { toFixed(n: number): string }): number => Math.round(Number(d.toFixed(2)) * 100);

export interface DatosDeCompra {
  /** La forma de pago hace falta siempre que quede algo por pagar; si una tarjeta regalo lo paga todo, no. */
  email: string; phone?: string | null; shippingAddress?: DireccionDePedido; billingAddress?: DireccionDePedido; shippingMethodId?: string; paymentMethodId?: string;
  /** Lo que quien compra ha visto en pantalla: el total del pedido y lo que le queda por pagar tras la tarjeta regalo. Si ya no coinciden, se le avisa. */
  customerNote?: string | null; acceptsMarketing?: boolean; expectedTotal?: string; expectedDue?: string;
  /** El país del banco de quien paga, para el pago desde el banco cuando el pedido no lleva dirección. */
  payerCountry?: string;
}
type Carrito = { id: string; storeId: string; currency: string; status: string; email: string | null; couponId: string | null; giftCardId: string | null; updatedAt: Date };
type Linea = { id: string; variantId: string; quantity: number; createdAt: Date };

/** Lo que va detrás de la dirección de la tienda para que el enlace se abra en el idioma de quien compró: nada si es el principal. */
const enIdioma = (t: Tienda): string => (t.tr.idioma ? `/${t.tr.idioma}` : "");
/** Quien hace algo desde la tienda pública: no es nadie del panel. Solo sirve para apuntar en qué organización pasa. */
const visitante = (organizacionId: string, tiendaId: string): Quien => ({ sesionId: null, usuarioId: null, claveDeApiId: null, organizacionId, segundoPasoPendiente: false,
  caduca: new Date(Date.now() + 60_000), rol: null, permisos: new Set(), tiendaUnica: tiendaId });

@Injectable()
export class CarritoServicio implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly registro = new Logger("Compras");
  private reloj: NodeJS.Timeout | null = null;
  constructor(private readonly escaparate: EscaparateServicio, private readonly pedidos: PedidosServicio, private readonly idempotencia: Idempotencia,
    private readonly correo: Correo, @Inject(CONFIGURACION) private readonly cfg: Configuracion, private readonly descuentos: DescuentosServicio, private readonly bd: Bd,
    private readonly tarjetas: TarjetasServicio, private readonly visitas: VisitasServicio) {}

  // Cada minuto se avisa por correo de los pagos que han llegado (con tarjeta, desde el banco o confirmados a mano en el panel)
  // y de los paquetes que han salido.
  onApplicationBootstrap() {
    if (process.env.ZOCO_SIN_BARRIDO === "1") return;
    this.reloj = setInterval(() => {
      void this.avisarCobros().catch((e: unknown) => this.registro.error(`El aviso de pagos recibidos ha fallado: ${String(e)}`));
      void this.avisarEnvios().catch((e: unknown) => this.registro.error(`El aviso de paquetes que han salido ha fallado: ${String(e)}`));
    }, 60_000);
    this.reloj.unref();
  }
  onApplicationShutdown() { if (this.reloj) clearInterval(this.reloj); }

  /**
   * Manda «Pago recibido» a quien compró en la tienda, una sola vez por pedido, cuando su pedido queda cobrado (en los dos últimos días).
   * Se apunta antes de mandarlo; si el correo no sale, se deja sin apuntar para intentarlo en el siguiente aviso. Devuelve cuántos ha mandado.
   */
  async avisarCobros(desde = new Date(Date.now() - 2 * 86_400_000)): Promise<number> {
    const filas = await this.bd.cliente.$queryRaw<{ organization_id: string; store_id: string; order_id: string }[]>`SELECT * FROM cobros_por_avisar(${desde})`;
    let mandados = 0;
    for (const f of filas) {
      const mensaje = await this.bd.con({ organizationId: f.organization_id }, async (tx) => {
        const apuntado = await tx.$queryRaw<{ id: string }[]>`UPDATE orders SET paid_notice_sent_at = now() WHERE id = ${f.order_id}::uuid AND paid_notice_sent_at IS NULL AND payment_status = 'paid' RETURNING id`;
        if (!apuntado.length) return null;
        // El correo va en el idioma en el que se hizo el pedido.
        const t = await this.escaparate.paraAvisar(tx, f.store_id, (await tx.order.findFirst({ where: { id: f.order_id }, select: { language: true } }))?.language);
        if (!t) return null;
        const pedido = await this.verPedido(tx, t, f.order_id);
        // Si una tarjeta regalo lo pagó todo, no ha llegado ningún pago del que avisar: el correo del pedido ya lo decía.
        return Number(pedido.amountDue) === 0 && pedido.giftCard ? null : this.correoDelCobro(tx, t, pedido);
      });
      if (!mensaje) continue;
      try {
        await this.correo.enviar(mensaje);
        mandados++;
      } catch (e) {
        this.registro.warn(`No se pudo mandar el aviso de pago del pedido ${f.order_id}: ${String(e)}`);
        await this.bd.con({ organizationId: f.organization_id }, (tx) => tx.order.update({ where: { id: f.order_id }, data: { paidNoticeSentAt: null } }));
      }
    }
    return mandados;
  }

  /** Manda «Tu pedido ha salido» por cada paquete de un pedido de la tienda, una sola vez, como los avisos de pago. Devuelve cuántos ha mandado. */
  async avisarEnvios(desde = new Date(Date.now() - 2 * 86_400_000)): Promise<number> {
    const filas = await this.bd.cliente.$queryRaw<{ organization_id: string; store_id: string; shipment_id: string }[]>`SELECT * FROM envios_por_avisar(${desde})`;
    let mandados = 0;
    for (const f of filas) {
      const mensaje = await this.bd.con({ organizationId: f.organization_id }, async (tx) => {
        const apuntado = await tx.$queryRaw<{ id: string }[]>`UPDATE shipments SET notified_at = now() WHERE id = ${f.shipment_id}::uuid AND notified_at IS NULL RETURNING id`;
        if (!apuntado.length) return null;
        const t = await this.escaparate.paraAvisar(tx, f.store_id, (await tx.shipment.findFirst({ where: { id: f.shipment_id }, select: { order: { select: { language: true } } } }))?.order.language);
        if (!t) return null;
        return this.correoDelEnvio(tx, t, f.shipment_id);
      });
      if (!mensaje) continue;
      try {
        await this.correo.enviar(mensaje);
        mandados++;
      } catch (e) {
        this.registro.warn(`No se pudo mandar el aviso del paquete ${f.shipment_id}: ${String(e)}`);
        await this.bd.con({ organizationId: f.organization_id }, (tx) => tx.shipment.update({ where: { id: f.shipment_id }, data: { notifiedAt: null } }));
      }
    }
    return mandados;
  }

  /** El correo de un paquete que ha salido: qué lleva, con quién va y cómo seguirlo. Si el pedido va en varios paquetes, lo dice. */
  private async correoDelEnvio(tx: Tx, t: Tienda, envioId: string): Promise<Mensaje> {
    const e = await tx.shipment.findFirstOrThrow({ where: { id: envioId }, select: { orderId: true, createdAt: true, carrier: true, trackingNumber: true, trackingUrl: true,
      shipmentItems: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { quantity: true, orderItem: { select: { productTitle: true, variantTitle: true } } } } } });
    const p = await this.verPedido(tx, t, e.orderId);
    const ajustes = await tx.storeSettings.findUnique({ where: { storeId: t.id }, select: { branding: true } });
    const marca = (ajustes?.branding ?? {}) as { displayName?: string; supportEmail?: string };
    const nombre = marca.displayName || t.name;
    const quien = (p.billingAddress ?? p.shippingAddress)?.name.split(/\s+/)[0];
    const enviables = p.items.filter((l) => l.delivery === "shipped").reduce((n, l) => n + l.quantity, 0);
    const enEste = e.shipmentItems.reduce((n, x) => n + x.quantity, 0);
    // Lo que había salido hasta este paquete (incluido): si no es todo, falta otro.
    const hastaAqui = await tx.shipmentItem.aggregate({ where: { shipment: { orderId: e.orderId, createdAt: { lte: e.createdAt } } }, _sum: { quantity: true } });
    const falta = enviables - (hastaAqui._sum.quantity ?? 0) > 0;
    const parte = falta || enEste < enviables, u = t.tr.u, de = { pedido: p.name, tienda: nombre, transportista: e.carrier ?? "" };
    const hecho = parte ? (e.carrier ? u("Ha salido una parte de tu pedido {pedido} en {tienda} con {transportista}.", de) : u("Ha salido una parte de tu pedido {pedido} en {tienda}.", de))
      : e.carrier ? u("Tu pedido {pedido} en {tienda} ha salido con {transportista}.", de) : u("Tu pedido {pedido} en {tienda} ha salido.", de);
    const texto = [
      quien ? u("Hola, {nombre}:", { nombre: quien }) : u("Hola:"), "",
      `${hecho} ${parte ? u("En este paquete va:") : u("Va:")}`, "",
      ...e.shipmentItems.map((x) => `${x.quantity} × ${x.orderItem.productTitle}${x.orderItem.variantTitle ? ` (${x.orderItem.variantTitle})` : ""}`), "",
      ...(e.trackingNumber ? [u("Número de seguimiento: {numero}.", { numero: e.trackingNumber })] : []),
      ...(e.trackingUrl ? [u("Puedes seguir el paquete aquí:"), e.trackingUrl] : []),
      ...(e.trackingNumber || e.trackingUrl ? [""] : []),
      ...(falta ? [u("Lo demás irá en otro paquete, y te avisaremos cuando salga."), ""] : []),
      ...(marca.supportEmail ? [u("Si tienes cualquier duda, responde a este correo o escríbenos a {correo}.", { correo: marca.supportEmail }), ""] : []),
      nombre,
    ].join("\n");
    return { para: p.email, asunto: parte ? u("Ha salido una parte de tu pedido {pedido} en {tienda}", de) : u("Tu pedido {pedido} en {tienda} ha salido", de), texto,
      ...(marca.supportEmail ? { responderA: marca.supportEmail } : {}) };
  }

  /** El correo de «pago recibido»: cuánto, y lo que viene ahora (se prepara el envío, o ya se puede descargar). */
  private async correoDelCobro(tx: Tx, t: Tienda, p: Awaited<ReturnType<CarritoServicio["verPedido"]>>): Promise<Mensaje> {
    const ajustes = await tx.storeSettings.findUnique({ where: { storeId: t.id }, select: { branding: true } });
    const marca = (ajustes?.branding ?? {}) as { displayName?: string; supportEmail?: string };
    const nombre = marca.displayName || t.name, base = await direccionPublica(tx, t.id, this.cfg.urlTienda);
    const quien = (p.billingAddress ?? p.shippingAddress)?.name.split(/\s+/)[0];
    const seEnvia = p.items.some((l) => l.delivery === "shipped"), seDescarga = p.items.some((l) => l.delivery === "download" && !l.giftCard);
    const u = t.tr.u, dinero = dineroEn(t.tr.lengua, p.currency);
    const texto = [
      quien ? u("Hola, {nombre}:", { nombre: quien }) : u("Hola:"), "",
      u("Hemos recibido el pago de tu pedido {pedido} en {tienda}: {importe}. Gracias.", { pedido: p.name, tienda: nombre, importe: dinero(p.giftCard ? p.amountDue : p.total) }), "",
      ...(p.giftCards.length ? [u("Aquí tienes tus tarjetas regalo:"), ...p.giftCards.map((g) => `${g.code ?? "····" + g.last4}  (${dinero(g.amount)})`), u("Se usan al pagar en la tienda, escribiendo el código en «Tarjeta regalo». También las tienes en la página de tu pedido."), ""] : []),
      ...(seEnvia && p.fulfillmentStatus === "unfulfilled" ? [u("Ahora lo preparamos para enviártelo.")] : []),
      ...(seDescarga ? [u("Ya puedes descargar lo que has comprado desde la página de tu pedido: el enlace está en el correo que te mandamos al hacerlo. También desde «Mi cuenta» en la tienda:"), `${base}${enIdioma(t)}/cuenta`] : []),
      "",
      ...(marca.supportEmail ? [u("Si tienes cualquier duda, responde a este correo o escríbenos a {correo}.", { correo: marca.supportEmail }), ""] : []),
      nombre,
    ].join("\n");
    return { para: p.email, asunto: u("Pago recibido: tu pedido {pedido} en {tienda}", { pedido: p.name, tienda: nombre }), texto, ...(marca.supportEmail ? { responderA: marca.supportEmail } : {}) };
  }

  // ───────────── El carrito ─────────────
  async crear(tiendaId: string) {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      const token = claveAlAzar(32);
      const c = await tx.cart.create({ data: { organizationId: t.organizationId, storeId: t.id, tokenHash: huella(token), currency: t.defaultCurrency,
        expiresAt: new Date(Date.now() + DIAS_DE_CARRITO * 86_400_000) }, select: { id: true, storeId: true, currency: true, status: true, email: true, couponId: true, giftCardId: true, updatedAt: true } });
      return { token, ...(await this.ver(tx, t, c)) };
    });
  }

  async uno(tiendaId: string, token: string) {
    return this.escaparate.con(tiendaId, async (tx, t) => this.ver(tx, t, await this.abrir(tx, t, token)));
  }

  async anadir(tiendaId: string, token: string, datos: { variantId: string; quantity: number }) {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      const c = await this.abrir(tx, t, token, true);
      const v = await this.vendible(tx, t, datos.variantId);
      const ya = await tx.cartItem.findFirst({ where: { cartId: c.id, variantId: v.id }, select: { id: true, quantity: true } });
      const cantidad = (ya?.quantity ?? 0) + datos.quantity;
      if (cantidad > MAX_UNIDADES) throw noValido([{ field: "quantity", message: `Como mucho ${MAX_UNIDADES} unidades de cada producto` }]);
      this.cabe(v, cantidad, "quantity");
      if (ya) await tx.cartItem.update({ where: { id: ya.id }, data: { quantity: cantidad, unitPrice: euros(v.precio), updatedAt: new Date() } });
      else {
        if ((await tx.cartItem.count({ where: { cartId: c.id } })) >= MAX_LINEAS) throw noValido([{ field: "variantId", message: `El carrito admite como mucho ${MAX_LINEAS} productos distintos` }]);
        await tx.cartItem.create({ data: { organizationId: t.organizationId, storeId: t.id, cartId: c.id, variantId: v.id, quantity: cantidad, unitPrice: euros(v.precio) } });
      }
      // Para la analítica: quien ya estaba contado hoy ha añadido este producto al carrito.
      await this.visitas.marcar(tx, t, "carrito", v.productoId);
      return this.ver(tx, t, await this.tocar(tx, c.id));
    });
  }

  async cambiar(tiendaId: string, token: string, lineaId: string, cantidad: number) {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      const c = await this.abrir(tx, t, token, true);
      const l = await tx.cartItem.findFirst({ where: { id: lineaId, cartId: c.id }, select: { id: true, variantId: true } });
      if (!l) throw noEncontrado("Esa línea del carrito");
      const v = await this.vendible(tx, t, l.variantId, "quantity");
      this.cabe(v, cantidad, "quantity");
      await tx.cartItem.update({ where: { id: l.id }, data: { quantity: cantidad, unitPrice: euros(v.precio), updatedAt: new Date() } });
      return this.ver(tx, t, await this.tocar(tx, c.id));
    });
  }

  async quitar(tiendaId: string, token: string, lineaId: string) {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      const c = await this.abrir(tx, t, token, true);
      const { count } = await tx.cartItem.deleteMany({ where: { id: lineaId, cartId: c.id } });
      if (!count) throw noEncontrado("Esa línea del carrito");
      return this.ver(tx, t, await this.tocar(tx, c.id));
    });
  }

  /** Poner un cupón en el carrito. Un código que no existe se rechaza; uno que existe pero no vale ahora se queda y se dice por qué. */
  async ponerCupon(tiendaId: string, token: string, codigo: string) {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      const c = await this.abrir(tx, t, token, true);
      const cupon = await this.descuentos.cupon(tx, t.id, codigo);
      if (!cupon) throw noValido([{ field: "code", message: "Ese código no existe en esta tienda" }]);
      const motivo = this.descuentos.motivoDelCupon(cupon);
      if (motivo) throw noValido([{ field: "code", message: motivo }]);
      await tx.cart.update({ where: { id: c.id }, data: { couponId: cupon.id } });
      return this.ver(tx, t, await this.tocar(tx, c.id));
    });
  }

  async quitarCupon(tiendaId: string, token: string) {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      const c = await this.abrir(tx, t, token, true);
      await tx.cart.update({ where: { id: c.id }, data: { couponId: null } });
      return this.ver(tx, t, await this.tocar(tx, c.id));
    });
  }

  /**
   * Poner una tarjeta regalo en el carrito: su saldo paga el pedido, entero o en parte. Un código que no existe se rechaza igual que
   * una tarjeta anulada, caducada o sin saldo, diciendo por qué. Probar códigos a ciegas tiene tope de intentos.
   */
  async ponerTarjeta(tiendaId: string, token: string, codigo: string) {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      const c = await this.abrir(tx, t, token, true);
      const tarjeta = await this.tarjetas.porCodigo(tx, t.id, codigo);
      if (!tarjeta) throw noValido([{ field: "code", message: "Ese código no es de ninguna tarjeta regalo de esta tienda" }]);
      const motivo = this.tarjetas.motivo(tarjeta, c.currency);
      if (motivo) throw noValido([{ field: "code", message: motivo }]);
      await tx.cart.update({ where: { id: c.id }, data: { giftCardId: tarjeta.id } });
      return this.ver(tx, t, await this.tocar(tx, c.id));
    });
  }

  async quitarTarjeta(tiendaId: string, token: string) {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      const c = await this.abrir(tx, t, token, true);
      await tx.cart.update({ where: { id: c.id }, data: { giftCardId: null } });
      return this.ver(tx, t, await this.tocar(tx, c.id));
    });
  }

  /** Las formas de envío de la tienda para lo que hay en el carrito y un país: cuánto cuesta cada una, o por qué no se puede usar. */
  async envios(tiendaId: string, token: string, pais: string) {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      const c = await this.abrir(tx, t, token);
      const { vista, paraEnvio: lineas, envioGratis } = await this.leer(tx, t, c, pais);
      if (!vista.requiresShipping) return { data: [] };
      const formas = await tx.shippingMethod.findMany({ where: { storeId: t.id, isEnabled: true, zone: { countries: { has: pais } } }, orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }], select: FORMA_DE_ENVIO });
      return { data: formas.flatMap((f) => {
        const r = costeDeEnvio(f, pais, lineas, t.pricesIncludeTax);
        if ("motivo" in r) return [];
        // Con un descuento de envío gratis, todas las formas salen gratis (el pedido lo vuelve a comprobar al crearse).
        const bruto = envioGratis ? 0 : t.pricesIncludeTax ? r.importe : r.importe + r.impuesto;
        return [{ id: f.id, name: t.tr.de("shipping_method", f.id, "name", f.name), carrier: f.carrier, price: euros(bruto), minDays: f.minDays, maxDays: f.maxDays, free: envioGratis || r.importe === 0 }];
      }) };
    });
  }

  // ───────────── Pagar: el carrito pasa a ser un pedido ─────────────
  async pagar(tiendaId: string, token: string, datos: DatosDeCompra, ip: string | null, clave: string | undefined) {
    // La organización hace falta para guardar la clave que evita repetir la compra: se abre la tienda una vez solo para saberla.
    const { org, carrito } = await this.escaparate.con(tiendaId, async (tx, t) => {
      if (t.enVista) throw choca("En la vista previa no se puede comprar", "La tienda aún no está publicada. Cuando la publiques, se podrá comprar de verdad.");
      const c = await tx.cart.findFirst({ where: { tokenHash: huella(token), storeId: t.id }, select: { id: true } });
      if (!c) throw noEncontrado("Ese carrito");
      return { org: t.organizationId, carrito: c.id };
    });
    return this.idempotencia.unaVez(visitante(org, tiendaId), `compra.${carrito}`, clave, datos, async () => {
      const { respuesta, aviso } = await this.comprar(tiendaId, token, carrito, datos, ip);
      // El correo sale cuando el pedido ya está guardado. Si no sale, el pedido sigue valiendo: quien compra ya tiene su enlace en pantalla.
      await this.correo.enviar(aviso).catch((e: unknown) => this.registro.error(`No se pudo mandar el correo del pedido ${respuesta.order.name}: ${String(e)}`));
      return respuesta;
    });
  }

  private comprar(tiendaId: string, token: string, carrito: string, datos: DatosDeCompra, ip: string | null) {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      if (t.enVista) throw choca("En la vista previa no se puede comprar", "La tienda aún no está publicada. Cuando la publiques, se podrá comprar de verdad.");
      const quien = visitante(t.organizationId, t.id);
      // Dos compras del mismo carrito a la vez: la segunda espera y después ve el carrito ya convertido.
      await tx.$queryRaw`SELECT id FROM carts WHERE id = ${carrito}::uuid FOR UPDATE`;
      const c = await this.abrir(tx, t, token, true);
      const { vista, elegido, motivoDelCupon, tarjeta } = await this.leer(tx, t, c, datos.shippingAddress?.country);
      if (!vista.items.length) throw choca("El carrito está vacío", "Añade algún producto antes de pagar.");
      // Un cupón puesto que no vale no se ignora en silencio: quien compra lo quita o lo arregla.
      if (motivoDelCupon) throw noValido([{ field: "coupon", message: motivoDelCupon }], "El cupón no vale para este pedido");
      // Lo mismo con la tarjeta regalo: si ha dejado de valer, se dice.
      if (tarjeta?.motivo) throw noValido([{ field: "giftCard", message: tarjeta.motivo }], "La tarjeta regalo no vale para este pedido");
      const errores: CampoConError[] = vista.items.filter((l) => l.problem).map((l) => ({ field: `items.${l.id}`, message: l.problem! }));
      if (errores.length) throw noValido(errores, "Hay algo en el carrito que no se puede comprar así");

      // Sin forma de pago solo se puede comprar si una tarjeta regalo lo paga todo (se comprueba más abajo, con el total ya calculado).
      if (!datos.paymentMethodId && !tarjeta) throw noValido([{ field: "paymentMethodId", message: "Elige cómo quieres pagar" }]);
      const forma = datos.paymentMethodId ? await tx.paymentMethod.findFirst({ where: { id: datos.paymentMethodId, storeId: t.id, isEnabled: true }, select: { id: true, provider: true, displayName: true, config: true, credentialsRef: true } }) : null;
      const proveedor = forma ? PROVEEDORES[forma.provider] : undefined;
      if (datos.paymentMethodId && (!forma || !proveedor || proveedor.soloPruebas || (proveedor.enLinea && !forma.credentialsRef))) throw noValido([{ field: "paymentMethodId", message: "Esa forma de pago no está disponible en esta tienda" }]);
      if (forma?.provider === "gocardless") {
        // El pago desde el banco solo funciona con bancos de los países que tiene la tienda para esa forma de pago.
        const pais = datos.billingAddress?.country ?? datos.shippingAddress?.country ?? datos.payerCountry;
        const paises = ((forma.config ?? {}) as { countries?: string[] }).countries ?? [];
        if (!pais) throw noValido([{ field: "payerCountry", message: "Elige el país de tu banco" }]);
        if (!paises.includes(pais)) throw noValido([{ field: "paymentMethodId", message: `«${forma.displayName}» no está disponible con bancos de ${nombreDePais(pais) ?? pais}` }]);
      }
      if (forma && proveedor?.conEnvio && !vista.requiresShipping) throw noValido([{ field: "paymentMethodId", message: `«${forma.displayName}» solo vale para pedidos que se envían` }]);
      if (vista.requiresShipping) {
        const faltan: CampoConError[] = [];
        if (!datos.shippingAddress) faltan.push({ field: "shippingAddress", message: "Escribe la dirección adonde lo enviamos" });
        if (!datos.shippingMethodId) faltan.push({ field: "shippingMethodId", message: "Elige cómo quieres recibirlo" });
        if (faltan.length) throw noValido(faltan);
      }
      const ajustes = (forma?.config ?? {}) as { instructions?: string; surcharge?: string };
      const recargo = proveedor?.conEnvio && ajustes.surcharge ? Math.round(Number(ajustes.surcharge) * 100) : 0;

      const cliente = await this.cliente(tx, t, datos, ip);
      const claveDelPedido = claveAlAzar(32);
      let p: { id: string; number: bigint; total: string; enTarjetas: number };
      try {
        p = await this.pedidos.montar(tx, quien, t.id, t, {
          customerId: cliente, email: datos.email, items: vista.items.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
          shippingAddress: vista.requiresShipping ? datos.shippingAddress : undefined, billingAddress: datos.billingAddress ?? (vista.requiresShipping ? datos.shippingAddress : undefined),
          customerNote: datos.customerNote ?? null, shippingMethodId: vista.requiresShipping ? datos.shippingMethodId : undefined,
        }, { origen: "web", nota: "Pedido hecho en la tienda online", cartId: c.id, ip, claveDeAcceso: huella(claveDelPedido), soloALaVenta: true,
          recargo: forma && recargo > 0 ? { nombre: forma.displayName.toLowerCase(), importe: recargo } : undefined, descuento: elegido ?? undefined });
      } catch (e) {
        // Los errores de las líneas del pedido se cuentan con las líneas del carrito, que es lo que ve quien compra.
        if (e instanceof Problema && e.errors) throw new Problema(e.status, e.code, e.title, e.detail, e.errors.map((x) => {
          const m = /^items\.(\d+)\./.exec(x.field);
          return m ? { field: `items.${vista.items[Number(m[1])]?.id ?? m[1]}`, message: x.message } : x;
        }));
        throw e;
      }
      // El idioma en el que se ha comprado: en él irán los correos de este pedido (también los que salen solos, días después).
      await tx.order.update({ where: { id: p.id }, data: { language: t.tr.lengua } });
      // Para la analítica: quien ya estaba contado hoy ha hecho un pedido.
      await this.visitas.marcar(tx, t, "compra");
      if (datos.expectedTotal !== undefined && datos.expectedTotal !== p.total)
        throw new Problema(409, "compra.total_cambiado", "El total ha cambiado", `Ahora son ${p.total.replace(".", ",")} ${t.defaultCurrency}. Revisa el pedido y vuelve a confirmarlo.`, [{ field: "expectedTotal", message: p.total }]);

      // La tarjeta regalo paga lo que alcance (todo menos otras tarjetas regalo que se estén comprando), y su saldo baja ahora mismo.
      const total = Math.round(Number(p.total) * 100);
      const pagado = tarjeta ? await this.tarjetas.gastar(tx, quien, t.id, tarjeta.id, p, Math.max(0, total - p.enTarjetas)) : 0, falta = total - pagado;
      if (pagado > 0) await tx.order.update({ where: { id: p.id }, data: { giftCardId: tarjeta!.id, giftCardAmount: euros(pagado) } });
      if (datos.expectedDue !== undefined && datos.expectedDue !== euros(falta))
        throw new Problema(409, "compra.total_cambiado", "Lo que queda por pagar ha cambiado", `Con la tarjeta regalo, ahora quedan ${euros(falta).replace(".", ",")} ${t.defaultCurrency} por pagar. Revisa el pedido y vuelve a confirmarlo.`, [{ field: "expectedDue", message: euros(falta) }]);
      if (falta > 0) {
        if (!forma) throw noValido([{ field: "paymentMethodId", message: `La tarjeta regalo no llega para todo: elige cómo pagar los ${euros(falta).replace(".", ",")} ${t.defaultCurrency} que faltan` }]);
        // El cobro queda a la espera: con transferencia, hasta que llegue el dinero; contra reembolso, hasta que se entregue y se cobre;
        // con tarjeta o desde el banco, hasta que quien compra pague en la página del proveedor (adonde se le manda ahora).
        await tx.payment.create({ data: { organizationId: t.organizationId, storeId: t.id, orderId: p.id, paymentMethodId: forma.id, provider: forma.provider, methodType: forma.provider,
          amount: euros(falta), currency: t.defaultCurrency, idempotencyKey: `${p.id}:compra`, status: "pending" } });
      } else await this.pedidos.cobradoConTarjeta(tx, quien, t.id, p.id);
      await tx.cart.update({ where: { id: c.id }, data: { status: "converted", email: datos.email, customerId: cliente, updatedAt: new Date(), lastActivityAt: new Date() } });
      const order = await this.verPedido(tx, t, p.id);
      return { respuesta: { orderToken: claveDelPedido, order }, aviso: await this.correoDelPedido(tx, t, order, claveDelPedido) };
    });
  }

  /** El correo que recibe quien compra: lo que ha pedido, cuánto, cómo pagar y el enlace para ver su pedido. */
  private async correoDelPedido(tx: Tx, t: Tienda, p: Awaited<ReturnType<CarritoServicio["verPedido"]>>, clave: string): Promise<Mensaje> {
    const ajustes = await tx.storeSettings.findUnique({ where: { storeId: t.id }, select: { branding: true } });
    const marca = (ajustes?.branding ?? {}) as { displayName?: string; supportEmail?: string };
    const nombre = marca.displayName || t.name, u = t.tr.u, dinero = dineroEn(t.tr.lengua, p.currency);
    const minutos = this.cfg.minutosParaPagar, plazo = minutos < 60 ? u("{n} minutos", { n: minutos }) : minutos === 60 ? u("1 hora") : u("{n} horas", { n: cifraEn(t.tr.lengua, minutos / 60) });
    // El enlace va por el dominio principal de la tienda, si tiene uno comprobado; si no, por la dirección de ZOCO.
    const base = await direccionPublica(tx, t.id, this.cfg.urlTienda);
    const quien = (p.billingAddress ?? p.shippingAddress)?.name.split(/\s+/)[0];
    const lineas = p.items.map((l) => `${l.quantity} × ${l.title}${l.variantTitle ? ` (${l.variantTitle})` : ""}: ${dinero(l.total)}`);
    const texto = [
      quien ? u("Hola, {nombre}:", { nombre: quien }) : u("Hola:"), "",
      u("Hemos recibido tu pedido {pedido} en {tienda}. Gracias por tu compra.", { pedido: p.name, tienda: nombre }), "",
      ...lineas,
      ...(Number(p.discountTotal) ? [`${u("Descuento")}${p.discount?.code ? ` (${p.discount.code})` : p.discount ? ` (${p.discount.name})` : ""}: −${dinero(p.discountTotal)}`] : []),
      ...(p.shippingMethodName ? [`${u("Envío")} (${p.shippingMethodName}): ${Number(p.shippingTotal) ? dinero(p.shippingTotal) : u("gratis")}`] : []),
      u("Total: {importe}, impuestos incluidos.", { importe: dinero(p.total) }),
      ...(p.giftCard ? [u("Pagado con tu tarjeta regalo (termina en {cifras}): −{importe}", { cifras: p.giftCard.last4, importe: dinero(p.giftCard.amount) }), Number(p.amountDue) ? u("Queda por pagar: {importe}", { importe: dinero(p.amountDue) }) : u("No queda nada por pagar.")] : []), "",
      ...(p.giftCards.length ? [u("Tus tarjetas regalo:"), ...p.giftCards.map((g) => `${g.code ?? "····" + g.last4}  (${dinero(g.amount)})`), u("Se usan al pagar en la tienda, escribiendo el código en «Tarjeta regalo»."), ""] : []),
      ...(p.payment ? [u("Cómo pagar: {forma}.", { forma: p.payment.name }), ...(p.payment.instructions ? [p.payment.instructions] : []),
        ...(p.payment.canPay ? [u("Si no terminaste de pagar, puedes hacerlo desde el enlace de tu pedido. Si no se paga en {plazo}, el pedido se cancela solo.", { plazo })] : []), ""] : []),
      u("Puedes ver cómo va tu pedido en este enlace:"), `${base}${enIdioma(t)}/pedido/${clave}`, "",
      ...(marca.supportEmail ? [u("Si tienes cualquier duda, responde a este correo o escríbenos a {correo}.", { correo: marca.supportEmail }), ""] : []),
      nombre,
    ].join("\n");
    return { para: p.email, asunto: u("Tu pedido {pedido} en {tienda}", { pedido: p.name, tienda: nombre }), texto, ...(marca.supportEmail ? { responderA: marca.supportEmail } : {}) };
  }

  /** Quien compra queda como cliente de la tienda: si ya lo era (por su correo), se le junta el pedido sin cambiar sus datos. */
  private async cliente(tx: Tx, t: Tienda, datos: DatosDeCompra, ip: string | null): Promise<string> {
    const base = { organizationId: t.organizationId, storeId: t.id };
    // Dos compras a la vez con el mismo correo: la segunda espera a la primera y se junta con el cliente que esta ha creado.
    const nombre = (datos.billingAddress ?? datos.shippingAddress)?.name.trim().split(/\s+/) ?? [];
    const [creado] = await tx.$queryRaw<{ id: string }[]>`
      INSERT INTO customers (organization_id, store_id, email, first_name, last_name, phone, locale)
      VALUES (${t.organizationId}::uuid, ${t.id}::uuid, ${datos.email}, ${nombre[0] ?? null}, ${nombre.slice(1).join(" ") || null}, ${datos.phone ?? datos.shippingAddress?.phone ?? null}, ${t.tr.lengua})
      ON CONFLICT (store_id, email) DO NOTHING RETURNING id`;
    const nuevo = Boolean(creado);
    const c = creado ?? (await tx.customer.findFirstOrThrow({ where: { storeId: t.id, email: datos.email }, select: { id: true } }));
    // El permiso para mandarle correos solo lo da quien compra marcando la casilla; no marcarla no quita uno que ya diera.
    if (datos.acceptsMarketing) await tx.customerConsent.create({ data: { ...base, customerId: c.id, purpose: "marketing_email", granted: true, source: nuevo ? "compra" : "compra (cliente que ya existía)", ip } });
    return c.id;
  }

  // ───────────── El pedido, con el enlace que recibe quien compra ─────────────
  async pedido(tiendaId: string, clave: string) {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      const p = await tx.order.findFirst({ where: { storeId: t.id, accessKeyHash: huella(clave) }, select: { id: true } });
      if (!p) throw noEncontrado("Ese pedido");
      return this.verPedido(tx, t, p.id);
    }, true);
  }

  async verPedido(tx: Tx, t: Tienda, id: string) {
    const [p, lineas, direcciones, pagos, envios] = await Promise.all([
      tx.order.findFirstOrThrow({ where: { id }, select: { number: true, email: true, status: true, paymentStatus: true, fulfillmentStatus: true, currency: true, taxTotal: true, total: true, pricesIncludeTax: true,
        giftCardAmount: true, giftCard: { select: { codeLast4: true } },
        discountRedemptions: { take: 1, select: { discount: { select: { name: true } }, coupon: { select: { code: true } } } }, shippingMethodName: true, customerNote: true, placedAt: true, cancelledAt: true } }),
      tx.orderItem.findMany({ where: { orderId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { productTitle: true, variantTitle: true, delivery: true, quantity: true, bundleItems: true, isGiftCard: true, total: true, discountAmount: true, taxRate: true, variant: { select: { id: true, product: { select: { id: true, slug: true } } } } } }),
      tx.orderAddress.findMany({ where: { orderId: id }, select: { kind: true, name: true, company: true, line1: true, line2: true, city: true, region: true, postalCode: true, country: true, phone: true } }),
      tx.payment.findMany({ where: { orderId: id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { provider: true, status: true, paymentMethod: { select: { id: true, displayName: true, config: true, isEnabled: true } } } }),
      tx.shipment.findMany({ where: { orderId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { carrier: true, trackingNumber: true, trackingUrl: true, status: true, shippedAt: true, deliveredAt: true } }),
    ]);
    // Todo con los impuestos dentro, como lo ve quien compra: el envío es lo que queda del total tras los productos.
    const productos = lineas.reduce((n, l) => n + centimos(l.total), 0), total = centimos(p.total);
    // Lo rebajado en cada línea, con los impuestos dentro: las líneas se enseñan a su precio y el descuento aparte.
    const rebaja = (l: (typeof lineas)[number]) => (p.pricesIncludeTax ? centimos(l.discountAmount) : Math.round(centimos(l.discountAmount) * (1 + Number(l.taxRate.toFixed(4)))));
    const descuento = lineas.reduce((n, l) => n + rebaja(l), 0), canje = p.discountRedemptions[0];
    const direccion = (clase: "shipping" | "billing") => { const d = direcciones.find((x) => x.kind === clase); if (!d) return null; const { kind: _clase, ...resto } = d; return resto; };
    const pago = pagos[0], conTarjeta = centimos(p.giftCardAmount);
    // Las tarjetas regalo compradas en este pedido, con su código, en cuanto está cobrado.
    const compradas = lineas.some((l) => l.isGiftCard) && (p.paymentStatus === "paid" || p.paymentStatus === "partially_refunded") ? await this.tarjetas.dePedido(tx, id) : [];
    // Las instrucciones para pagar y los nombres, en el idioma en el que se ve la tienda. Lo que se guardó con el pedido (el nombre de
    // cada producto al comprarlo) se traduce si sigue diciendo lo mismo que hoy; si ha cambiado, se queda como se compró.
    const forma = pago?.paymentMethod ?? null;
    // La forma de envío se guardó con el pedido solo por su nombre: si la tienda sigue teniendo una que se llama igual, se usa su traducción.
    const deEnvio = t.tr.idioma && p.shippingMethodName ? await tx.shippingMethod.findFirst({ where: { storeId: t.id, name: p.shippingMethodName }, select: { id: true } }) : null;
    const envioDicho = deEnvio ? t.tr.de("shipping_method", deEnvio.id, "name", p.shippingMethodName) : p.shippingMethodName;
    const instrucciones = pago?.status === "pending" ? (pago.provider === "transferencia" ? (forma ? t.tr.de("payment_method", forma.id, "instructions", ((forma.config ?? {}) as { instructions?: string }).instructions ?? null) : null)
      : pago.provider === "contra_reembolso" ? t.tr.u("Pagas al recibir el paquete.") : null) : null;
    return {
      number: Number(p.number), name: `#${p.number}`, email: p.email, placedAt: p.placedAt, cancelledAt: p.cancelledAt, status: p.status, paymentStatus: p.paymentStatus, fulfillmentStatus: p.fulfillmentStatus,
      currency: p.currency, items: lineas.map((l) => ({ title: l.variant ? t.tr.de("product", l.variant.product.id, "title", l.productTitle) : l.productTitle,
        variantTitle: l.variant ? t.tr.de("variant", l.variant.id, "title", l.variantTitle) : l.variantTitle, productSlug: l.variant?.product.slug ?? null, delivery: l.delivery, giftCard: l.isGiftCard, quantity: l.quantity,
        unitPrice: euros(Math.round((centimos(l.total) + rebaja(l)) / l.quantity)), total: euros(centimos(l.total) + rebaja(l)),
        // Si es un pack, lo que llevaba al comprarlo.
        bundle: l.bundleItems ? (l.bundleItems as unknown as ParteVendida[]).map((x) => ({ title: x.title, quantity: x.quantity })) : null })),
      subtotal: euros(productos + descuento), discountTotal: euros(descuento), discount: canje ? { name: canje.discount.name, code: canje.coupon?.code ?? null } : null, shippingTotal: euros(total - productos), taxTotal: p.taxTotal.toFixed(2), total: euros(total), shippingMethodName: envioDicho, customerNote: p.customerNote,
      // Lo que pagó una tarjeta regalo y lo que queda (o quedaba) por pagar con otra forma de pago.
      giftCard: conTarjeta ? { last4: p.giftCard?.codeLast4 ?? "", amount: euros(conTarjeta) } : null, amountDue: euros(total - conTarjeta), giftCards: compradas,
      shippingAddress: direccion("shipping"), billingAddress: direccion("billing"),
      // Con tarjeta o desde el banco, quien compra puede (volver a) pagar mientras el pedido siga pendiente de pago.
      payment: pago ? { provider: pago.provider, name: (forma ? t.tr.de("payment_method", forma.id, "displayName", forma.displayName) : null) ?? PROVEEDORES[pago.provider]?.nombre ?? pago.provider, status: pago.status, instructions: instrucciones,
        online: Boolean(PROVEEDORES[pago.provider]?.enLinea),
        canPay: Boolean(PROVEEDORES[pago.provider]?.enLinea) && !p.cancelledAt && (p.paymentStatus === "unpaid" || p.paymentStatus === "failed") && pago.status !== "captured" && Boolean(pago.paymentMethod?.isEnabled) } : null,
      shipments: envios,
    };
  }

  // ───────────── Piezas ─────────────
  /** Abre un carrito de esta tienda por su clave. Uno ya pagado, caducado o de otra tienda responde igual: no existe. */
  private async abrir(tx: Tx, t: Tienda, token: string, paraCambiar = false): Promise<Carrito> {
    const c = await tx.cart.findFirst({ where: { tokenHash: huella(token), storeId: t.id }, select: { id: true, storeId: true, currency: true, status: true, email: true, couponId: true, giftCardId: true, updatedAt: true, expiresAt: true } });
    if (!c || (c.expiresAt && c.expiresAt < new Date())) throw noEncontrado("Ese carrito");
    if (c.status === "converted") throw paraCambiar ? choca("Ese carrito ya es un pedido", "Empieza un carrito nuevo para seguir comprando.") : noEncontrado("Ese carrito");
    const { expiresAt: _caduca, ...resto } = c;
    return resto;
  }
  /** Cada cambio alarga la vida del carrito y lo devuelve a abierto si se había dado por abandonado. */
  private tocar(tx: Tx, id: string): Promise<Carrito> {
    const ahora = new Date();
    return tx.cart.update({ where: { id }, data: { status: "open", abandonedAt: null, lastActivityAt: ahora, updatedAt: ahora, expiresAt: new Date(ahora.getTime() + DIAS_DE_CARRITO * 86_400_000) },
      select: { id: true, storeId: true, currency: true, status: true, email: true, couponId: true, giftCardId: true, updatedAt: true } });
  }

  /** Una variante que se puede comprar ahora: de un producto a la venta, con precio. Con su precio con impuestos y lo que queda. */
  private async vendible(tx: Tx, t: Tienda, varianteId: string, campo = "variantId") {
    const v = await tx.productVariant.findFirst({ where: { id: varianteId, storeId: t.id, deletedAt: null, product: { status: "active", deletedAt: null } },
      select: { id: true, productId: true, title: true, trackInventory: true, product: { select: { title: true, delivery: true, taxClassId: true } } } });
    const [precios, tipos] = v ? await Promise.all([this.escaparate.precios(tx, t, [v.id]), this.escaparate.tipos(tx, t)]) : [new Map(), new Map()];
    if (!v || !precios.has(v.id)) throw noValido([{ field: campo, message: "Ese producto ya no está a la venta" }]);
    const libre = (await this.escaparate.existencias(tx, [v.id])).get(v.id) ?? 0;
    const sinLimite = v.product.delivery === "download" || !v.trackInventory;
    return { id: v.id, productoId: v.productId, nombre: v.title === "Única" ? v.product.title : `${v.product.title} · ${v.title}`, precio: this.escaparate.bruto(t, precios.get(v.id)!.amount, tipos.get(v.product.taxClassId) ?? 0),
      maximo: sinLimite ? MAX_UNIDADES : Math.min(MAX_UNIDADES, libre) };
  }
  private cabe(v: { nombre: string; maximo: number }, cantidad: number, campo: string) {
    if (cantidad > v.maximo) throw noValido([{ field: campo, message: v.maximo === 0 ? `De «${v.nombre}» no queda ninguna` : `De «${v.nombre}» solo ${v.maximo === 1 ? "queda 1" : `quedan ${v.maximo}`}` }]);
  }

  /** El carrito como lo ve quien compra. */
  private async ver(tx: Tx, t: Tienda, c: Carrito) { return (await this.leer(tx, t, c)).vista; }

  /**
   * El carrito con los precios de ahora y los impuestos dentro. Cada línea dice si se puede comprar tal cual («problem»): si el
   * producto ya no está a la venta o si no quedan tantas. Las que tienen problema no suman. Aparte, lo que hace falta para calcular envíos.
   */
  private async leer(tx: Tx, t: Tienda, c: Carrito, pais?: string) {
    const lineas: Linea[] = await tx.cartItem.findMany({ where: { cartId: c.id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, variantId: true, quantity: true, createdAt: true } });
    const ids = lineas.map((l) => l.variantId);
    const variantes = ids.length ? await tx.productVariant.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, trackInventory: true, weightGrams: true, deletedAt: true,
      variantAttributeValues: { select: { attributeValue: { select: { id: true, value: true, attribute: { select: { id: true, name: true } } } } } },
      product: { select: { id: true, slug: true, title: true, status: true, delivery: true, taxClassId: true, deletedAt: true, isGiftCard: true } } } }) : [];
    const [precios, existencias, tipos, fotos] = await Promise.all([this.escaparate.precios(tx, t, ids), this.escaparate.existencias(tx, ids), this.escaparate.tipos(tx, t),
      this.escaparate.fotos(tx, t.id, [...new Set(variantes.map((v) => v.product.id))], true)]);
    // Para el envío cuenta el impuesto del país de destino, si ya se sabe; si no, el de la tienda.
    const destino = pais && pais !== t.country ? new Map((await tx.taxRate.findMany({ where: { storeId: t.id, country: pais, region: null }, select: { taxClassId: true, rate: true } })).map((r) => [r.taxClassId, Number(r.rate.toFixed(4))])) : tipos;
    const filas = lineas.map((l) => {
      const v = variantes.find((x) => x.id === l.variantId)!;
      const precio = precios.get(v.id), tipo = tipos.get(v.product.taxClassId) ?? 0;
      const aLaVenta = !v.deletedAt && !v.product.deletedAt && v.product.status === "active" && precio !== undefined;
      const sinLimite = v.product.delivery === "download" || !v.trackInventory, libre = existencias.get(v.id) ?? 0;
      const problema = !aLaVenta ? "Ya no está a la venta" : !sinLimite && libre < l.quantity ? (libre === 0 ? "Ya no queda ninguna" : `Solo ${libre === 1 ? "queda 1" : `quedan ${libre}`}`) : null;
      const unidad = precio ? this.escaparate.bruto(t, precio.amount, tipo) : 0, lista = fotos.get(v.product.id) ?? [];
      // Los nombres, en el idioma en el que se ve la tienda.
      const publica = { id: l.id, variantId: v.id, productSlug: v.product.slug, title: t.tr.de("product", v.product.id, "title", v.product.title), variantTitle: v.title === "Única" ? null : t.tr.de("variant", v.id, "title", v.title), delivery: v.product.delivery,
        options: Object.fromEntries(v.variantAttributeValues.map((o) => [t.tr.de("attribute", o.attributeValue.attribute.id, "name", o.attributeValue.attribute.name), t.tr.de("attribute_value", o.attributeValue.id, "value", o.attributeValue.value)])),
        image: lista.find((f) => f.variantId === v.id) ?? lista[0] ?? null, quantity: l.quantity, unitPrice: euros(unidad),
        compareAtPrice: precio?.compareAt != null ? euros(this.escaparate.bruto(t, precio.compareAt, tipo)) : null, total: euros(unidad * l.quantity),
        maxQuantity: sinLimite ? MAX_UNIDADES : Math.min(MAX_UNIDADES, libre), problem: t.tr.aviso(problema) };
      return { publica: { ...publica, giftCard: v.product.isGiftCard }, centimos: unidad * l.quantity, tipo, producto: v.product.id, esTarjeta: v.product.isGiftCard,
        // Lo que pesa la línea en el pedido (con el precio tal como lo guarda la tienda) y su impuesto en el destino.
        envio: { bruto: (precio?.amount ?? 0) * l.quantity, tipo: destino.get(v.product.taxClassId) ?? 0, cantidad: l.quantity, v: { weightGrams: v.weightGrams, product: { delivery: v.product.delivery } } } };
    });
    const validas = filas.filter((f) => !f.publica.problem);
    const total = validas.reduce((n, f) => n + f.centimos, 0);
    // El descuento: el del cupón que se haya puesto o, si no hay cupón, el automático que más ahorra.
    const categorias = await this.descuentos.categoriasDe(tx, t.id, [...new Set(validas.map((f) => f.producto))]);
    // Las tarjetas regalo no entran en ningún descuento, ni las puede pagar otra tarjeta regalo.
    const rebajables = validas.filter((f) => !f.esTarjeta), enTarjetas = validas.filter((f) => f.esTarjeta).reduce((n, f) => n + f.centimos, 0);
    const { elegido, motivo } = rebajables.length ? await this.descuentos.elegir(tx, t.id, rebajables.map((f) => ({ clave: f.publica.id, producto: f.producto, categorias: categorias.get(f.producto) ?? [], importe: f.centimos, cantidad: f.publica.quantity })), c.couponId)
      : { elegido: null, motivo: null };
    const rebaja = (f: (typeof filas)[number]) => elegido?.porLinea.get(f.publica.id) ?? 0;
    const ahorro = elegido?.ahorroEnProductos ?? 0;
    const impuesto = validas.reduce((n, f) => { const x = f.centimos - rebaja(f); return n + Math.round(x - x / (1 + f.tipo)); }, 0);
    const codigo = c.couponId ? (await tx.coupon.findUnique({ where: { id: c.couponId }, select: { code: true } }))?.code ?? null : null;
    // La tarjeta regalo puesta: lo que le queda y lo que pagaría de los productos (el envío se suma al pagar). Si ya no vale, se dice por qué.
    const tarjeta = c.giftCardId ? await tx.giftCard.findFirst({ where: { id: c.giftCardId, storeId: t.id }, select: { id: true, codeLast4: true, currency: true, balanceAmount: true, expiresAt: true, disabledAt: true } }) : null;
    const saldo = tarjeta ? Math.round(Number(tarjeta.balanceAmount.toFixed(2)) * 100) : 0, motivoDeLaTarjeta = tarjeta ? this.tarjetas.motivo(tarjeta, c.currency) : null;
    const cubre = tarjeta && !motivoDeLaTarjeta ? Math.min(saldo, Math.max(0, total - ahorro - enTarjetas)) : 0;
    return {
      vista: { currency: c.currency, items: filas.map((f) => ({ ...f.publica, discount: rebaja(f) ? euros(rebaja(f)) : null })), itemCount: validas.reduce((n, f) => n + f.publica.quantity, 0),
        subtotal: euros(total), discountTotal: euros(ahorro), total: euros(total - ahorro), taxIncluded: euros(impuesto),
        discount: elegido ? { name: elegido.nombre, code: elegido.codigo, amount: euros(ahorro), freeShipping: elegido.envioGratis } : null,
        coupon: codigo ? { code: codigo, problem: t.tr.aviso(motivo) } : null,
        // «notCovered» es lo que la tarjeta no puede pagar (otras tarjetas regalo que haya en el carrito).
        giftCard: tarjeta ? { last4: tarjeta.codeLast4, balance: euros(saldo), applied: euros(cubre), notCovered: euros(enTarjetas), problem: t.tr.aviso(motivoDeLaTarjeta) } : null, amountDue: euros(total - ahorro - cubre),
        requiresShipping: envia(t.kind) && validas.some((f) => f.publica.delivery === "shipped"), updatedAt: c.updatedAt },
      paraEnvio: validas.map((f) => f.envio), envioGratis: elegido?.envioGratis ?? false,
      elegido: elegido ? { discountId: elegido.discountId, couponId: elegido.couponId } : null, motivoDelCupon: motivo,
      tarjeta: tarjeta ? { id: tarjeta.id, motivo: motivoDeLaTarjeta } : null,
    };
  }
}
