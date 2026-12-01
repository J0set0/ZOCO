// Lo que comparten la lista de descuentos y su formulario.
import type { Tono } from "../../../../componentes/piezas";

export type Tipo = "percentage" | "fixed_amount" | "free_shipping" | "buy_x_get_y";
export type Estado = "active" | "paused" | "scheduled" | "expired" | "used_up";
export interface Descuento {
  id: string; name: string; kind: Tipo; percent: string | null; amount: string | null; currency: string | null; minOrderAmount: string | null; buyQuantity: number | null; getQuantity: number | null; automatic: boolean; isEnabled: boolean; status: Estado;
  usageLimit: number | null; usageLimitPerCustomer: number | null; timesUsed: number; startsAt: string | null; endsAt: string | null;
  products: { id: string; title: string }[]; categories: { id: string; name: string }[];
  coupons: { id: string; code: string; timesUsed: number; isEnabled: boolean }[];
}
export const ESTADOS: Record<Estado, { nombre: string; tono: Tono }> = {
  active: { nombre: "Activo", tono: "bien" }, paused: { nombre: "Pausado", tono: "" }, scheduled: { nombre: "Programado", tono: "info" },
  expired: { nombre: "Caducado", tono: "aviso" }, used_up: { nombre: "Agotado", tono: "aviso" },
};
const dinero = (x: string) => `${Number(x).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
/** «10 % en Ropa», «5,00 € en todo el pedido», «Envío gratis». */
export function queRebaja(d: Pick<Descuento, "kind" | "percent" | "amount" | "products" | "categories" | "buyQuantity" | "getQuantity">): string {
  const donde = d.categories.length || d.products.length ? ` en ${[...d.categories.map((c) => c.name), ...d.products.map((p) => p.title)].slice(0, 3).join(", ")}${d.categories.length + d.products.length > 3 ? "…" : ""}` : " en todo el pedido";
  if (d.kind === "buy_x_get_y") return `Lleva ${(d.buyQuantity ?? 0) + (d.getQuantity ?? 0)} y paga ${d.buyQuantity ?? 0}${donde}`;
  return d.kind === "free_shipping" ? "Envío gratis" : d.kind === "percentage" ? `${d.percent?.replace(".", ",")} %${donde}` : `${dinero(d.amount ?? "0")}${donde}`;
}
export const dineroDe = dinero;
