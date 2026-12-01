import { leerDatos } from "../../../../servidor";
import { leerTienda } from "../tienda";
import { Dominios, type Dominio } from "./Dominios";

export const dynamic = "force-dynamic";

export default async function PaginaDeDominios({ params }: { params: Promise<{ tiendaId: string }> }) {
  const datos = await leerTienda((await params).tiendaId);
  if (!datos) return null;
  const r = await leerDatos<{ data: Dominio[]; configured: boolean }>(`/stores/${datos.tienda.id}/domains`);
  return <Dominios tienda={datos.tienda} dominios={r?.data ?? []} configurado={r?.configured ?? false} puedo={datos.puedo && datos.tienda.status !== "archived"} />;
}
