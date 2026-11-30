import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { leerInstalacion, leerSesion } from "../../servidor";
import { FormularioDeEntrada } from "./Formulario";

export const metadata: Metadata = { title: "Entrar" };
export const dynamic = "force-dynamic";

export default async function Entrar() {
  const s = await leerSesion();
  if (s.estado === "dentro") redirect("/");
  if (s.estado === "fuera" && (await leerInstalacion())?.pending) redirect("/instalar");
  return <FormularioDeEntrada faltaElCodigo={s.estado === "segundo-paso"} sinApi={s.estado === "sin-api"} />;
}
