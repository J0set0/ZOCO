import { notFound } from "next/navigation";
import { leerDatos } from "../../../../../servidor";
import { leerTienda } from "../../tienda";
import type { Pagina, Version } from "../comun";
import { Editor } from "./Editor";

export const dynamic = "force-dynamic";

export default async function EditarPagina({ params }: { params: Promise<{ tiendaId: string; paginaId: string }> }) {
  const { tiendaId, paginaId } = await params;
  const datos = await leerTienda(tiendaId);
  if (!datos) return null;
  if (!/^[0-9a-f-]{36}$/i.test(paginaId)) notFound();
  const [pagina, versiones] = await Promise.all([leerDatos<Pagina>(`/stores/${datos.tienda.id}/pages/${paginaId}`), leerDatos<{ data: Version[] }>(`/stores/${datos.tienda.id}/pages/${paginaId}/versions`)]);
  if (!pagina) notFound();
  const urlTienda = (process.env.ZOCO_URL_TIENDA ?? "http://localhost:3100").replace(/\/$/, "");
  return <Editor tienda={datos.tienda} pagina={pagina} versiones={versiones?.data ?? []} puedo={datos.disena && datos.tienda.status !== "archived"} urlTienda={urlTienda} />;
}
