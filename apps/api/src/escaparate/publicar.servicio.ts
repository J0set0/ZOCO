// ZOCO · Publicar una tienda en internet y retirarla. Antes de publicar se comprueba que la tienda tiene lo que la ley y la venta piden.
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, anunciar } from "../nucleo/comun.js";
import { Problema } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { FacturasServicio } from "../facturas/facturas.servicio.js";
import { envia, PROVEEDORES, TIENDA, TiendasServicio, type TipoDeTienda } from "../tiendas/tiendas.servicio.js";

export interface Requisito { key: string; ok: boolean; title: string; detail: string }

@Injectable()
export class PublicarServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio, private readonly facturas: FacturasServicio) {}

  /** Lo que tiene que tener una tienda para abrirla al público, y si ya lo tiene. */
  private async requisitos(tx: Tx, quien: Quien, t: { id: string; kind: string; defaultCurrency: string }): Promise<Requisito[]> {
    const [vendibles, formas, envios, fiscales, ajustes] = await Promise.all([
      tx.product.count({ where: { storeId: t.id, status: "active", deletedAt: null,
        productVariants: { some: { deletedAt: null, productPrices: { some: { currency: t.defaultCurrency, validFrom: { lte: new Date() } } } } } } }),
      tx.paymentMethod.findMany({ where: { storeId: t.id, isEnabled: true }, select: { provider: true } }),
      envia(t.kind as TipoDeTienda) ? tx.shippingMethod.count({ where: { storeId: t.id, isEnabled: true, zone: { countries: { isEmpty: false } } } }) : Promise.resolve(1),
      this.facturas.listo(tx, quien, t.id),
      tx.storeSettings.findUnique({ where: { storeId: t.id }, select: { branding: true } }),
    ]);
    const deVerdad = formas.filter((f) => !PROVEEDORES[f.provider]?.soloPruebas).length;
    const correo = ((ajustes?.branding ?? {}) as { supportEmail?: string }).supportEmail;
    return [
      { key: "products", ok: vendibles > 0, title: "Un producto a la venta", detail: vendibles > 0 ? `${vendibles === 1 ? "1 producto" : `${vendibles} productos`} a la venta con precio` : "Pon a la venta al menos un producto con su precio" },
      { key: "payments", ok: deVerdad > 0, title: "Una forma de cobrar de verdad", detail: deVerdad > 0 ? "El público puede pagar" : "Activa la transferencia, el contra reembolso u otra forma de cobro. El pago de prueba no se ofrece al público" },
      { key: "shipping", ok: envios > 0, title: "Una forma de envío", detail: !envia(t.kind as TipoDeTienda) ? "Esta tienda solo vende cosas que se descargan" : envios > 0 ? "Hay a dónde enviar" : "Activa una forma de envío con algún país" },
      { key: "legal", ok: fiscales.ready, title: "Los datos de quien vende", detail: fiscales.ready ? "Salen en el aviso legal de la tienda" : `La ley pide enseñarlos en la tienda. Falta: ${fiscales.missing.join(", ")}` },
      { key: "contact", ok: Boolean(correo), title: "Un correo para los clientes", detail: correo ? correo : "Ponlo en la marca de la tienda: la ley pide una forma de contacto" },
    ];
  }

  async estado(quien: Quien, tiendaId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const t = await this.tiendas.abrir(tx, quien, tiendaId);
      const lista = t.status === "archived" ? [] : await this.requisitos(tx, quien, t);
      return { status: t.status, publishedAt: t.publishedAt, ready: t.status !== "archived" && lista.every((r) => r.ok), checks: lista };
    });
  }

  async publicar(quien: Quien, tiendaId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const t = await this.tiendas.abrir(tx, quien, tiendaId, true);
      if (t.status === "published") return t; // publicar dos veces no cambia nada, tampoco la fecha en que se abrió
      const lista = await this.requisitos(tx, quien, t);
      const faltan = lista.filter((r) => !r.ok);
      if (faltan.length) throw new Problema(422, "tienda.sin_requisitos", "Todavía no se puede publicar", "Falta algo que la tienda necesita para vender.", faltan.map((r) => ({ field: r.key, message: r.detail })));
      const ahora = new Date();
      const nueva = await tx.store.update({ where: { id: tiendaId }, data: { status: "published", publishedAt: ahora, updatedAt: ahora }, select: TIENDA });
      await anotar(tx, quien, "tienda.publicar", "tienda", tiendaId, { nombre: t.name }, tiendaId);
      await anunciar(tx, quien, "store.published", "store", tiendaId, {}, tiendaId);
      return nueva;
    });
  }

  async retirar(quien: Quien, tiendaId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const t = await this.tiendas.abrir(tx, quien, tiendaId);
      if (t.status !== "published") return t;
      const nueva = await tx.store.update({ where: { id: tiendaId }, data: { status: "draft", publishedAt: null, updatedAt: new Date() }, select: TIENDA });
      await anotar(tx, quien, "tienda.retirar", "tienda", tiendaId, { nombre: t.name }, tiendaId);
      return nueva;
    });
  }
}
