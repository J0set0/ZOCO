import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
// Lee la configuración de las variables de entorno (ver .env.example en la raíz).
export interface Configuracion {
  puerto: number;
  /** Por dónde escucha la API. En un servidor, solo «127.0.0.1»: desde internet se llega a ella a través del panel y de las tiendas, nunca directamente. */
  escucha: string | null;
  baseDeDatos: string;
  redis: string;
  version: string;
  /** Texto largo y secreto del que salen las claves internas (contra peticiones falsas, cifrado del doble paso). */
  secreto: string;
  /** Dirección pública del panel. Si empieza por https, las cookies solo viajan cifradas. */
  urlPanel: string;
  /** Dirección pública de las tiendas (la aplicación que las pinta). Con ella se hacen los enlaces de los correos a quien compra. */
  urlTienda: string;
  /** Adónde deben apuntar los dominios propios de las tiendas: la IP del servidor (registro A) y/o un nombre (registro CNAME). */
  destinoDeDominios: { ip: string | null; nombre: string | null };
  /** Código que hay que escribir para crear la primera cuenta. Sin él no se puede hacer la instalación inicial. */
  codigoDeInstalacion: string | null;
  /** Servidor de correo saliente (smtp://usuario:clave@servidor:587). Sin él, los correos no salen. */
  smtp: string | null;
  remitente: string;
  /** Solo para desarrollo y pruebas: archivo donde se apuntan los correos cuando no hay servidor de correo. */
  bandejaDePruebas: string | null;
  /** Dónde se guardan las fotos y los archivos: en un almacén compatible con S3 o en una carpeta del servidor. */
  almacen: AlmacenLocal | AlmacenS3;
  /**
   * Dónde están los proveedores de pago. Por defecto, sus direcciones de verdad; las pruebas las cambian por un servidor de mentira.
   * Cada tienda pone sus propias claves en el panel: aquí no hay ninguna.
   */
  pasarelas: { stripe: string; redsysPruebas: string; redsysReal: string; gocardlessPruebas: string; gocardlessReal: string };
  /**
   * La IA que propone las traducciones (la API de Anthropic). Sin clave (ZOCO_IA_CLAVE) no hay IA: las traducciones se escriben a mano
   * y el panel lo dice. La dirección solo se cambia en las pruebas, para hablar con un simulador.
   */
  ia: { clave: string | null; modelo: string; api: string;
    /** Lo que cuesta el modelo, en dólares por millón de tokens de entrada y de salida. Vacío: los precios que ZOCO conoce de cada modelo. */
    precio: { entrada: number; salida: number } | null };
  /** Minutos que espera un pedido a que se pague con tarjeta o desde el banco antes de cancelarse solo y soltar el género. */
  minutosParaPagar: number;
  /**
   * El botón «Actualizar» del panel. El programa no se actualiza a sí mismo: deja un aviso en «solicitud» y lee en «estado» cómo va.
   * Las dos direcciones las pone el instalador del servidor; sin ellas (en un ordenador de desarrollo) el botón no está.
   * «raiz» es la carpeta del programa, que es una copia de su repositorio de GitHub.
   */
  actualizaciones: { solicitud: string | null; estado: string | null; raiz: string };
}
export interface AlmacenLocal { tipo: "local"; carpeta: string }
export interface AlmacenS3 { tipo: "s3"; direccion: string; region: string; cubo: string; clave: string; secreto: string }

export const CONFIGURACION = Symbol("CONFIGURACION");
const SECRETO_DE_EJEMPLO = "cambia-este-secreto-por-uno-largo-y-al-azar";

export function leerConfiguracion(entorno: NodeJS.ProcessEnv = process.env): Configuracion {
  const baseDeDatos = entorno.DATABASE_URL_APP ?? entorno.DATABASE_URL;
  if (!baseDeDatos) throw new Error("Falta DATABASE_URL_APP: la dirección de la base de datos para la aplicación.");
  const secreto = entorno.ZOCO_SECRETO ?? "";
  if (secreto.length < 32) throw new Error("Falta ZOCO_SECRETO o es demasiado corto: debe tener al menos 32 caracteres al azar.");
  const urlPanel = (entorno.ZOCO_URL_PANEL ?? "http://localhost:3000").replace(/\/$/, "");
  if (secreto === SECRETO_DE_EJEMPLO && urlPanel.startsWith("https://"))
    throw new Error("ZOCO_SECRETO sigue con el valor de ejemplo. Cámbialo antes de usar ZOCO en internet.");
  return {
    puerto: Number(entorno.PUERTO_API ?? 4000),
    escucha: entorno.ZOCO_ESCUCHA?.trim() || null,
    baseDeDatos,
    redis: entorno.REDIS_URL ?? "redis://localhost:6379",
    version: versionDelPaquete(),
    secreto,
    urlPanel,
    urlTienda: (entorno.ZOCO_URL_TIENDA ?? "http://localhost:3100").replace(/\/$/, ""),
    destinoDeDominios: { ip: entorno.ZOCO_TIENDAS_IP?.trim() || null, nombre: entorno.ZOCO_TIENDAS_DESTINO?.trim().toLowerCase().replace(/\.$/, "") || null },
    codigoDeInstalacion: entorno.ZOCO_CODIGO_INSTALACION?.trim() || null,
    smtp: entorno.SMTP_URL?.trim() || null,
    remitente: entorno.CORREO_REMITENTE ?? "ZOCO <no-responder@localhost>",
    bandejaDePruebas: entorno.ZOCO_BANDEJA_DE_PRUEBAS?.trim() || null,
    almacen: leerAlmacen(entorno),
    ia: { clave: entorno.ZOCO_IA_CLAVE?.trim() || null, modelo: entorno.ZOCO_IA_MODELO?.trim() || "claude-haiku-5-5", api: direccion(entorno.ZOCO_IA_API, "https://api.anthropic.com"), precio: precioDeIa(entorno.ZOCO_IA_PRECIO) },
    pasarelas: {
      stripe: direccion(entorno.ZOCO_STRIPE_API, "https://api.stripe.com"),
      redsysPruebas: direccion(entorno.ZOCO_REDSYS_PRUEBAS, "https://sis-t.redsys.es:25443"),
      redsysReal: direccion(entorno.ZOCO_REDSYS_REAL, "https://sis.redsys.es"),
      gocardlessPruebas: direccion(entorno.ZOCO_GOCARDLESS_PRUEBAS, "https://api-sandbox.gocardless.com"),
      gocardlessReal: direccion(entorno.ZOCO_GOCARDLESS_REAL, "https://api.gocardless.com"),
    },
    minutosParaPagar: Math.max(30, Number(entorno.ZOCO_MINUTOS_PARA_PAGAR ?? 120) || 120),
    actualizaciones: {
      solicitud: entorno.ZOCO_ACTUALIZAR_SOLICITUD?.trim() || null,
      estado: entorno.ZOCO_ACTUALIZAR_ESTADO?.trim() || null,
      // La API está en apps/api dentro de la carpeta del programa. Solo las pruebas la cambian, para mirar un repositorio de mentira.
      raiz: resolve(entorno.ZOCO_ACTUALIZAR_RAIZ?.trim() || fileURLToPath(new URL("../../../", import.meta.url))),
    },
  };
}

const direccion = (valor: string | undefined, porDefecto: string): string => (valor?.trim() || porDefecto).replace(/\/$/, "");

/** ZOCO_IA_PRECIO: «entrada/salida» en dólares por millón de tokens, por ejemplo «0.10/0.50». Si no se entiende, no arranca. */
function precioDeIa(valor: string | undefined): { entrada: number; salida: number } | null {
  if (!valor?.trim()) return null;
  const m = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(valor.trim());
  if (!m) throw new Error("ZOCO_IA_PRECIO se escribe «entrada/salida» en dólares por millón de tokens, por ejemplo 0.10/0.50");
  return { entrada: Number(m[1]), salida: Number(m[2]) };
}

/**
 * El almacén de archivos. Con ZOCO_ALMACEN=s3 (o, si no se dice, cuando hay S3_ENDPOINT) se usa un almacén compatible con S3:
 * MinIO en el ordenador, o el que se contrate en producción. Si no, una carpeta del servidor (ZOCO_CARPETA_DE_ARCHIVOS),
 * fuera de cualquier carpeta que se sirva al público.
 */
function leerAlmacen(entorno: NodeJS.ProcessEnv): AlmacenLocal | AlmacenS3 {
  const tipo = entorno.ZOCO_ALMACEN?.trim() || (entorno.S3_ENDPOINT?.trim() ? "s3" : "local");
  if (tipo === "local") return { tipo, carpeta: resolve(entorno.ZOCO_CARPETA_DE_ARCHIVOS?.trim() || "datos/archivos") };
  if (tipo !== "s3") throw new Error("ZOCO_ALMACEN solo puede ser «local» o «s3».");
  const falta = ["S3_ENDPOINT", "S3_ACCESS_KEY", "S3_SECRET_KEY", "S3_BUCKET"].filter((n) => !entorno[n]?.trim());
  if (falta.length) throw new Error(`Para guardar los archivos en S3 faltan estas variables: ${falta.join(", ")}.`);
  return { tipo, direccion: entorno.S3_ENDPOINT!.trim(), region: entorno.S3_REGION?.trim() || "us-east-1", cubo: entorno.S3_BUCKET!.trim(), clave: entorno.S3_ACCESS_KEY!.trim(), secreto: entorno.S3_SECRET_KEY!.trim() };
}

/** La versión se lee del propio paquete: así es la misma se arranque como se arranque. */
function versionDelPaquete(): string {
  try { return (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version; } catch { return "desconocida"; }
}
