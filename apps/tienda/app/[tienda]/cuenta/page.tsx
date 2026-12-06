import { Entrar } from "../../../componentes/cliente/Entrar";
import { MisDatos } from "../../../componentes/cliente/MisDatos";
import { Icono } from "../../../componentes/Iconos";
import { claveDeCliente, pedir, type Cliente, type DescargaEnCuenta, type PedidoEnCuenta } from "../../../lib/api";
import { contexto, conTitulo } from "../../../lib/contexto";
import { descargar, salir } from "./acciones";
import { aFecha, euros, piezas, u } from "../../../lib/textos";
import { n } from "../../../lib/marcar";

export const dynamic = "force-dynamic";
export const generateMetadata = (p: { params: Promise<{ tienda: string }> }) => conTitulo(p.params, n("Mi cuenta"), { robots: { index: false, follow: false } });

const ESTADO: Record<string, string> = { pending: n("Recibido"), confirmed: n("Confirmado"), processing: n("Preparándose"), completed: n("Completado"), cancelled: n("Cancelado") };
const DE_PAGO: Record<string, string> = { unpaid: n("sin pagar"), paid: n("pagado"), partially_refunded: n("devuelto en parte"), refunded: n("devuelto"), failed: n("pago fallido") };
const DESCARGA: Record<DescargaEnCuenta["status"], string> = { active: "", expired: n("Ha caducado"), used_up: n("Ya has usado todas las descargas"), revoked: n("Anulada") };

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
        <div><h1 className="serif">{u("Hola, {nombre}", { nombre })}</h1><p className="det">{u("Tu cuenta en {tienda}", { tienda: c.t.name })}</p></div>
        <form action={salir.bind(null, c.t.id)}><button type="submit" className="subrayado">{u("Salir")}</button></form>
      </div>
      <section aria-labelledby="t-pedidos">
        <h2 className="serif" id="t-pedidos">{u("Tus pedidos")}</h2>
        {lista.length ? (
          <ul className="lista-cuenta">
            {lista.map((p) => (
              <li key={p.number}><a href={`${c.base}/cuenta/pedido/${p.number}`}>
                <span><b>{u("Pedido {nombre}", { nombre: p.name })}</b><span className="det">{aFecha(p.placedAt)} · {piezas(p.units)} · {u(ESTADO[p.status] ?? p.status)}, {u(DE_PAGO[p.paymentStatus] ?? p.paymentStatus)}</span></span>
                <span className="num">{euros(p.total, p.currency)}</span><Icono n="flecha" tam={18} />
              </a></li>
            ))}
          </ul>
        ) : <p className="det">{u("Aún no tienes pedidos.")} <a className="subrayado" href={`${c.base}/coleccion`}>{u("Ver la colección")}</a></p>}
      </section>
      {bajadas.length ? (
        <section aria-labelledby="t-descargas" id="descargas">
          <h2 className="serif" id="t-descargas">{u("Tus descargas")}</h2>
          {fallo ? <p className="problema" role="alert"><Icono n="aviso" tam={16} />{fallo}</p> : null}
          <ul className="lista-cuenta">
            {bajadas.map((g) => (
              <li key={g.id} className="descarga">
                <span><b>{g.title}</b><span className="det">{g.fileName} · {u("pedido {nombre}", { nombre: g.order })}{g.downloadLimit !== null ? " · " + u("{n} de {total} descargas", { n: g.downloads, total: g.downloadLimit }) : ""}{g.expiresAt && g.status === "active" ? " · " + u("hasta el {fecha}", { fecha: aFecha(g.expiresAt) }) : ""}</span></span>
                {g.status === "active" ? <form action={descargar.bind(null, c.t.id)}><input type="hidden" name="descarga" value={g.id} /><button type="submit" className="boton claro"><Icono n="descarga" tam={18} />{u("Descargar")}</button></form>
                  : <span className="det">{u(DESCARGA[g.status])}</span>}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <MisDatos tiendaId={c.t.id} c={yo.datos} />
    </div>
  );
}
