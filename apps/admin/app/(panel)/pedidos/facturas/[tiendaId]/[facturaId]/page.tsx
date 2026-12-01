import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { aEuros, aFecha } from "../../../../../../componentes/formato";
import { CLASES_DE_FACTURA, type Factura, type Parte } from "../../../../../../componentes/pedidos";
import { Cabecera, SinPermiso } from "../../../../../../componentes/piezas";
import { aPorcentaje } from "../../../../../../componentes/tiendas";
import { leerDatos, leerSesion } from "../../../../../servidor";
import { Imprimir } from "./Imprimir";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ tiendaId: string; facturaId: string }> };
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function leer(tiendaId: string, facturaId: string) {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  if (!s.sesion.permissions.includes("pedidos.ver")) return { permiso: false as const };
  if (!ID.test(tiendaId) || !ID.test(facturaId)) notFound();
  const f = await leerDatos<Factura>(`/stores/${tiendaId}/invoices/${facturaId}`);
  if (!f) notFound();
  return { permiso: true as const, f };
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tiendaId, facturaId } = await params;
  const d = await leer(tiendaId, facturaId);
  return { title: d?.permiso ? `${CLASES_DE_FACTURA[d.f.kind]} ${d.f.name}` : "Facturas" };
}

function Datos({ p, vendedor }: { p: Parte; vendedor: boolean }) {
  const lineas = [vendedor ? p.legalName : p.name, p.taxId ? `NIF ${p.taxId}` : "", p.line1, p.line2, p.postalCode || p.city ? `${p.postalCode ?? ""} ${p.city ?? ""}`.trim() : "", [p.region, p.countryName].filter(Boolean).join(", "), vendedor ? "" : p.email];
  return <address>{lineas.filter(Boolean).map((l, i) => <span key={i}>{l}</span>)}</address>;
}

export default async function DocumentoDeFactura({ params }: Props) {
  const { tiendaId, facturaId } = await params;
  const d = await leer(tiendaId, facturaId);
  if (!d) return null;
  if (!d.permiso) return <><Cabecera titulo="Facturas" /><SinPermiso /></>;
  const f = d.f, euros = (x: string) => aEuros(x, f.currency);
  return (
    <>
      <div className="no-imprimir">
        <Cabecera titulo={`${CLASES_DE_FACTURA[f.kind]} ${f.name}`} sub={`Del pedido ${f.orderName}`}>
          <Link className="btn solo-ordenador" href={`/pedidos/${tiendaId}/${f.orderId}`}>Ver el pedido</Link>
        </Cabecera>
        <div className="acciones sueltas" style={{ marginBottom: "var(--e4)" }}>
          <Imprimir />
          <Link prefetch={false} className="btn solo-movil" href={`/pedidos/${tiendaId}/${f.orderId}`}>Ver el pedido</Link>
        </div>
      </div>

      <article className="documento" aria-label={`${CLASES_DE_FACTURA[f.kind]} ${f.name}`}>
        <header className="doc-cab">
          <div>
            <p className="doc-tienda">{f.seller.storeName}</p>
            <h2>{CLASES_DE_FACTURA[f.kind]}</h2>
          </div>
          <dl className="doc-datos">
            <dt>Número</dt><dd className="num">{f.name}</dd>
            <dt>Fecha</dt><dd className="num">{aFecha(f.issuedAt)}</dd>
            <dt>Pedido</dt><dd className="num">{f.orderName}</dd>
            {f.rectifiesName ? <><dt>Rectifica</dt><dd className="num">{f.rectifiesName}</dd></> : null}
          </dl>
        </header>
        {f.reason ? <p className="doc-motivo">{`Motivo de la rectificación: ${f.reason}.`}</p> : null}
        <div className="doc-partes">
          <section><h3>Vendedor</h3><Datos p={f.seller} vendedor /></section>
          <section><h3>Cliente</h3><Datos p={f.buyer} vendedor={false} /></section>
        </div>

        <table className="doc-tabla">
          <thead><tr><th>Concepto</th><th className="d">Cantidad</th><th className="d">Base imponible</th><th className="d">Tipo</th><th className="d">Cuota</th><th className="d">Total</th></tr></thead>
          <tbody>
            {f.lines.map((l, i) => (
              <tr key={i}>
                <td>{l.description}{l.sku ? <small>{`Ref. ${l.sku}`}</small> : null}{l.discount && Number(l.discount) ? <small>{`Descuento: ${euros(l.discount)} (la base ya va rebajada)`}</small> : null}</td>
                <td className="d num" data-titulo="Cantidad">{l.quantity.toLocaleString("es-ES")}</td>
                <td className="d num" data-titulo="Base imponible">{euros(l.base)}</td>
                <td className="d num" data-titulo="Tipo">{aPorcentaje(l.taxRate)}</td>
                <td className="d num" data-titulo="Cuota">{euros(l.tax)}</td>
                <td className="d num" data-titulo="Total"><b>{euros(l.total)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="doc-pie">
          <table className="doc-desglose" aria-label="Desglose por tipo de impuesto">
            <thead><tr><th>Tipo</th><th className="d">Base imponible</th><th className="d">Cuota</th></tr></thead>
            <tbody>{f.taxes.map((x) => <tr key={x.rate}><td className="num">{aPorcentaje(x.rate)}</td><td className="d num">{euros(x.base)}</td><td className="d num">{euros(x.tax)}</td></tr>)}</tbody>
          </table>
          <dl className="doc-totales">
            <dt>Base imponible</dt><dd className="num">{euros(f.subtotal)}</dd>
            <dt>Impuestos</dt><dd className="num">{euros(f.taxTotal)}</dd>
            <dt className="doc-total">Total</dt><dd className="num doc-total">{euros(f.total)}</dd>
          </dl>
        </div>
      </article>
    </>
  );
}
