// Subir un archivo desde el navegador: primero se apunta (nombre, clase y tamaño) y después se manda su contenido tal cual.
// Se usa XMLHttpRequest porque es lo único que dice cuánto lleva subido, para enseñar la barra de progreso.
import { pedir, type Problema, type Resultado } from "./pedir";

export type Clase = "image" | "download" | "document";
export interface Archivo { id: string; kind: Clase; name: string; mimeType: string; byteSize: number; width: number | null; height: number | null; status: "ready" | "pending"; url: string; uses?: number }

/** Lo que se acepta al elegir archivos (el servidor lo vuelve a comprobar mirando su contenido). */
export const ACEPTA: Record<Clase, string> = {
  image: "image/jpeg,image/png,image/webp,image/avif,image/gif",
  download: ".pdf,.zip,.epub,.docx,.xlsx,.pptx,.mp3,.wav,.flac,.ogg,.m4a,.mp4,.mov,.webm,.jpg,.jpeg,.png,.webp,.psd,.txt,.csv,.md,.rar,.7z",
  document: ".csv,text/csv,.txt",
};
export const TOPE: Record<Clase, { bytes: number; texto: string }> = { image: { bytes: 15 * 1024 * 1024, texto: "15 MB" }, download: { bytes: 500 * 1024 * 1024, texto: "500 MB" }, document: { bytes: 20 * 1024 * 1024, texto: "20 MB" } };

/** Cuánto pesa un archivo, en palabras: «850 KB», «12,4 MB». */
export function aPeso(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024).toLocaleString("es-ES")} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString("es-ES", { maximumFractionDigits: 1 })} MB`;
}

function sello(): string | null {
  const c = document.cookie.split("; ").find((x) => x.startsWith("zoco_csrf="));
  return c ? decodeURIComponent(c.slice("zoco_csrf=".length)) : null;
}

const sinConexion: Problema = { status: 0, code: "sin_conexion", title: "No hay conexión con ZOCO", detail: "Comprueba tu conexión y vuelve a intentarlo." };

/**
 * Manda un archivo tal cual a una dirección de la API que lo recibe así (importar una plantilla). Lo que lo acompaña va en la dirección.
 * Si la API dice que el archivo no vale, el error sale con el nombre del archivo.
 */
export async function mandarArchivo<T>(ruta: string, archivo: File, tope: number, topeEnTexto: string): Promise<Resultado<T>> {
  if (archivo.size > tope) return { ok: false, problema: { status: 422, code: "validacion", title: `«${archivo.name}» pesa demasiado`, detail: `Como mucho ${topeEnTexto}.` } };
  if (archivo.size === 0) return { ok: false, problema: { status: 422, code: "validacion", title: `«${archivo.name}» está vacío` } };
  const cabeceras: Record<string, string> = { "content-type": "application/octet-stream" };
  const s = sello();
  if (s) cabeceras["x-zoco-csrf"] = s;
  let r: Response;
  try { r = await fetch("/api/v1" + ruta, { method: "POST", headers: cabeceras, body: archivo, credentials: "same-origin" }); } catch { return { ok: false, problema: sinConexion }; }
  const datos = (await r.json().catch(() => null)) as unknown;
  if (r.ok) return { ok: true, datos: datos as T };
  if (datos && typeof datos === "object" && "title" in datos) {
    const p = datos as Problema, delArchivo = p.errors?.find((x) => x.field === "file")?.message;
    return { ok: false, problema: delArchivo ? { ...p, title: `«${archivo.name}» no se puede importar`, detail: delArchivo + ".", errors: [] } : p };
  }
  return { ok: false, problema: { status: r.status, code: "servicio_no_disponible", title: "ZOCO no responde", detail: "Inténtalo dentro de un momento." } };
}

/** Sube un archivo a una tienda. Va diciendo el progreso (de 0 a 1). */
export async function subirArchivo(tiendaId: string, archivo: File, clase: Clase, alProgreso?: (parte: number) => void): Promise<Resultado<Archivo>> {
  if (archivo.size > TOPE[clase].bytes) return { ok: false, problema: { status: 422, code: "validacion", title: `«${archivo.name}» pesa demasiado`, detail: `Como mucho ${TOPE[clase].texto}.` } };
  if (archivo.size === 0) return { ok: false, problema: { status: 422, code: "validacion", title: `«${archivo.name}» está vacío` } };
  const apunte = await pedir<Archivo & { upload: { url: string } }>("POST", `/stores/${tiendaId}/assets`, { name: archivo.name, kind: clase, byteSize: archivo.size });
  if (!apunte.ok) return apunte;
  return new Promise((listo) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", "/api/v1" + apunte.datos.upload.url);
    xhr.setRequestHeader("content-type", "application/octet-stream");
    const s = sello();
    if (s) xhr.setRequestHeader("x-zoco-csrf", s);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) alProgreso?.(e.loaded / e.total); };
    xhr.onerror = () => listo({ ok: false, problema: sinConexion });
    xhr.onload = () => {
      let datos: unknown = null;
      try { datos = JSON.parse(xhr.responseText); } catch { /* sin cuerpo */ }
      if (xhr.status >= 200 && xhr.status < 300) return listo({ ok: true, datos: datos as Archivo });
      if (datos && typeof datos === "object" && "title" in datos) {
        const p = datos as Problema;
        // El error del contenido va en el campo «file»: aquí se dice con el nombre del archivo, que es lo que entiende quien lo eligió.
        const delArchivo = p.errors?.find((x) => x.field === "file")?.message;
        return listo({ ok: false, problema: delArchivo ? { ...p, title: `«${archivo.name}» no se puede subir`, detail: delArchivo + ".", errors: [] } : p });
      }
      listo({ ok: false, problema: { status: xhr.status, code: "servicio_no_disponible", title: "ZOCO no responde", detail: "Inténtalo dentro de un momento." } });
    };
    xhr.send(archivo);
  });
}
