// ZOCO · Qué es de verdad un archivo, mirando sus primeros bytes (no su nombre ni lo que diga el navegador).
// Así no se cuela un programa disfrazado de foto, y cada archivo se sirve siempre con su tipo real.

export type Clase = "image" | "download" | "document";
export interface Tipo { mime: string; extension: string; nombre: string }

/** Lo más que puede pesar cada clase de archivo. */
export const TOPE_DE_BYTES: Record<Clase, number> = { image: 15 * 1024 * 1024, download: 500 * 1024 * 1024, document: 20 * 1024 * 1024 };
export const TOPE_LEGIBLE: Record<Clase, string> = { image: "15 MB", download: "500 MB", document: "20 MB" };

const empieza = (b: Buffer, bytes: number[], desde = 0) => bytes.every((x, i) => b[desde + i] === x);
const texto = (b: Buffer, desde: number, hasta: number) => b.subarray(desde, hasta).toString("latin1");

/** Fotos que se aceptan. Sin SVG: puede llevar programas dentro. */
function foto(b: Buffer): Tipo | null {
  if (empieza(b, [0xff, 0xd8, 0xff])) return { mime: "image/jpeg", extension: "jpg", nombre: "JPEG" };
  if (empieza(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: "image/png", extension: "png", nombre: "PNG" };
  if (texto(b, 0, 6) === "GIF87a" || texto(b, 0, 6) === "GIF89a") return { mime: "image/gif", extension: "gif", nombre: "GIF" };
  if (texto(b, 0, 4) === "RIFF" && texto(b, 8, 12) === "WEBP") return { mime: "image/webp", extension: "webp", nombre: "WebP" };
  if (texto(b, 4, 8) === "ftyp" && ["avif", "avis"].includes(texto(b, 8, 12))) return { mime: "image/avif", extension: "avif", nombre: "AVIF" };
  return null;
}

/** ¿Es un programa? Esos no se aceptan nunca, ni como descarga. */
export function esPrograma(b: Buffer, nombre: string): boolean {
  if (empieza(b, [0x4d, 0x5a])) return true; // Windows (.exe, .dll)
  if (empieza(b, [0x7f, 0x45, 0x4c, 0x46])) return true; // Linux
  if ([[0xfe, 0xed, 0xfa, 0xce], [0xfe, 0xed, 0xfa, 0xcf], [0xce, 0xfa, 0xed, 0xfe], [0xcf, 0xfa, 0xed, 0xfe], [0xca, 0xfe, 0xba, 0xbe]].some((m) => empieza(b, m))) return true; // Mac
  if (texto(b, 0, 2) === "#!") return true; // guiones
  return /\.(exe|dll|msi|bat|cmd|com|scr|ps1|vbs|js|mjs|jar|sh|app|apk|dmg|pkg|deb|rpm|html?|svg|php)$/i.test(nombre);
}

const extensionDe = (nombre: string) => (/\.([a-z0-9]{1,8})$/i.exec(nombre)?.[1] ?? "").toLowerCase();
const DE_ZIP: Record<string, Tipo> = {
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", extension: "docx", nombre: "Word" },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", extension: "xlsx", nombre: "Excel" },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", extension: "pptx", nombre: "PowerPoint" },
  epub: { mime: "application/epub+zip", extension: "epub", nombre: "EPUB" },
};

/** ¿Parece texto legible (UTF-8 sin bytes nulos)? Para CSV, TXT y similares. */
function esTexto(b: Buffer): boolean {
  if (b.includes(0)) return false;
  try { new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(0, Math.max(0, b.length - 4))); return true; } catch { return false; }
}

/** Archivos que se pueden vender para descargar. */
function descarga(b: Buffer, nombre: string): Tipo | null {
  const ext = extensionDe(nombre);
  const f = foto(b);
  if (f) return f;
  if (texto(b, 0, 5) === "%PDF-") return { mime: "application/pdf", extension: "pdf", nombre: "PDF" };
  if (empieza(b, [0x50, 0x4b, 0x03, 0x04]) || empieza(b, [0x50, 0x4b, 0x05, 0x06])) return DE_ZIP[ext] ?? { mime: "application/zip", extension: "zip", nombre: "ZIP" };
  if (texto(b, 0, 4) === "Rar!") return { mime: "application/vnd.rar", extension: "rar", nombre: "RAR" };
  if (empieza(b, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return { mime: "application/x-7z-compressed", extension: "7z", nombre: "7z" };
  if (texto(b, 0, 3) === "ID3" || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0)) return { mime: "audio/mpeg", extension: "mp3", nombre: "MP3" };
  if (texto(b, 0, 4) === "RIFF" && texto(b, 8, 12) === "WAVE") return { mime: "audio/wav", extension: "wav", nombre: "WAV" };
  if (texto(b, 0, 4) === "fLaC") return { mime: "audio/flac", extension: "flac", nombre: "FLAC" };
  if (texto(b, 0, 4) === "OggS") return { mime: "audio/ogg", extension: "ogg", nombre: "OGG" };
  if (texto(b, 4, 8) === "ftyp") return ext === "m4a" ? { mime: "audio/mp4", extension: "m4a", nombre: "M4A" } : texto(b, 8, 10) === "qt" ? { mime: "video/quicktime", extension: "mov", nombre: "MOV" } : { mime: "video/mp4", extension: "mp4", nombre: "MP4" };
  if (empieza(b, [0x1a, 0x45, 0xdf, 0xa3])) return { mime: "video/webm", extension: "webm", nombre: "WebM" };
  if (texto(b, 0, 4) === "8BPS") return { mime: "image/vnd.adobe.photoshop", extension: "psd", nombre: "Photoshop" };
  if (esTexto(b)) {
    if (ext === "csv") return { mime: "text/csv", extension: "csv", nombre: "CSV" };
    if (ext === "md") return { mime: "text/markdown", extension: "md", nombre: "Markdown" };
    if (["txt", "text", ""].includes(ext)) return { mime: "text/plain", extension: "txt", nombre: "texto" };
  }
  return null;
}

/** Archivos de datos para importar: solo texto (CSV o TXT), en UTF-8 o en la codificación del Excel antiguo de Windows. */
function documento(b: Buffer, nombre: string): Tipo | null {
  if (b.includes(0) || /^(%PDF|PK\x03\x04)/.test(texto(b, 0, 5))) return null;
  const ext = extensionDe(nombre);
  return ext === "txt" ? { mime: "text/plain", extension: "txt", nombre: "texto" } : { mime: "text/csv", extension: "csv", nombre: "CSV" };
}

/** El tipo real del archivo, o null si no es de los que se aceptan para esa clase. */
export function detectar(clase: Clase, cabeza: Buffer, nombre: string): Tipo | null {
  if (esPrograma(cabeza, nombre)) return null;
  return clase === "image" ? foto(cabeza) : clase === "document" ? documento(cabeza, nombre) : descarga(cabeza, nombre);
}

export const QUE_SE_ACEPTA: Record<Clase, string> = {
  document: "Sube un archivo CSV (el que guarda Excel con «CSV UTF-8» o el que exporta ZOCO o Shopify)",
  image: "Sube una foto en JPEG, PNG, WebP, AVIF o GIF",
  download: "Sube un PDF, ZIP, EPUB, Word, Excel, PowerPoint, audio (MP3, WAV, FLAC, OGG, M4A), vídeo (MP4, MOV, WebM), una imagen o un texto (TXT, CSV)",
};

/** Ancho y alto de una foto, leídos de su cabecera. Null si no se puede saber (no pasa nada: es solo un dato de ayuda). */
export function medidas(b: Buffer, mime: string): { width: number; height: number } | null {
  try {
    if (mime === "image/png" && b.length >= 24) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    if (mime === "image/gif" && b.length >= 10) return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
    if (mime === "image/webp" && b.length >= 30) {
      const trozo = texto(b, 12, 16);
      if (trozo === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
      if (trozo === "VP8L") { const v = b.readUInt32LE(21); return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 }; }
      if (trozo === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    }
    if (mime === "image/jpeg") {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const marca = b[i + 1]!;
        if (marca === 0xd8 || marca === 0x01 || (marca >= 0xd0 && marca <= 0xd7)) { i += 2; continue; }
        const largo = b.readUInt16BE(i + 2);
        if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
        i += 2 + largo;
      }
    }
  } catch { /* cabecera rara: sin medidas */ }
  return null;
}

/** Un nombre de archivo limpio para enseñarlo y para descargarlo: sin carpetas, sin caracteres raros y con su extensión real. */
export function nombreLimpio(nombre: string, tipo: Tipo): string {
  const base = (nombre.split(/[\\/]/).pop() ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f"<>|:*?]/g, "").replace(/\.[a-z0-9]{1,8}$/i, "").replace(/\s+/g, " ").trim().slice(0, 150) || "archivo";
  return `${base}.${tipo.extension}`;
}
