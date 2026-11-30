import type { Metadata } from "next";
import { SinPermiso } from "../../../../componentes/piezas";
import { leerDatos, leerInstalacion, leerSesion } from "../../../servidor";
import { Personas, type Invitacion, type Miembro, type Rol } from "./Personas";

export const metadata: Metadata = { title: "Personas" };
export const dynamic = "force-dynamic";

export default async function PaginaDePersonas() {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  if (!s.sesion.permissions.includes("usuarios.gestionar")) return <SinPermiso />;
  const [miembros, invitaciones, roles, instalacion] = await Promise.all([
    leerDatos<{ data: Miembro[] }>("/members?limit=100"), leerDatos<{ data: Invitacion[] }>("/invitations?limit=100"),
    leerDatos<{ data: Rol[] }>("/roles"), leerInstalacion(),
  ]);
  return <Personas miembros={miembros?.data ?? []} invitaciones={invitaciones?.data ?? []} roles={roles?.data ?? []} misPermisos={s.sesion.permissions} hayCorreo={instalacion?.mailConfigured ?? false} />;
}
