// ZOCO · Traducciones: las piezas sin base de datos. Qué idiomas hay, cómo se nombra cada texto traducible y cómo se sacan (y se
// vuelven a poner) los textos de un contenido guardado como JSON (una página, la portada del tema).
import { createHash } from "node:crypto";

/** Los idiomas en los que puede estar una tienda, con su nombre en español (para el panel) y en inglés (para pedírselo a la IA). */
export const IDIOMAS: Record<string, { nombre: string; ingles: string }> = {
  es: { nombre: "Español", ingles: "Spanish (Spain)" },
  ca: { nombre: "Catalán", ingles: "Catalan" },
  gl: { nombre: "Gallego", ingles: "Galician" },
  eu: { nombre: "Euskera", ingles: "Basque" },
  en: { nombre: "Inglés", ingles: "English" },
  fr: { nombre: "Francés", ingles: "French" },
  "pt-PT": { nombre: "Portugués", ingles: "European Portuguese" },
  de: { nombre: "Alemán", ingles: "German" },
  it: { nombre: "Italiano", ingles: "Italian" },
};

const REGION: Record<string, string> = { es: "es-ES", ca: "ca-ES", gl: "gl-ES", eu: "eu-ES", en: "en-GB", fr: "fr-FR", "pt-PT": "pt-PT", de: "de-DE", it: "it-IT" };
/** Un importe como se escribe en cada idioma («45,00 €», «€45.00»), con espacios normales: va en correos de texto. */
export function dineroEn(lengua: string, moneda = "EUR"): (importe: string | number) => string {
  const f = new Intl.NumberFormat(REGION[lengua] ?? "es-ES", { style: "currency", currency: moneda, minimumFractionDigits: 2 });
  return (importe) => f.format(Number(importe)).replace(/\s/g, " ");
}
/** Una cifra con decimales como se escribe en cada idioma («1,5», «1.5»). */
export const cifraEn = (lengua: string, n: number): string => new Intl.NumberFormat(REGION[lengua] ?? "es-ES", { maximumFractionDigits: 1 }).format(n);

/** La huella de un texto: con ella se sabe si el original ha cambiado desde que se tradujo. */
export const huella = (texto: string): string => createHash("sha256").update(texto.normalize("NFC").trim()).digest("hex").slice(0, 16);

/** Los grupos en los que el panel enseña los textos de una tienda. */
export const GRUPOS = ["productos", "categorias", "opciones", "menus", "paginas", "portada", "compra", "fijos", "correos"] as const;
export type Grupo = (typeof GRUPOS)[number];

/** Un texto de la tienda que se puede traducir: de qué es, qué parte, y lo que dice en el idioma principal. */
export interface Fuente {
  /** Qué clase de cosa es («product», «page»…) y cuál: junto con el campo, es el nombre único del texto. */
  tipo: string; id: string; campo: string;
  grupo: Grupo;
  /** A qué pertenece, para quien revisa: «Bolso Alba», «Sobre nosotros», «Menú principal». */
  de: string;
  /** Qué parte es: «Título», «Descripción», «Texto». */
  que: string;
  texto: string;
}
export const claveDe = (f: { tipo: string; id: string; campo: string }): string => `${f.tipo}:${f.id}:${f.campo}`;
export function partirClave(clave: string): { tipo: string; id: string; campo: string } | null {
  const m = /^([a-z_]{1,40}):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):(.{1,80})$/.exec(clave);
  return m ? { tipo: m[1]!, id: m[2]!, campo: m[3]! } : null;
}

// Los nombres con los que las páginas y el tema guardan sus textos. Lo demás (fotos, enlaces, colores, medidas) no se traduce.
const DE_TEXTO = new Set(["intro", "titular", "boton", "texto", "titulo", "subtitulo", "pregunta", "respuesta", "aviso", "pie"]);
/**
 * Si un texto tiene algo que traducir: una palabra de verdad. Una talla («S», «XL»), un modelo («X-200») o unas siglas («PDF», «USB-C»)
 * se dejan como están en todos los idiomas, y no hacen bulto en la lista de lo que falta.
 */
export const traducible = (v: unknown): v is string => typeof v === "string" && (/\p{Ll}/u.test(v) || /\p{L}{4,}/u.test(v)) && !/^(https?:\/\/|\/|#|mailto:|tel:)/i.test(v.trim());
const esTexto = traducible;

// La base de datos no guarda el orden en que se escribieron los campos: para quien revisa, primero el título y después lo demás.
const PRIMERO = ["titular", "titulo", "subtitulo", "pregunta"];
const orden = (nombre: string): number => { const i = PRIMERO.indexOf(nombre); return i < 0 ? PRIMERO.length : i; };

/** Los textos de un contenido guardado como JSON, sin repetir. Cada uno se nombra por su huella: si se mueve de sitio, sigue traducido. */
export function textosDe(contenido: unknown): string[] {
  const vistos = new Set<string>(), salida: string[] = [];
  const andar = (nodo: unknown, nombre: string | null): void => {
    if (Array.isArray(nodo)) { for (const x of nodo) andar(x, nombre); return; }
    if (nodo && typeof nodo === "object") { for (const [k, v] of Object.entries(nodo).sort(([x], [y]) => orden(x) - orden(y))) andar(v, k); return; }
    if (nombre !== null && DE_TEXTO.has(nombre) && esTexto(nodo)) { const h = huella(nodo); if (!vistos.has(h)) { vistos.add(h); salida.push(nodo); } }
  };
  andar(contenido, null);
  return salida;
}

/** Pone cada valor en su hueco: «Quedan {n}» con n = 3 es «Quedan 3». Un hueco sin valor se queda como está. */
export const rellenar = (texto: string, valores?: Record<string, string | number>): string =>
  valores ? texto.replace(/\{(\w+)\}/g, (todo, clave: string) => (clave in valores ? String(valores[clave]) : todo)) : texto;

/**
 * Lo que dice en otro idioma un aviso ya escrito («De «Bolso Alba» solo quedan 2»). Primero se busca tal cual; si no está, se prueba con
 * los patrones (los originales con huecos): el que encaja da la traducción, con lo que había en cada hueco puesto en su sitio.
 */
export function conPatrones(fuentes: readonly string[], traduccion: (fuente: string) => string | undefined): (texto: string) => string {
  const patrones = fuentes.filter((f) => /\{\w+\}/.test(f)).map((fuente) => {
    const huecos: string[] = [];
    const forma = fuente.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{(\w+)\}/g, (_todo, nombre: string) => { huecos.push(nombre); return "(.+?)"; });
    return { fuente, huecos, forma: new RegExp(`^${forma}$`, "su"), fijo: fuente.replace(/\{\w+\}/g, "").length };
  }).sort((a, b) => b.fijo - a.fijo); // primero el patrón con más letras propias: es el que más se parece
  return (texto) => {
    const directa = traduccion(texto);
    if (directa) return directa;
    for (const p of patrones) {
      const m = p.forma.exec(texto);
      if (!m) continue;
      const t = traduccion(p.fuente);
      return t ? rellenar(t, Object.fromEntries(p.huecos.map((nombre, i) => [nombre, m[i + 1]!]))) : texto;
    }
    return texto;
  };
}

/** El mismo contenido, con cada texto cambiado por lo que diga «traducir» (que devuelve el original si no hay traducción). */
export function traducirJson<T>(contenido: T, traducir: (texto: string) => string): T {
  const andar = (nodo: unknown, nombre: string | null): unknown => {
    if (Array.isArray(nodo)) return nodo.map((x) => andar(x, nombre));
    if (nodo && typeof nodo === "object") return Object.fromEntries(Object.entries(nodo).map(([k, v]) => [k, andar(v, k)]));
    return nombre !== null && DE_TEXTO.has(nombre) && esTexto(nodo) ? traducir(nodo) : nodo;
  };
  return andar(contenido, null) as T;
}
