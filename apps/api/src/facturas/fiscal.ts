// ZOCO · Datos fiscales: qué hace falta para facturar y cómo se comprueba un NIF español.

export interface DatosFiscales { legalName: string; taxId: string; line1: string; line2?: string | null; postalCode: string; city: string; region?: string | null; country: string }

const LETRAS_DNI = "TRWAGMYFPDXBNJZSQVHLCKE";

/** Comprueba la letra o el dígito de control de un DNI, un NIE o un NIF de sociedad (antes CIF). */
export function nifValido(texto: string): boolean {
  const n = texto.toUpperCase().replace(/[\s.-]/g, "");
  if (/^\d{8}[A-Z]$/.test(n)) return LETRAS_DNI[Number(n.slice(0, 8)) % 23] === n[8];
  if (/^[XYZ]\d{7}[A-Z]$/.test(n)) return LETRAS_DNI[Number("XYZ".indexOf(n[0]!) + n.slice(1, 8)) % 23] === n[8];
  if (/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(n)) {
    let suma = 0;
    for (let i = 0; i < 7; i++) {
      let x = Number(n[i + 1]);
      if (i % 2 === 0) { x *= 2; x = Math.floor(x / 10) + (x % 10); }
      suma += x;
    }
    const control = (10 - (suma % 10)) % 10, letra = "JABCDEFGHI"[control]!, dado = n[8]!;
    if ("PQRSNW".includes(n[0]!)) return dado === letra;
    if ("ABEH".includes(n[0]!)) return dado === String(control);
    return dado === String(control) || dado === letra;
  }
  return false;
}
/** El NIF tal como se guarda: en mayúsculas y sin espacios, puntos ni guiones. */
export const nifLimpio = (texto: string): string => texto.toUpperCase().replace(/[\s.-]/g, "");

const NOMBRES: Record<keyof DatosFiscales, string> = { legalName: "la razón social", taxId: "el NIF", line1: "la dirección", line2: "", postalCode: "el código postal", city: "la localidad", region: "", country: "el país" };
/** Lo que falta para poder facturar con estos datos. Vacío si están completos. */
export function faltan(d: Partial<DatosFiscales> | null | undefined): string[] {
  return (["legalName", "taxId", "line1", "postalCode", "city", "country"] as const).filter((k) => !d || !String(d[k] ?? "").trim()).map((k) => NOMBRES[k]);
}
export const completos = (d: unknown): d is DatosFiscales => faltan(d as Partial<DatosFiscales>).length === 0;
