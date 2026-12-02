// Lo que enseña la cesta que se abre desde un lado: cada cosa con su foto, sus opciones, cuántas y lo que suman; el total de los
// productos y los botones para pagar o ver la cesta entera (donde se cambian las cantidades y se pone el cupón).
import type { Cesta } from "../lib/api";
import { euros } from "../lib/formato";
import { CestaDeslizante } from "./cliente/CestaDeslizante";
import { Foto } from "./Foto";

export function CestaAlLado({ cesta, base, alAnadir, deMuestra }: { cesta: Cesta | null; base: string; alAnadir: boolean; deMuestra: boolean }) {
  const lineas = cesta?.items ?? [];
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
                  <span className="det num">{l.quantity} × {euros(l.unitPrice, cesta.currency)}</span>
                </div>
                <span className="num total">{euros(l.total, cesta.currency)}</span>
              </li>
            ))}
          </ul>
          <div className="cesta-lado-pie">
            <p className="suma"><span>{cesta.itemCount === 1 ? "1 pieza" : `${cesta.itemCount} piezas`}</span><b className="num">{euros(cesta.total ?? cesta.subtotal, cesta.currency)}</b></p>
            <p className="det">Impuestos incluidos.{cesta.requiresShipping ? " El envío se calcula al pagar." : ""}</p>
            <a className="boton ancho" href={`${base}/pago`}>Pagar</a>
            <a className="boton claro ancho" href={`${base}/cesta`}>Ver la cesta</a>
          </div>
        </>
      ) : (
        <div className="cesta-lado-vacia">
          <p>{deMuestra ? "Aquí sale lo que va añadiendo quien compra, con el botón de pagar." : "Todavía no has añadido nada."}</p>
        </div>
      )}
    </CestaDeslizante>
  );
}
