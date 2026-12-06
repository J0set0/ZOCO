// La cesta: lo que hay, cambiar cantidades, quitar y pasar a hacer el pedido.
import { cambiarCantidad, quitarDeLaCesta } from "../../app/[tienda]/acciones";
import { leerCesta } from "../../lib/api";
import { enlace, texto, type Seccion } from "../../lib/plantilla";
import { Foto } from "../Foto";
import { Cupon } from "../cliente/Cupon";
import { TarjetaRegalo } from "../cliente/TarjetaRegalo";
import { Icono } from "../Iconos";
import type { Contexto } from "./Inicio";
import { euros, u } from "../../lib/textos";

export async function Cesta({ s, c }: { s: Seccion; c: Contexto }) {
  const cesta = await leerCesta(c.t.id);
  const titulo = texto(s.props, "titulo", u("Tu cesta"));
  if (!cesta?.items.length) {
    return (
      <div className="contenedor vacio">
        <h1 className="serif">{titulo}</h1>
        <p>{u("Todavía no has añadido nada.")}</p>
        <a className="boton" href={`${c.base}/coleccion`}>{u("Ver la colección")}</a>
      </div>
    );
  }
  const cambiar = cambiarCantidad.bind(null, c.t.id), quitar = quitarDeLaCesta.bind(null, c.t.id);
  const conProblemas = cesta.items.some((l) => l.problem);
  const conTarjeta = Boolean(cesta.giftCard && !cesta.giftCard.problem && Number(cesta.giftCard.applied) > 0);
  const gratis = c.t.shipping?.freeOver ? Number(c.t.shipping.freeOver) : null, subtotal = Number(cesta.subtotal);
  return (
    <div className="contenedor">
      <div className="cesta">
        <div>
          <h1 className="serif">{titulo}</h1>
          <ul className="lineas">
            {cesta.items.map((l) => (
              <li key={l.id} className="linea">
                <a href={`${c.base}/producto/${l.productSlug}`} tabIndex={-1} aria-hidden="true"><Foto foto={l.image} nombre={l.title} proporcion="1 / 1" tamanos="140px" /></a>
                <div>
                  <div className="arriba"><a className="nombre" href={`${c.base}/producto/${l.productSlug}`}>{l.title}</a><span className="num">{euros(l.total, cesta.currency)}</span></div>
                  {l.variantTitle ? <div className="det">{Object.entries(l.options).map(([k, v]) => `${k}: ${v}`).join(" · ") || l.variantTitle}</div> : null}
                  {l.quantity > 1 ? <div className="det num">{u("{precio} cada una", { precio: euros(l.unitPrice, cesta.currency) })}</div> : null}
                  {l.problem ? <p className="problema"><Icono n="aviso" tam={16} />{l.problem}</p> : null}
                  <div className="abajo">
                    <div className="cantidad" role="group" aria-label={u("Unidades de {producto}", { producto: l.title })}>
                      <form action={cambiar}><input type="hidden" name="linea" value={l.id} /><input type="hidden" name="cantidad" value={l.quantity - 1} />
                        <button type="submit" aria-label={l.quantity === 1 ? `Quitar ${l.title}` : u("Una menos")}><Icono n="menos" tam={16} /></button></form>
                      <span className="num" aria-live="polite">{l.quantity}</span>
                      <form action={cambiar}><input type="hidden" name="linea" value={l.id} /><input type="hidden" name="cantidad" value={l.quantity + 1} />
                        <button type="submit" aria-label={u("Una más")} disabled={l.quantity >= l.maxQuantity}><Icono n="mas" tam={16} /></button></form>
                    </div>
                    <form action={quitar}><input type="hidden" name="linea" value={l.id} /><button type="submit" className="quitar">{u("Quitar")}</button></form>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <a className="subrayado" href={`${c.base}/coleccion`}>{u("Seguir mirando")}</a>
        </div>
        <aside className="resumen" aria-labelledby="t-resumen">
          <h2 className="serif" id="t-resumen">{u("Resumen")}</h2>
          <dl>
            <dt>{u("Subtotal")}</dt><dd className="num">{euros(cesta.subtotal, cesta.currency)}</dd>
            {cesta.discount && Number(cesta.discountTotal) > 0 ? <><dt>{u("Descuento")}{cesta.discount.code ? ` (${cesta.discount.code})` : `: ${cesta.discount.name}`}</dt><dd className="num rebaja">−{euros(cesta.discountTotal!, cesta.currency)}</dd></> : null}
            {cesta.requiresShipping ? <><dt>{u("Envío")}</dt><dd>{cesta.discount?.freeShipping || (gratis !== null && subtotal >= gratis) ? u("Gratis") : u("Se calcula con tu dirección")}</dd></> : null}
            <dt className="total">{u("Total")}</dt><dd className="total num">{euros(cesta.total ?? cesta.subtotal, cesta.currency)}</dd>
            {conTarjeta ? <><dt>{u("Tarjeta regalo")} (····{cesta.giftCard!.last4})</dt><dd className="num rebaja">−{euros(cesta.giftCard!.applied, cesta.currency)}</dd>
              <dt className="total">{u("Te queda por pagar")}</dt><dd className="total num">{euros(cesta.amountDue ?? cesta.total ?? cesta.subtotal, cesta.currency)}</dd></> : null}
          </dl>
          {conTarjeta && cesta.requiresShipping && Number(cesta.giftCard!.balance) > Number(cesta.giftCard!.applied) ? <p className="nota">{u("El saldo que sobra de la tarjeta paga también el envío.")}</p> : null}
          {conTarjeta && Number(cesta.giftCard!.notCovered) > 0 ? <p className="nota">{u("Una tarjeta regalo no se puede pagar con otra: esa parte se paga aparte.")}</p> : null}
          <Cupon tiendaId={c.t.id} puesto={cesta.coupon ?? null} />
          <TarjetaRegalo tiendaId={c.t.id} moneda={cesta.currency} puesta={cesta.giftCard ?? null} />
          {cesta.requiresShipping && !cesta.discount?.freeShipping && gratis !== null && subtotal < gratis ? <p className="nota">{u("Te faltan {importe} para el envío gratis.", { importe: euros((gratis - subtotal).toFixed(2), cesta.currency) })}</p> : null}
          {conProblemas ? <p className="problema"><Icono n="aviso" tam={16} />{u("Hay algo en la cesta que no se puede comprar así: cámbialo o quítalo para seguir.")}</p> : null}
          {conProblemas || cesta.giftCard?.problem ? <span className="boton ancho apagado-boton" aria-disabled="true">{texto(s.props, "boton", u("Tramitar el pedido"))}</span>
            : <a className="boton ancho" href={enlace(c.base, "/pago")}>{texto(s.props, "boton", u("Tramitar el pedido"))}</a>}
          <p className="nota">{u("Impuestos incluidos.")}</p>
        </aside>
      </div>
    </div>
  );
}
