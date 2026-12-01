// Packs de productos: lo que lleva cada pack y cuántos se pueden vender con lo que queda de cada cosa.
// Lo usan el catálogo (montar el pack), la tienda pública (si queda y cuántos) y los pedidos (apartar, dar salida y devolver).
import type { Tx } from "@zoco/database";

/** Una cosa que lleva un pack, como se guarda en la línea del pedido al venderlo. */
export interface ParteVendida { variantId: string; quantity: number; title: string }
export interface Parte extends ParteVendida {
  /** Si se cuentan sus existencias (si no, nunca se acaba). */
  trackInventory: boolean;
  /** Si se puede vender: ni borrada ni archivada. */
  vendible: boolean;
}

/** Cuántos packs «sin límite» (lo que llevan no cuenta existencias): un número alto, para no tener que pasar Infinity por la red. */
export const SIN_LIMITE = 999_999;

/** El nombre de una variante como lo ve quien compra: el producto, y la variante si tiene una que elegir. */
export const nombreDeVariante = (producto: string, variante: string) => (variante === "Única" ? producto : `${producto} · ${variante}`);

/** Lo que lleva cada uno de estos packs (solo salen los que son pack), en su orden. */
export async function partesDe(tx: Tx, packs: string[]): Promise<Map<string, Parte[]>> {
  const mapa = new Map<string, Parte[]>();
  if (!packs.length) return mapa;
  const filas = await tx.bundleItem.findMany({ where: { bundleVariantId: { in: packs } }, orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { bundleVariantId: true, quantity: true, component: { select: { id: true, title: true, trackInventory: true, deletedAt: true, product: { select: { title: true, status: true, deletedAt: true } } } } } });
  for (const f of filas) {
    const c = f.component;
    const lista = mapa.get(f.bundleVariantId) ?? [];
    lista.push({ variantId: c.id, quantity: f.quantity, title: nombreDeVariante(c.product.title, c.title), trackInventory: c.trackInventory,
      vendible: !c.deletedAt && !c.product.deletedAt && c.product.status !== "archived" });
    mapa.set(f.bundleVariantId, lista);
  }
  return mapa;
}

/** Cuántos packs salen de lo que queda libre de cada cosa que llevan. */
export function packsQueSalen(partes: Parte[], libres: Map<string, number>): number {
  if (!partes.length || partes.some((p) => !p.vendible)) return 0;
  return Math.min(SIN_LIMITE, ...partes.map((p) => (p.trackInventory ? Math.floor((libres.get(p.variantId) ?? 0) / p.quantity) : SIN_LIMITE)));
}
