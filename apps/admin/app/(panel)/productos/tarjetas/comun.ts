// Lo que comparten la lista de tarjetas regalo y la ficha de cada una.
import type { Tono } from "../../../../componentes/piezas";

export type Estado = "active" | "used_up" | "expired" | "disabled";
export interface Tarjeta {
  id: string; last4: string; currency: string; initialAmount: string; balance: string; status: Estado; expiresAt: string | null; disabledAt: string | null; note: string | null; createdAt: string;
  customer: { id: string; name: string; email: string } | null;
  /** Solo al crearla: el código entero. No se vuelve a enseñar. */
  code?: string | null;
  transactions?: { id: string; amount: string; note: string | null; createdAt: string; order: { id: string; number: number; name: string } | null }[];
}
export const ESTADOS: Record<Estado, { nombre: string; tono: Tono }> = {
  active: { nombre: "Con saldo", tono: "bien" }, used_up: { nombre: "Gastada", tono: "" }, expired: { nombre: "Caducada", tono: "aviso" }, disabled: { nombre: "Anulada", tono: "error" },
};
