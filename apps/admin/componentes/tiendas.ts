// Nombres en español y listas para elegir de todo lo que tiene que ver con una tienda.
import type { Tono } from "./piezas";

export type Tipo = "physical" | "dropshipping" | "digital" | "mixed";
export type Estado = "draft" | "published" | "archived";
export interface Tienda {
  id: string; name: string; slug: string; status: Estado; kind: Tipo; country: string; timezone: string; defaultLanguage: string; defaultCurrency: string;
  pricesIncludeTax: boolean; publishedAt: string | null; duplicatedFromStoreId: string | null; createdAt: string; updatedAt: string;
  languages?: string[]; currencies?: string[]; ships?: boolean;
}

export const TIPOS: Record<Tipo, { nombre: string; detalle: string; icono: string; tono: Tono; envia: boolean }> = {
  physical: { nombre: "Productos físicos", detalle: "Tienes el género y lo envías tú", icono: "producto", tono: "info", envia: true },
  dropshipping: { nombre: "Dropshipping", detalle: "Lo envía tu proveedor, sin almacén propio", icono: "camion", tono: "aviso", envia: true },
  digital: { nombre: "Productos digitales", detalle: "Se descargan al pagar: plantillas, cursos, libros", icono: "descarga", tono: "acento", envia: false },
  mixed: { nombre: "Físicos y digitales", detalle: "Vendes de los dos tipos en la misma tienda", icono: "capas", tono: "bien", envia: true },
};
export const ORDEN_DE_TIPOS: Tipo[] = ["physical", "digital", "mixed", "dropshipping"];
export const ESTADOS: Record<Estado, { nombre: string; tono: Tono }> = {
  draft: { nombre: "Borrador", tono: "" }, published: { nombre: "Publicada", tono: "bien" }, archived: { nombre: "Archivada", tono: "aviso" },
};

const lista = (pares: [string, string][]) => pares.map(([valor, nombre]) => ({ valor, nombre }));
/** Los países más habituales para una tienda española. El primero es España; el resto, por orden alfabético. */
export const PAISES = lista([
  ["ES", "España"], ["DE", "Alemania"], ["AD", "Andorra"], ["AR", "Argentina"], ["AT", "Austria"], ["BE", "Bélgica"], ["CL", "Chile"], ["CO", "Colombia"], ["DK", "Dinamarca"],
  ["US", "Estados Unidos"], ["FI", "Finlandia"], ["FR", "Francia"], ["GR", "Grecia"], ["IE", "Irlanda"], ["IT", "Italia"], ["LU", "Luxemburgo"], ["MX", "México"], ["NO", "Noruega"],
  ["NL", "Países Bajos"], ["PE", "Perú"], ["PL", "Polonia"], ["PT", "Portugal"], ["GB", "Reino Unido"], ["SE", "Suecia"], ["CH", "Suiza"],
]);
export const nombreDePais = (codigo: string): string => PAISES.find((p) => p.valor === codigo)?.nombre ?? codigo;
export const IDIOMAS = lista([["es", "Español"], ["ca", "Catalán"], ["gl", "Gallego"], ["eu", "Euskera"], ["en", "Inglés"], ["fr", "Francés"], ["pt-PT", "Portugués"], ["de", "Alemán"], ["it", "Italiano"]]);
export const nombreDeIdioma = (codigo: string): string => IDIOMAS.find((i) => i.valor === codigo)?.nombre ?? codigo;
export const MONEDAS = lista([["EUR", "Euro (EUR)"], ["USD", "Dólar (USD)"], ["GBP", "Libra (GBP)"], ["CHF", "Franco suizo (CHF)"], ["MXN", "Peso mexicano (MXN)"],
  ["COP", "Peso colombiano (COP)"], ["ARS", "Peso argentino (ARS)"], ["CLP", "Peso chileno (CLP)"], ["PEN", "Sol peruano (PEN)"]]);
export const ZONAS = lista([["Europe/Madrid", "España peninsular y Baleares"], ["Atlantic/Canary", "Canarias"], ["Europe/Lisbon", "Portugal"], ["Europe/London", "Reino Unido e Irlanda"],
  ["Europe/Paris", "Francia, Bélgica y Países Bajos"], ["Europe/Berlin", "Alemania, Austria y Suiza"], ["Europe/Rome", "Italia"], ["America/Mexico_City", "México (centro)"], ["America/Bogota", "Colombia y Perú"],
  ["America/Santiago", "Chile"], ["America/Argentina/Buenos_Aires", "Argentina"], ["America/New_York", "Estados Unidos (este)"], ["UTC", "Hora universal (UTC)"]]);
/** Añade a una lista de opciones el valor guardado si no estaba: así nunca se pierde lo que ya tenía la tienda. */
export const conValor = (opciones: { valor: string; nombre: string }[], valor: string) => (opciones.some((o) => o.valor === valor) ? opciones : [...opciones, { valor, nombre: valor }]);

/** «4,95» o «4.95» → «4.95». Devuelve null si no es un importe con dos decimales como mucho. */
export function aImporte(texto: string): string | null {
  const t = texto.trim().replace(",", ".");
  return /^\d{1,10}(\.\d{1,2})?$/.test(t) ? t : null;
}
/** «21» o «10,5» (por ciento) → «0.2100» (fracción). Devuelve null si no está entre 0 y 100. */
export function aFraccion(texto: string): string | null {
  const t = texto.trim().replace(",", ".").replace(/\s*%$/, "");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 100 ? null : (Math.round(n * 100) / 10000).toFixed(4);
}
/** «0.2100» → «21 %»; «0.1050» → «10,5 %». */
export const aPorcentaje = (fraccion: string): string => `${(Math.round(Number(fraccion) * 10000) / 100).toLocaleString("es-ES", { maximumFractionDigits: 2 })} %`;
/** «0.2100» → «21», para rellenar un campo. */
export const aCampoDePorcentaje = (fraccion: string): string => String(Math.round(Number(fraccion) * 10000) / 100).replace(".", ",");
/** «4.95» → «4,95», para rellenar un campo. */
export const aCampoDeImporte = (importe: string | null): string => (importe === null ? "" : importe.replace(".", ","));
