import { notFound, redirect } from "next/navigation";
import { VistaDePedido, type AvisoDePago } from "../../../../../componentes/secciones/Compra";
import { pedir, type Pedido } from "../../../../../lib/api";
import { contexto, conTitulo } from "../../../../../lib/contexto";
import { u } from "../../../../../lib/textos";
import { n } from "../../../../../lib/marcar";

export const dynamic = "force-dynamic";
export const generateMetadata = (p: { params: Promise<{ tienda: string }> }) => conTitulo(p.params, n("Tu pedido"), { robots: { index: false, follow: false } });

type Props = { params: Promise<{ tienda: string; numero: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Un pedido desde «Mi cuenta». Si se paga en línea y falta pagarlo, se puede pagar aquí mismo, sin buscar el correo. */
export default async function PedidoDeLaCuenta({ params, searchParams }: Props) {
  const [c, { numero }, q] = await Promise.all([contexto(params), params, searchParams]);
  if (!/^\d{1,12}$/.test(numero)) notFound();
  const pago: AvisoDePago = q.pago === "vuelta" || q.pago === "cancelado" || q.pago === "error" ? q.pago : null;
  // Al volver de la página de pago se pregunta al proveedor cómo ha ido, por si su aviso todavía no ha llegado.
  if (pago === "vuelta") await pedir("POST", `/storefront/${c.t.id}/customers/me/orders/${numero}/pay/check`, {}, {}, 20);
  const r = await pedir<Pedido>("GET", `/storefront/${c.t.id}/customers/me/orders/${numero}`);
  if (!r.ok && r.problema.status === 401) redirect(`${c.base}/cuenta`);
  if (!r.ok) notFound();
  return <VistaDePedido p={r.datos} volver={{ href: `${c.base}/cuenta`, texto: u("Mi cuenta") }} pagar={{ tienda: c.t.id, de: { numero } }} aviso={pago} />;
}
