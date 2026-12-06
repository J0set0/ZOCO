// Lo que el panel pregunta a la API desde el servidor, con la sesión de quien mira.
import { cache } from "react";
import { cookies } from "next/headers";

const BASE = process.env.API_URL ?? "http://localhost:4000";

export interface Sesion {
  user: { id: string; name: string; email: string; mfaEnabled: boolean };
  organization: { id: string; name: string; slug: string } | null;
  role: string | null;
  permissions: string[];
  storeId: string | null;
  secondStepPending: boolean;
  expiresAt: string;
  /** Si administra la instalación: es quien puede actualizar ZOCO desde el panel. */
  installationAdmin?: boolean;
}
export type EstadoDeSesion = { estado: "dentro"; sesion: Sesion } | { estado: "segundo-paso" } | { estado: "fuera" } | { estado: "sin-api" };

/** Llama a la API con las cookies de quien mira. Devuelve null si la API no responde. */
export async function pedirApi(ruta: string): Promise<Response | null> {
  try {
    return await fetch(`${BASE}/api/v1${ruta}`, { cache: "no-store", headers: { cookie: (await cookies()).toString() }, signal: AbortSignal.timeout(4000) });
  } catch {
    return null;
  }
}

/**
 * Quién mira. Se pregunta a la API una sola vez por página, aunque lo pidan el armazón, la pantalla y su título.
 * Si la API está saturada (429) se trata como si no respondiera: mejor decir «inténtalo otra vez» que echar a la persona a la entrada.
 */
export const leerSesion = cache(async (): Promise<EstadoDeSesion> => {
  const r = await pedirApi("/auth/session");
  if (!r || r.status >= 500 || r.status === 429) return { estado: "sin-api" };
  if (r.status !== 200) return { estado: "fuera" };
  const sesion = (await r.json()) as Sesion;
  return sesion.secondStepPending ? { estado: "segundo-paso" } : { estado: "dentro", sesion };
});

export interface Instalacion { pending: boolean; codeConfigured: boolean; mailConfigured: boolean }
export async function leerInstalacion(): Promise<Instalacion | null> {
  const r = await pedirApi("/auth/setup");
  return r && r.ok ? ((await r.json()) as Instalacion) : null;
}

const leerUnaVez = cache(async (ruta: string): Promise<unknown> => {
  const r = await pedirApi(ruta);
  return r && r.ok ? await r.json() : null;
});
/** Lee datos de la API. La misma dirección se pide una sola vez por página, la pidan cuantas piezas la pidan. */
export const leerDatos = <T>(ruta: string): Promise<T | null> => leerUnaVez(ruta) as Promise<T | null>;
