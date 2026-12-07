import { leerTienda } from "../tienda";
import { Traer } from "./Traer";

export const dynamic = "force-dynamic";

/** Traer a esta tienda lo que había en otra: de Shopify, de WooCommerce o de PrestaShop. */
export default async function PaginaDeTraer({ params }: { params: Promise<{ tiendaId: string }> }) {
  const datos = await leerTienda((await params).tiendaId);
  if (!datos) return null;
  return <Traer tienda={{ id: datos.tienda.id, name: datos.tienda.name }} puedo={datos.importa && datos.tienda.status !== "archived"} archivada={datos.tienda.status === "archived"} />;
}
