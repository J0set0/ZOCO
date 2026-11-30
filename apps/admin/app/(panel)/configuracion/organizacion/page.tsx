import type { Metadata } from "next";
import { leerDatos, leerSesion } from "../../../servidor";
import { Organizacion, type Actual, type Mia } from "./Organizacion";

export const metadata: Metadata = { title: "Organización" };
export const dynamic = "force-dynamic";

export default async function PaginaDeOrganizacion() {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  const [actual, mias] = await Promise.all([leerDatos<Actual>("/organizations/current"), leerDatos<{ data: Mia[] }>("/organizations")]);
  return <Organizacion actual={actual} mias={mias?.data ?? []} puedoCambiar={s.sesion.permissions.includes("organizacion.administrar")} />;
}
