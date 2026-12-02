"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { aEuros, aFecha } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { Hoja } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../componentes/pedir";
import { Alerta, Campo, Fila, Pildora, Tarjeta as Caja, Vacio } from "../../../../componentes/piezas";
import { useAccion } from "../../../../componentes/usarAccion";
import { ESTADOS, type Tarjeta } from "./comun";

/**
 * Las tarjetas regalo de la tienda: las que se han dado desde aquí y las que se han vendido. Al dar una, su código se enseña una
 * sola vez (no se guarda): hay que copiarlo en ese momento para entregárselo a quien sea.
 */
export function Tarjetas({ tiendaId, tarjetas, hayMas, puedo, puedoVender }: { tiendaId: string; tarjetas: Tarjeta[]; hayMas: boolean; puedo: boolean; puedoVender: boolean }) {
  const crear = useAccion();
  const [hoja, setHoja] = useState<"nueva" | null>(null);
  const [recien, setRecien] = useState<{ codigo: string; importe: string; copiado: boolean } | null>(null);

  function enviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget), o = (n: string) => String(f.get(n) ?? "").trim(), caduca = o("expiresAt");
    // La caducidad es un día entero de la hora de España: vale hasta las 23:59 de ese día.
    const cuerpo = { amount: o("amount"), note: o("note") || null, expiresAt: caduca ? new Date(`${caduca}T23:59:59`).toISOString() : null };
    void crear.hacer(() => pedir<Tarjeta>("POST", `/stores/${tiendaId}/gift-cards`, cuerpo), undefined, (t) => { setHoja(null); setRecien({ codigo: t.code ?? "", importe: t.initialAmount, copiado: false }); });
  }
  async function copiar() {
    if (!recien) return;
    let bien = false;
    try { await navigator.clipboard.writeText(recien.codigo); bien = true; } catch { /* sin permiso para copiar: se selecciona a mano */ }
    setRecien({ ...recien, copiado: bien });
  }
  const dar = puedo ? <button type="button" className="btn principal" onClick={() => { crear.limpiar(); setHoja("nueva"); }}><Icono n="mas" />Dar una tarjeta</button> : null;
  const general = crear.problema && !crear.problema.errors?.length ? textoDe(crear.problema) : null;
  return (
    <>
      <Caja titulo="Tarjetas regalo" accion={tarjetas.length ? dar : null}>
        {tarjetas.length === 0 ? (
          <Vacio titulo="Aún no hay tarjetas regalo" icono="regalo" accion={dar}>
            Saldo para gastar en la tienda. Puedes dar una desde aquí (por una devolución, un detalle con un cliente…) o venderlas en la tienda como un producto más.
          </Vacio>
        ) : (
          <ul className="lista plana">
            {tarjetas.map((t) => {
              const e = ESTADOS[t.status];
              const detalle = [`Saldo ${aEuros(t.balance, t.currency)} de ${aEuros(t.initialAmount, t.currency)}`, t.customer?.name ?? null, t.note, t.expiresAt && t.status !== "expired" ? `caduca el ${aFecha(t.expiresAt)}` : null].filter(Boolean).join(" · ");
              return (
                <Fila key={t.id} larga titulo={<span className="mono">····{t.last4}</span>} detalle={detalle}
                  derecha={<div className="der" style={{ display: "flex", alignItems: "center", gap: "var(--e2)" }}><Pildora tono={e.tono} punto>{e.nombre}</Pildora>
                    <Link prefetch={false} className="btn mini" href={`/productos/tarjetas/${t.id}?tienda=${tiendaId}`} aria-label={`Ver la tarjeta que termina en ${t.last4}`}><Icono n="info" />Ver</Link></div>} />
              );
            })}
          </ul>
        )}
        {hayMas ? <p className="apagado mini" style={{ marginTop: "var(--e3)" }}>Se ven las 100 más recientes.</p> : null}
      </Caja>
      <Caja titulo="Venderlas en la tienda" estilo={{ marginTop: "var(--e4)" }}>
        <p>Una tarjeta regalo también puede ser un producto: quien la compra recibe su código por correo en cuanto se cobra el pedido, y la tarjeta aparece aquí.</p>
        <p className="apagado mini" style={{ marginTop: "var(--e2)" }}>Se vende sin IVA (el IVA va en lo que se compre con ella) y no entra en los descuentos.</p>
        {puedoVender ? <div className="acciones sueltas" style={{ marginTop: "var(--e3)" }}><Link prefetch={false} className="btn" href={`/productos/nuevo?tienda=${tiendaId}&tarjeta=1`}><Icono n="regalo" />Crear el producto «Tarjeta regalo»</Link></div> : null}
      </Caja>

      <Hoja abierta={hoja === "nueva"} alCerrar={() => setHoja(null)} titulo="Dar una tarjeta regalo" sub="Su código se enseña una sola vez, al crearla.">
        <form onSubmit={enviar} noValidate>
          {general ? <Alerta>{general}</Alerta> : null}
          <Campo id="amount" etiqueta="Saldo (€)" inputMode="decimal" autoComplete="off" placeholder="50,00" error={errorDe(crear.problema, "amount")} />
          <Campo id="note" etiqueta="Nota" maxLength={200} autoComplete="off" placeholder="Para Lucía, por la devolución del pedido 1024" error={errorDe(crear.problema, "note")} ayuda="Solo la ves tú: para quién es o por qué se da." />
          <Campo id="expiresAt" etiqueta="Caduca el" type="date" error={errorDe(crear.problema, "expiresAt")} ayuda="Vacío: no caduca." />
          <div className="pie">
            <button type="button" className="btn" onClick={() => setHoja(null)}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={crear.ocupado}>{crear.ocupado ? "Creando…" : "Crear la tarjeta"}</button>
          </div>
        </form>
      </Hoja>

      <Hoja abierta={recien !== null} alCerrar={() => setRecien(null)} titulo="Tarjeta creada" sub={recien ? `Con ${aEuros(recien.importe)} de saldo. Copia el código ahora: no se vuelve a enseñar.` : undefined}>
        {recien ? (
          <>
            <div className="campo">
              <label htmlFor="codigo-nuevo">Código de la tarjeta</label>
              <input id="codigo-nuevo" className="mono" readOnly value={recien.codigo} onFocus={(e) => e.currentTarget.select()} />
              <div className="ayuda">{recien.copiado ? "Copiado. Dáselo a quien vaya a usarla." : "Quien tenga el código puede gastar el saldo: trátalo como dinero."}</div>
            </div>
            <div className="pie">
              <button type="button" className="btn" onClick={() => setRecien(null)}>{recien.copiado ? "Hecho" : "Cerrar"}</button>
              <button type="button" className="btn principal" onClick={() => void copiar()}><Icono n="copiar" />{recien.copiado ? "Copiado" : "Copiar el código"}</button>
            </div>
          </>
        ) : null}
      </Hoja>
    </>
  );
}
