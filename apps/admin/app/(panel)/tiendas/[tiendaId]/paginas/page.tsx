import { leerDatos } from "../../../../servidor";
import { leerTienda } from "../tienda";
import type { Pagina } from "./comun";
import { Paginas } from "./Paginas";

export const dynamic = "force-dynamic";

export default async function PaginaDePaginas({ params }: { params: Promise<{ tiendaId: string }> }) {
  const datos = await leerTienda((await params).tiendaId);
  if (!datos) return null;
  const paginas = await leerDatos<{ data: Pagina[] }>(`/stores/${datos.tienda.id}/pages`);
  return <Paginas tienda={datos.tienda} paginas={paginas?.data ?? []} puedo={datos.disena && datos.tienda.status !== "archived"} />;
}
