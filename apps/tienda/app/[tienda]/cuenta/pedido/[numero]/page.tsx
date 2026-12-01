import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { VistaDePedido } from "../../../../../componentes/secciones/Compra";
import { pedir, type Pedido } from "../../../../../lib/api";
import { contexto } from "../../../../../lib/contexto";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tu pedido", robots: { index: false, follow: false } };

export default async function PedidoDeLaCuenta({ params }: { params: Promise<{ tienda: string; numero: string }> }) {
  const [c, { numero }] = await Promise.all([contexto(params), params]);
  if (!/^\d{1,12}$/.test(numero)) notFound();
  const r = await pedir<Pedido>("GET", `/storefront/${c.t.id}/customers/me/orders/${numero}`);
  if (!r.ok && r.problema.status === 401) redirect(`${c.base}/cuenta`);
  if (!r.ok) notFound();
  return <VistaDePedido p={r.datos} volver={{ href: `${c.base}/cuenta`, texto: "Mi cuenta" }} />;
}
