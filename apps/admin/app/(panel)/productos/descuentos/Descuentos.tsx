"use client";

import Link from "next/link";
import { Icono } from "../../../../componentes/Icono";
import { Fila, Pildora, Tarjeta, Vacio } from "../../../../componentes/piezas";
import { ESTADOS, queRebaja, type Descuento } from "./comun";

/** Los descuentos de la tienda: qué rebajan, cómo se aplican, cuántas veces se han usado y en qué están. */
export function Descuentos({ tiendaId, descuentos, puedo }: { tiendaId: string; descuentos: Descuento[]; puedo: boolean }) {
  const nuevo = puedo ? <Link prefetch={false} className="btn principal" href={`/productos/descuentos/nuevo?tienda=${tiendaId}`}><Icono n="mas" />Crear descuento</Link> : null;
  return (
    <Tarjeta titulo="Descuentos y cupones" accion={descuentos.length ? nuevo : null}>
      {descuentos.length === 0 ? (
        <Vacio titulo="Aún no hay descuentos" icono="porcentaje" accion={nuevo}>
          Un porcentaje, un importe o el envío gratis. Con un código de cupón que des a tus clientes, o que se aplique solo en la tienda.
        </Vacio>
      ) : (
        <ul className="lista plana">
          {descuentos.map((d) => {
            const e = ESTADOS[d.status];
            const como = d.automatic ? "Se aplica solo" : `Cupón ${d.coupons.map((c) => c.code).join(", ")}`;
            const usos = d.timesUsed === 0 ? "sin usar" : d.timesUsed === 1 ? "usado 1 vez" : `usado ${d.timesUsed} veces`;
            return (
              <Fila key={d.id} titulo={d.name} detalle={`${queRebaja(d)} · ${como} · ${usos}${d.usageLimit ? ` de ${d.usageLimit}` : ""}`}
                derecha={<div className="der" style={{ display: "flex", alignItems: "center", gap: "var(--e2)" }}><Pildora tono={e.tono} punto>{e.nombre}</Pildora>
                  <Link prefetch={false} className="btn mini" href={`/productos/descuentos/${d.id}?tienda=${tiendaId}`} aria-label={`${puedo ? "Editar" : "Ver"} «${d.name}»`}><Icono n={puedo ? "editar" : "info"} />{puedo ? "Editar" : "Ver"}</Link></div>} />
            );
          })}
        </ul>
      )}
    </Tarjeta>
  );
}
