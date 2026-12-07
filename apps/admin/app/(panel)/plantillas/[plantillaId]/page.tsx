import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { PlantillaEntera } from "../../../../componentes/biblioteca";
import { Cabecera, SinPermiso } from "../../../../componentes/piezas";
import type { Tienda } from "../../../../componentes/tiendas";
import { leerDatos, leerSesion } from "../../../servidor";
import { FichaDePlantilla } from "./Ficha";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ plantillaId: string }> };
const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { plantillaId } = await params;
  const p = ES_UUID.test(plantillaId) ? await leerDatos<PlantillaEntera>(`/library/templates/${plantillaId}`) : null;
  return { title: p?.name ?? "Plantillas" };
}

export default async function Plantilla({ params }: Props) {
  const { plantillaId } = await params;
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  if (!s.sesion.permissions.includes("tiendas.ver")) return <><Cabecera titulo="Plantillas" /><SinPermiso /></>;
  if (!ES_UUID.test(plantillaId)) notFound();
  const [p, tiendas] = await Promise.all([leerDatos<PlantillaEntera>(`/library/templates/${plantillaId}`), leerDatos<{ data: Tienda[] }>("/stores?limit=100")]);
  if (!p) notFound();
  const vivas = (tiendas?.data ?? []).filter((t) => t.status !== "archived").map((t) => ({ id: t.id, name: t.name, published: t.status === "published" }));
  return <FichaDePlantilla p={p} tiendas={vivas} puedoUsar={s.sesion.permissions.includes("diseno.editar")} />;
}
