import type { Metadata } from "next";
import { Pagina } from "../../../componentes/secciones";
import { leerTienda } from "../../../lib/api";
import { contexto } from "../../../lib/contexto";
import { u } from "../../../lib/textos";

type Props = { params: Promise<{ tienda: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const uno = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
export const dynamic = "force-dynamic";

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  await leerTienda((await params).tienda); // al leer la tienda se apunta el idioma en el que se pinta
  const q = uno((await searchParams).q);
  return { title: q ? u("Buscar «{busqueda}»", { busqueda: q.slice(0, 40) }) : u("La colección"), ...(q ? { robots: { index: false } } : {}) };
}
export default async function Coleccion({ params, searchParams }: Props) {
  const b = await searchParams;
  return <Pagina id="coleccion" c={await contexto(params)} d={{ filtros: { q: uno(b.q), orden: uno(b.orden), desde: uno(b.desde), pagina: Number(uno(b.p)) || 1 } }} />;
}
