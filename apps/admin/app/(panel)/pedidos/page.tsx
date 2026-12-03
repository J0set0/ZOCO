import { Exportar } from "../../../componentes/Exportar";
import type { Metadata } from "next";
import Link from "next/link";
import { BarraDeTienda } from "../../../componentes/BarraDeTienda";
import { aEuros, aFechaYHora } from "../../../componentes/formato";
import { Icono } from "../../../componentes/Icono";
import { COBROS_DE_PEDIDO, ESTADOS_DE_PEDIDO, quienCompra, type PedidoEnLista } from "../../../componentes/pedidos";
import { Cabecera, Pildora, SinPermiso, Vacio } from "../../../componentes/piezas";
import { leerDatos } from "../../servidor";
import { tiendaElegida } from "../productos/elegida";

export const metadata: Metadata = { title: "Pedidos" };
export const dynamic = "force-dynamic";
const VISTAS: Record<string, { nombre: string; filtro: string }> = { abiertos: { nombre: "En marcha", filtro: "open" }, "por-preparar": { nombre: "Por preparar", filtro: "to_ship" }, "por-cobrar": { nombre: "Por cobrar", filtro: "to_collect" },
  todos: { nombre: "Todos", filtro: "" }, cancelados: { nombre: "Cancelados", filtro: "cancelled" } };

/** El estado de un pedido en una o dos píldoras: cancelado o completado mandan; si no, si está cobrado y si ya ha salido. */
function Estado({ p }: { p: PedidoEnLista }) {
  if (p.status !== "cancelled" && p.fulfillmentStatus === "returned") return <Pildora punto>Devuelto</Pildora>;
  if (p.status === "cancelled" || p.status === "completed") return <Pildora tono={ESTADOS_DE_PEDIDO[p.status].tono} punto>{ESTADOS_DE_PEDIDO[p.status].nombre}</Pildora>;
  return <><Pildora tono={COBROS_DE_PEDIDO[p.paymentStatus].tono} punto>{COBROS_DE_PEDIDO[p.paymentStatus].nombre}</Pildora>{p.fulfillmentStatus === "fulfilled" ? <> <Pildora tono="bien">Entregado</Pildora></> : p.fulfillmentStatus === "partially_fulfilled" ? <> <Pildora tono="info">Salido en parte</Pildora></> : null}</>;
}

export default async function Pedidos({ searchParams }: { searchParams: Promise<{ tienda?: string; q?: string; ver?: string; cursor?: string }> }) {
  const { tienda: pedida, q = "", ver = "abiertos", cursor } = await searchParams;
  const e = await tiendaElegida(pedida, "pedidos.ver");
  if (!e) return null;
  if (!e.ver) return <><Cabecera titulo="Pedidos" /><SinPermiso /></>;
  if (!e.tienda)
    return <><Cabecera titulo="Pedidos" /><section className="tarjeta"><Vacio titulo="Primero necesitas una tienda" icono="tienda" accion={<Link className="btn principal" href="/tiendas">Ir a Tiendas</Link>}>Cada tienda lleva sus pedidos por separado.</Vacio></section></>;
  const t = e.tienda, vista = VISTAS[ver] ? ver : "abiertos", busca = q.trim();
  const consulta = new URLSearchParams({ limit: "30", ...(busca ? { q: busca } : VISTAS[vista].filtro ? { status: VISTAS[vista].filtro } : {}), ...(cursor ? { cursor } : {}) });
  const pagina = await leerDatos<{ data: PedidoEnLista[]; nextCursor: string | null }>(`/stores/${t.id}/orders?${consulta.toString()}`);
  const pedidos = pagina?.data ?? [];
  const con = (extra: Record<string, string>) => "/pedidos?" + new URLSearchParams({ tienda: t.id, ...(busca ? { q: busca } : vista !== "abiertos" ? { ver: vista } : {}), ...extra }).toString();
  const puedo = e.permisos.includes("pedidos.gestionar") && t.status !== "archived";
  const crear = puedo ? <Link prefetch={false} className="btn principal" href={`/pedidos/nuevo?tienda=${t.id}`}><Icono n="mas" />Crear pedido</Link> : null;

  return (
    <>
      <Cabecera titulo="Pedidos">{e.permisos.includes("clientes.exportar") ? <Exportar tiendaId={t.id} tiendaNombre={t.name} que="orders" /> : null}{crear}</Cabecera>
      <BarraDeTienda tiendas={e.tiendas} tienda={t} nombre="Apartados de pedidos" enlaces={[{ ruta: "/pedidos", nombre: "Pedidos" }, { ruta: "/pedidos/facturas", nombre: "Facturas" }]} />
      <form className="barra-f" method="get" action="/pedidos" role="search">
        <input type="hidden" name="tienda" value={t.id} />
        <div className="buscador">
          <Icono n="buscar" />
          <label htmlFor="busca-pedidos" className="oculto">Buscar pedido por número o por correo</label>
          <input id="busca-pedidos" name="q" type="search" placeholder="Buscar por número o por correo…" defaultValue={q} autoComplete="off" enterKeyHint="search" />
        </div>
        <button type="submit" className="btn">Buscar</button>
      </form>
      {busca ? null : (
        <nav className="pestanas" aria-label="Qué pedidos ver">
          {Object.entries(VISTAS).map(([clave, v]) => <Link prefetch={false} key={clave} href={`/pedidos?tienda=${t.id}${clave === "abiertos" ? "" : `&ver=${clave}`}`} aria-current={clave === vista ? "page" : undefined}>{v.nombre}</Link>)}
        </nav>
      )}
      <section className="tarjeta" id="lista-pedidos">
        {pedidos.length === 0 ? (
          busca ? <Vacio titulo="Ningún pedido coincide" icono="buscar" accion={<Link className="btn" href={`/pedidos?tienda=${t.id}`}>Ver los que están en marcha</Link>}>{`No hay ningún pedido con «${busca}». Busca por su número (1001) o por el correo de quien compró.`}</Vacio>
            : vista === "abiertos" ? <Vacio titulo="No hay pedidos en marcha" icono="pedido" accion={crear ?? undefined}>{`Los pedidos de «${t.name}» aparecerán aquí cuando lleguen. También puedes apuntar tú uno hecho por teléfono o en el mostrador.`}</Vacio>
            : vista === "por-preparar" ? <Vacio titulo="Nada por preparar" icono="ok">Aquí salen los pedidos ya cobrados (o que se cobran al entregar) que todavía no han salido enteros del almacén.</Vacio>
            : vista === "por-cobrar" ? <Vacio titulo="Nada por cobrar" icono="ok">Aquí salen los pedidos que esperan una transferencia. Cuando llegue a tu banco, entra en el pedido y confírmala.</Vacio>
            : vista === "cancelados" ? <Vacio titulo="No hay pedidos cancelados" icono="ok">Aquí quedan los pedidos que se cancelen, con su motivo.</Vacio>
            : <Vacio titulo="Aún no hay pedidos" icono="pedido" accion={crear ?? undefined}>{`Los pedidos de «${t.name}» aparecerán aquí cuando lleguen.`}</Vacio>
        ) : (
          <>
            <table className="tabla solo-ordenador">
              <thead><tr><th>Pedido</th><th>Estado</th><th className="sec">Fecha</th><th className="c sec">Unidades</th><th className="d">Total</th><th className="c">Acciones</th></tr></thead>
              <tbody>
                {pedidos.map((p) => (
                  <tr key={p.id}>
                    <td><div className="nom"><span className="ic-l"><Icono n="pedido" /></span><div style={{ minWidth: 0 }}><b>{p.name} · {quienCompra(p)}</b><span>{p.customerName ? p.email : p.source === "manual" ? "Apuntado a mano" : "Sin ficha de cliente"}</span></div></div></td>
                    <td><Estado p={p} /></td>
                    <td className="num sec">{aFechaYHora(p.placedAt)}</td>
                    <td className="c num sec">{p.units}</td>
                    <td className="d num"><b>{aEuros(p.total, p.currency)}</b></td>
                    <td className="c"><Link prefetch={false} className="btn mini" href={`/pedidos/${t.id}/${p.id}`} aria-label={`Abrir el pedido ${p.name}`}>Abrir</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="lista solo-movil">
              {pedidos.map((p) => (
                <Link prefetch={false} key={p.id} className="fila larga" href={`/pedidos/${t.id}/${p.id}`}>
                  <div className="txt"><b>{p.name} · {quienCompra(p)}</b><span>{`${aEuros(p.total, p.currency)} · ${aFechaYHora(p.placedAt)}`}<span className="extra"><Estado p={p} /></span></span></div>
                </Link>
              ))}
            </div>
          </>
        )}
        {cursor || pagina?.nextCursor ? (
          <div className="acciones" style={{ marginTop: "var(--e4)" }}>
            {cursor ? <Link prefetch={false} className="btn" href={con({})}>Volver al principio</Link> : null}
            {pagina?.nextCursor ? <Link prefetch={false} className="btn" href={con({ cursor: pagina.nextCursor })}>Ver más pedidos</Link> : null}
          </div>
        ) : null}
      </section>
    </>
  );
}
