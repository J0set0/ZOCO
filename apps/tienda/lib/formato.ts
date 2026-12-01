// Cifras, fechas y nombres como se escriben en España.
const dinero = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });
const otras = new Map<string, Intl.NumberFormat>();
export function euros(importe: string | number, moneda = "EUR"): string {
  const f = moneda === "EUR" ? dinero : otras.get(moneda) ?? otras.set(moneda, new Intl.NumberFormat("es-ES", { style: "currency", currency: moneda })).get(moneda)!;
  // Con espacio que no se parte entre la cifra y el símbolo.
  return f.format(Number(importe)).replace(/\s/g, " ");
}
const fecha = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });
export const aFecha = (valor: string | Date): string => fecha.format(new Date(valor));

const PAISES: Record<string, string> = {
  ES: "España", PT: "Portugal", FR: "Francia", IT: "Italia", DE: "Alemania", AD: "Andorra", BE: "Bélgica", NL: "Países Bajos", IE: "Irlanda", AT: "Austria",
  LU: "Luxemburgo", GB: "Reino Unido", CH: "Suiza", US: "Estados Unidos", MX: "México", AR: "Argentina", CL: "Chile", CO: "Colombia", PE: "Perú", DK: "Dinamarca",
  SE: "Suecia", FI: "Finlandia", PL: "Polonia", CZ: "Chequia", GR: "Grecia", RO: "Rumanía", HU: "Hungría", SK: "Eslovaquia", SI: "Eslovenia", HR: "Croacia",
  BG: "Bulgaria", EE: "Estonia", LV: "Letonia", LT: "Lituania", MT: "Malta", CY: "Chipre", NO: "Noruega",
};
export const nombreDePais = (codigo: string): string => PAISES[codigo] ?? codigo;

/** «en 2 a 4 días laborables», «en 3 días laborables» o nada si no se sabe. */
export function plazo(min: number | null, max: number | null): string | null {
  if (min === null && max === null) return null;
  if (min !== null && max !== null && min !== max) return `en ${min} a ${max} días laborables`;
  const n = (max ?? min)!;
  return n === 1 ? "en 1 día laborable" : `en ${n} días laborables`;
}
