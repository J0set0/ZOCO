import { leerDatos } from "../../../../servidor";
import { leerTienda } from "../tienda";
import { Envios, type FormaDeEnvio, type Zona } from "./Envios";

export const dynamic = "force-dynamic";

export default async function PaginaDeEnvios({ params }: { params: Promise<{ tiendaId: string }> }) {
  const datos = await leerTienda((await params).tiendaId);
  if (!datos) return null;
  const raiz = `/stores/${datos.tienda.id}`;
  const [zonas, envios] = await Promise.all([leerDatos<{ data: Zona[] }>(raiz + "/shipping-zones?limit=100"), leerDatos<{ data: FormaDeEnvio[] }>(raiz + "/shipping-methods?limit=100")]);
  return <Envios tienda={datos.tienda} zonas={zonas?.data ?? []} envios={envios?.data ?? []} puedo={datos.puedo} />;
}
