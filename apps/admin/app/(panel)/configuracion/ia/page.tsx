import type { Metadata } from "next";
import type { PropuestaDeIa } from "../../../../componentes/Asistente";
import { SinPermiso } from "../../../../componentes/piezas";
import { leerDatos, leerSesion } from "../../../servidor";
import { Ia, type AgenteDeIa, type EjecucionDeIa, type EstadoDeIa, type NotaDeIa } from "./Ia";

export const metadata: Metadata = { title: "IA" };
export const dynamic = "force-dynamic";

export default async function PaginaDeIa() {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  if (!s.sesion.permissions.includes("ia.usar")) return <SinPermiso />;
  const [estado, agentes, propuestas, ejecuciones, notas] = await Promise.all([
    leerDatos<EstadoDeIa>("/ai"), leerDatos<{ data: AgenteDeIa[] }>("/ai/agents"), leerDatos<{ data: PropuestaDeIa[] }>("/ai/proposals?status=pending&limit=50"), leerDatos<{ data: EjecucionDeIa[] }>("/ai/runs?limit=20"),
    leerDatos<{ data: NotaDeIa[] }>("/ai/memories?limit=100"),
  ]);
  if (!estado) return <SinPermiso />;
  return <Ia estado={estado} agentes={agentes?.data ?? []} propuestas={propuestas?.data ?? []} ejecuciones={ejecuciones?.data ?? []} notas={notas?.data ?? []} />;
}
