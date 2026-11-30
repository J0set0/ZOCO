import type { Metadata } from "next";
import Link from "next/link";
import { BarraDeTienda } from "../../../../componentes/BarraDeTienda";
import { aEuros, aFecha } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { CLASES_DE_FACTURA, type Factura } from "../../../../componentes/pedidos";
import { Cabecera, Pildora, SinPermiso, Vacio } from "../../../../componentes/piezas";
import { leerDatos } from "../../../servidor";
import { tiendaElegida } from "../../productos/elegida";

export const metadata: Metadata = { title: "Facturas" };
export const dynamic = "force-dynamic";
const VISTAS: Record<string, { nombre: string; filtro: string }> = { todas: { nombre: "Todas", filtro: "" }, facturas: { nombre: "Facturas", filtro: "invoice" }, rectificativas: { nombre: "Rectificativas", filtro: "credit_note" } };
const quien = (f: Factura): string => f.buyer.name ?? f.buyer.email ?? "Sin datos del cliente";

export default async function Facturas({ searchParams }: { searchParams: Promise<{ tienda?: string; ver?: string; cursor?: string }> }) {
  const { tienda: pedida, ver = "todas", cursor } = await searchParams;
  const e = await tiendaElegida(pedida, "pedidos.ver");
  if (!e) return null;
  if (!e.ver) return <><Cabecera titulo="Pedidos" /><SinPermiso /></>;
  if (!e.tienda) return <><Cabecera titulo="Pedidos" /><section className="tarjeta"><Vacio titulo="Primero necesitas una tienda" icono="tienda" accion={<Link className="btn principal" href="/tiendas">Ir a Tiendas</Link>}>Cada tienda lleva sus facturas por separado.</Vacio></section></>;
  const t = e.tienda, vista = VISTAS[ver] ? ver : "todas";
  const consulta = new URLSearchParams({ limit: "30", ...(VISTAS[vista].filtro ? { kind: VISTAS[vista].filtro } : {}), ...(cursor ? { cursor } : {}) });
  const pagina = await leerDatos<{ data: Factura[]; nextCursor: string | null }>(`/stores/${t.id}/invoices?${consulta.toString()}`);
  const facturas = pagina?.data ?? [];
  const con = (extra: Record<string, string>) => "/pedidos/facturas?" + new URLSearchParams({ tienda: t.id, ...(vista !== "todas" ? { ver: vista } : {}), ...extra }).toString();
  return (
    <>
      <Cabecera titulo="Pedidos" />
      <BarraDeTienda tiendas={e.tiendas} tienda={t} nombre="Apartados de pedidos" enlaces={[{ ruta: "/pedidos", nombre: "Pedidos" }, { ruta: "/pedidos/facturas", nombre: "Facturas" }]} />
      <nav className="pestanas" aria-label="Qué facturas ver">
        {Object.entries(VISTAS).map(([clave, v]) => <Link prefetch={false} key={clave} href={`/pedidos/facturas?tienda=${t.id}${clave === "todas" ? "" : `&ver=${clave}`}`} aria-current={clave === vista ? "page" : undefined}>{v.nombre}</Link>)}
      </nav>
      <section className="tarjeta" id="lista-facturas">
        {facturas.length === 0 ? (
          <Vacio titulo={vista === "rectificativas" ? "No hay rectificativas" : "Aún no hay facturas"} icono="plantilla">
            {vista === "rectificativas" ? "Se emiten solas cuando se devuelve dinero de un pedido facturado." : `Cada pedido de «${t.name}» tendrá aquí su factura en cuanto quede cobrado.`}
          </Vacio>
        ) : (
          <>
            <table className="tabla solo-ordenador">
              <thead><tr><th>Factura</th><th className="sec">Fecha</th><th>Pedido</th><th className="d">Total</th><th className="c">Acciones</th></tr></thead>
              <tbody>
                {facturas.map((f) => (
                  <tr key={f.id}>
                    <td><div className="nom"><span className="ic-l"><Icono n="plantilla" /></span><div style={{ minWidth: 0 }}><b>{f.name}</b><span>{`${CLASES_DE_FACTURA[f.kind]} · ${quien(f)}`}</span></div></div></td>
                    <td className="num sec">{aFecha(f.issuedAt)}</td>
                    <td className="num">{f.orderName}</td>
                    <td className="d num"><b>{aEuros(f.total, f.currency)}</b></td>
                    <td className="c"><Link prefetch={false} className="btn mini" href={`/pedidos/facturas/${t.id}/${f.id}`} aria-label={`Ver la factura ${f.name}`}>Ver</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="lista solo-movil">
              {facturas.map((f) => (
                <Link prefetch={false} key={f.id} className="fila larga" href={`/pedidos/facturas/${t.id}/${f.id}`}>
                  <div className="txt"><b>{`${f.name} · ${aEuros(f.total, f.currency)}`}</b><span>{`${quien(f)} · pedido ${f.orderName} · ${aFecha(f.issuedAt)}`}{f.kind === "credit_note" ? <span className="extra"><Pildora tono="aviso">Rectificativa</Pildora></span> : null}</span></div>
                </Link>
              ))}
            </div>
          </>
        )}
        {cursor || pagina?.nextCursor ? (
          <div className="acciones" style={{ marginTop: "var(--e4)" }}>
            {cursor ? <Link prefetch={false} className="btn" href={con({})}>Volver al principio</Link> : null}
            {pagina?.nextCursor ? <Link prefetch={false} className="btn" href={con({ cursor: pagina.nextCursor })}>Ver más facturas</Link> : null}
          </div>
        ) : null}
      </section>
    </>
  );
}
