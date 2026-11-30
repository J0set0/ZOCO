// ZOCO · Validación de lo que llega a la API. Los mensajes van en español.
import { z } from "zod";
import { noValido } from "./errores.js";

z.config(z.locales.es());

/** Comprueba los datos recibidos contra un esquema. Si algo falla, responde 422 diciendo qué campo y por qué. */
export function leer<E extends z.ZodType>(esquema: E, datos: unknown): z.infer<E> {
  const r = esquema.safeParse(datos ?? {});
  if (r.success) return r.data;
  throw noValido(r.error.issues.map((i) => ({ field: i.path.join(".") || "(petición)", message: i.message })));
}

export const correo = z.string().trim().toLowerCase().pipe(z.email("Escribe un correo válido, por ejemplo nombre@empresa.es").max(254));
export const textoCorto = (nombre: string, max = 120) =>
  z.string({ error: `Escribe ${nombre}` }).trim().min(1, `Escribe ${nombre}`).max(max, `Como mucho ${max} caracteres`);

const FRECUENTES = new Set(["1234567890", "0123456789", "contraseña", "contrasena", "password123", "qwertyuiop", "1q2w3e4r5t", "administrador", "zoco123456", "1111111111", "abcdefghij"]);
/** Contraseña nueva: lo que protege es la longitud, no los símbolos. */
export const claveNueva = z.string({ error: "Escribe una contraseña" })
  .min(10, "La contraseña debe tener al menos 10 caracteres")
  .max(200, "La contraseña es demasiado larga")
  .refine((c) => !FRECUENTES.has(c.toLowerCase()), "Esa contraseña es de las más usadas: elige otra")
  .refine((c) => new Set(c).size >= 5, "Esa contraseña repite demasiado los mismos caracteres");

export { z };
