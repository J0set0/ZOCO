import { leerDatos } from "../../../../servidor";
import { leerTienda } from "../tienda";
import { Pagos, type FormaDePago } from "./Pagos";

export const dynamic = "force-dynamic";

export default async function PaginaDePagos({ params }: { params: Promise<{ tiendaId: string }> }) {
  const datos = await leerTienda((await params).tiendaId);
  if (!datos) return null;
  const formas = await leerDatos<{ data: FormaDePago[] }>(`/stores/${datos.tienda.id}/payment-methods?limit=100`);
  return <Pagos tienda={datos.tienda} formas={formas?.data ?? []} puedo={datos.puedo} />;
}
