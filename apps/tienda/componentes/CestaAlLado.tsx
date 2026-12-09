// Lo que enseña la cesta que se abre desde un lado: cada cosa con su foto, sus opciones, cuántas (se cambian y se quitan aquí mismo)
// y lo que suman; el total de los productos y los botones para pagar o ver la cesta entera (donde se pone el cupón).
import { cambiarCantidad, quitarDeLaCesta } from "../app/[tienda]/acciones";
import { Icono } from "./Iconos";
import type { Cesta } from "../lib/api";
import { CestaDeslizante } from "./cliente/CestaDeslizante";
import { Foto } from "./Foto";
import { euros, u } from "../lib/textos";

export function CestaAlLado({ tiendaId, cesta, base, alAnadir, deMuestra }: { tiendaId: string; cesta: Cesta | null; base: string; alAnadir: boolean; deMuestra: boolean }) {
  const lineas = cesta?.items ?? [], cambiar = cambiarCantidad.bind(null, tiendaId), quitar = quitarDeLaCesta.bind(null, tiendaId);
  return (
    <CestaDeslizante alAnadir={alAnadir} deMuestra={deMuestra}>
      {cesta && lineas.length ? (
        <>
          <ul className="cesta-lado-lineas">
            {lineas.map((l) => (
              <li key={l.id}>
                <Foto foto={l.image} nombre={l.title} proporcion="1 / 1" tamanos="72px" />
                <div className="que">
                  <a className="nombre" href={`${base}/producto/${l.productSlug}`}>{l.title}</a>
                  {l.variantTitle ? <span className="det">{Object.entries(l.options).map(([k, v]) => `${k}: ${v}`).join(" · ") || l.variantTitle}</span> : null}
                  {l.quantity > 1 ? <span className="det num">{u("{precio} cada una", { precio: euros(l.unitPrice, cesta.currency) })}</span> : null}
                  <div className="abajo">
                    <div className="cantidad" role="group" aria-label={u("Unidades de {producto}", { producto: l.title })}>
                      <form action={cambiar}><input type="hidden" name="linea" value={l.id} /><input type="hidden" name="cantidad" value={l.quantity - 1} />
                        <button type="submit" aria-label={u("Una menos")}><Icono n="menos" tam={16} /></button></form>
                      <span className="num" aria-live="polite">{l.quantity}</span>
                      <form action={cambiar}><input type="hidden" name="linea" value={l.id} /><input type="hidden" name="cantidad" value={l.quantity + 1} />
                        <button type="submit" aria-label={u("Una más")} disabled={l.quantity >= l.maxQuantity}><Icono n="mas" tam={16} /></button></form>
                    </div>
                    <form action={quitar}><input type="hidden" name="linea" value={l.id} /><button type="submit" className="quitar">{u("Quitar")}</button></form>
                  </div>
                </div>
                <span className="num total">{euros(l.total, cesta.currency)}</span>
              </li>
            ))}
          </ul>
          <div className="cesta-lado-pie">
            <p className="suma"><span>{cesta.itemCount === 1 ? "1 pieza" : `${cesta.itemCount} piezas`}</span><b className="num">{euros(cesta.total ?? cesta.subtotal, cesta.currency)}</b></p>
            <p className="det">{u("Impuestos incluidos.")}{cesta.requiresShipping ? " " + u("El envío se calcula al pagar.") : ""}</p>
            <a className="boton ancho" href={`${base}/pago`}>{u("Pagar")}</a>
            <a className="boton claro ancho" href={`${base}/cesta`}>{u("Ver la cesta")}</a>
          </div>
        </>
      ) : (
        <div className="cesta-lado-vacia">
          <Icono n="cesta" tam={34} />
          <p>{deMuestra ? u("Aquí sale lo que va añadiendo quien compra, con el botón de pagar.") : u("Todavía no has añadido nada.")}</p>
          {deMuestra ? null : <a className="boton" href={`${base}/coleccion`}>{u("Ver la colección")}</a>}
        </div>
      )}
    </CestaDeslizante>
  );
}
