// Ir a pagar un pedido con tarjeta o desde el banco, justo después de hacerlo: se abre un intento de pago en el proveedor y se
// manda allí a quien compra (Stripe y GoCardless con un enlace; Redsys con un formulario firmado que se envía solo).
// Solo se llega aquí al terminar el pedido; si se recarga, el intento anterior se cierra y se abre otro.
import { notFound, redirect } from "next/navigation";
import { IrAlBanco } from "../../../../../componentes/cliente/IrAlBanco";
import { pedir } from "../../../../../lib/api";
import { baseDe } from "../../../../../lib/base";
import { conTitulo } from "../../../../../lib/contexto";
import { n } from "../../../../../lib/marcar";

type Props = { params: Promise<{ tienda: string; clave: string }> };
export const dynamic = "force-dynamic";
export const generateMetadata = (p: { params: Promise<{ tienda: string }> }) => conTitulo(p.params, n("Ir a pagar"), { robots: { index: false, follow: false }, referrer: "no-referrer" });
type IrAPagar = { type: "redirect"; url: string } | { type: "form"; action: string; fields: Record<string, string> } | { type: "paid" };

export default async function Pagar({ params }: Props) {
  const { tienda, clave } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(tienda) || !/^[A-Za-z0-9_-]{43}$/.test(clave)) notFound();
  const pedido = `${await baseDe(tienda)}/pedido/${clave}`;
  const r = await pedir<IrAPagar>("POST", `/storefront/${tienda}/orders/${clave}/pay`, {}, {}, 40);
  if (!r.ok) redirect(r.problema.status === 404 ? pedido : `${pedido}?nuevo=1&pago=error`);
  if (r.datos.type === "redirect") redirect(r.datos.url);
  if (r.datos.type === "paid") redirect(`${pedido}?pago=vuelta`);
  return <div className="contenedor"><IrAlBanco formulario={{ action: r.datos.action, fields: r.datos.fields }} /></div>;
}
