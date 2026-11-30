import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alerta } from "../../../componentes/piezas";
import { leerInstalacion } from "../../servidor";
import { FormularioDeInstalacion } from "./Formulario";

export const metadata: Metadata = { title: "Instalación" };
export const dynamic = "force-dynamic";

export default async function Instalar() {
  const i = await leerInstalacion();
  if (i && !i.pending) redirect("/entrar");
  if (!i)
    return (
      <section className="tarjeta">
        <h1>Instalación</h1>
        <Alerta tono="aviso">ZOCO no responde ahora mismo. Recarga la página dentro de un momento.</Alerta>
      </section>
    );
  return <FormularioDeInstalacion faltaElCodigo={!i.codeConfigured} />;
}
