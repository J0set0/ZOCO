import type { Metadata } from "next";
import { SinPermiso } from "../../../../componentes/piezas";
import { leerDatos, leerSesion } from "../../../servidor";
import type { Rol } from "../personas/Personas";
import { Roles } from "./Roles";

export const metadata: Metadata = { title: "Roles" };
export const dynamic = "force-dynamic";

export default async function PaginaDeRoles() {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  if (!s.sesion.permissions.includes("usuarios.gestionar")) return <SinPermiso />;
  const [roles, permisos] = await Promise.all([leerDatos<{ data: Rol[] }>("/roles"), leerDatos<{ data: { key: string; description: string }[] }>("/permissions")]);
  return <Roles roles={roles?.data ?? []} permisos={permisos?.data ?? []} misPermisos={s.sesion.permissions} />;
}
