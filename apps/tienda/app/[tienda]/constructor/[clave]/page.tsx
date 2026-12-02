// La portada de la tienda tal como la enseña el constructor visual del panel dentro de su pantalla: con los cambios sin publicar.
// Solo se llega por la dirección de ZOCO y con una clave de vista previa que valga; si no, esta página no existe.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Pagina } from "../../../../componentes/secciones";
import { claveDelConstructor } from "../../../../lib/api";
import { contexto } from "../../../../lib/contexto";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function PortadaParaElConstructor({ params }: { params: Promise<{ tienda: string; clave: string }> }) {
  const { tienda } = await params;
  if (!(await claveDelConstructor(tienda))) notFound();
  const c = await contexto(params);
  // Con la clave caducada o anulada, la API enseña la tienda como al público (o no la enseña): aquí eso es «no existe».
  if (!c.t.preview) notFound();
  return <Pagina id="inicio" c={c} />;
}
