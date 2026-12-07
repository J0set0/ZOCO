import type { ReactNode } from "react";
import { Cabecera } from "../../../componentes/piezas";
import { leerSesion } from "../../servidor";
import { MenuDeConfiguracion } from "./Menu";

export const dynamic = "force-dynamic";

export default async function Configuracion({ children }: { children: ReactNode }) {
  const s = await leerSesion();
  const permisos = s.estado === "dentro" ? s.sesion.permissions : [];
  const administra = s.estado === "dentro" && s.sesion.installationAdmin === true;
  const enlaces = [
    { ruta: "/configuracion", nombre: "Tu cuenta" },
    { ruta: "/configuracion/organizacion", nombre: "Organización" },
    ...(permisos.includes("usuarios.gestionar") ? [{ ruta: "/configuracion/personas", nombre: "Personas" }, { ruta: "/configuracion/roles", nombre: "Roles" }] : []),
    ...(permisos.includes("claves_api.gestionar") ? [{ ruta: "/configuracion/claves", nombre: "Claves de la API" }] : []),
    ...(permisos.includes("ia.usar") ? [{ ruta: "/configuracion/ia", nombre: "IA" }] : []),
    ...(permisos.includes("auditoria.ver") ? [{ ruta: "/configuracion/actividad", nombre: "Actividad" }] : []),
    ...(administra ? [{ ruta: "/configuracion/actualizaciones", nombre: "Actualizaciones" }] : []),
  ];
  return (
    <>
      <Cabecera titulo="Configuración" sub="Tu cuenta, las personas de la organización, la IA y la seguridad." />
      <MenuDeConfiguracion enlaces={enlaces} />
      {children}
    </>
  );
}
