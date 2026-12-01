import type { Fiscales } from "../../../../componentes/fiscales";
import { leerDatos } from "../../../servidor";
import { General } from "./General";
import type { EstadoDePublicacion } from "./Publicacion";
import { leerTienda } from "./tienda";

export const dynamic = "force-dynamic";

export default async function PaginaGeneral({ params }: { params: Promise<{ tiendaId: string }> }) {
  const datos = await leerTienda((await params).tiendaId);
  if (!datos) return null;
  const [ajustes, org, publicacion] = await Promise.all([
    leerDatos<{ branding: Record<string, string>; billing?: { prefix?: string; own?: Fiscales }; invoices?: number }>(`/stores/${datos.tienda.id}/settings`),
    leerDatos<{ name: string; billing?: Partial<Fiscales> }>("/organizations/current"),
    leerDatos<EstadoDePublicacion>(`/stores/${datos.tienda.id}/publish`),
  ]);
  return <General tienda={datos.tienda} marca={ajustes?.branding ?? {}} facturacion={{ ...(ajustes?.billing ?? {}), facturas: ajustes?.invoices ?? 0, deLaOrganizacion: org?.billing ?? null }}
    puedo={datos.puedo} puedoCrear={datos.puedoCrear} gestiona={datos.gestiona} publicacion={publicacion} publica={datos.publica} disena={datos.disena}
    urlTienda={(process.env.ZOCO_URL_TIENDA ?? "http://localhost:3100").replace(/\/$/, "")} />;
}
