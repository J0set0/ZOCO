// Compras a proveedor: los tipos y los nombres que comparten sus pantallas.
import type { Tono } from "./piezas";

export interface Proveedor { id: string; name: string; email: string | null; phone: string | null; country: string | null; countryName: string | null; isDropshipper: boolean; leadTimeDays: number | null; notes: string | null }
export type EstadoDeCompra = "draft" | "sent" | "partially_received" | "received" | "cancelled";
export interface Compra {
  id: string; number: string; status: EstadoDeCompra; currency: string; total: string; orderedAt: string | null; expectedAt: string | null; receivedAt: string | null; createdAt: string;
  supplierId: string; warehouseId: string; supplierName: string; warehouseName: string; lines?: number;
}
export interface LineaDeCompra { id: string; variantId: string; quantityOrdered: number; quantityReceived: number; pending: number; unitCost: string; lineTotal: string; productTitle: string; variantTitle: string; sku: string | null; storeId: string }
export interface CompraEntera extends Compra { items: LineaDeCompra[] }
/** Una variante que lleva existencias, tal como la da la lista de existencias de una tienda. */
export interface Disponible { id: string; title: string; sku: string | null; productTitle: string }

export const ESTADOS_DE_COMPRA: Record<EstadoDeCompra, { nombre: string; tono: Tono }> = {
  draft: { nombre: "Borrador", tono: "" }, sent: { nombre: "Enviado al proveedor", tono: "info" }, partially_received: { nombre: "Recibido en parte", tono: "aviso" },
  received: { nombre: "Recibido", tono: "bien" }, cancelled: { nombre: "Cancelado", tono: "error" },
};
export const nombreDeVariante = (v: { productTitle: string; title?: string; variantTitle?: string }): string => {
  const variante = v.variantTitle ?? v.title ?? "";
  return variante === "Única" || variante === "" ? v.productTitle : `${v.productTitle} · ${variante}`;
};
export const unidades = (n: number): string => (n === 1 ? "1 unidad" : `${n.toLocaleString("es-ES")} unidades`);
export const lineas = (n: number): string => (n === 1 ? "1 línea" : `${n} líneas`);
