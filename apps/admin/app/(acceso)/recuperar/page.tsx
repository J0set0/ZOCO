import type { Metadata } from "next";
import { leerInstalacion } from "../../servidor";
import { FormularioDeRecuperar } from "./Formulario";

export const metadata: Metadata = { title: "Recuperar la contraseña" };
export const dynamic = "force-dynamic";

export default async function Recuperar() {
  const i = await leerInstalacion();
  return <FormularioDeRecuperar sinCorreo={i ? !i.mailConfigured : false} />;
}
