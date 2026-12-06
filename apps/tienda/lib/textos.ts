// Los textos fijos y los formatos (precios, fechas, países) en el idioma en el que se está viendo la tienda, para lo que se pinta en
// el servidor. El idioma y las traducciones se apuntan al leer la tienda (lib/api.ts) y valen para toda la página que se está pintando.
import "server-only";
import { cache } from "react";
import * as formato from "./formato";
import { rellenar, type U } from "./marcar";

interface Textos { idioma: string; dicc: Record<string, string> }
/** Lo apuntado para la página que se está pintando: una ficha por petición, la misma para el armazón, la página y sus piezas. */
const apuntado = cache((): Textos => ({ idioma: "es", dicc: {} }));

/** Apunta en qué idioma se pinta esta página y las traducciones de los textos fijos. */
export function ponerTextos(idioma: string, dicc: Record<string, string> | null | undefined): void {
  const a = apuntado();
  a.idioma = idioma; a.dicc = dicc ?? {};
}
/** El idioma en el que se está pintando la página. */
export const idioma = (): string => apuntado().idioma;
/** Las traducciones de los textos fijos, para pasárselas a las piezas que se pintan en el navegador. */
export const diccionario = (): Record<string, string> => apuntado().dicc;

/** Un texto fijo en el idioma de la página; si no tiene traducción, tal cual. */
export const u: U = (texto, valores) => rellenar(apuntado().dicc[texto] ?? texto, valores);
/** Lo mismo, pero con un diccionario en la mano: para las acciones del servidor, que no pintan ninguna página. */
export const conDiccionario = (dicc: Record<string, string> | null | undefined): U => (texto, valores) => rellenar(dicc?.[texto] ?? texto, valores);

export const euros = (importe: string | number, moneda?: string): string => formato.euros(importe, moneda, apuntado().idioma);
export const aFecha = (valor: string | Date): string => formato.aFecha(valor, apuntado().idioma);
export const nombreDePais = (codigo: string): string => formato.nombreDePais(codigo, apuntado().idioma);
export const plazo = (min: number | null, max: number | null): string | null => formato.plazo(u, min, max);
/** «1 pieza», «3 piezas». */
export const piezas = (cuantas: number): string => (cuantas === 1 ? u("1 pieza") : u("{n} piezas", { n: cuantas }));
