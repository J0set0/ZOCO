// Ayudas comunes de las pruebas de la API: arrancarla de verdad y hacerle peticiones como lo haría un navegador.
import pg from "pg";
import { Redis } from "ioredis";

const admin = new URL(process.env.ZOCO_PRUEBAS_ADMIN_URL ?? "postgresql://zoco:zoco@localhost:5432/postgres");
admin.pathname = "/zoco_api";
const app = new URL(admin); app.username = "zoco_app"; app.password = "zoco_app_pruebas";
const redisUrl = new URL(process.env.ZOCO_PRUEBAS_REDIS_URL ?? "redis://localhost:6379");
redisUrl.pathname = "/3"; // una zona de Redis solo para estas pruebas

export const CODIGO = "codigo-de-instalacion-de-pruebas";
process.env.DATABASE_URL_APP = app.toString();
process.env.REDIS_URL = redisUrl.toString();
process.env.ZOCO_SECRETO = "secreto-de-pruebas-con-mas-de-treinta-y-dos-caracteres";
process.env.ZOCO_CODIGO_INSTALACION = CODIGO;
process.env.ZOCO_URL_PANEL = "http://localhost:3000";
delete process.env.SMTP_URL;
process.env.ZOCO_SIN_BARRIDO = "1"; // el barrido de pedidos sin pagar se lanza a mano en sus pruebas
// Los archivos de las pruebas van a una carpeta temporal nueva en cada pasada.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
delete process.env.S3_ENDPOINT;
process.env.ZOCO_ALMACEN = "local";
export const CARPETA_DE_ARCHIVOS = mkdtempSync(join(tmpdir(), "zoco-archivos-"));
process.env.ZOCO_CARPETA_DE_ARCHIVOS = CARPETA_DE_ARCHIVOS;

export async function arrancar() {
  const { crearApi } = await import("../dist/arranque.js");
  const { Correo } = await import("../dist/nucleo/servicios.js");
  const api = await crearApi();
  await api.listen(0, "127.0.0.1");
  const base = (await api.getUrl()).replace("[::1]", "127.0.0.1");
  const raiz = new pg.Client({ connectionString: admin.toString() });
  await raiz.connect();
  const redis = new Redis(redisUrl.toString());
  await redis.flushdb();
  return {
    /** Para conectarse como lo hace la aplicación (sin privilegios) y comprobar lo que la base de datos no le deja hacer. */
    urlApp: app.toString(),
    api, base, raiz, redis,
    correos: api.get(Correo).bandejaDePruebas,
    /** Olvida los intentos contados, para que una prueba no se quede sin intentos por culpa de la anterior. */
    olvidarTopes: async () => { const claves = await redis.keys("zoco:tope:*"); if (claves.length) await redis.del(claves); },
    cerrar: async () => { await api.close(); await raiz.end(); redis.disconnect(); },
  };
}

/** Un navegador de mentira: guarda las cookies y añade el sello contra peticiones falsas, como hace el panel. */
export class Navegador {
  constructor(base) { this.base = base; this.cookies = new Map(); this.crudas = []; }
  async pedir(metodo, ruta, cuerpo, opciones = {}) {
    const cabeceras = { ...(opciones.cabeceras ?? {}) };
    if (this.cookies.size) cabeceras.cookie = [...this.cookies].map(([n, v]) => `${n}=${v}`).join("; ");
    if (cuerpo !== undefined) cabeceras["content-type"] = "application/json";
    if (!opciones.sinSello && this.cookies.has("zoco_csrf") && !["GET", "HEAD"].includes(metodo)) cabeceras["x-zoco-csrf"] = decodeURIComponent(this.cookies.get("zoco_csrf"));
    const r = await fetch(this.base + "/api/v1" + ruta, { method: metodo, headers: cabeceras, body: cuerpo === undefined ? undefined : typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo) });
    for (const linea of r.headers.getSetCookie()) {
      this.crudas.push(linea);
      const [par] = linea.split(";");
      const igual = par.indexOf("=");
      const nombre = par.slice(0, igual), valor = par.slice(igual + 1);
      if (valor === "" || /expires=Thu, 01 Jan 1970/i.test(linea)) this.cookies.delete(nombre); else this.cookies.set(nombre, valor);
    }
    const texto = await r.text();
    let datos = null;
    try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
    return { status: r.status, datos, tipo: r.headers.get("content-type") ?? "", cabeceras: r.headers, texto };
  }
  /** Sube el contenido de un archivo tal cual, como hace el panel. */
  async subir(ruta, bytes, tipo = "application/octet-stream") {
    const cabeceras = { "content-type": tipo, cookie: [...this.cookies].map(([n, v]) => `${n}=${v}`).join("; ") };
    if (this.cookies.has("zoco_csrf")) cabeceras["x-zoco-csrf"] = decodeURIComponent(this.cookies.get("zoco_csrf"));
    const r = await fetch(this.base + "/api/v1" + ruta, { method: "PUT", headers: cabeceras, body: bytes });
    const texto = await r.text();
    let datos = null;
    try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
    return { status: r.status, datos, texto };
  }
  /** Pide algo y devuelve los bytes tal cual (para comprobar archivos). */
  async bytes(ruta, cabeceras = {}) {
    const r = await fetch(this.base + "/api/v1" + ruta, { headers: { ...cabeceras, cookie: [...this.cookies].map(([n, v]) => `${n}=${v}`).join("; ") } });
    return { status: r.status, cabeceras: r.headers, cuerpo: Buffer.from(await r.arrayBuffer()) };
  }
  get(ruta, o) { return this.pedir("GET", ruta, undefined, o); }
  post(ruta, cuerpo = {}, o) { return this.pedir("POST", ruta, cuerpo, o); }
  patch(ruta, cuerpo = {}, o) { return this.pedir("PATCH", ruta, cuerpo, o); }
  put(ruta, cuerpo = {}, o) { return this.pedir("PUT", ruta, cuerpo, o); }
  borrar(ruta, o) { return this.pedir("DELETE", ruta, undefined, o); }
}

// ───────────── Datos de partida para las pruebas que no pasan por la instalación ─────────────
let serie = 0;
/** Crea una organización con su propietario (directamente en la base de datos) y devuelve un navegador ya dentro. */
export async function organizacionConPropietario(e, nombre = "Organización de prueba") {
  const { cifrarClave } = await import("../dist/nucleo/criptografia.js");
  const n = ++serie + "-" + Date.now().toString(36);
  const correo = `propietario-${n}@ejemplo.es`, clave = "una frase larga para entrar";
  const org = (await e.raiz.query("INSERT INTO organizations (name, slug) VALUES ($1,$2) RETURNING id", [nombre, "org-" + n])).rows[0].id;
  const usuario = (await e.raiz.query("INSERT INTO users (email, name, password_hash, email_verified_at) VALUES ($1,$2,$3, now()) RETURNING id", [correo, "Propietaria " + serie, await cifrarClave(clave)])).rows[0].id;
  const rol = (await e.raiz.query("SELECT id FROM roles WHERE key='propietario' AND organization_id IS NULL")).rows[0].id;
  await e.raiz.query("INSERT INTO memberships (organization_id, user_id, role_id) VALUES ($1,$2,$3)", [org, usuario, rol]);
  return { org, usuario, correo, clave, nav: await entrarComo(e, correo, clave) };
}

export async function entrarComo(e, correo, clave) {
  await e.olvidarTopes();
  const nav = new Navegador(e.base);
  const r = await nav.post("/auth/login", { email: correo, password: clave });
  if (r.status !== 200) throw new Error("No se pudo entrar como " + correo + ": " + r.texto);
  return nav;
}

export const rolDeSistema = async (e, clave) => (await e.raiz.query("SELECT id FROM roles WHERE key=$1 AND organization_id IS NULL", [clave])).rows[0].id;
