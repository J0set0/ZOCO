// ZOCO · Enlace privado para ver una tienda antes de publicarla. La clave va firmada con el secreto de la instalación (nadie
// puede fabricarla), lleva la tienda y cuándo caduca, y se puede anular de golpe para todos los enlaces dados hasta ese momento.
import { AsyncLocalStorage } from "node:async_hooks";
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import type { Response } from "express";
import type { Traductor } from "../traducciones/traducciones.servicio.js";

/**
 * Lo que trae cada petición pública: la clave de vista previa (si la hay), la respuesta (para no dejar guardar en caché lo privado) y,
 * en las de una tienda, con qué se traducen sus textos al idioma en el que se está viendo.
 */
export const peticionPublica = new AsyncLocalStorage<{
  vista: string | null; respuesta: Response; usada?: boolean; traductor?: Traductor;
  /** En una vista previa, el tema guardado que se quiere ver en lugar del que ve el público (para probar uno antes de activarlo). */
  tema?: string | null;
  /** Quien visita la tienda, para contar las visitas: su dirección (no se guarda), su navegador y si ha pedido que no se le siga. */
  visitante?: { ip: string | null; navegador: string | null; noSeguir: boolean };
}>();
/** La tienda (que es la que habla con la API) pasa aquí el navegador de quien la visita, y si ha pedido que no se le siga. */
export const CABECERA_DE_NAVEGADOR = "x-zoco-navegador";
export const CABECERA_DE_NO_SEGUIR = "x-zoco-no-seguir";
/** El idioma en el que se está viendo la tienda pública. Lo manda la aplicación de la tienda, que lo saca de la dirección (…/en/…). */
export const CABECERA_DE_IDIOMA = "x-zoco-idioma";
export const CABECERA_DE_VISTA = "x-zoco-vista";
/** Con una clave de vista previa que valga, qué tema guardado de la tienda se quiere ver. Sin clave no cuenta. */
export const CABECERA_DE_TEMA = "x-zoco-tema";

const firma = (secreto: string, texto: string): Buffer =>
  createHmac("sha256", Buffer.from(hkdfSync("sha256", secreto, "zoco", "vista-previa", 32))).update(texto).digest();

/** Una clave nueva para una tienda: vale hasta `caduca`. */
export function claveDeVista(secreto: string, tiendaId: string, emitida: Date, caduca: Date): string {
  const cuerpo = `${tiendaId.replace(/-/g, "")}.${Math.floor(emitida.getTime() / 1000).toString(36)}.${Math.floor(caduca.getTime() / 1000).toString(36)}`;
  return `${cuerpo}.${firma(secreto, cuerpo).toString("base64url")}`;
}

/** Comprueba una clave: que es de esta tienda, que la firmó esta instalación y que no ha caducado. Devuelve cuándo se dio. */
export function leerClaveDeVista(secreto: string, clave: string | null | undefined, tiendaId: string, ahora = new Date()): { emitida: Date; caduca: Date } | null {
  if (!clave || clave.length > 200) return null;
  const partes = clave.split(".");
  if (partes.length !== 4) return null;
  const [tienda, emitida, caduca, sello] = partes as [string, string, string, string];
  if (tienda !== tiendaId.replace(/-/g, "")) return null;
  const esperado = firma(secreto, `${tienda}.${emitida}.${caduca}`), recibido = Buffer.from(sello, "base64url");
  if (recibido.length !== esperado.length || !timingSafeEqual(recibido, esperado)) return null;
  const e = new Date(parseInt(emitida, 36) * 1000), c = new Date(parseInt(caduca, 36) * 1000);
  if (Number.isNaN(e.getTime()) || Number.isNaN(c.getTime()) || c <= ahora) return null;
  return { emitida: e, caduca: c };
}
