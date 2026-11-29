// Pregunta a la API cómo están los servicios. Si la API no responde, lo dice en lugar de romper la página.
export type Estado = "bien" | "caido";
export interface Informe {
  api: Estado;
  baseDeDatos: Estado;
  colas: Estado;
  version: string | null;
}

export async function leerEstado(): Promise<Informe> {
  const base = process.env.API_URL ?? "http://localhost:4000";
  try {
    const r = await fetch(`${base}/api/v1/salud`, { cache: "no-store", signal: AbortSignal.timeout(3000) });
    const d = (await r.json()) as { version: string; servicios: { baseDeDatos: Estado; colas: Estado } };
    return { api: "bien", baseDeDatos: d.servicios.baseDeDatos, colas: d.servicios.colas, version: d.version };
  } catch {
    return { api: "caido", baseDeDatos: "caido", colas: "caido", version: null };
  }
}
