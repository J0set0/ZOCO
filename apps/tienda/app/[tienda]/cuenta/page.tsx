import type { Metadata } from "next";
import { Entrar } from "../../../componentes/cliente/Entrar";
import { MisDatos } from "../../../componentes/cliente/MisDatos";
import { Icono } from "../../../componentes/Iconos";
import { claveDeCliente, pedir, type Cliente, type DescargaEnCuenta, type PedidoEnCuenta } from "../../../lib/api";
import { contexto } from "../../../lib/contexto";
import { aFecha, euros } from "../../../lib/formato";
import { descargar, salir } from "./acciones";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mi cuenta", robots: { index: false, follow: false } };

const ESTADO: Record<string, string> = { pending: "Recibido", confirmed: "Confirmado", processing: "Preparándose", completed: "Completado", cancelled: "Cancelado" };
const DE_PAGO: Record<string, string> = { unpaid: "sin pagar", paid: "pagado", partially_refunded: "devuelto en parte", refunded: "devuelto", failed: "pago fallido" };
const DESCARGA: Record<DescargaEnCuenta["status"], string> = { active: "", expired: "Ha caducado", used_up: "Ya has usado todas las descargas", revoked: "Anulada" };

export default async function MiCuenta({ params, searchParams }: { params: Promise<{ tienda: string }>; searchParams: Promise<{ descarga?: string }> }) {
  const c = await contexto(params);
  const yo = (await claveDeCliente(c.t.id)) ? await pedir<Cliente>("GET", `/storefront/${c.t.id}/customers/me`) : { ok: false as const };
  if (!yo.ok) return <div className="contenedor cuenta"><Entrar tiendaId={c.t.id} nombre={c.t.name} /></div>;
  const [pedidos, descargas, { descarga: fallo }] = await Promise.all([
    pedir<{ data: PedidoEnCuenta[] }>("GET", `/storefront/${c.t.id}/customers/me/orders`),
    pedir<{ data: DescargaEnCuenta[] }>("GET", `/storefront/${c.t.id}/customers/me/downloads`),
    searchParams,
  ]);
  const lista = pedidos.ok ? pedidos.datos.data : [], bajadas = descargas.ok ? descargas.datos.data : [];
  const nombre = yo.datos.firstName ?? yo.datos.email;
  return (
    <div className="contenedor cuenta">
      <div className="cab-cuenta">
        <div><h1 className="serif">Hola, {nombre}</h1><p className="det">Tu cuenta en {c.t.name}</p></div>
        <form action={salir.bind(null, c.t.id)}><button type="submit" className="subrayado">Salir</button></form>
      </div>
      <section aria-labelledby="t-pedidos">
        <h2 className="serif" id="t-pedidos">Tus pedidos</h2>
        {lista.length ? (
          <ul className="lista-cuenta">
            {lista.map((p) => (
              <li key={p.number}><a href={`${c.base}/cuenta/pedido/${p.number}`}>
                <span><b>Pedido {p.name}</b><span className="det">{aFecha(p.placedAt)} · {p.units === 1 ? "1 pieza" : `${p.units} piezas`} · {ESTADO[p.status] ?? p.status}, {DE_PAGO[p.paymentStatus] ?? p.paymentStatus}</span></span>
                <span className="num">{euros(p.total, p.currency)}</span><Icono n="flecha" tam={18} />
              </a></li>
            ))}
          </ul>
        ) : <p className="det">Aún no tienes pedidos. <a className="subrayado" href={`${c.base}/coleccion`}>Ver la colección</a></p>}
      </section>
      {bajadas.length ? (
        <section aria-labelledby="t-descargas" id="descargas">
          <h2 className="serif" id="t-descargas">Tus descargas</h2>
          {fallo ? <p className="problema" role="alert"><Icono n="aviso" tam={16} />{fallo}</p> : null}
          <ul className="lista-cuenta">
            {bajadas.map((g) => (
              <li key={g.id} className="descarga">
                <span><b>{g.title}</b><span className="det">{g.fileName} · pedido {g.order}{g.downloadLimit !== null ? ` · ${g.downloads} de ${g.downloadLimit} descargas` : ""}{g.expiresAt && g.status === "active" ? ` · hasta el ${aFecha(g.expiresAt)}` : ""}</span></span>
                {g.status === "active" ? <form action={descargar.bind(null, c.t.id)}><input type="hidden" name="descarga" value={g.id} /><button type="submit" className="boton claro"><Icono n="descarga" tam={18} />Descargar</button></form>
                  : <span className="det">{DESCARGA[g.status]}</span>}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <MisDatos tiendaId={c.t.id} c={yo.datos} />
    </div>
  );
}
