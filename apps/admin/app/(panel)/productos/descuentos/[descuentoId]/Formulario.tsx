"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { aFecha } from "../../../../../componentes/formato";
import { Icono } from "../../../../../componentes/Icono";
import { avisar, Hoja } from "../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Campo, Pildora, Seleccion, Tarjeta } from "../../../../../componentes/piezas";
import { useAccion } from "../../../../../componentes/usarAccion";
import { ESTADOS, type Descuento, type Tipo } from "../comun";

type Opcion = { id: string; nombre: string };
const TIPOS = [{ valor: "percentage", nombre: "Un porcentaje" }, { valor: "fixed_amount", nombre: "Un importe fijo" }, { valor: "buy_x_get_y", nombre: "Lleva X y paga Y (como un 3x2)" }, { valor: "free_shipping", nombre: "El envío (envío gratis)" }];
const COMO = [{ valor: "cupon", nombre: "Con un código de cupón" }, { valor: "solo", nombre: "Solo, sin código" }];
const A_QUE = [{ valor: "todo", nombre: "A todo el pedido" }, { valor: "categorias", nombre: "A unas categorías" }, { valor: "productos", nombre: "A unos productos" }];
const dia = (f: string | null) => (f ? new Date(f).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }) : "");
const coma = (x: string | null) => (x ? x.replace(".", ",") : "");

/** Crear o cambiar un descuento: qué rebaja, cómo se aplica, a qué, desde cuándo y cuántas veces. */
export function Formulario({ tiendaId, d, puedo, productos, categorias }: { tiendaId: string; d: Descuento | null; puedo: boolean; productos: Opcion[]; categorias: Opcion[] }) {
  const router = useRouter();
  const guardar = useAccion(), borrar = useAccion(), pausa = useAccion();
  const [tipo, setTipo] = useState<Tipo>(d?.kind ?? "percentage");
  const [como, setComo] = useState(d?.automatic ? "solo" : "cupon");
  const [aQue, setAQue] = useState(d?.categories.length ? "categorias" : d?.products.length ? "productos" : "todo");
  const [elegidos, setElegidos] = useState<Set<string>>(new Set([...(d?.categories ?? []).map((c) => c.id), ...(d?.products ?? []).map((p) => p.id)]));
  const [hoja, setHoja] = useState(false);
  const [malLleva, setMalLleva] = useState<string | null>(null);
  const volver = `/productos/descuentos?tienda=${tiendaId}`;
  const lista = aQue === "categorias" ? categorias : aQue === "productos" ? productos : [];
  const marcar = (id: string) => setElegidos((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  function enviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget), o = (n: string) => String(f.get(n) ?? "").trim(), num = (n: string) => (o(n) ? Number(o(n)) : null);
    const desde = o("startsAt"), hasta = o("endsAt");
    const lleva = num("lleva"), paga = num("paga");
    const llevaMal = tipo === "buy_x_get_y" && paga !== null && (lleva === null || !Number.isInteger(lleva) || lleva <= paga) ? "Tienen que ser más de las que se pagan: por ejemplo, lleva 3 y paga 2" : null;
    setMalLleva(llevaMal);
    if (llevaMal) return;
    const ids = (de: Opcion[]) => de.filter((x) => elegidos.has(x.id)).map((x) => x.id);
    const cuerpo = {
      name: o("name"), kind: tipo, automatic: como === "solo", ...(como === "cupon" ? { code: o("code") } : {}),
      ...(tipo === "percentage" ? { percent: o("percent") } : tipo === "fixed_amount" ? { amount: o("amount") } : {}),
      ...(tipo === "buy_x_get_y" ? { buyQuantity: paga, getQuantity: lleva !== null && paga !== null && lleva > paga ? lleva - paga : null } : {}),
      minOrderAmount: o("minOrderAmount") || null, usageLimit: num("usageLimit"), usageLimitPerCustomer: num("usageLimitPerCustomer"),
      // Las fechas son días enteros de la hora de España: empieza a las 0:00 y acaba a las 23:59.
      startsAt: desde ? new Date(`${desde}T00:00:00`).toISOString() : null, endsAt: hasta ? new Date(`${hasta}T23:59:59`).toISOString() : null,
      productIds: tipo !== "free_shipping" && aQue === "productos" ? ids(productos) : [], categoryIds: tipo !== "free_shipping" && aQue === "categorias" ? ids(categorias) : [],
    };
    void guardar.hacer(() => (d ? pedir<Descuento>("PATCH", `/stores/${tiendaId}/discounts/${d.id}`, cuerpo) : pedir<Descuento>("POST", `/stores/${tiendaId}/discounts`, cuerpo)),
      d ? "Descuento guardado" : undefined, (nuevo) => { if (!d) { avisar("Descuento creado", { sigue: true }); router.push(`/productos/descuentos/${nuevo.id}?tienda=${tiendaId}`); } });
  }
  const pausar = (activo: boolean) => d && void pausa.hacer(() => pedir("PATCH", `/stores/${tiendaId}/discounts/${d.id}`, { isEnabled: activo }), activo ? "Descuento activado" : "Descuento pausado");
  // El aviso sigue al cambiar de pantalla: se vuelve a la lista justo después de borrar.
  const quitar = () => d && void borrar.hacer(() => pedir("DELETE", `/stores/${tiendaId}/discounts/${d.id}`), undefined, () => { avisar("Descuento borrado", { sigue: true }); router.push(volver); });
  const general = guardar.problema && !guardar.problema.errors?.length ? textoDe(guardar.problema) : null;

  return (
    <>
      <div className="acciones sueltas" style={{ marginBottom: "var(--e4)" }}>
        <Link prefetch={false} className="enlace" href={volver}><Icono n="izq" />Todos los descuentos</Link>
      </div>
      <div className="pila doble">
        <Tarjeta titulo={d ? d.name : "Nuevo descuento"} accion={d ? <Pildora tono={ESTADOS[d.status].tono} punto>{ESTADOS[d.status].nombre}</Pildora> : null}>
          <form onSubmit={enviar} noValidate>
            <fieldset className="sin-marco" disabled={!puedo}>
              {general ? <Alerta>{general}</Alerta> : null}
              <Campo id="name" etiqueta="Nombre" defaultValue={d?.name ?? ""} maxLength={120} autoComplete="off" placeholder="Por ejemplo, Bienvenida" error={errorDe(guardar.problema, "name")} ayuda="Lo ves tú en el panel; quien compra lo ve junto al descuento." />
              <div className="par">
                <Seleccion id="kind" etiqueta="Qué rebaja" value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)} opciones={TIPOS} error={errorDe(guardar.problema, "kind")} />
                {tipo === "percentage" ? <Campo id="percent" etiqueta="Porcentaje" inputMode="decimal" defaultValue={coma(d?.percent ?? null)} placeholder="10" error={errorDe(guardar.problema, "percent")} ayuda="Del 1 al 100" /> : null}
                {tipo === "buy_x_get_y" ? (
                  <div className="par">
                    <Campo id="lleva" etiqueta="Lleva" inputMode="numeric" defaultValue={d?.buyQuantity && d.getQuantity ? d.buyQuantity + d.getQuantity : ""} placeholder="3" error={malLleva ?? errorDe(guardar.problema, "getQuantity")} ayuda="Unidades" />
                    <Campo id="paga" etiqueta="Paga" inputMode="numeric" defaultValue={d?.buyQuantity ?? ""} placeholder="2" error={errorDe(guardar.problema, "buyQuantity")} ayuda="Las más baratas, gratis" />
                  </div>
                ) : null}
                {tipo === "fixed_amount" ? <Campo id="amount" etiqueta="Importe (€)" inputMode="decimal" defaultValue={coma(d?.amount ?? null)} placeholder="5,00" error={errorDe(guardar.problema, "amount")} ayuda="Con impuestos incluidos" /> : null}
              </div>
              <div className="par">
                <Seleccion id="como" etiqueta="Cómo se aplica" value={como} onChange={(e) => setComo(e.target.value)} opciones={COMO} />
                {como === "cupon" ? <Campo id="code" etiqueta="Código del cupón" defaultValue={d?.coupons[0]?.code ?? ""} autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={40} placeholder="BIENVENIDA10"
                  error={errorDe(guardar.problema, "code")} ayuda="Letras y números, sin espacios" /> : null}
              </div>
              {como === "solo" ? <p className="apagado mini" style={{ marginBottom: "var(--e3)" }}>Si hay varios que se aplican solos, en cada pedido se usa el que más ahorra. Un cupón que escribe quien compra manda sobre ellos.</p> : null}
              {tipo !== "free_shipping" ? (
                <>
                  <Seleccion id="aque" etiqueta="A qué se aplica" value={aQue} onChange={(e) => setAQue(e.target.value)} opciones={A_QUE} />
                  {aQue !== "todo" ? (
                    <fieldset className="casillas">
                      <legend>{aQue === "categorias" ? "Categorías (incluye las que tienen dentro)" : "Productos"}</legend>
                      {lista.length ? lista.map((x) => <label key={x.id} className="casilla"><input type="checkbox" checked={elegidos.has(x.id)} onChange={() => marcar(x.id)} /><span>{x.nombre}</span></label>)
                        : <p className="apagado mini">{aQue === "categorias" ? "Aún no hay categorías." : "Aún no hay productos."}</p>}
                      {errorDe(guardar.problema, aQue === "categorias" ? "categoryIds" : "productIds") ? <p className="err">{errorDe(guardar.problema, aQue === "categorias" ? "categoryIds" : "productIds")}</p> : null}
                    </fieldset>
                  ) : null}
                </>
              ) : null}
              <Campo id="minOrderAmount" etiqueta="Pedido mínimo (€)" inputMode="decimal" defaultValue={coma(d?.minOrderAmount ?? null)} placeholder="Sin mínimo" error={errorDe(guardar.problema, "minOrderAmount")} ayuda="Lo que suman los productos, con impuestos y sin envío" />
              <div className="par">
                <Campo id="startsAt" etiqueta="Empieza el" type="date" defaultValue={dia(d?.startsAt ?? null)} error={errorDe(guardar.problema, "startsAt")} ayuda="Vacío: desde ya" />
                <Campo id="endsAt" etiqueta="Acaba el" type="date" defaultValue={dia(d?.endsAt ?? null)} error={errorDe(guardar.problema, "endsAt")} ayuda="Vacío: sin fecha de fin" />
              </div>
              <div className="par">
                <Campo id="usageLimit" etiqueta="Usos en total" inputMode="numeric" defaultValue={d?.usageLimit ?? ""} placeholder="Sin límite" error={errorDe(guardar.problema, "usageLimit")} />
                <Campo id="usageLimitPerCustomer" etiqueta="Usos por cliente" inputMode="numeric" defaultValue={d?.usageLimitPerCustomer ?? ""} placeholder="Sin límite" error={errorDe(guardar.problema, "usageLimitPerCustomer")} ayuda="Se cuenta por su correo" />
              </div>
              {puedo ? <button type="submit" className="btn principal" disabled={guardar.ocupado}>{guardar.ocupado ? "Guardando…" : d ? "Guardar los cambios" : "Crear el descuento"}</button> : null}
            </fieldset>
          </form>
        </Tarjeta>

        {d ? (
          <div className="pila">
            <Tarjeta titulo="Uso">
              <p>{d.timesUsed === 0 ? "Aún no se ha usado." : d.timesUsed === 1 ? "Se ha usado en 1 pedido." : `Se ha usado en ${d.timesUsed} pedidos.`}{d.usageLimit ? ` Puede usarse ${d.usageLimit} veces en total.` : ""}</p>
              {d.startsAt || d.endsAt ? <p className="apagado" style={{ marginTop: "var(--e2)" }}>{d.startsAt ? `Desde el ${aFecha(d.startsAt)}` : "Desde ya"}{d.endsAt ? ` hasta el ${aFecha(d.endsAt)}` : ", sin fecha de fin"}.</p> : null}
              {puedo ? (
                <div className="acciones sueltas" style={{ marginTop: "var(--e3)" }}>
                  {d.isEnabled ? <button type="button" className="btn" disabled={pausa.ocupado} onClick={() => pausar(false)}><Icono n="config" />Pausar</button>
                    : <button type="button" className="btn" disabled={pausa.ocupado} onClick={() => pausar(true)}><Icono n="ok" />Activar</button>}
                </div>
              ) : null}
              {pausa.problema ? <Alerta>{textoDe(pausa.problema)}</Alerta> : null}
            </Tarjeta>
          </div>
        ) : null}
      </div>
      {d && puedo ? <div className="bloque"><button type="button" className="discreto" onClick={() => setHoja(true)}>Borrar este descuento</button></div> : null}
      <Hoja abierta={hoja} alCerrar={() => { setHoja(false); borrar.limpiar(); }} titulo="¿Borrar este descuento?" sub={`«${d?.name ?? ""}» deja de aplicarse al momento${d?.coupons.length ? " y su código deja de valer" : ""}. Los pedidos que ya lo usaron conservan lo que ahorraron.`}>
        {borrar.problema ? <Alerta>{textoDe(borrar.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={() => setHoja(false)}>Cancelar</button>
          <button type="button" className="btn principal" onClick={quitar} disabled={borrar.ocupado}>{borrar.ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>
    </>
  );
}
