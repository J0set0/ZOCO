// Un producto en una rejilla: foto, nombre, precio (o «desde») y si está agotado.
import type { Resumen } from "../lib/api";
import { euros } from "../lib/formato";
import { Foto } from "./Foto";

export function Tarjeta({ p, base, prioridad = false }: { p: Resumen; base: string; prioridad?: boolean }) {
  return (
    <a className="tarjeta" href={`${base}/producto/${p.slug}`}>
      <Foto foto={p.image} nombre={p.title} prioridad={prioridad} />
      <div className="nombre">{p.title}</div>
      <div className="precio num">
        {p.priceMax ? <>Desde {euros(p.price, p.currency)}</> : euros(p.price, p.currency)}
        {p.compareAtPrice && !p.priceMax ? <s className="antes"><span className="oculto">Antes: </span>{euros(p.compareAtPrice, p.currency)}</s> : null}
      </div>
      {!p.available ? <div className="agotado">Agotado</div> : null}
    </a>
  );
}
