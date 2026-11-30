import type { Metadata } from "next";
import { FormularioDeRestablecer } from "./Formulario";

export const metadata: Metadata = { title: "Nueva contraseña" };
export const dynamic = "force-dynamic";

export default async function Restablecer({ searchParams }: { searchParams: Promise<{ clave?: string }> }) {
  const { clave } = await searchParams;
  return <FormularioDeRestablecer enlace={typeof clave === "string" ? clave : ""} />;
}
