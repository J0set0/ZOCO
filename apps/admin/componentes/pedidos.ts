// Pedidos: los tipos y los nombres que comparten sus pantallas.
import type { Tono } from "./piezas";

export type EstadoDePedido = "pending" | "confirmed" | "processing" | "completed" | "cancelled";
export type CobroDePedido = "unpaid" | "authorized" | "paid" | "partially_refunded" | "refunded" | "failed";
export interface PedidoEnLista {
  id: string; number: number; name: string; email: string; customerId: string | null; customerName: string | null; status: EstadoDePedido; paymentStatus: CobroDePedido; fulfillmentStatus: string;
  currency: string; pricesIncludeTax: boolean; subtotal: string; discountTotal: string; shippingTotal: string; taxTotal: string; total: string; customerNote: string | null; source: string;
  placedAt: string; paidAt: string | null; cancelledAt: string | null; cancelReason: string | null; units: number;
}
export interface LineaDePedido { id: string; variantId: string | null; productTitle: string; variantTitle: string | null; sku: string | null; delivery: "shipped" | "download"; quantity: number; unitPrice: string; taxRate: string; taxAmount: string; total: string; reserved: { warehouseName: string; quantity: number }[] }
export interface DireccionDePedido { name: string; company: string | null; taxId: string | null; line1: string; line2: string | null; city: string; region: string | null; postalCode: string; country: string; phone: string | null }
export interface Cobro { id: string; provider: string; status: "pending" | "authorized" | "captured" | "failed" | "cancelled"; amount: string; currency: string; capturedAt: string | null; createdAt: string; methodName: string; refunds: { amount: string; reason: string | null; createdAt: string }[] }
export interface Envio { id: string; carrier: string | null; trackingNumber: string | null; trackingUrl: string | null; status: string; shippedAt: string | null; warehouseName: string | null }
export interface Pedido extends Omit<PedidoEnLista, "units"> { items: LineaDePedido[]; shippingAddress: DireccionDePedido | null; billingAddress: DireccionDePedido | null; payments: Cobro[] | null; shipments: Envio[] }
export interface Paso { id: string; fromStatus: string | null; toStatus: string; note: string | null; createdAt: string; by: string | null }

export const ESTADOS_DE_PEDIDO: Record<EstadoDePedido, { nombre: string; tono: Tono }> = {
  pending: { nombre: "Pendiente", tono: "aviso" }, confirmed: { nombre: "Confirmado", tono: "info" }, processing: { nombre: "En preparación", tono: "info" }, completed: { nombre: "Completado", tono: "bien" }, cancelled: { nombre: "Cancelado", tono: "error" },
};
export const COBROS_DE_PEDIDO: Record<CobroDePedido, { nombre: string; tono: Tono }> = {
  unpaid: { nombre: "Sin cobrar", tono: "aviso" }, authorized: { nombre: "Autorizado", tono: "info" }, paid: { nombre: "Cobrado", tono: "bien" }, partially_refunded: { nombre: "Devuelto en parte", tono: "aviso" },
  refunded: { nombre: "Dinero devuelto", tono: "" }, failed: { nombre: "Cobro fallido", tono: "error" },
};
export const ESTADOS_DE_COBRO: Record<Cobro["status"], { nombre: string; tono: Tono }> = {
  pending: { nombre: "A la espera", tono: "aviso" }, authorized: { nombre: "Autorizado", tono: "info" }, captured: { nombre: "Cobrado", tono: "bien" }, failed: { nombre: "Fallido", tono: "error" }, cancelled: { nombre: "Anulado", tono: "" },
};
/** Cómo se cuenta cada paso del historial de un pedido. */
export const PASOS: Record<string, string> = { pending: "Pedido creado", confirmed: "Pedido confirmado", processing: "En preparación", completed: "Pedido completado", cancelled: "Pedido cancelado", fulfilled: "Salida del género", refunded: "Dinero devuelto" };
export const nombreDeLinea = (l: { productTitle: string; variantTitle: string | null }): string => (l.variantTitle ? `${l.productTitle} · ${l.variantTitle}` : l.productTitle);
/** Un cliente que pidió que se borraran sus datos deja en sus pedidos un correo de relleno: no se enseña. */
export const sinDatos = (correo: string): boolean => correo.endsWith("@cliente.invalid");
export const quienCompra = (p: { customerName: string | null; email: string }): string => p.customerName ?? (sinDatos(p.email) ? "Cliente sin datos" : p.email);
