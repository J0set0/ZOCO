import type { Metadata } from "next";
import { SinPermiso } from "../../../../componentes/piezas";
import { leerDatos, leerSesion } from "../../../servidor";
import { Actualizaciones, type Datos } from "./Actualizaciones";

export const metadata: Metadata = { title: "Actualizaciones" };
export const dynamic = "force-dynamic";

export default async function PaginaDeActualizaciones() {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  if (!s.sesion.installationAdmin) return <SinPermiso />;
  const datos = await leerDatos<Datos>("/system/update");
  return <Actualizaciones inicial={datos} />;
}
