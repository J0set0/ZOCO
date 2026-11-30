import { readFileSync } from "node:fs";
// Lee la configuración de las variables de entorno (ver .env.example en la raíz).
export interface Configuracion {
  puerto: number;
  baseDeDatos: string;
  redis: string;
  version: string;
  /** Texto largo y secreto del que salen las claves internas (contra peticiones falsas, cifrado del doble paso). */
  secreto: string;
  /** Dirección pública del panel. Si empieza por https, las cookies solo viajan cifradas. */
  urlPanel: string;
  /** Código que hay que escribir para crear la primera cuenta. Sin él no se puede hacer la instalación inicial. */
  codigoDeInstalacion: string | null;
  /** Servidor de correo saliente (smtp://usuario:clave@servidor:587). Sin él, los correos no salen. */
  smtp: string | null;
  remitente: string;
  /** Solo para desarrollo y pruebas: archivo donde se apuntan los correos cuando no hay servidor de correo. */
  bandejaDePruebas: string | null;
}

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
    baseDeDatos,
    redis: entorno.REDIS_URL ?? "redis://localhost:6379",
    version: versionDelPaquete(),
    secreto,
    urlPanel,
    codigoDeInstalacion: entorno.ZOCO_CODIGO_INSTALACION?.trim() || null,
    smtp: entorno.SMTP_URL?.trim() || null,
    remitente: entorno.CORREO_REMITENTE ?? "ZOCO <no-responder@localhost>",
    bandejaDePruebas: entorno.ZOCO_BANDEJA_DE_PRUEBAS?.trim() || null,
  };
}

/** La versión se lee del propio paquete: así es la misma se arranque como se arranque. */
function versionDelPaquete(): string {
  try { return (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version; } catch { return "desconocida"; }
}
