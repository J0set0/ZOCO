// ZOCO · Escribir y leer archivos CSV.
// Dos formatos de salida: «excel» (el que abre bien el Excel en español: punto y coma, coma decimal, fechas dd/mm/aaaa y una
// marca al principio para que reconozca las tildes) y «estandar» (comas, punto decimal y fechas ISO, el que entienden otros programas).
// Ninguna celda de texto puede empezar por =, +, -, @ ni tabulador: Excel lo tomaría como una fórmula y la ejecutaría.

export type Formato = "excel" | "estandar";
export type Celda = string | number | boolean | Date | null | undefined | { importe: string | number | null };

const PELIGROSO = /^[=+\-@\t\r]/;

export class EscritorCsv {
  private readonly partes: string[] = [];
  readonly separador: string;
  constructor(readonly formato: Formato) {
    this.separador = formato === "excel" ? ";" : ",";
    if (formato === "excel") this.partes.push("﻿");
  }

  private texto(v: Celda): string {
    if (v === null || v === undefined) return "";
    if (typeof v === "boolean") return v ? (this.formato === "excel" ? "Sí" : "true") : (this.formato === "excel" ? "No" : "false");
    if (v instanceof Date) {
      if (this.formato === "estandar") return v.toISOString();
      const d = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(v);
      return d.replace(",", "");
    }
    if (typeof v === "number") return this.formato === "excel" ? String(v).replace(".", ",") : String(v);
    if (typeof v === "object") {
      if (v.importe === null || v.importe === "") return "";
      const n = typeof v.importe === "number" ? v.importe.toFixed(2) : v.importe;
      return this.formato === "excel" ? n.replace(".", ",") : n;
    }
    // Texto que escribió alguien: si empieza como una fórmula, se le pone un apóstrofo delante para que se lea tal cual.
    return PELIGROSO.test(v) ? "'" + v : v;
  }

  private celda(v: Celda): string {
    const t = this.texto(v);
    return /["\r\n]/.test(t) || t.includes(this.separador) ? `"${t.replace(/"/g, '""')}"` : t;
  }

  fila(valores: Celda[]): void { this.partes.push(valores.map((v) => this.celda(v)).join(this.separador) + "\r\n"); }
  get contenido(): Buffer { return Buffer.from(this.partes.join(""), "utf8"); }
}

// ───────────── Leer ─────────────

/** Adivina el separador mirando la primera línea: punto y coma, coma o tabulador (el que más aparezca fuera de comillas). */
export function separadorDe(primera: string): string {
  const cuenta: Record<string, number> = { ";": 0, ",": 0, "\t": 0 };
  let dentro = false;
  for (const c of primera) {
    if (c === '"') dentro = !dentro;
    else if (!dentro && c in cuenta) cuenta[c]!++;
  }
  return Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0]![1] > 0 ? Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0]![0] : ",";
}

/**
 * Lee un CSV entero y devuelve sus filas (sin la marca del principio). Entiende comillas, comillas dobladas dentro de un texto
 * y saltos de línea dentro de una celda entre comillas. Si el archivo no viene en UTF-8, prueba con el de Windows (Excel antiguo).
 */
export function leerCsv(bytes: Buffer): { filas: string[][]; separador: string } {
  let texto: string;
  try { texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { texto = new TextDecoder("windows-1252").decode(bytes); }
  texto = texto.replace(/^﻿/, "");
  const separador = separadorDe(texto.slice(0, texto.search(/\r?\n/) === -1 ? texto.length : texto.search(/\r?\n/)));
  const filas: string[][] = [];
  let fila: string[] = [], celda = "", dentro = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]!;
    if (dentro) {
      if (c === '"') { if (texto[i + 1] === '"') { celda += '"'; i++; } else dentro = false; }
      else celda += c;
    } else if (c === '"' && celda === "") dentro = true;
    else if (c === separador) { fila.push(celda); celda = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(celda); celda = "";
      if (fila.some((x) => x.trim() !== "")) filas.push(fila);
      fila = [];
    } else celda += c;
  }
  fila.push(celda);
  if (fila.some((x) => x.trim() !== "")) filas.push(fila);
  return { filas, separador };
}
