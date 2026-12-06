// Los textos fijos de la tienda (botones, avisos, rótulos) están escritos en español. Para enseñarlos en otro idioma se pasan por
// u(), que busca su traducción; si no la hay, se ve el original. Esto vale igual en el servidor y en el navegador.
export type Valores = Record<string, string | number>;
/** Lo que traduce un texto fijo. Los huecos entre llaves se rellenan con los valores: «Quedan {n}» con n = 3. */
export type U = (texto: string, valores?: Valores) => string;

/** Marca un texto fijo que está fuera de una página (en una lista, por ejemplo) y se traduce más tarde, al pintarlo, con u(). */
export const n = (texto: string): string => texto;

/** Pone cada valor en su hueco: «Quedan {n}» con n = 3 es «Quedan 3». Un hueco sin valor se queda como está. */
export const rellenar = (texto: string, valores?: Valores): string =>
  valores ? texto.replace(/\{(\w+)\}/g, (todo, clave: string) => (clave in valores ? String(valores[clave]) : todo)) : texto;

/** Los idiomas en los que puede estar una tienda, cada uno con su nombre tal como se dice en ese idioma. */
export const IDIOMAS: Record<string, string> = { es: "Español", ca: "Català", gl: "Galego", eu: "Euskara", en: "English", fr: "Français", "pt-PT": "Português", de: "Deutsch", it: "Italiano" };
