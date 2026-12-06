// Un producto en una rejilla: foto, nombre, precio (o «desde») y si está agotado.
import type { Resumen } from "../lib/api";
import { Foto } from "./Foto";
import { euros, u } from "../lib/textos";

export function Tarjeta({ p, base, prioridad = false }: { p: Resumen; base: string; prioridad?: boolean }) {
  return (
    <a className="tarjeta" href={`${base}/producto/${p.slug}`}>
      <Foto foto={p.image} nombre={p.title} prioridad={prioridad} />
      <div className="nombre">{p.title}</div>
      <div className="precio num">
        {p.priceMax ? u("Desde {precio}", { precio: euros(p.price, p.currency) }) : euros(p.price, p.currency)}
        {p.compareAtPrice && !p.priceMax ? <s className="antes"><span className="oculto">{u("Antes:")} </span>{euros(p.compareAtPrice, p.currency)}</s> : null}
      </div>
      {!p.available ? <div className="agotado">{u("Agotado")}</div> : null}
    </a>
  );
}
