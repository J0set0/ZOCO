// ZOCO · Todo lo que tiene que ver con claves: contraseñas, huellas, cifrado y códigos del doble paso.
// Solo se usa la criptografía que trae Node.js; no hay algoritmos propios.
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

/** Huella de un valor secreto (clave de sesión, enlace de un solo uso). Es lo único que se guarda. */
export const huella = (valor: string): string => createHash("sha256").update(valor).digest("hex");

/** Clave al azar, imposible de adivinar, apta para ir en una cookie o en un enlace. */
export const claveAlAzar = (bytes = 32): string => randomBytes(bytes).toString("base64url");

// ───────────── Contraseñas: scrypt (cifrado lento), con sal propia de cada una ─────────────
const COSTE = 32768, BLOQUE = 8, PARALELO = 1, LARGO = 64;

function derivar(clave: string, sal: Buffer, n: number, r: number, p: number, largo: number): Promise<Buffer> {
  return new Promise((bien, mal) =>
    scrypt(clave.normalize("NFKC"), sal, largo, { N: n, r, p, maxmem: 256 * n * r }, (error, resultado) => (error ? mal(error) : bien(resultado))));
}

export async function cifrarClave(clave: string): Promise<string> {
  const sal = randomBytes(16);
  const resultado = await derivar(clave, sal, COSTE, BLOQUE, PARALELO, LARGO);
  return ["scrypt", COSTE, BLOQUE, PARALELO, sal.toString("base64url"), resultado.toString("base64url")].join("$");
}

export async function comprobarClave(clave: string, guardada: string): Promise<boolean> {
  const [tipo, n, r, p, sal, esperado] = guardada.split("$");
  if (tipo !== "scrypt" || !sal || !esperado) return false;
  const bueno = Buffer.from(esperado, "base64url");
  const calculado = await derivar(clave, Buffer.from(sal, "base64url"), Number(n), Number(r), Number(p), bueno.length);
  return calculado.length === bueno.length && timingSafeEqual(calculado, bueno);
}

/** Una contraseña cifrada que no corresponde a nadie: se comprueba contra ella cuando el correo no existe, para tardar lo mismo. */
export const CLAVE_DE_NADIE = cifrarClave(claveAlAzar());

// ───────────── Claves internas derivadas del secreto de la instalación ─────────────
const derivada = (secreto: string, para: string): Buffer => Buffer.from(hkdfSync("sha256", secreto, "zoco", para, 32));

/** Valor que el panel debe devolver en cada cambio, para demostrar que la petición sale de él y no de otra web. */
export function selloDeSesion(secreto: string, claveDeSesion: string): string {
  return createHmac("sha256", derivada(secreto, "contra-peticiones-falsas")).update(claveDeSesion).digest("base64url");
}

export function mismoTexto(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Cifra un dato que hay que poder recuperar (el secreto del doble paso). AES-256-GCM. */
export function cifrar(secreto: string, texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", derivada(secreto, "datos"), iv);
  const cuerpo = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), cuerpo.toString("base64url")].join(".");
}

export function descifrar(secreto: string, cifrado: string): string {
  const [version, iv, sello, cuerpo] = cifrado.split(".");
  if (version !== "v1" || !iv || !sello || !cuerpo) throw new Error("Dato cifrado con un formato desconocido");
  const d = createDecipheriv("aes-256-gcm", derivada(secreto, "datos"), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(sello, "base64url"));
  return Buffer.concat([d.update(Buffer.from(cuerpo, "base64url")), d.final()]).toString("utf8");
}

// ───────────── Doble paso: códigos de 6 cifras que cambian cada 30 segundos (norma RFC 6238) ─────────────
const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(datos: Buffer): string {
  let bits = 0, valor = 0, salida = "";
  for (const b of datos) {
    valor = (valor << 8) | b; bits += 8;
    while (bits >= 5) { salida += ALFABETO[(valor >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) salida += ALFABETO[(valor << (5 - bits)) & 31];
  return salida;
}

export function deBase32(texto: string): Buffer {
  let bits = 0, valor = 0;
  const salida: number[] = [];
  for (const letra of texto.toUpperCase().replace(/[^A-Z2-7]/g, "")) {
    valor = (valor << 5) | ALFABETO.indexOf(letra); bits += 5;
    if (bits >= 8) { salida.push((valor >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(salida);
}

export const nuevoSecretoDeDoblePaso = (): string => base32(randomBytes(20));

/** El código que corresponde a un secreto en un tramo de 30 segundos. */
export function codigoDeDoblePaso(secreto: string, tramo: number): string {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(tramo));
  const h = createHmac("sha1", deBase32(secreto)).update(contador).digest();
  const desde = h[h.length - 1]! & 15;
  const numero = ((h[desde]! & 127) << 24) | (h[desde + 1]! << 16) | (h[desde + 2]! << 8) | h[desde + 3]!;
  return String(numero % 1_000_000).padStart(6, "0");
}

export const tramoActual = (ahora = Date.now()): number => Math.floor(ahora / 30_000);

/** Comprueba un código admitiendo el tramo anterior y el siguiente (relojes algo desajustados). Devuelve el tramo que coincide. */
export function tramoDelCodigo(secreto: string, codigo: string, ahora = Date.now()): number | null {
  const limpio = codigo.replace(/\s/g, "");
  if (!/^\d{6}$/.test(limpio)) return null;
  const actual = tramoActual(ahora);
  for (const tramo of [actual, actual - 1, actual + 1]) if (mismoTexto(codigoDeDoblePaso(secreto, tramo), limpio)) return tramo;
  return null;
}

/** Dirección que entienden las aplicaciones de códigos (Google Authenticator, Authy, 1Password…). */
export function enlaceDeDoblePaso(secreto: string, correo: string): string {
  return `otpauth://totp/${encodeURIComponent("ZOCO:" + correo)}?secret=${secreto}&issuer=ZOCO&algorithm=SHA1&digits=6&period=30`;
}

/** Código de rescate fácil de copiar: diez letras y cifras sin las que se confunden, en dos grupos. */
export function codigoDeRescate(): string {
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = "";
  for (let i = 0; i < 10; i++) c += letras[randomInt(letras.length)];
  return c.slice(0, 5) + "-" + c.slice(5);
}

export const normalizarRescate = (codigo: string): string => codigo.toUpperCase().replace(/[^A-Z0-9]/g, "");
