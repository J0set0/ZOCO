// Pedidos: los tipos y los nombres que comparten sus pantallas.
import type { Tono } from "./piezas";

export type EstadoDePedido = "pending" | "confirmed" | "processing" | "completed" | "cancelled";
export type CobroDePedido = "unpaid" | "authorized" | "paid" | "partially_refunded" | "refunded" | "failed";
export interface PedidoEnLista {
  id: string; number: number; name: string; email: string; customerId: string | null; customerName: string | null; status: EstadoDePedido; paymentStatus: CobroDePedido; fulfillmentStatus: string;
  currency: string; pricesIncludeTax: boolean; subtotal: string; discountTotal: string; shippingTotal: string; taxTotal: string; total: string; customerNote: string | null; shippingMethodName: string | null; source: string;
  placedAt: string; paidAt: string | null; cancelledAt: string | null; cancelReason: string | null; units: number;
}
export interface LineaDePedido { id: string; variantId: string | null; productTitle: string; variantTitle: string | null; sku: string | null; delivery: "shipped" | "download"; quantity: number; unitPrice: string; taxRate: string; taxAmount: string; total: string; discountAmount?: string; returned: number; shipped: number; reserved: { warehouseName: string; quantity: number }[];
  /** Si es un pack, lo que llevaba al venderse. */
  bundleItems?: { variantId: string; quantity: number; title: string }[] | null }
export interface DireccionDePedido { name: string; company: string | null; taxId: string | null; line1: string; line2: string | null; city: string; region: string | null; postalCode: string; country: string; phone: string | null }
export interface Cobro { id: string; provider: string; status: "pending" | "authorized" | "captured" | "failed" | "cancelled"; amount: string; currency: string; capturedAt: string | null; createdAt: string; methodName: string;
  cardBrand?: string | null; cardLast4?: string | null; providerPaymentId?: string | null; errorMessage?: string | null; refunds: { amount: string; reason: string | null; createdAt: string }[] }
/** Los cobros con tarjeta o desde el banco: los hace el cliente en la tienda, y el dinero lo devuelve su proveedor. */
export const EN_LINEA: Record<string, { proveedor: string; pregunta: boolean }> = {
  stripe: { proveedor: "Stripe", pregunta: true }, redsys: { proveedor: "Redsys", pregunta: false }, gocardless: { proveedor: "GoCardless", pregunta: true },
};
const MARCAS: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", diners: "Diners", jcb: "JCB" };
/** «Visa ···· 4242», si se sabe. */
export const tarjetaDe = (g: Cobro): string | null => (g.cardBrand || g.cardLast4 ? [g.cardBrand ? MARCAS[g.cardBrand] ?? g.cardBrand : "Tarjeta", g.cardLast4 ? `···· ${g.cardLast4}` : ""].filter(Boolean).join(" ") : null);
export interface Envio { id: string; carrier: string | null; trackingNumber: string | null; trackingUrl: string | null; status: "pending" | "shipped" | "in_transit" | "delivered" | "failed" | "returned"; shippedAt: string | null; deliveredAt: string | null;
  warehouseName: string | null; items: { orderItemId: string; quantity: number }[] }
/** Cómo va cada paquete. */
export const ESTADOS_DE_ENVIO: Record<Envio["status"], { nombre: string; tono: Tono }> = {
  pending: { nombre: "Preparándose", tono: "aviso" }, shipped: { nombre: "Ha salido", tono: "info" }, in_transit: { nombre: "En camino", tono: "info" }, delivered: { nombre: "Entregado", tono: "bien" },
  failed: { nombre: "Sin entregar", tono: "error" }, returned: { nombre: "Devuelto", tono: "" },
};
export interface Pedido extends Omit<PedidoEnLista, "units"> { items: LineaDePedido[]; shippingAddress: DireccionDePedido | null; billingAddress: DireccionDePedido | null; payments: Cobro[] | null; shipments: Envio[]; returns: Devolucion[];
  invoices: FacturaCorta[]; invoicing: { ready: boolean; missing: string[]; ownData: boolean } | null; downloads: Descarga[];
  discount?: { id: string; name: string; code: string | null; saved: string } | null;
  /** Lo que pagó una tarjeta regalo (y cuánto de eso ha vuelto ya a la tarjeta), y lo que queda por cobrar con otra forma de pago. */
  giftCard?: { id: string; last4: string; amount: string; returned: string } | null; amountDue?: string }
/** Un enlace de descarga de un producto digital comprado. */
export interface Descarga { id: string; orderItemId: string; title: string; fileName: string; downloads: number; downloadLimit: number | null; expiresAt: string | null; revokedAt: string | null; createdAt: string; status: "active" | "expired" | "used_up" | "revoked" }
export const ESTADOS_DE_DESCARGA: Record<Descarga["status"], { nombre: string; tono: Tono }> = {
  active: { nombre: "Activo", tono: "bien" }, expired: { nombre: "Caducado", tono: "aviso" }, used_up: { nombre: "Descargas gastadas", tono: "aviso" }, revoked: { nombre: "Anulado", tono: "error" },
};
export interface FacturaCorta { id: string; kind: "invoice" | "credit_note"; name: string; issuedAt: string; total: string }
export interface LineaDeFactura { orderItemId: string | null; description: string; sku: string | null; quantity: number; unitPrice: string; taxRate: string; base: string; tax: string; total: string; discount?: string }
export interface Parte { name: string | null; legalName?: string; taxId: string | null; line1?: string; line2?: string | null; postalCode?: string; city?: string; region?: string | null; country?: string; countryName?: string; email?: string; storeName?: string }
export interface Factura { id: string; kind: "invoice" | "credit_note"; series: string; number: number; name: string; issuedAt: string; currency: string; subtotal: string; taxTotal: string; total: string;
  seller: Parte; buyer: Parte; lines: LineaDeFactura[]; taxes: { rate: string; base: string; tax: string }[]; orderId: string; orderName: string; rectifiesId: string | null; rectifiesName: string | null; reason: string | null }
export const CLASES_DE_FACTURA: Record<Factura["kind"], string> = { invoice: "Factura", credit_note: "Factura rectificativa" };
export interface Devolucion { id: string; status: string; reason: string | null; receivedAt: string | null; items: { orderItemId: string; quantity: number; restock: boolean }[]; refunded: string | null }
/** Una forma de envío de la tienda con los países a los que llega, para ofrecerla al apuntar un pedido. */
export interface EnvioDeTienda { id: string; name: string; price: string; freeOver: string | null; countries: string[] }
export interface Paso { id: string; fromStatus: string | null; toStatus: string; note: string | null; createdAt: string; by: string | null }

export const ESTADOS_DE_PEDIDO: Record<EstadoDePedido, { nombre: string; tono: Tono }> = {
  pending: { nombre: "Pendiente", tono: "aviso" }, confirmed: { nombre: "Confirmado", tono: "info" }, processing: { nombre: "En preparación", tono: "info" }, completed: { nombre: "Completado", tono: "bien" }, cancelled: { nombre: "Cancelado", tono: "error" },
};
export const COBROS_DE_PEDIDO: Record<CobroDePedido, { nombre: string; tono: Tono }> = {
  unpaid: { nombre: "Sin cobrar", tono: "aviso" }, authorized: { nombre: "Autorizado", tono: "info" }, paid: { nombre: "Cobrado", tono: "bien" }, partially_refunded: { nombre: "Dinero devuelto en parte", tono: "aviso" },
  refunded: { nombre: "Dinero devuelto", tono: "" }, failed: { nombre: "Cobro fallido", tono: "error" },
};
export const ESTADOS_DE_COBRO: Record<Cobro["status"], { nombre: string; tono: Tono }> = {
  pending: { nombre: "A la espera", tono: "aviso" }, authorized: { nombre: "Autorizado", tono: "info" }, captured: { nombre: "Cobrado", tono: "bien" }, failed: { nombre: "Fallido", tono: "error" }, cancelled: { nombre: "Anulado", tono: "" },
};
/** Cómo se cuenta cada paso del historial de un pedido. */
export const PASOS: Record<string, string> = { pending: "Pedido creado", confirmed: "Pedido confirmado", processing: "En preparación", completed: "Pedido completado", cancelled: "Pedido cancelado", fulfilled: "Salida del género", partially_fulfilled: "Salida de una parte", shipment_in_transit: "Paquete en camino", shipment_delivered: "Paquete entregado", shipment_failed: "Paquete sin entregar", refunded: "Dinero devuelto", returned: "Devolución de género" };
export const nombreDeLinea = (l: { productTitle: string; variantTitle: string | null }): string => (l.variantTitle ? `${l.productTitle} · ${l.variantTitle}` : l.productTitle);
/** Un cliente que pidió que se borraran sus datos deja en sus pedidos un correo de relleno: no se enseña. */
export const sinDatos = (correo: string): boolean => correo.endsWith("@cliente.invalid");
export const quienCompra = (p: { customerName: string | null; email: string }): string => p.customerName ?? (sinDatos(p.email) ? "Cliente sin datos" : p.email);
