// Peticiones del panel a la API desde el navegador. Añade el sello que demuestra que la petición sale del panel.
export interface Problema { status: number; code: string; title: string; detail?: string; errors?: { field: string; message: string }[] }
export type Resultado<T> = { ok: true; datos: T } | { ok: false; problema: Problema };

function sello(): string | null {
  const c = document.cookie.split("; ").find((x) => x.startsWith("zoco_csrf="));
  return c ? decodeURIComponent(c.slice("zoco_csrf=".length)) : null;
}

export async function pedir<T = unknown>(metodo: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", ruta: string, cuerpo?: unknown, extra: Record<string, string> = {}): Promise<Resultado<T>> {
  const cabeceras: Record<string, string> = { ...extra };
  if (cuerpo !== undefined) cabeceras["content-type"] = "application/json";
  const s = sello();
  if (s && metodo !== "GET") cabeceras["x-zoco-csrf"] = s;
  let r: Response;
  try {
    r = await fetch("/api/v1" + ruta, { method: metodo, headers: cabeceras, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), credentials: "same-origin" });
  } catch {
    return { ok: false, problema: { status: 0, code: "sin_conexion", title: "No hay conexión con ZOCO", detail: "Comprueba tu conexión y vuelve a intentarlo." } };
  }
  if (r.status === 204) return { ok: true, datos: undefined as T };
  const datos = (await r.json().catch(() => null)) as unknown;
  if (r.ok) return { ok: true, datos: datos as T };
  if (datos && typeof datos === "object" && "title" in datos) return { ok: false, problema: datos as Problema };
  return { ok: false, problema: { status: r.status, code: "servicio_no_disponible", title: "ZOCO no responde", detail: "Inténtalo dentro de un momento." } };
}

/** El mensaje de error de un campo concreto, si lo hay. */
export const errorDe = (problema: Problema | null, campo: string): string | undefined => problema?.errors?.find((e) => e.field === campo)?.message;

/** El mensaje general de un problema: su título y, si lo trae, qué hacer. Sin los errores que ya van junto a su campo. */
export function textoDe(problema: Problema): string {
  if (problema.code === "validacion" && problema.errors?.length) return "";
  return problema.detail ? `${problema.title}. ${problema.detail}` : problema.title;
}
