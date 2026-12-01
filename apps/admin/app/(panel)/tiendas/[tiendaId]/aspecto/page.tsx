import { leerDatos } from "../../../../servidor";
import { leerTienda } from "../tienda";
import { Aspecto, type Plantilla, type Temas } from "./Aspecto";

export const dynamic = "force-dynamic";

export default async function PaginaDeAspecto({ params }: { params: Promise<{ tiendaId: string }> }) {
  const datos = await leerTienda((await params).tiendaId);
  if (!datos) return null;
  const [plantillas, temas] = await Promise.all([leerDatos<{ data: Plantilla[] }>("/templates"), leerDatos<Temas>(`/stores/${datos.tienda.id}/themes`)]);
  // La dirección pública de las tiendas, para el enlace «Ver la tienda». Se lee al servir la página, no al compilar.
  const urlTienda = (process.env.ZOCO_URL_TIENDA ?? "http://localhost:3100").replace(/\/$/, "");
  return <Aspecto tienda={datos.tienda} plantillas={plantillas?.data ?? []} temas={temas ?? { data: [], activeTemplate: "lujo-sereno" }} puedo={datos.disena} puedeSubir={datos.subeFotos} urlTienda={urlTienda} />;
}
