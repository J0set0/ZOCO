"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { aEuros, aFechaYHora } from "../../../../../componentes/formato";
import { Icono } from "../../../../../componentes/Icono";
import { Hoja } from "../../../../../componentes/Interactivas";
import { ESTADOS_DE_COBRO, PASOS, nombreDeLinea, sinDatos, type DireccionDePedido, type Paso, type Pedido } from "../../../../../componentes/pedidos";
import { errorDe, pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Campo, Fila, Pildora, Seleccion, Tarjeta, Vacio } from "../../../../../componentes/piezas";
import { aPorcentaje, nombreDePais } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";

export interface FormaDePago { id: string; provider: string; displayName: string; isEnabled: boolean; isTestMode: boolean }
type Abierta = "cobrar" | "confirmar" | "devolver" | "salida" | "cancelar" | null;

function Direccion({ d }: { d: DireccionDePedido }) {
  const lineas = d.name === "Datos borrados" ? ["Señas borradas a petición del cliente", `${d.postalCode} ${d.city}`, [d.region, nombreDePais(d.country)].filter(Boolean).join(", ")]
    : [d.name, d.company, d.line1, d.line2, `${d.postalCode} ${d.city}`, [d.region, nombreDePais(d.country)].filter(Boolean).join(", "), d.phone ? `Tel. ${d.phone}` : "", d.taxId ? `NIF ${d.taxId}` : ""];
  return <address style={{ fontStyle: "normal" }}>{lineas.filter(Boolean).map((linea, i) => <span key={i} style={{ display: "block" }}>{linea}</span>)}</address>;
}

export function Ficha({ tiendaId, pedido: p, historial, formas, puedo, cobra, veCliente }: { tiendaId: string; pedido: Pedido; historial: Paso[]; formas: FormaDePago[]; puedo: boolean; cobra: boolean; veCliente: boolean }) {
  const { ocupado, problema, limpiar, hacer } = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [clave, setClave] = useState("");
  const cerrar = () => { setHoja(null); limpiar(); };
  const abrir = (h: Abierta) => { setClave(crypto.randomUUID()); setHoja(h); };
  const general = problema ? textoDe(problema) : "", raiz = `/stores/${tiendaId}`, importe = aEuros(p.total, p.currency);
  const cancelado = p.status === "cancelled", sinCobrar = p.paymentStatus === "unpaid" || p.paymentStatus === "failed";
  const haSalido = p.fulfillmentStatus === "fulfilled", seEnvia = p.items.some((l) => l.delivery === "shipped");
  const devuelto = p.paymentStatus === "refunded", cobrado = p.payments?.find((g) => g.status === "captured" && g.refunds.length === 0) ?? null;
  const aLaEspera = p.payments?.find((g) => g.status === "pending") ?? null;
  const misma = p.shippingAddress && p.billingAddress && JSON.stringify(p.shippingAddress) === JSON.stringify(p.billingAddress);

  const cobrar = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void hacer(() => pedir("POST", `${raiz}/orders/${p.id}/payments`, { paymentMethodId: String(new FormData(e.currentTarget).get("paymentMethodId") ?? "") }, { "idempotency-key": clave }), "Cobro apuntado", cerrar); };
  const devolver = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); if (cobrado) void hacer(() => pedir("POST", `${raiz}/payments/${cobrado.id}/refunds`, { reason: String(new FormData(e.currentTarget).get("reason") ?? "").trim() || null }, { "idempotency-key": clave }), "Devolución apuntada", cerrar); };
  function darSalida(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), o = (campo: string) => String(f.get(campo) ?? "").trim() || null;
    void hacer(() => pedir("POST", `${raiz}/orders/${p.id}/shipments`, { carrier: o("carrier"), trackingNumber: o("trackingNumber"), trackingUrl: o("trackingUrl") }, { "idempotency-key": clave }), seEnvia ? "Pedido entregado: su género ha salido del almacén" : "Pedido entregado", cerrar);
  }
  const cancelar = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void hacer(() => pedir("POST", `${raiz}/orders/${p.id}/cancel`, { reason: String(new FormData(e.currentTarget).get("reason") ?? "").trim() || null }, { "idempotency-key": clave }), "Pedido cancelado", cerrar); };

  return (
    <>
      {!hoja && general ? <Alerta>{general}</Alerta> : null}
      {cancelado ? <Alerta tono="aviso">{`Cancelado el ${aFechaYHora(p.cancelledAt ?? p.placedAt)}${p.cancelReason ? `: «${p.cancelReason}»` : ""}. El género que tenía apartado ha vuelto a estar disponible.`}</Alerta> : null}
      <div className="pila doble">
        <div className="pila">
          <Tarjeta titulo={`Qué lleva (${p.items.length})`}>
            <ul className="lista plana">
              {p.items.map((l) => (
                <Fila key={l.id} plana larga titulo={<>{nombreDeLinea(l)} · <span className="num">{aEuros(l.total, p.currency)}</span></>}
                  detalle={<>
                    {[l.sku ? `Ref. ${l.sku}` : "", `${l.quantity.toLocaleString("es-ES")} × ${aEuros(l.unitPrice, p.currency)}`, Number(l.taxRate) > 0 ? `impuesto del ${aPorcentaje(l.taxRate)}` : "sin impuesto"].filter(Boolean).join(" · ")}
                    {cancelado ? null : <span className="extra">{l.delivery === "download" ? <Pildora>Se descarga</Pildora> : haSalido ? <Pildora tono="bien">Ha salido del almacén</Pildora> : l.reserved.length > 0 ? <Pildora tono="info">{`Apartadas en ${l.reserved.map((r) => (l.reserved.length > 1 ? `${r.warehouseName} (${r.quantity})` : r.warehouseName)).join(" y ")}`}</Pildora> : <Pildora>Sin control de existencias</Pildora>}</span>}
                  </>} />
              ))}
            </ul>
            <dl className="dl" style={{ marginTop: "var(--e4)", marginBottom: 0 }}>
              <dt>{p.pricesIncludeTax ? "Productos, impuestos incluidos" : "Productos, sin impuestos"}</dt><dd className="num">{aEuros(p.subtotal, p.currency)}</dd>
              <dt>{p.pricesIncludeTax ? "De ellos, impuestos" : "Impuestos"}</dt><dd className="num">{aEuros(p.taxTotal, p.currency)}</dd>
              <dt>Total</dt><dd className="num"><b id="total-pedido">{importe}</b></dd>
            </dl>
          </Tarjeta>


          <Tarjeta titulo="Cobro">
            {p.payments === null ? <p className="apagado">No tienes permiso para ver los cobros de este pedido.</p> : p.payments.length === 0 ? <p className="apagado" style={{ marginBottom: "var(--e3)" }}>{cancelado ? "No llegó a cobrarse." : "Todavía no se ha cobrado."}</p> : (
              <ul className="lista plana" style={{ marginBottom: "var(--e3)" }}>
                {p.payments.map((g) => (
                  <Fila key={g.id} plana larga titulo={<>{g.methodName} · <span className="num">{aEuros(g.amount, g.currency)}</span></>}
                    detalle={<>{[g.capturedAt ? `Cobrado el ${aFechaYHora(g.capturedAt)}` : `Apuntado el ${aFechaYHora(g.createdAt)}`, ...g.refunds.map((x) => `devuelto el ${aFechaYHora(x.createdAt)}${x.reason ? `: «${x.reason}»` : ""}`)].join(" · ")}
                      <span className="extra">{g.refunds.length > 0 ? <Pildora>Dinero devuelto</Pildora> : <Pildora tono={ESTADOS_DE_COBRO[g.status].tono}>{ESTADOS_DE_COBRO[g.status].nombre}</Pildora>}</span></>} />
                ))}
              </ul>
            )}
            {cobra && !cancelado && aLaEspera ? (
              <>
                <Alerta tono="info">{`Está a la espera de que llegue el dinero por «${aLaEspera.methodName}». Cuando lo veas en tu cuenta, confírmalo aquí.`}</Alerta>
                <button type="button" className="btn principal" onClick={() => abrir("confirmar")}><Icono n="ok" />Confirmar que ha llegado el dinero</button>
              </>
            ) : null}
            {cobra && !cancelado && sinCobrar && !aLaEspera ? (
              formas.length === 0 ? <Alerta tono="aviso">Esta tienda no tiene ninguna forma de pago activa. Actívala en Tiendas, apartado Pagos.</Alerta>
                : <button type="button" className="btn principal" onClick={() => abrir("cobrar")}><Icono n="euro" />{`Cobrar ${importe}`}</button>
            ) : null}
            {cobra && !cancelado && !haSalido && cobrado ? <button type="button" className="discreto" onClick={() => abrir("devolver")}>Devolver el dinero</button> : null}
          </Tarjeta>

          {cancelado ? null : (
            <Tarjeta titulo="Entrega">
              {haSalido ? (
                <ul className="lista plana">
                  {p.shipments.map((x) => (
                    <Fila key={x.id} plana larga titulo={`Salió el ${aFechaYHora(x.shippedAt ?? p.placedAt)}`}
                      detalle={[x.carrier, x.trackingNumber ? `seguimiento ${x.trackingNumber}` : "", x.warehouseName ? `desde ${x.warehouseName}` : ""].filter(Boolean).join(" · ") || "Entregado en mano"}
                      derecha={x.trackingUrl ? <div className="acc-f"><a className="btn mini" href={x.trackingUrl} target="_blank" rel="noopener noreferrer" aria-label="Seguir el envío en la web del transportista">Seguir</a></div> : undefined} />
                  ))}
                </ul>
              ) : (
                <>
                  {devuelto ? null : <p className="apagado" style={{ marginBottom: "var(--e3)" }}>{seEnvia ? "Todavía no ha salido. Cuando lo entregues en mano o se lo lleve el transportista, dale salida: sus unidades dejarán de estar apartadas y saldrán del almacén." : "Todavía no se ha entregado."}</p>}
                  {devuelto ? <p className="apagado">Se ha devuelto el dinero: este pedido ya no sale.</p> : null}
                  {puedo && !devuelto ? <button type="button" className={sinCobrar ? "btn" : "btn principal"} onClick={() => abrir("salida")}><Icono n="camion" />{seEnvia ? "Dar salida al pedido" : "Dar por entregado"}</button> : null}
                </>
              )}
            </Tarjeta>
          )}
        </div>

        <div className="pila">
          <Tarjeta titulo="Quién compra">
            <dl className="dl">
              {p.customerName ? <><dt>Cliente</dt><dd>{p.customerName}</dd></> : null}
              <dt>Correo</dt><dd>{sinDatos(p.email) ? "Borrado a petición del cliente" : p.email}</dd>
              <dt>Apuntado el</dt><dd>{aFechaYHora(p.placedAt)}</dd>
            </dl>
            {p.shippingAddress ? <><h3 style={{ marginBottom: "var(--e1)" }}>{misma ? "Dirección de envío y de factura" : "Dirección de envío"}</h3><Direccion d={p.shippingAddress} /></> : <p className="apagado">Sin dirección de envío.</p>}
            {p.billingAddress && !misma ? <><h3 style={{ margin: "var(--e3) 0 var(--e1)" }}>Dirección de factura</h3><Direccion d={p.billingAddress} /></> : null}
            {p.customerNote ? <><h3 style={{ margin: "var(--e3) 0 var(--e1)" }}>Nota del pedido</h3><p>{p.customerNote}</p></> : null}
            {p.customerId && veCliente ? <div className="acciones sueltas" style={{ marginTop: "var(--e4)" }}><Link prefetch={false} className="btn" href={`/clientes/${tiendaId}/${p.customerId}`}><Icono n="persona" />Abrir su ficha</Link></div> : null}
          </Tarjeta>

          <Tarjeta titulo="Historial">
            {historial.length === 0 ? <Vacio titulo="Sin historial" icono="auto">Cada cambio de estado del pedido quedará apuntado aquí.</Vacio> : (
              <ul className="lista plana">
                {historial.map((h) => <Fila key={h.id} plana larga titulo={PASOS[h.toStatus] ?? h.toStatus} detalle={[h.note ? `«${h.note}»` : "", h.by ?? "", aFechaYHora(h.createdAt)].filter(Boolean).join(" · ")} />)}
              </ul>
            )}
          </Tarjeta>

          {puedo && !cancelado ? (
            <Tarjeta titulo="Cancelar">
              {haSalido ? <p className="apagado">Este pedido ya ha salido. Deshacerlo es una devolución, y eso todavía no se puede hacer desde ZOCO.</p>
                : sinCobrar || devuelto ? <><p className="apagado" style={{ marginBottom: "var(--e2)" }}>{devuelto ? "Has devuelto el dinero. Cancela el pedido para que su género vuelva a estar disponible." : "Si el pedido no sigue adelante, cancélalo: el género apartado vuelve a estar disponible."}</p><button type="button" className="discreto" onClick={() => abrir("cancelar")}>Cancelar el pedido</button></>
                : <p className="apagado">Este pedido está cobrado. Para cancelarlo, devuelve antes el dinero desde el apartado «Cobro».</p>}
            </Tarjeta>
          ) : null}
        </div>
      </div>
      <div className="pie-asis solo-movil"><Link prefetch={false} className="btn" href={`/pedidos?tienda=${tiendaId}`}>Volver a pedidos</Link></div>

      <Hoja abierta={hoja === "cobrar"} alCerrar={cerrar} titulo={`Cobrar ${importe}`} sub={`Pedido ${p.name}. Elige cómo paga.`}>
        {hoja === "cobrar" ? (
          <form onSubmit={cobrar} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Seleccion id="paymentMethodId" etiqueta="Forma de pago" error={errorDe(problema, "paymentMethodId")} opciones={formas.map((f) => ({ valor: f.id, nombre: f.displayName }))}
              ayuda="El pago de prueba da el pedido por cobrado al momento, sin mover dinero. La transferencia y el contra reembolso quedan a la espera hasta que confirmes que ha llegado." />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Apuntando…" : "Cobrar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja === "confirmar"} alCerrar={cerrar} titulo="¿Ha llegado el dinero?" sub={`El pedido ${p.name} quedará cobrado: ${importe} por «${aLaEspera?.methodName ?? ""}». Esto no se puede deshacer desde aquí.`}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Todavía no</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => aLaEspera && void hacer(() => pedir("POST", `${raiz}/payments/${aLaEspera.id}/capture`, undefined, { "idempotency-key": clave }), "Pedido cobrado", cerrar)}>{ocupado ? "Guardando…" : "Sí, ha llegado"}</button>
        </div>
      </Hoja>

      <Hoja abierta={hoja === "devolver"} alCerrar={cerrar} titulo="¿Has devuelto el dinero?" sub={`Quedará apuntado que has devuelto ${importe} del pedido ${p.name}. ZOCO no mueve el dinero: con una transferencia lo devuelves tú desde tu banco, y con el pago de prueba no hay nada que devolver.`}>
        {hoja === "devolver" ? (
          <form onSubmit={devolver} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="reason" etiqueta="Motivo (opcional)" maxLength={300} autoComplete="off" error={errorDe(problema, "reason")} placeholder="Por ejemplo: lo ha pedido el cliente" />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Todavía no</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Sí, lo he devuelto"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja === "salida"} alCerrar={cerrar} titulo={seEnvia ? "Dar salida al pedido" : "Dar por entregado"} sub={seEnvia ? `Las unidades del pedido ${p.name} saldrán del almacén. Esto no se puede deshacer desde aquí.` : `El pedido ${p.name} quedará entregado. Esto no se puede deshacer desde aquí.`}>
        {hoja === "salida" ? (
          <form onSubmit={darSalida} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            {sinCobrar ? <Alerta tono="aviso">Este pedido todavía no está cobrado.</Alerta> : null}
            <Campo id="carrier" etiqueta="Transportista (opcional)" maxLength={80} autoComplete="off" error={errorDe(problema, "carrier")} placeholder="Correos, SEUR… Vacío si lo entregas en mano" />
            <Campo id="trackingNumber" etiqueta="Número de seguimiento (opcional)" maxLength={80} autoComplete="off" error={errorDe(problema, "trackingNumber")} />
            <Campo id="trackingUrl" etiqueta="Dirección para seguir el envío (opcional)" type="url" inputMode="url" maxLength={500} autoComplete="off" error={errorDe(problema, "trackingUrl")} placeholder="https://…" />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : seEnvia ? "Dar salida" : "Dar por entregado"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja === "cancelar"} alCerrar={cerrar} titulo="¿Cancelar este pedido?" sub={`El pedido ${p.name} quedará cancelado y su género volverá a estar disponible.${aLaEspera ? " El cobro que estaba a la espera se anula." : ""}`}>
        {hoja === "cancelar" ? (
          <form onSubmit={cancelar} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="reason" etiqueta="Motivo (opcional)" maxLength={300} autoComplete="off" error={errorDe(problema, "reason")} placeholder="Por ejemplo: el cliente se ha arrepentido" />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>No, dejarlo como está</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Cancelando…" : "Sí, cancelar el pedido"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>
    </>
  );
}
