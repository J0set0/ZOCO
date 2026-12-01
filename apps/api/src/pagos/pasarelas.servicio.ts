// ZOCO · Los proveedores de pago de cada tienda: cuál es cuál, sus claves (guardadas cifradas, nunca devueltas) y la devolución de dinero.
import { Inject, Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { cifrar, descifrar } from "../nucleo/criptografia.js";
import { choca } from "../nucleo/errores.js";
import { gocardless } from "./gocardless.js";
import { centimos, type Claves, type Pasarela } from "./pasarelas.js";
import { redsys } from "./redsys.js";
import { stripe } from "./stripe.js";

export const EN_LINEA = ["stripe", "redsys", "gocardless"] as const;
export type ProveedorEnLinea = (typeof EN_LINEA)[number];
export const esEnLinea = (proveedor: string): proveedor is ProveedorEnLinea => (EN_LINEA as readonly string[]).includes(proveedor);

@Injectable()
export class Pasarelas {
  private readonly todas: Record<ProveedorEnLinea, Pasarela>;
  constructor(@Inject(CONFIGURACION) private readonly cfg: Configuracion) {
    const p = cfg.pasarelas;
    this.todas = {
      stripe: stripe(p.stripe),
      redsys: redsys({ pruebas: p.redsysPruebas, real: p.redsysReal }),
      gocardless: gocardless({ pruebas: p.gocardlessPruebas, real: p.gocardlessReal }),
    };
  }

  de(proveedor: string): Pasarela | undefined { return esEnLinea(proveedor) ? this.todas[proveedor] : undefined; }

  /** Las claves se guardan juntas y cifradas con el secreto del servidor. En la base de datos solo queda el texto cifrado. */
  cifrar(claves: Claves): string { return cifrar(this.cfg.secreto, JSON.stringify(claves)); }
  claves(guardadas: string | null): Claves | null {
    if (!guardadas) return null;
    try { return JSON.parse(descifrar(this.cfg.secreto, guardadas)) as Claves; } catch { return null; }
  }

  /** Dónde tiene que mandar el proveedor sus avisos para una tienda: por la dirección pública de las tiendas, que la pasa a la API. */
  direccionDeAvisos(proveedor: string, tiendaId: string): string {
    return `${this.cfg.urlTienda}/api/v1/payments/webhooks/${proveedor}?store=${tiendaId}`;
  }

  /**
   * Lo que se puede enseñar en el panel de una forma de pago en línea: los datos que pide, los que no son secretos tal cual
   * (número de comercio, terminal, entorno) y la dirección de avisos. De los secretos solo se dice si están puestos.
   */
  ficha(proveedor: string, tiendaId: string, guardadas: string | null) {
    const p = this.de(proveedor);
    if (!p) return null;
    const c = this.claves(guardadas) ?? {};
    return {
      fields: p.campos.map((f) => ({ key: f.clave, label: f.etiqueta, help: f.ayuda, secret: f.secreto, options: f.opciones ?? null, filled: Boolean(c[f.clave]), value: f.secreto ? null : c[f.clave] ?? null })),
      webhookUrl: p.avisoEnSuPanel ? this.direccionDeAvisos(proveedor, tiendaId) : null,
      currencies: p.monedas,
    };
  }

  /**
   * Devuelve dinero de un cobro en línea a través de su proveedor. Se llama dentro de la transacción que apunta la devolución:
   * si el proveedor no la hace, no se apunta nada. La misma clave evita que un reintento devuelva dos veces.
   */
  async devolver(tx: Tx, pago: { id: string; provider: string; providerPaymentId: string | null; currency: string; paymentMethodId: string | null }, importe: number, clave: string): Promise<string> {
    const p = this.de(pago.provider)!;
    const forma = pago.paymentMethodId ? await tx.paymentMethod.findFirst({ where: { id: pago.paymentMethodId }, select: { credentialsRef: true, displayName: true } }) : null;
    const claves = this.claves(forma?.credentialsRef ?? null);
    if (!claves) throw choca(`${forma?.displayName ?? p.nombre} está desconectada`, `Vuelve a poner las claves de ${p.nombre} en la tienda (Pagos) para poder devolver el dinero.`);
    if (!pago.providerPaymentId) throw choca(`${p.nombre} no conoce este cobro`, "No se puede devolver desde aquí. Hazlo en el panel del proveedor.");
    const hechas = await tx.refund.findMany({ where: { paymentId: pago.id, status: "succeeded" }, select: { amount: true } });
    const { referencia } = await p.devolver(claves, { referencia: pago.providerPaymentId, importe, moneda: pago.currency, clave, yaDevuelto: hechas.reduce((n, d) => n + centimos(d.amount), 0) });
    return referencia;
  }
}
