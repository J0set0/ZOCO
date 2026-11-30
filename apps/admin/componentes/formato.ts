// Formatos comunes del panel: fechas, importes y nombres de navegador, siempre en español de España.
const ZONA = "Europe/Madrid";
const fechaHora = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: ZONA });
const fecha = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: ZONA });

/** «30 nov, 09:15» */
export const aFechaYHora = (valor: string | Date): string => fechaHora.format(new Date(valor)).replace(".", "");
/** «30 nov 2026» */
export const aFecha = (valor: string | Date): string => fecha.format(new Date(valor)).replace(".", "");
/** «1.250,50 €» */
export function aEuros(importe: number | string, moneda = "EUR"): string {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: moneda, useGrouping: "always" }).format(Number(importe));
}

/** Resume la presentación de un navegador en algo que se entienda: «Chrome en Windows». */
export function aNavegador(agente: string | null): string {
  if (!agente) return "Navegador desconocido";
  const navegador = /Edg\//.test(agente) ? "Edge" : /OPR\//.test(agente) ? "Opera" : /Firefox\//.test(agente) ? "Firefox" : /Chrome\//.test(agente) ? "Chrome" : /Safari\//.test(agente) ? "Safari" : null;
  const sistema = /iPhone/.test(agente) ? "iPhone" : /iPad/.test(agente) ? "iPad" : /Android/.test(agente) ? "Android" : /Windows/.test(agente) ? "Windows" : /Mac OS X/.test(agente) ? "Mac" : /Linux/.test(agente) ? "Linux" : null;
  if (navegador && sistema) return `${navegador} en ${sistema}`;
  return navegador ?? sistema ?? "Navegador desconocido";
}

export const NOMBRE_DE_ROL: Record<string, string> = { propietario: "Propietario", administrador: "Administrador", lector: "Solo lectura" };
