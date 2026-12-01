// Lo que necesita cualquier página de una tienda: sus datos, su dirección base y la plantilla de su tema activo.
import { notFound } from "next/navigation";
import type { Contexto } from "../componentes/secciones/Inicio";
import { leerTienda } from "./api";
import { baseDe } from "./base";
import { plantillaDe } from "./plantilla";

export async function contexto(params: Promise<{ tienda: string }>): Promise<Contexto> {
  const t = await leerTienda((await params).tienda);
  if (!t) notFound();
  return { t, base: await baseDe(t.id), p: plantillaDe(t.theme?.template) };
}
