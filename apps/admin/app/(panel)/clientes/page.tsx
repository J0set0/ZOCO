import { Exportar } from "../../../componentes/Exportar";
import { Importar } from "../../../componentes/Importar";
import type { Metadata } from "next";
import Link from "next/link";
import type { ClienteEnLista, Grupo } from "../../../componentes/clientes";
import { aFecha } from "../../../componentes/formato";
import { Icono } from "../../../componentes/Icono";
import { Cabecera, Pildora, SinPermiso, Vacio } from "../../../componentes/piezas";
import { leerDatos } from "../../servidor";
import { tiendaElegida } from "../productos/elegida";
import { BarraDeClientes } from "./Barra";
import { NuevoCliente } from "./NuevoCliente";

export const metadata: Metadata = { title: "Clientes" };
export const dynamic = "force-dynamic";

export default async function Clientes({ searchParams }: { searchParams: Promise<{ tienda?: string; q?: string; grupo?: string; cursor?: string }> }) {
  const { tienda: pedida, q = "", grupo, cursor } = await searchParams;
  const e = await tiendaElegida(pedida, "clientes.ver");
  if (!e) return null;
  if (!e.ver) return <><Cabecera titulo="Clientes" /><SinPermiso /></>;
  if (!e.tienda)
    return <><Cabecera titulo="Clientes" /><section className="tarjeta"><Vacio titulo="Primero necesitas una tienda" icono="tienda" accion={<Link className="btn principal" href="/tiendas">Ir a Tiendas</Link>}>Cada tienda guarda sus clientes por separado.</Vacio></section></>;
  const t = e.tienda;
  const grupos = (await leerDatos<{ data: Grupo[] }>(`/stores/${t.id}/segments?limit=100`))?.data ?? [];
  const elegido = grupos.find((g) => g.id === grupo);
  const consulta = new URLSearchParams({ limit: "30", ...(q.trim() ? { q: q.trim() } : {}), ...(elegido ? { segmentId: elegido.id } : {}), ...(cursor ? { cursor } : {}) });
  const pagina = await leerDatos<{ data: ClienteEnLista[]; nextCursor: string | null }>(`/stores/${t.id}/customers?${consulta.toString()}`);
  const clientes = pagina?.data ?? [];
  const con = (extra: Record<string, string>) => "/clientes?" + new URLSearchParams({ tienda: t.id, ...(q.trim() ? { q: q.trim() } : {}), ...(elegido ? { grupo: elegido.id } : {}), ...extra }).toString();
  const puedo = e.permisos.includes("clientes.gestionar") && t.status !== "archived";

  return (
    <>
      <Cabecera titulo="Clientes">{e.permisos.includes("datos.importar") && t.status !== "archived" ? <Importar tiendaId={t.id} que="customers" /> : null}{e.permisos.includes("clientes.exportar") ? <Exportar tiendaId={t.id} tiendaNombre={t.name} que="customers" /> : null}{puedo ? <NuevoCliente tiendaId={t.id} /> : null}</Cabecera>
      <BarraDeClientes tiendas={e.tiendas} tienda={t} />
      <form className="barra-f" method="get" action="/clientes" role="search">
        <input type="hidden" name="tienda" value={t.id} />
        <div className="buscador">
          <Icono n="buscar" />
          <label htmlFor="busca-clientes" className="oculto">Buscar cliente por nombre, correo o teléfono</label>
          <input id="busca-clientes" name="q" type="search" placeholder="Buscar por nombre, correo o teléfono…" defaultValue={q} autoComplete="off" enterKeyHint="search" />
        </div>
        {grupos.length > 0 ? (
          <select className="sel" name="grupo" defaultValue={elegido?.id ?? ""} aria-label="Grupo">
            <option value="">Todos los grupos</option>
            {grupos.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        ) : null}
        <button type="submit" className="btn">Buscar</button>
      </form>
      <section className="tarjeta" id="lista-clientes">
        {clientes.length === 0 ? (
          q.trim() || elegido ? <Vacio titulo="Ningún cliente coincide" icono="buscar" accion={<Link className="btn" href={`/clientes?tienda=${t.id}`}>Ver todos</Link>}>Prueba con otro nombre, correo o grupo.</Vacio>
            : <Vacio titulo="Aún no hay clientes" icono="cliente">{`Los clientes de «${t.name}» aparecerán aquí cuando compren. También puedes darlos de alta tú.`}</Vacio>
        ) : (
          <>
            <table className="tabla solo-ordenador">
              <thead><tr><th>Cliente</th><th>Teléfono</th><th className="sec">Acepta correos</th><th className="c">Pedidos</th><th className="sec">Alta</th><th className="c">Acciones</th></tr></thead>
              <tbody>
                {clientes.map((c) => (
                  <tr key={c.id}>
                    <td><div className="nom"><span className="ic-l"><Icono n="persona" /></span><div style={{ minWidth: 0 }}><b>{c.name}</b><span>{c.email}</span></div></div></td>
                    <td className="num">{c.phone ?? "—"}</td>
                    <td className="sec"><Pildora tono={c.marketingEmail ? "bien" : ""}>{c.marketingEmail ? "Sí" : "No"}</Pildora></td>
                    <td className="c num">{c.orders}</td>
                    <td className="num sec">{aFecha(c.createdAt)}</td>
                    <td className="c"><Link prefetch={false} className="btn mini" href={`/clientes/${t.id}/${c.id}`} aria-label={`Abrir ${c.name}`}>Abrir</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="lista solo-movil">
              {clientes.map((c) => (
                <Link prefetch={false} key={c.id} className="fila" href={`/clientes/${t.id}/${c.id}`}>
                  <span className="ic-l"><Icono n="persona" /></span>
                  <div className="txt"><b>{c.name}</b><span>{c.name === c.email ? (c.phone ?? "Sin teléfono") : c.email}</span></div>
                  <div className="der">{c.marketingEmail ? <Pildora tono="bien">Acepta correos</Pildora> : null}</div>
                </Link>
              ))}
            </div>
          </>
        )}
        {cursor || pagina?.nextCursor ? (
          <div className="acciones" style={{ marginTop: "var(--e4)" }}>
            {cursor ? <Link prefetch={false} className="btn" href={con({})}>Volver al principio</Link> : null}
            {pagina?.nextCursor ? <Link prefetch={false} className="btn" href={con({ cursor: pagina.nextCursor })}>Ver más clientes</Link> : null}
          </div>
        ) : null}
      </section>
    </>
  );
}
