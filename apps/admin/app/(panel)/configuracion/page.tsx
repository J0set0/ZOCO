import type { Metadata } from "next";
import { NOMBRE_DE_ROL } from "../../../componentes/formato";
import { Cabecera, Fila, Tarjeta } from "../../../componentes/piezas";
import { leerDatos, leerSesion } from "../../servidor";
import { CambiarClave, DoblePaso, SesionesAbiertas, type SesionAbierta } from "./Seguridad";

export const metadata: Metadata = { title: "Configuración" };
export const dynamic = "force-dynamic";

export default async function Configuracion() {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null; // el armazón ya ha mandado a entrar
  const { user, organization, role } = s.sesion;
  const sesiones = (await leerDatos<{ data: SesionAbierta[] }>("/auth/sessions"))?.data ?? [];
  return (
    <>
      <Cabecera titulo="Configuración" sub="Tu cuenta y la seguridad de la entrada." />
      <div className="pila doble">
        <Tarjeta titulo="Tu cuenta">
          <ul className="lista plana">
            <Fila plana titulo="Nombre" detalle={user.name} />
            <Fila plana titulo="Correo" detalle={user.email} />
            <Fila plana titulo="Organización" detalle={organization?.name ?? "Sin organización"} />
            <Fila plana titulo="Tu papel" detalle={role ? (NOMBRE_DE_ROL[role] ?? role) : "Sin papel asignado"} />
          </ul>
        </Tarjeta>
        <CambiarClave />
        <DoblePaso activado={user.mfaEnabled} />
        <SesionesAbiertas sesiones={sesiones} />
      </div>
    </>
  );
}
