// ZOCO · Traer una foto de la dirección de internet que dice el archivo de otra tienda (al importar productos).
// Es la única vez que ZOCO va a buscar algo a una dirección que le dan desde fuera, así que va con todas las cautelas:
//   · solo http y https, y solo a servidores de internet: nunca a este servidor, a su red ni a direcciones reservadas. Se
//     comprueba la dirección real a la que se va a conectar (no el nombre), y se conecta a esa misma, para que no la cambien
//     entre la comprobación y la conexión;
//   · como mucho tres saltos de «la foto está en otra dirección», y cada salto se vuelve a comprobar entero;
//   · con límite de tiempo y de tamaño, y sin mandar cookies ni credenciales;
//   · lo que llega no se usa hasta que pasa la misma comprobación que una foto subida a mano (que sea una imagen de verdad).
import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";

export const MAX_BYTES_DE_FOTO = 15 * 1024 * 1024;
const TIEMPO = 20_000, SALTOS = 3;

export class FotoNoTraida extends Error {}

/** Si una dirección IP es de internet (y no de este servidor, de una red privada o reservada). */
export function esPublica(ip: string): boolean {
  const clase = isIP(ip);
  if (clase === 4) {
    const [a, b] = ip.split(".").map(Number) as [number, number, number, number];
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;                    // esta red, privada, este servidor, multidifusión y reservadas
    if (a === 100 && b >= 64 && b <= 127) return false;                                // red compartida de los proveedores
    if (a === 169 && b === 254) return false;                                          // enlace local (aquí viven los datos internos de los servidores en la nube)
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 168 || b === 0)) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    return true;
  }
  if (clase === 6) {
    const t = ip.toLowerCase();
    const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(t) ?? /^64:ff9b::(\d+\.\d+\.\d+\.\d+)$/.exec(t);
    if (v4) return esPublica(v4[1]!);
    if (t === "::" || t === "::1") return false;
    const primero = parseInt(t.split(":")[0] || "0", 16);
    if ((primero & 0xfe00) === 0xfc00 || (primero & 0xffc0) === 0xfe80 || (primero & 0xff00) === 0xff00) return false;   // privadas, enlace local, multidifusión
    if (t.startsWith("::ffff:") || t.startsWith("2001:db8:")) return false;
    return true;
  }
  return false;
}

/**
 * Solo para las pruebas: «servidor:puerto» de un servidor local de fotos de mentira al que sí se puede ir. En un servidor de verdad
 * (NODE_ENV=production) no se mira nunca.
 */
const dePruebas = (): string | null => (process.env.NODE_ENV === "production" ? null : process.env.ZOCO_FOTOS_DE_PRUEBA?.trim() || null);

async function destino(url: URL): Promise<{ ip: string; familia: 4 | 6 }> {
  const nombre = url.hostname.replace(/^\[|\]$/g, "");
  const permitido = dePruebas();
  if (permitido && `${nombre}:${url.port || (url.protocol === "https:" ? 443 : 80)}` === permitido) return { ip: isIP(nombre) ? nombre : "127.0.0.1", familia: 4 };
  let direcciones: { address: string; family: number }[];
  try { direcciones = isIP(nombre) ? [{ address: nombre, family: isIP(nombre) }] : await lookup(nombre, { all: true, verbatim: true }); } catch { throw new FotoNoTraida("esa dirección no existe"); }
  if (direcciones.length === 0 || direcciones.some((d) => !esPublica(d.address))) throw new FotoNoTraida("esa dirección no es de internet");
  return { ip: direcciones[0]!.address, familia: direcciones[0]!.family as 4 | 6 };
}

function pedir(url: URL, d: { ip: string; familia: 4 | 6 }): Promise<{ estado: number; cabeceras: http.IncomingHttpHeaders; cuerpo: Buffer }> {
  return new Promise((resolver, rechazar) => {
    const modulo = url.protocol === "https:" ? https : http;
    const peticion = modulo.request(url, {
      method: "GET", timeout: TIEMPO, headers: { accept: "image/*", "user-agent": "ZOCO (importador de fotos)" },
      // Se conecta a la dirección que se ha comprobado, no a la que diga el nombre en ese momento.
      // Node pide la respuesta de dos formas según la versión: una dirección suelta o una lista.
      lookup: (_nombre, opciones, listo) => {
        const lista = typeof opciones === "object" && opciones !== null && (opciones as { all?: boolean }).all === true;
        if (lista) (listo as unknown as (e: Error | null, direcciones: { address: string; family: number }[]) => void)(null, [{ address: d.ip, family: d.familia }]);
        else (listo as (e: Error | null, direccion: string, familia: number) => void)(null, d.ip, d.familia);
      },
    }, (respuesta) => {
      const trozos: Buffer[] = [];
      let total = 0;
      if (Number(respuesta.headers["content-length"] ?? 0) > MAX_BYTES_DE_FOTO) { peticion.destroy(); rechazar(new FotoNoTraida("pesa demasiado (como mucho 15 MB)")); return; }
      respuesta.on("data", (t: Buffer) => { total += t.length; if (total > MAX_BYTES_DE_FOTO) { peticion.destroy(); rechazar(new FotoNoTraida("pesa demasiado (como mucho 15 MB)")); } else trozos.push(t); });
      respuesta.on("end", () => resolver({ estado: respuesta.statusCode ?? 0, cabeceras: respuesta.headers, cuerpo: Buffer.concat(trozos) }));
      respuesta.on("error", () => rechazar(new FotoNoTraida("la descarga se ha cortado")));
    });
    peticion.on("timeout", () => { peticion.destroy(); rechazar(new FotoNoTraida("el servidor de la foto tarda demasiado")); });
    peticion.on("error", () => rechazar(new FotoNoTraida("no se ha podido conectar con el servidor de la foto")));
    peticion.end();
  });
}

/** Trae la foto de esa dirección. Devuelve sus bytes y un nombre para guardarla. Si no se puede, dice por qué. */
export async function traerFoto(direccion: string): Promise<{ bytes: Buffer; nombre: string }> {
  let url: URL;
  try { url = new URL(direccion); } catch { throw new FotoNoTraida("la dirección no es válida"); }
  for (let salto = 0; salto <= SALTOS; salto++) {
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new FotoNoTraida("la dirección no es de una web");
    if (url.username || url.password) throw new FotoNoTraida("la dirección lleva usuario y contraseña");
    const r = await pedir(url, await destino(url));
    if (r.estado >= 300 && r.estado < 400 && r.cabeceras.location) {
      try { url = new URL(r.cabeceras.location, url); } catch { throw new FotoNoTraida("la foto está en otra dirección que no es válida"); }
      continue;
    }
    if (r.estado !== 200) throw new FotoNoTraida(r.estado === 404 ? "ya no existe en esa dirección" : `el servidor de la foto ha respondido con un error (${r.estado})`);
    if (r.cuerpo.length === 0) throw new FotoNoTraida("está vacía");
    const ultimo = decodeURIComponent(url.pathname.split("/").filter(Boolean).at(-1) ?? "").replace(/[^\p{L}\p{N}._ -]/gu, "").slice(0, 120);
    return { bytes: r.cuerpo, nombre: ultimo || "foto" };
  }
  throw new FotoNoTraida("la foto cambia de dirección demasiadas veces");
}
