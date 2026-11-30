import type { Metadata } from "next";
import Link from "next/link";
import { Alerta } from "../../../componentes/piezas";
import { leerDatos } from "../../servidor";
import { FormularioDeInvitacion } from "./Formulario";

export const metadata: Metadata = { title: "Invitación" };
export const dynamic = "force-dynamic";

interface Invitacion { organizationName: string; email: string; roleName: string; accountExists: boolean }

export default async function PaginaDeInvitacion({ searchParams }: { searchParams: Promise<{ clave?: string }> }) {
  const { clave } = await searchParams;
  const invitacion = typeof clave === "string" && clave.length >= 20 ? await leerDatos<Invitacion>("/auth/invitations/" + encodeURIComponent(clave)) : null;
  if (!invitacion || typeof clave !== "string")
    return (
      <>
        <section className="tarjeta">
          <h1>Invitación</h1>
          <Alerta>Esta invitación ya no vale: puede que haya caducado, que la hayan anulado o que ya se haya usado. Pide que te envíen otra.</Alerta>
        </section>
        <div className="acceso-pie"><Link className="enlace" href="/entrar">Ir a entrar</Link></div>
      </>
    );
  return <FormularioDeInvitacion enlace={clave} invitacion={invitacion} />;
}
