import { leerDatos } from "../../../../servidor";
import { leerTienda } from "../tienda";
import { Traducciones, type Lista, type Resumen } from "./Traducciones";

export const dynamic = "force-dynamic";
const uno = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const ESTADOS = new Set(["missing", "proposed", "reviewed", "stale"]);

export default async function PaginaDeTraducciones({ params, searchParams }: { params: Promise<{ tiendaId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const datos = await leerTienda((await params).tiendaId);
  if (!datos) return null;
  const b = await searchParams, t = datos.tienda;
  const resumen = await leerDatos<Resumen>(`/stores/${t.id}/translations`);
  // El idioma y el grupo que se están mirando: los de la dirección si existen; si no, el primer idioma y la lista de grupos.
  const idioma = resumen?.languages.find((l) => l.language === uno(b.idioma)) ?? resumen?.languages[0] ?? null;
  const grupo = idioma?.groups.find((g) => g.group === uno(b.grupo)) ?? null;
  const estado = ESTADOS.has(uno(b.estado) ?? "") ? uno(b.estado)! : "", q = (uno(b.q) ?? "").trim().slice(0, 100);
  const lista = idioma && grupo
    ? await leerDatos<Lista>(`/stores/${t.id}/translations/${idioma.language}?${new URLSearchParams({ group: grupo.group, limit: "40", ...(estado ? { state: estado } : {}), ...(q ? { q } : {}) }).toString()}`)
    : null;
  return <Traducciones key={`${idioma?.language ?? ""} ${grupo?.group ?? ""} ${estado} ${q}`} tienda={t} resumen={resumen} idioma={idioma} grupo={grupo} estado={estado} q={q} lista={lista} puedo={datos.puedo} />;
}
