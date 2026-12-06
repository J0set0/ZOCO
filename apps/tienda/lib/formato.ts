// Cifras, fechas y nombres como se escriben en cada idioma. Sin idioma, como en España.
import type { U } from "./marcar";

const REGION: Record<string, string> = { es: "es-ES", ca: "ca-ES", gl: "gl-ES", eu: "eu-ES", en: "en-GB", fr: "fr-FR", "pt-PT": "pt-PT", de: "de-DE", it: "it-IT" };
/** La forma de escribir de cada idioma («en» es «en-GB»: día antes que mes y el euro como en Europa). */
export const region = (idioma: string): string => REGION[idioma] ?? "es-ES";

const dineros = new Map<string, Intl.NumberFormat>();
export function euros(importe: string | number, moneda = "EUR", idioma = "es"): string {
  const clave = `${idioma} ${moneda}`;
  const f = dineros.get(clave) ?? dineros.set(clave, new Intl.NumberFormat(region(idioma), { style: "currency", currency: moneda, minimumFractionDigits: 2 })).get(clave)!;
  // Con espacio que no se parte entre la cifra y el símbolo.
  return f.format(Number(importe)).replace(/\s/g, " ");
}
const fechas = new Map<string, Intl.DateTimeFormat>();
export function aFecha(valor: string | Date, idioma = "es"): string {
  const f = fechas.get(idioma) ?? fechas.set(idioma, new Intl.DateTimeFormat(region(idioma), { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" })).get(idioma)!;
  return f.format(new Date(valor));
}

const PAISES: Record<string, string> = {
  ES: "España", PT: "Portugal", FR: "Francia", IT: "Italia", DE: "Alemania", AD: "Andorra", BE: "Bélgica", NL: "Países Bajos", IE: "Irlanda", AT: "Austria",
  LU: "Luxemburgo", GB: "Reino Unido", CH: "Suiza", US: "Estados Unidos", MX: "México", AR: "Argentina", CL: "Chile", CO: "Colombia", PE: "Perú", DK: "Dinamarca",
  SE: "Suecia", FI: "Finlandia", PL: "Polonia", CZ: "Chequia", GR: "Grecia", RO: "Rumanía", HU: "Hungría", SK: "Eslovaquia", SI: "Eslovenia", HR: "Croacia",
  BG: "Bulgaria", EE: "Estonia", LV: "Letonia", LT: "Lituania", MT: "Malta", CY: "Chipre", NO: "Noruega",
};
const paises = new Map<string, Intl.DisplayNames | null>();
/** El nombre de un país en el idioma pedido. En español, el de la lista de siempre; en los demás, el que da el propio idioma. */
export function nombreDePais(codigo: string, idioma = "es"): string {
  if (idioma === "es") return PAISES[codigo] ?? codigo;
  let nombres = paises.get(idioma);
  if (nombres === undefined) { try { nombres = new Intl.DisplayNames([region(idioma)], { type: "region" }); } catch { nombres = null; } paises.set(idioma, nombres); }
  try { return nombres?.of(codigo) ?? PAISES[codigo] ?? codigo; } catch { return PAISES[codigo] ?? codigo; }
}

/** «en 2 a 4 días laborables», «en 3 días laborables» o nada si no se sabe. */
export function plazo(u: U, min: number | null, max: number | null): string | null {
  if (min === null && max === null) return null;
  if (min !== null && max !== null && min !== max) return u("en {min} a {max} días laborables", { min, max });
  const dias = (max ?? min)!;
  return dias === 1 ? u("en 1 día laborable") : u("en {n} días laborables", { n: dias });
}
