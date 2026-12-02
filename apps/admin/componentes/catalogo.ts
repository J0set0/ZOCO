// Nombres en español y formas de los datos del catálogo.
import type { Archivo } from "./subir";
import type { Tono } from "./piezas";

export type EstadoDeProducto = "draft" | "active" | "archived";
export type Entrega = "shipped" | "download";
export interface Precio { currency: string; amount: string; compareAtAmount: string | null; costAmount: string | null; validFrom: string }
export interface Opcion { attributeId: string; attribute: string; valueId: string; value: string }
export interface Variante { id: string; productId: string; title: string; sku: string | null; barcode: string | null; position: number; isDefault: boolean; weightGrams: number | null; trackInventory: boolean; options: Opcion[]; prices: Precio[]; digitalFile?: Descargable | null }
/** El archivo que se descarga al comprar una variante digital. */
export interface Descargable { id: string; name: string; downloadLimit: number | null; expiresDays: number | null; sold: number; asset: Archivo }
/** Una foto de un producto. */
export interface Foto { id: string; assetId: string; alt: string | null; position: number; variantId: string | null; width: number | null; height: number | null; name: string; url: string }
export interface Producto { id: string; title: string; slug: string; description: string | null; status: EstadoDeProducto; delivery: Entrega; vendor: string | null; taxClassId: string | null; publishedAt: string | null; createdAt: string; updatedAt: string; categoryIds: string[]; images: Foto[]; variants: Variante[];
  /** Si es un pack: lo que lleva (y si cada cosa se puede vender). */
  /** Es una tarjeta regalo: al cobrarse el pedido se crea una tarjeta con su precio como saldo. */
  isGiftCard?: boolean;
  isBundle: boolean; bundle: { items: { variantId: string; quantity: number; productId: string; title: string; sku: string | null; available: boolean }[] } | null }
export interface ProductoEnLista { id: string; title: string; slug: string; image: { url: string; alt: string | null } | null; status: EstadoDeProducto; delivery: Entrega; isBundle: boolean; vendor: string | null; variants: number; sku: string | null; currency: string; priceFrom: string | null; priceTo: string | null }
export interface Categoria { id: string; parentId: string | null; name: string; slug: string; description: string | null; position: number; products: number; children: number }
export interface Caracteristica { id: string; key: string; name: string; values: { id: string; value: string }[] }

export const ESTADOS_DE_PRODUCTO: Record<EstadoDeProducto, { nombre: string; tono: Tono }> = {
  draft: { nombre: "Borrador", tono: "" }, active: { nombre: "A la venta", tono: "bien" }, archived: { nombre: "Archivado", tono: "aviso" },
};
export const ENTREGAS: Record<Entrega, { nombre: string; icono: string }> = { shipped: { nombre: "Se envía", icono: "producto" }, download: { nombre: "Se descarga", icono: "descarga" } };

/** Las categorías en el orden del árbol, cada una con su profundidad, para pintarlas con sangría. */
export function enArbol(categorias: Categoria[]): (Categoria & { nivel: number })[] {
  const salida: (Categoria & { nivel: number })[] = [];
  const bajar = (madre: string | null, nivel: number) => { for (const c of categorias.filter((x) => x.parentId === madre)) { salida.push({ ...c, nivel }); bajar(c.id, nivel + 1); } };
  bajar(null, 0);
  // Por si alguna quedara suelta (su madre no está en la lista), que no desaparezca.
  for (const c of categorias) if (!salida.some((s) => s.id === c.id)) salida.push({ ...c, nivel: 0 });
  return salida;
}
/** «Ropa › Maillots» */
export const rutaDe = (c: Categoria & { nivel: number }): string => `${"— ".repeat(c.nivel)}${c.name}`;
