"use client";

import Link from "next/link";
import { useState } from "react";
import { aEuros, aFecha, aFechaYHora } from "../../../../../componentes/formato";
import { Icono } from "../../../../../componentes/Icono";
import { Hoja } from "../../../../../componentes/Interactivas";
import { pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Fila, Pildora, Tarjeta as Caja } from "../../../../../componentes/piezas";
import { useAccion } from "../../../../../componentes/usarAccion";
import { ESTADOS, type Tarjeta } from "../comun";

/** Una tarjeta regalo: lo que le queda, de quién es, cada carga y cada gasto, y anularla si hace falta. */
export function Ficha({ tiendaId, t, puedo, verPedidos }: { tiendaId: string; t: Tarjeta; puedo: boolean; verPedidos: boolean }) {
  const anular = useAccion();
  const [hoja, setHoja] = useState(false);
  const e = ESTADOS[t.status], movimientos = t.transactions ?? [];
  const confirmar = () => void anular.hacer(() => pedir("POST", `/stores/${tiendaId}/gift-cards/${t.id}/disable`), "Tarjeta anulada", () => setHoja(false));
  return (
    <>
      <div className="acciones sueltas" style={{ marginBottom: "var(--e4)" }}>
        <Link prefetch={false} className="enlace" href={`/productos/tarjetas?tienda=${tiendaId}`}><Icono n="izq" />Todas las tarjetas regalo</Link>
      </div>
      <div className="pila doble">
        <Caja titulo={<>Tarjeta <span className="mono">····{t.last4}</span></>} accion={<Pildora tono={e.tono} punto>{e.nombre}</Pildora>}>
          <dl className="dl">
            <dt>Saldo</dt><dd><b>{aEuros(t.balance, t.currency)}</b> de {aEuros(t.initialAmount, t.currency)}</dd>
            <dt>Creada</dt><dd>{aFecha(t.createdAt)}</dd>
            <dt>Caduca</dt><dd>{t.expiresAt ? aFecha(t.expiresAt) : "No caduca"}</dd>
            {t.customer ? <><dt>De</dt><dd>{t.customer.name}{t.customer.name !== t.customer.email ? ` · ${t.customer.email}` : ""}</dd></> : null}
            {t.note ? <><dt>Nota</dt><dd>{t.note}</dd></> : null}
            {t.disabledAt ? <><dt>Anulada</dt><dd>{aFecha(t.disabledAt)}</dd></> : null}
          </dl>
          <p className="apagado mini" style={{ marginTop: "var(--e3)" }}>{t.note?.startsWith("Comprada") ? "El código entero solo lo ve quien la compró, en la página de su pedido y en su correo." : "El código entero no se guarda: solo se ve al crearla."}</p>
          {puedo && !t.disabledAt ? (
            <div className="acciones sueltas" style={{ marginTop: "var(--e3)" }}>
              <button type="button" className="discreto" onClick={() => { anular.limpiar(); setHoja(true); }}>Anular la tarjeta</button>
            </div>
          ) : null}
        </Caja>
        <Caja titulo="Movimientos">
          <ul className="lista plana">
            {movimientos.map((m) => (
              <Fila key={m.id} plana titulo={<span className={Number(m.amount) < 0 ? "" : "sube"}>{Number(m.amount) > 0 ? "+" : "−"}{aEuros(Math.abs(Number(m.amount)), t.currency)}</span>} detalle={`${m.note ?? ""}${m.note ? " · " : ""}${aFechaYHora(m.createdAt)}`}
                derecha={m.order && verPedidos ? <Link prefetch={false} className="btn mini" href={`/pedidos/${tiendaId}/${m.order.id}`} aria-label={`Ver el pedido ${m.order.name}`}><Icono n="info" />Pedido {m.order.name}</Link> : null} />
            ))}
          </ul>
        </Caja>
      </div>

      <Hoja abierta={hoja} alCerrar={() => setHoja(false)} titulo="¿Anular esta tarjeta?" sub={`Dejará de valer, con los ${aEuros(t.balance, t.currency)} que le quedan. No se puede deshacer.`}>
        {anular.problema ? <Alerta>{textoDe(anular.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={() => setHoja(false)}>Cancelar</button>
          <button type="button" className="btn principal" disabled={anular.ocupado} onClick={confirmar}>{anular.ocupado ? "Anulando…" : "Anular la tarjeta"}</button>
        </div>
      </Hoja>
    </>
  );
}
