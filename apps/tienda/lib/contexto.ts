// Lo que necesita cualquier página de una tienda: sus datos y su dirección base.
import { notFound } from "next/navigation";
import type { Contexto } from "../componentes/secciones/Inicio";
import { leerTienda } from "./api";

export async function contexto(params: Promise<{ tienda: string }>): Promise<Contexto> {
  const t = await leerTienda((await params).tienda);
  if (!t) notFound();
  return { t, base: `/${t.id}` };
}
