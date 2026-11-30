import type { Metadata } from "next";
import { SinPermiso } from "../../../../componentes/piezas";
import { leerDatos, leerSesion } from "../../../servidor";
import { Claves, type Clave } from "./Claves";

export const metadata: Metadata = { title: "Claves de la API" };
export const dynamic = "force-dynamic";

export default async function PaginaDeClaves() {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  if (!s.sesion.permissions.includes("claves_api.gestionar")) return <SinPermiso />;
  const [claves, permisos] = await Promise.all([leerDatos<{ data: Clave[] }>("/api-keys?limit=100"), leerDatos<{ data: { key: string; description: string }[] }>("/permissions")]);
  return <Claves claves={claves?.data ?? []} permisos={permisos?.data ?? []} misPermisos={s.sesion.permissions} />;
}
