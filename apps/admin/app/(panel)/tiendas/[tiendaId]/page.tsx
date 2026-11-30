import { leerDatos } from "../../../servidor";
import { General } from "./General";
import { leerTienda } from "./tienda";

export const dynamic = "force-dynamic";

export default async function PaginaGeneral({ params }: { params: Promise<{ tiendaId: string }> }) {
  const datos = await leerTienda((await params).tiendaId);
  if (!datos) return null;
  const ajustes = await leerDatos<{ branding: Record<string, string> }>(`/stores/${datos.tienda.id}/settings`);
  return <General tienda={datos.tienda} marca={ajustes?.branding ?? {}} puedo={datos.puedo} puedoCrear={datos.puedoCrear} gestiona={datos.gestiona} />;
}
