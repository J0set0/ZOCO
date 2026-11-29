// Lee la configuración de las variables de entorno (ver .env.example en la raíz).
export interface Configuracion {
  puerto: number;
  baseDeDatos: string;
  redis: string;
  version: string;
}

export const CONFIGURACION = Symbol("CONFIGURACION");

export function leerConfiguracion(entorno: NodeJS.ProcessEnv = process.env): Configuracion {
  const baseDeDatos = entorno.DATABASE_URL_APP ?? entorno.DATABASE_URL;
  if (!baseDeDatos) throw new Error("Falta DATABASE_URL_APP: la dirección de la base de datos para la aplicación.");
  return {
    puerto: Number(entorno.PUERTO_API ?? 4000),
    baseDeDatos,
    redis: entorno.REDIS_URL ?? "redis://localhost:6379",
    version: entorno.npm_package_version ?? "0.1.0",
  };
}
