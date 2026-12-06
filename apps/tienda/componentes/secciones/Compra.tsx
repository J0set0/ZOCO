// Hacer el pedido y verlo después con su enlace.
import { notFound } from "next/navigation";
import { formasDeEnvio, type PedidoAPagar } from "../../app/[tienda]/acciones";
import { claveDeCliente, leer, leerCesta, pedir, type Cliente, type Pedido as DatosDePedido } from "../../lib/api";
import { texto, type Seccion } from "../../lib/plantilla";
import { Pago as Formulario } from "../cliente/Pago";
import { Icono } from "../Iconos";
import { PagarAhora } from "../cliente/PagarAhora";
import type { Contexto } from "./Inicio";
import { n } from "../../lib/marcar";
import { aFecha, euros, nombreDePais, u } from "../../lib/textos";

export async function Pago({ s, c }: { s: Seccion; c: Contexto }) {
  const cesta = await leerCesta(c.t.id);
  const validas = cesta?.items.filter((l) => !l.problem) ?? [];
  if (!cesta || !validas.length || validas.length !== cesta.items.length) {
    return (
      <div className="contenedor vacio">
        <h1 className="serif">{texto(s.props, "titulo", u("Hacer el pedido"))}</h1>
        <p>{cesta?.items.length ? u("Hay algo en tu cesta que no se puede comprar así. Revísalo antes de seguir.") : u("Tu cesta está vacía.")}</p>
        <a className="boton" href={`${c.base}/${cesta?.items.length ? "cesta" : "coleccion"}`}>{cesta?.items.length ? u("Revisar la cesta") : u("Ver la colección")}</a>
      </div>
    );
  }
  const pais = c.t.shipsTo.includes(c.t.country) ? c.t.country : c.t.shipsTo[0] ?? c.t.country;
  const formas = cesta.requiresShipping ? await formasDeEnvio(c.t.id, pais) : [];
  // Quien ha entrado en su cuenta no tiene que volver a escribir su correo ni su nombre.
  const yo = (await claveDeCliente(c.t.id)) ? await pedir<Cliente>("GET", `/storefront/${c.t.id}/customers/me`) : { ok: false as const };
  return (
    <div className="contenedor">
      <nav className="migas" aria-label={u("Estás en")}><a href={`${c.base}/cesta`}>{u("Tu cesta")}</a> / <span aria-current="page">{u("Hacer el pedido")}</span></nav>
      <h1 className="serif titulo-pago">{texto(s.props, "titulo", u("Hacer el pedido"))}</h1>
      {c.t.preview ? <p className="aviso-vista" role="note">{u("Vista previa: puedes rellenar el pedido para ver cómo queda, pero no se crea.")}{c.t.published ? "" : ` ${u("La tienda aún no está publicada.")}`}</p> : null}
      <Formulario t={c.t} cesta={cesta} base={c.base} formasIniciales={formas}
        cliente={yo.ok ? { correo: yo.datos.email, nombre: [yo.datos.firstName, yo.datos.lastName].filter(Boolean).join(" "), telefono: yo.datos.phone ?? "" } : null} />
    </div>
  );
}

const ESTADO: Record<string, string> = { pending: n("Recibido"), confirmed: n("Confirmado"), processing: n("Preparándose"), completed: n("Completado"), cancelled: n("Cancelado") };
const DE_PAGO: Record<string, string> = { unpaid: n("Sin pagar"), paid: n("Pagado"), partially_refunded: n("Devuelto en parte"), refunded: n("Devuelto"), failed: n("Pago fallido") };
const DE_ENVIO: Record<string, string> = { shipped: n("Ha salido"), in_transit: n("En camino"), delivered: n("Entregado"), failed: n("No se pudo entregar") };

export type AvisoDePago = "vuelta" | "cancelado" | "error" | null;
export async function Pedido({ c, clave, nuevo, pago }: { s: Seccion; c: Contexto; clave: string; nuevo: boolean; pago: AvisoDePago }) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(clave)) notFound();
  // Al volver de la página de pago se pregunta al proveedor cómo ha ido, por si su aviso todavía no ha llegado.
  if (pago === "vuelta") await pedir("POST", `/storefront/${c.t.id}/orders/${clave}/pay/check`, {}, {}, 20);
  const p = await leer<DatosDePedido>(`/storefront/${c.t.id}/orders/${clave}`);
  if (!p) notFound();
  // Quien vuelve de pagar su pedido nuevo también ve el agradecimiento.
  return <VistaDePedido p={p} nuevo={nuevo || (pago === "vuelta" && p.paymentStatus === "paid")} pagar={{ tienda: c.t.id, de: { clave } }} aviso={pago} />;
}

/** Un pedido como lo ve quien lo hizo: por el enlace del correo o desde «Mi cuenta». */
export function VistaDePedido({ p, nuevo = false, volver, pagar, aviso = null }: { p: DatosDePedido; nuevo?: boolean; volver?: { href: string; texto: string }; pagar?: { tienda: string; de: PedidoAPagar }; aviso?: AvisoDePago }) {
  const d = p.shippingAddress ?? p.billingAddress;
  const pendiente = p.payment?.status === "pending" && p.status !== "cancelled";
  const porPagar = Boolean(p.payment?.canPay), pagado = p.paymentStatus === "paid";
  // Lo que se le dice a quien vuelve de la página de pago (o no ha llegado a ir).
  const nota = aviso === "vuelta" && pagado ? { bien: true, texto: u("Pago recibido. Gracias.") }
    : aviso === "vuelta" && porPagar && p.paymentStatus !== "failed" ? { bien: false, texto: u("Estamos esperando a que tu banco confirme el pago. Vuelve a cargar esta página en unos minutos.") }
    : aviso === "cancelado" && porPagar ? { bien: false, texto: u("No se ha completado el pago. Puedes intentarlo otra vez.") }
    : aviso === "error" && porPagar ? { bien: false, texto: u("No hemos podido abrir la página de pago. Inténtalo otra vez.") }
    : p.paymentStatus === "failed" && porPagar ? { bien: false, texto: u("El pago no ha salido bien. Puedes intentarlo otra vez, con la misma tarjeta o con otra.") } : null;
  return (
    <div className="contenedor pedido">
      {nuevo && p.status !== "cancelled" ? (
        <div className="gracias">
          <Icono n="ok" tam={32} />
          <h1 className="serif">{u("Gracias por tu compra")}</h1>
          <p>{porPagar ? u("Tu pedido {nombre} está hecho y falta pagarlo.", { nombre: p.name }) : u("Tu pedido {nombre} está hecho.", { nombre: p.name })} {u("Te hemos mandado un correo a {correo} con este enlace para que lo sigas cuando quieras.", { correo: p.email })}</p>
        </div>
      ) : <>{volver ? <nav className="migas" aria-label={u("Estás en")}><a href={volver.href}>{volver.texto}</a> / <span aria-current="page">{u("Pedido {nombre}", { nombre: p.name })}</span></nav> : null}<h1 className="serif">{u("Pedido {nombre}", { nombre: p.name })}</h1></>}
      <div className="cesta">
        <div>
          <dl className="estado">
            <div><dt>{u("Pedido")}</dt><dd>{p.name} · {aFecha(p.placedAt)}</dd></div>
            <div><dt>{u("Estado")}</dt><dd>{u(ESTADO[p.status] ?? p.status)}</dd></div>
            <div><dt>{u("Pago")}</dt><dd>{p.giftCard && p.payment ? u("{a} y {b}", { a: u("Tarjeta regalo"), b: p.payment.name }) : p.giftCard ? u("Tarjeta regalo") : p.payment?.name ?? ""}{p.giftCard || p.payment ? " · " : ""}{u(DE_PAGO[p.paymentStatus] ?? p.paymentStatus)}</dd></div>
          </dl>
          {nota ? <p className={nota.bien ? "bien-pago" : "problema"} role="status"><Icono n={nota.bien ? "ok" : "aviso"} tam={16} />{nota.texto}</p> : null}
          {porPagar && p.payment ? (
            <div className="instrucciones por-pagar"><h2 className="serif">{u("Falta pagar")}</h2>
              <p>{p.payment.provider === "gocardless" ? u("Paga desde tu banco en la página segura de GoCardless.") : u("Paga con tu tarjeta en una página segura: no vemos ni guardamos sus números.")}</p>
              {pagar ? <PagarAhora tienda={pagar.tienda} de={pagar.de} texto={p.paymentStatus === "failed" || aviso === "cancelado" ? u("Intentar otra vez") : u("Pagar ahora")} />
                : <p className="det">{u("Para pagarlo, abre el enlace del correo que te mandamos al hacer el pedido.")}</p>}
              <p className="det">{u("Si no se paga en unas horas, el pedido se cancela solo.")}</p>
            </div>
          ) : null}
          {pendiente && p.payment?.instructions ? (
            <div className="instrucciones"><h2 className="serif">{u("Cómo pagar")}</h2><p>{p.payment.instructions}</p>
              <p className="det">{u("Tu número de pedido es {nombre}.", { nombre: p.name })}{p.giftCard ? ` ${u("Tu tarjeta regalo ya ha pagado {pagado}: quedan {quedan}.", { pagado: euros(p.giftCard.amount, p.currency), quedan: euros(p.amountDue ?? p.total, p.currency) })}` : ""}</p></div>
          ) : null}
          {p.giftCards?.length ? (
            <section className="tarjetas-compradas" aria-labelledby="t-tarjetas"><h2 className="serif" id="t-tarjetas">{p.giftCards.length > 1 ? u("Tus tarjetas regalo") : u("Tu tarjeta regalo")}</h2>
              <ul>{p.giftCards.map((g, i) => (
                <li key={i}><code className="codigo-regalo">{g.code ?? `····${g.last4}`}</code><span className="num">{euros(g.amount, p.currency)}</span>
                  {g.status !== "active" ? <span className="det">{g.status === "used_up" ? u("Ya gastada") : g.status === "expired" ? u("Caducada") : u("Anulada")}</span> : g.balance !== g.amount ? <span className="det">{u("Quedan {importe}", { importe: euros(g.balance, p.currency) })}</span> : null}</li>))}</ul>
              <p className="det">{u("Se usan al pagar en esta tienda, escribiendo el código en «¿Tienes una tarjeta regalo?». Quien tenga el código puede gastarla: guárdalo como si fuera dinero.")}</p>
            </section>
          ) : p.items.some((l) => l.giftCard) && p.status !== "cancelled" && (p.paymentStatus === "unpaid" || p.paymentStatus === "failed") ? <p className="det suelta">{u("El código de tu tarjeta regalo aparecerá aquí y te llegará por correo en cuanto recibamos el pago.")}</p> : null}
          {p.status === "cancelled" ? <p className="problema"><Icono n="aviso" tam={16} />{p.cancelledAt ? u("Este pedido está cancelado desde el {fecha}.", { fecha: aFecha(p.cancelledAt) }) : u("Este pedido está cancelado.")}</p> : null}
          {p.shipments.length ? (
            <section className="envios"><h2 className="serif">{p.shipments.length > 1 ? u("Tus paquetes") : u("Tu paquete")}</h2>
              <ul>{p.shipments.map((e, i) => (
                <li key={i}><b>{u(DE_ENVIO[e.status] ?? e.status)}</b>{e.carrier ? ` · ${e.carrier}` : ""}{e.shippedAt ? ` · ${u("salió el {fecha}", { fecha: aFecha(e.shippedAt) })}` : ""}
                  {e.trackingUrl ? <a className="subrayado" href={e.trackingUrl} rel="noopener noreferrer" target="_blank">{u("Seguir el paquete")}{e.trackingNumber ? ` (${e.trackingNumber})` : ""}</a> : e.trackingNumber ? <span className="det"> · {u("Seguimiento {numero}", { numero: e.trackingNumber })}</span> : null}
                </li>))}</ul>
            </section>
          ) : null}
          <ul className="lineas compacta">
            {p.items.map((l, i) => (
              <li key={i} className="linea sin-foto-linea">
                <div className="arriba"><span className="nombre">{l.quantity} × {l.title}{l.variantTitle ? ` · ${l.variantTitle}` : ""}</span><span className="num">{euros(l.total, p.currency)}</span></div>
                {l.bundle?.length ? <p className="det lleva-linea">{u("Lleva {cosas}", { cosas: l.bundle.map((x) => `${x.quantity} × ${x.title}`).join(", ") })}</p> : null}
              </li>
            ))}
          </ul>
        </div>
        <aside className="resumen" aria-labelledby="t-cuentas">
          <h2 className="serif" id="t-cuentas">{u("Cuentas")}</h2>
          <dl>
            <dt>{u("Productos")}</dt><dd className="num">{euros(p.subtotal, p.currency)}</dd>
            {Number(p.discountTotal ?? 0) > 0 ? <><dt>{u("Descuento")}{p.discount?.code ? ` (${p.discount.code})` : p.discount ? `: ${p.discount.name}` : ""}</dt><dd className="num rebaja">−{euros(p.discountTotal!, p.currency)}</dd></> : null}
            {p.shippingMethodName ? <><dt>{p.shippingMethodName}</dt><dd className="num">{Number(p.shippingTotal) ? euros(p.shippingTotal, p.currency) : u("Gratis")}</dd></> : null}
            <dt className="total">{u("Total")}</dt><dd className="total num">{euros(p.total, p.currency)}</dd>
            {p.giftCard ? <><dt>{u("Tarjeta regalo")} (····{p.giftCard.last4})</dt><dd className="num rebaja">−{euros(p.giftCard.amount, p.currency)}</dd>
              <dt className="total">{pagado || Number(p.amountDue) === 0 ? u("Pagado aparte") : u("Queda por pagar")}</dt><dd className="total num">{euros(p.amountDue ?? "0", p.currency)}</dd></> : null}
          </dl>
          <p className="nota">{u("Impuestos incluidos ({importe}).", { importe: euros(p.taxTotal, p.currency) })}</p>
          {d ? (
            <div className="direccion"><h3>{p.shippingAddress ? u("Se envía a") : u("Factura a")}</h3>
              <p>{d.name}{d.company ? <><br />{d.company}</> : null}<br />{d.line1}{d.line2 ? `, ${d.line2}` : ""}<br />{d.postalCode} {d.city}{d.region ? `, ${d.region}` : ""}<br />{nombreDePais(d.country)}</p>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
