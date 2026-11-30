import { leerDatos } from "../../../../servidor";
import { leerTienda } from "../tienda";
import { Impuestos, type Porcentaje, type TipoDeImpuesto } from "./Impuestos";

export const dynamic = "force-dynamic";

export default async function PaginaDeImpuestos({ params }: { params: Promise<{ tiendaId: string }> }) {
  const datos = await leerTienda((await params).tiendaId);
  if (!datos) return null;
  const raiz = `/stores/${datos.tienda.id}`;
  const [tipos, porcentajes] = await Promise.all([leerDatos<{ data: TipoDeImpuesto[] }>(raiz + "/tax-classes?limit=100"), leerDatos<{ data: Porcentaje[] }>(raiz + "/tax-rates?limit=100")]);
  return <Impuestos tienda={datos.tienda} tipos={tipos?.data ?? []} porcentajes={porcentajes?.data ?? []} puedo={datos.puedo} />;
}
