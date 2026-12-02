"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Descargas } from "../../../../../componentes/Descargas";
import { aEuros, aFechaYHora } from "../../../../../componentes/formato";
import { Icono } from "../../../../../componentes/Icono";
import { Hoja } from "../../../../../componentes/Interactivas";
import { CLASES_DE_FACTURA, EN_LINEA, ESTADOS_DE_COBRO, tarjetaDe, type Cobro, ESTADOS_DE_ENVIO, PASOS, nombreDeLinea, sinDatos, type DireccionDePedido, type Envio, type Paso, type Pedido } from "../../../../../componentes/pedidos";
import { errorDe, pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Campo, Fila, Pildora, Seleccion, Tarjeta, Vacio } from "../../../../../componentes/piezas";
import { aPorcentaje, nombreDePais } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";

export interface FormaDePago { id: string; provider: string; displayName: string; isEnabled: boolean; isTestMode: boolean }
type Abierta = "cobrar" | "confirmar" | "devolver" | "devolver-tarjeta" | "salida" | "envio" | "devolucion" | "cancelar" | null;

function Direccion({ d }: { d: DireccionDePedido }) {
  const lineas = d.name === "Datos borrados" ? ["Señas borradas a petición del cliente", `${d.postalCode} ${d.city}`, [d.region, nombreDePais(d.country)].filter(Boolean).join(", ")]
    : [d.name, d.company, d.line1, d.line2, `${d.postalCode} ${d.city}`, [d.region, nombreDePais(d.country)].filter(Boolean).join(", "), d.phone ? `Tel. ${d.phone}` : "", d.taxId ? `NIF ${d.taxId}` : ""];
  return <address style={{ fontStyle: "normal" }}>{lineas.filter(Boolean).map((linea, i) => <span key={i} style={{ display: "block" }}>{linea}</span>)}</address>;
}

export function Ficha({ tiendaId, pedido: p, historial, formas, puedo, cobra, veCliente, emite, configura }: { tiendaId: string; pedido: Pedido; historial: Paso[]; formas: FormaDePago[]; puedo: boolean; cobra: boolean; veCliente: boolean; emite: boolean; configura: boolean }) {
  const { ocupado, problema, limpiar, hacer } = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [clave, setClave] = useState("");
  const [envio, setEnvio] = useState<Envio | null>(null);
  const [parte, setParte] = useState(false);
  const cerrar = () => { setHoja(null); limpiar(); setMalo(""); setADevolver(null); };
  const abrir = (h: Abierta) => { setClave(crypto.randomUUID()); setParte(false); setHoja(h); };
  const general = problema ? textoDe(problema) : "", raiz = `/stores/${tiendaId}`;
  // Lo que se cobra es lo que falta: el total menos lo que ya haya pagado una tarjeta regalo.
  const regalo = p.giftCard ?? null, importe = aEuros(p.amountDue ?? p.total, p.currency);
  const cancelado = p.status === "cancelled", sinCobrar = p.paymentStatus === "unpaid" || p.paymentStatus === "failed";
  // Lo que ya ha salido se puede devolver; lo que falta todavía puede salir en otro paquete.
  const haSalido = p.fulfillmentStatus !== "unfulfilled", porDevolver = p.items.filter((l) => l.returned < l.shipped);
  const enParte = p.fulfillmentStatus === "partially_fulfilled", faltan = p.items.filter((l) => l.shipped < l.quantity);
  const unidadesQueFaltan = faltan.reduce((n, l) => n + l.quantity - l.shipped, 0);
  const cuantas = (n: number) => (n === 1 ? "1 unidad" : `${n.toLocaleString("es-ES")} unidades`);
  const cobradoAun = (p.payments ?? []).filter((g) => g.status === "captured").reduce((n, g) => n + Number(g.amount) - g.refunds.reduce((m, x) => m + Number(x.amount), 0), 0) > 0.004;
  const [malo, setMalo] = useState("");
  const seEnvia = p.items.some((l) => l.delivery === "shipped");
  // Un envío se sigue actualizando mientras el pedido siga vivo; devuelto todo, ya no.
  const actualiza = puedo && seEnvia && p.fulfillmentStatus !== "returned";
  const devuelto = p.paymentStatus === "refunded";
  // El cobro del pedido es el primero que se cobró; si llegó alguno más (el cliente pagó dos veces), se devuelve aparte.
  const cobrados = (p.payments ?? []).filter((g) => g.status === "captured").sort((x, y) => (x.capturedAt ?? "").localeCompare(y.capturedAt ?? ""));
  const principal = cobrados[0] ?? null;
  const [aDevolver, setADevolver] = useState<Cobro | null>(null);
  const cobrado = aDevolver ?? (principal && principal.refunds.length === 0 ? principal : null);
  const enLinea = cobrado ? EN_LINEA[cobrado.provider] : undefined;
  const aLaEspera = p.payments?.find((g) => g.status === "pending") ?? null;
  const misma = p.shippingAddress && p.billingAddress && JSON.stringify(p.shippingAddress) === JSON.stringify(p.billingAddress);

  // Un pedido que la tarjeta regalo pagó entero no tiene ningún cobro que devolver: lo que se devuelve es el saldo, a la tarjeta.
  const soloRegalo = Boolean(regalo) && p.paymentStatus === "paid" && cobrados.length === 0;
  const devolverALaTarjeta = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void hacer(() => pedir("POST", `${raiz}/orders/${p.id}/gift-card/refund`, { reason: String(new FormData(e.currentTarget).get("reason") ?? "").trim() || null }, { "idempotency-key": clave }), "Saldo devuelto a la tarjeta", cerrar); };
  const cobrar = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void hacer(() => pedir("POST", `${raiz}/orders/${p.id}/payments`, { paymentMethodId: String(new FormData(e.currentTarget).get("paymentMethodId") ?? "") }, { "idempotency-key": clave }), "Cobro apuntado", cerrar); };
  const devolver = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); if (cobrado) void hacer(() => pedir("POST", `${raiz}/payments/${cobrado.id}/refunds`, { reason: String(new FormData(e.currentTarget).get("reason") ?? "").trim() || null }, { "idempotency-key": clave }), enLinea ? "Dinero devuelto" : "Devolución apuntada", cerrar); };
  function apuntarDevolucion(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), vuelve: { orderItemId: string; quantity: number; restock: boolean }[] = [], alAlmacen = f.get("restock") !== "no";
    for (const l of porDevolver) {
      const texto = String(f.get("vuelve-" + l.id) ?? "").trim();
      if (texto === "" || texto === "0") continue;
      if (!/^\d{1,6}$/.test(texto)) { setMalo(`En «${nombreDeLinea(l)}» escribe un número de unidades, sin decimales`); return; }
      if (Number(texto) > l.shipped - l.returned) { setMalo(`De «${nombreDeLinea(l)}» solo ${l.shipped - l.returned === 1 ? "queda 1" : `quedan ${l.shipped - l.returned}`} por devolver`); return; }
      vuelve.push({ orderItemId: l.id, quantity: Number(texto), restock: alAlmacen });
    }
    if (vuelve.length === 0) { setMalo("Apunta al menos una unidad que haya vuelto"); return; }
    setMalo("");
    void hacer(() => pedir("POST", `${raiz}/orders/${p.id}/returns`, { items: vuelve, reason: String(f.get("reason") ?? "").trim() || null, refund: f.get("refund") === "si" }, { "idempotency-key": clave }), "Devolución apuntada", cerrar);
  }
  function darSalida(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), o = (campo: string) => String(f.get(campo) ?? "").trim() || null;
    // Solo una parte: cuántas unidades de cada línea van en este paquete.
    const salen: { orderItemId: string; quantity: number }[] = [];
    if (parte) {
      for (const l of faltan) {
        const texto = String(f.get("sale-" + l.id) ?? "").trim();
        if (texto === "" || texto === "0") continue;
        if (!/^\d{1,6}$/.test(texto)) { setMalo(`En «${nombreDeLinea(l)}» escribe un número de unidades, sin decimales`); return; }
        if (Number(texto) > l.quantity - l.shipped) { setMalo(`De «${nombreDeLinea(l)}» solo ${l.quantity - l.shipped === 1 ? "falta 1" : `faltan ${l.quantity - l.shipped}`} por salir`); return; }
        salen.push({ orderItemId: l.id, quantity: Number(texto) });
      }
      if (salen.length === 0) { setMalo("Apunta al menos una unidad que salga en este paquete"); return; }
    }
    setMalo("");
    const todo = !parte || salen.reduce((n, x) => n + x.quantity, 0) === unidadesQueFaltan;
    void hacer(() => pedir("POST", `${raiz}/orders/${p.id}/shipments`, { carrier: o("carrier"), trackingNumber: o("trackingNumber"), trackingUrl: o("trackingUrl"), ...(parte ? { items: salen } : {}) }, { "idempotency-key": clave }),
      !seEnvia ? "Pedido entregado" : todo ? (enParte ? "Ha salido lo que faltaba del pedido" : "Pedido entregado: su género ha salido del almacén") : "Ha salido una parte del pedido", cerrar);
  }
  function cambiarEnvio(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!envio) return;
    const f = new FormData(e.currentTarget), o = (campo: string) => String(f.get(campo) ?? "").trim() || null, cambios: Record<string, string | null> = {};
    const estado = String(f.get("status") ?? "");
    if (estado) cambios.status = estado;
    for (const campo of ["carrier", "trackingNumber", "trackingUrl"] as const) if (o(campo) !== envio[campo]) cambios[campo] = o(campo);
    if (Object.keys(cambios).length === 0) { setMalo("No has cambiado nada"); return; }
    setMalo("");
    void hacer(() => pedir("PATCH", `${raiz}/orders/${p.id}/shipments/${envio.id}`, cambios), cambios.status === "delivered" ? "Paquete entregado" : "Envío actualizado", cerrar);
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
                    {[l.sku ? `Ref. ${l.sku}` : "", `${l.quantity.toLocaleString("es-ES")} × ${aEuros(l.unitPrice, p.currency)}`, Number(l.discountAmount ?? 0) > 0 ? `descuento de ${aEuros(l.discountAmount!, p.currency)}` : "", Number(l.taxRate) > 0 ? `impuesto del ${aPorcentaje(l.taxRate)}` : "sin impuesto"].filter(Boolean).join(" · ")}
                    {l.bundleItems?.length ? <span className="extra apagado">Lleva {l.bundleItems.map((x) => `${x.quantity} × ${x.title}`).join(", ")}</span> : null}
                    {cancelado ? null : <span className="extra">{l.delivery === "download" ? <Pildora>Se descarga</Pildora> : l.shipped > 0 ? <>{l.returned < l.shipped ? <Pildora tono={l.shipped < l.quantity ? "info" : "bien"}>{l.shipped < l.quantity ? `Han salido ${l.shipped} de ${l.quantity}` : "Ha salido del almacén"}</Pildora> : null}{l.returned > 0 ? <Pildora tono="aviso">{l.returned === l.quantity ? "Devuelto" : `Devueltas ${l.returned} de ${l.quantity}`}</Pildora> : null}</> : l.bundleItems?.length ? <Pildora tono="info">Pack: lo que lleva está apartado</Pildora> : l.reserved.length > 0 ? <Pildora tono="info">{`Apartadas en ${l.reserved.map((r) => (l.reserved.length > 1 ? `${r.warehouseName} (${r.quantity})` : r.warehouseName)).join(" y ")}`}</Pildora> : <Pildora>Sin control de existencias</Pildora>}</span>}
                  </>} />
              ))}
            </ul>
            <dl className="dl" style={{ marginTop: "var(--e4)", marginBottom: 0 }}>
              <dt>{p.pricesIncludeTax ? "Productos, impuestos incluidos" : "Productos, sin impuestos"}</dt><dd className="num">{aEuros(p.subtotal, p.currency)}</dd>
              {Number(p.discountTotal) > 0 || p.discount ? <><dt>{`Descuento${p.discount ? `: ${p.discount.name}${p.discount.code ? ` (${p.discount.code})` : ""}` : ""}`}</dt><dd className="num">{Number(p.discountTotal) > 0 ? `−${aEuros(p.discountTotal, p.currency)}` : "Envío gratis"}</dd></> : null}
              {p.shippingMethodName ? <><dt>{`Envío: ${p.shippingMethodName}`}</dt><dd className="num">{Number(p.shippingTotal) > 0 ? aEuros(p.shippingTotal, p.currency) : "Gratis"}</dd></> : null}
              <dt>{p.pricesIncludeTax ? "De todo ello, impuestos" : "Impuestos"}</dt><dd className="num">{aEuros(p.taxTotal, p.currency)}</dd>
              <dt>Total</dt><dd className="num"><b id="total-pedido">{aEuros(p.total, p.currency)}</b></dd>
              {regalo ? <><dt>{`Pagado con tarjeta regalo (····${regalo.last4})`}</dt><dd className="num">−{aEuros(regalo.amount, p.currency)}</dd>
                <dt>{sinCobrar ? "Queda por cobrar" : "Cobrado aparte"}</dt><dd className="num"><b>{importe}</b></dd></> : null}
            </dl>
          </Tarjeta>


          <Tarjeta titulo="Cobro">
            {regalo && p.payments !== null ? (
              <ul className="lista plana" style={{ marginBottom: p.payments.length ? 0 : "var(--e3)" }}>
                <Fila plana larga titulo={<>Tarjeta regalo <span className="mono">····{regalo.last4}</span> · <span className="num">{aEuros(regalo.amount, p.currency)}</span></>}
                  detalle={<>Pagado al hacer el pedido{Number(regalo.returned) > 0 ? ` · ${aEuros(regalo.returned, p.currency)} han vuelto a la tarjeta` : ""}
                    <span className="extra">{Number(regalo.returned) >= Number(regalo.amount) ? <Pildora>Saldo devuelto</Pildora> : <Pildora tono="bien">Cobrado</Pildora>}</span></>}
                  derecha={<Link prefetch={false} className="btn mini" href={`/productos/tarjetas/${regalo.id}?tienda=${tiendaId}`} aria-label={`Ver la tarjeta regalo que termina en ${regalo.last4}`}><Icono n="regalo" />Ver la tarjeta</Link>} />
              </ul>
            ) : null}
            {p.payments === null ? <p className="apagado">No tienes permiso para ver los cobros de este pedido.</p> : p.payments.length === 0 ? (regalo ? null : <p className="apagado" style={{ marginBottom: "var(--e3)" }}>{cancelado ? "No llegó a cobrarse." : "Todavía no se ha cobrado."}</p>) : (
              <ul className="lista plana" style={{ marginBottom: "var(--e3)" }}>
                {p.payments.map((g) => (
                  <Fila key={g.id} plana larga titulo={<>{g.methodName} · <span className="num">{aEuros(g.amount, g.currency)}</span></>}
                    detalle={<>{[g.capturedAt ? `Cobrado el ${aFechaYHora(g.capturedAt)}` : `Apuntado el ${aFechaYHora(g.createdAt)}`, tarjetaDe(g), g.status === "failed" && g.errorMessage ? g.errorMessage : null,
                      ...g.refunds.map((x) => `devuelto el ${aFechaYHora(x.createdAt)}${x.reason ? `: «${x.reason}»` : ""}`)].filter(Boolean).join(" · ")}
                      {g.providerPaymentId && EN_LINEA[g.provider] ? <span className="ref">Referencia en {EN_LINEA[g.provider].proveedor}: {g.providerPaymentId}</span> : null}
                      <span className="extra">{g.refunds.length > 0 ? <Pildora>Dinero devuelto</Pildora> : <Pildora tono={ESTADOS_DE_COBRO[g.status].tono}>{ESTADOS_DE_COBRO[g.status].nombre}</Pildora>}
                        {g !== principal && g.status === "captured" && g.refunds.length === 0 ? <Pildora tono="aviso">Cobrado de más</Pildora> : null}</span></>}
                    derecha={cobra && g !== principal && g.status === "captured" && g.refunds.length === 0
                      ? <button type="button" className="btn mini" onClick={() => { setADevolver(g); abrir("devolver"); }}><Icono n="euro" />Devolver</button> : undefined} />
                ))}
              </ul>
            )}
            {cobra && !cancelado && sinCobrar && aLaEspera && EN_LINEA[aLaEspera.provider] ? (
              <>
                <Alerta tono="info">{`El cliente paga con «${aLaEspera.methodName}» en la tienda. Cuando pague, ${EN_LINEA[aLaEspera.provider].proveedor} lo avisa y el pedido queda cobrado solo. Si no paga, se cancela solo al cabo de unas horas.`}</Alerta>
                {EN_LINEA[aLaEspera.provider].pregunta
                  ? <button type="button" className="btn" disabled={ocupado} onClick={() => void hacer(() => pedir("POST", `${raiz}/payments/${aLaEspera.id}/capture`), "Pedido cobrado")}><Icono n="buscar" />{`Preguntar a ${EN_LINEA[aLaEspera.provider].proveedor}`}</button>
                  : <button type="button" className="btn" onClick={() => abrir("confirmar")}><Icono n="ok" />Lo veo cobrado en Redsys</button>}
                {!hoja && general ? <Alerta>{general}</Alerta> : null}
              </>
            ) : cobra && !cancelado && aLaEspera ? (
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
            {cobra && !cancelado && !haSalido && soloRegalo ? <button type="button" className="discreto" onClick={() => abrir("devolver-tarjeta")}>Devolver el saldo a la tarjeta</button> : null}
          </Tarjeta>

          {cancelado ? null : (
            <Tarjeta titulo={p.shipments.length > 1 ? `Entrega (${p.shipments.length} paquetes)` : "Entrega"}>
              {p.shipments.length > 0 ? (
                <ul className="lista plana" style={enParte ? { marginBottom: "var(--e3)" } : undefined}>
                  {p.shipments.map((x, i) => {
                    // Qué lleva el paquete: se cuenta cuando el pedido sale en varios, que es cuando no es «todo».
                    const lleva = p.shipments.length > 1 || enParte ? x.items.map((c) => { const l = p.items.find((y) => y.id === c.orderItemId); return `${c.quantity} × ${l ? nombreDeLinea(l) : "producto"}`; }).join(", ") : "";
                    const como = [x.carrier, x.trackingNumber ? `seguimiento ${x.trackingNumber}` : "", x.warehouseName ? `desde ${x.warehouseName}` : ""].filter(Boolean).join(" · ") || (seEnvia ? "Entregado en mano" : "");
                    const cuando = x.status === "delivered" && x.deliveredAt ? `entregado el ${aFechaYHora(x.deliveredAt)}` : "";
                    return (
                      <Fila key={x.id} plana larga titulo={`${p.shipments.length > 1 ? `Paquete ${i + 1}: salió` : seEnvia ? "Salió" : "Entregado"} el ${aFechaYHora(x.shippedAt ?? p.placedAt)}`}
                        detalle={<>{[lleva, como, cuando].filter(Boolean).join(" · ")}{seEnvia ? <span className="extra"><Pildora tono={ESTADOS_DE_ENVIO[x.status].tono}>{ESTADOS_DE_ENVIO[x.status].nombre}</Pildora></span> : null}</>}
                        derecha={x.trackingUrl || (actualiza && x.status !== "delivered") ? <div className="acc-f">
                          {x.trackingUrl ? <a className="btn mini" href={x.trackingUrl} target="_blank" rel="noopener noreferrer" aria-label={`Seguir ${p.shipments.length > 1 ? `el paquete ${i + 1}` : "el envío"} en la web del transportista`}><Icono n="enlace" />Seguir</a> : null}
                          {actualiza && x.status !== "delivered" ? <button type="button" className="btn mini" onClick={() => { setEnvio(x); abrir("envio"); }} aria-label={`Actualizar ${p.shipments.length > 1 ? `el paquete ${i + 1}` : "el envío"}`}><Icono n="editar" />Actualizar</button> : null}
                        </div> : undefined} />
                    );
                  })}
                </ul>
              ) : null}
              {enParte ? <p className="apagado" style={{ marginBottom: "var(--e3)" }}>{`Falta por salir: ${faltan.map((l) => `${l.quantity - l.shipped} × ${nombreDeLinea(l)}`).join(", ")}.`}</p> : null}
              {!haSalido ? (
                <>
                  {devuelto ? null : <p className="apagado" style={{ marginBottom: "var(--e3)" }}>{seEnvia ? "Todavía no ha salido. Cuando lo entregues en mano o se lo lleve el transportista, dale salida: sus unidades dejarán de estar apartadas y saldrán del almacén. Si sale en varios paquetes, da salida a cada uno con lo que lleva." : p.items.some((l) => l.delivery === "download") ? "Se entrega con su enlace de descarga. Cuando se lo hayas mandado al cliente, dalo por entregado." : "Todavía no se ha entregado."}</p>}
                  {devuelto ? <p className="apagado">Se ha devuelto el dinero: este pedido ya no sale.</p> : null}
                </>
              ) : null}
              {puedo && !devuelto && (!haSalido || enParte) ? <button type="button" className={sinCobrar ? "btn" : "btn principal"} onClick={() => abrir("salida")}><Icono n="camion" />{enParte ? "Dar salida a lo que falta" : seEnvia ? "Dar salida al pedido" : "Dar por entregado"}</button> : null}
            </Tarjeta>
          )}

          {haSalido && !cancelado ? (
            <Tarjeta titulo={`Devoluciones (${p.returns.length})`}>
              {p.returns.length === 0 ? <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Si el cliente devuelve algo de este pedido, apúntalo aquí: el género vuelve al almacén y queda constancia del dinero devuelto.</p> : (
                <ul className="lista plana" style={{ marginBottom: "var(--e3)" }}>
                  {p.returns.map((x) => (
                    <Fila key={x.id} plana larga titulo={`Devolución del ${aFechaYHora(x.receivedAt ?? p.placedAt)}`}
                      detalle={[x.items.map((i) => { const l = p.items.find((y) => y.id === i.orderItemId); return `${i.quantity} × ${l ? nombreDeLinea(l) : "producto"}${i.restock ? "" : " (no vuelve al almacén)"}`; }).join(", "), x.reason ? `«${x.reason}»` : "",
                        x.refunded ? `dinero devuelto: ${aEuros(x.refunded, p.currency)}` : "sin devolver dinero"].filter(Boolean).join(" · ")} />
                  ))}
                </ul>
              )}
              {puedo && porDevolver.length > 0 ? <button type="button" className="btn" onClick={() => abrir("devolucion")}><Icono n="archivar" />Apuntar una devolución</button> : null}
            </Tarjeta>
          ) : null}
        </div>

        <div className="pila">
          {p.items.some((l) => l.delivery === "download") ? (
            <Descargas tiendaId={tiendaId} pedidoId={p.id} descargas={p.downloads} cobrado={p.paymentStatus === "paid" || p.paymentStatus === "partially_refunded"} cancelado={cancelado} puedo={puedo} />
          ) : null}
          <Tarjeta titulo={p.invoices.length > 1 ? `Facturas (${p.invoices.length})` : "Factura"}>
            {p.invoices.length > 0 ? (
              <ul className="lista plana">
                {p.invoices.map((x) => (
                  <Fila key={x.id} plana larga titulo={<>{x.name} · <span className="num">{aEuros(x.total, p.currency)}</span></>} detalle={`${CLASES_DE_FACTURA[x.kind]} · ${aFechaYHora(x.issuedAt)}`}
                    derecha={<div className="acc-f"><Link prefetch={false} className="btn mini" href={`/pedidos/facturas/${tiendaId}/${x.id}`} aria-label={`Ver la factura ${x.name}`}>Ver</Link></div>} />
                ))}
              </ul>
            ) : sinCobrar || cancelado ? <p className="apagado">{cancelado ? "No llegó a facturarse." : "La factura se emite sola en cuanto el pedido quede cobrado."}</p>
              : p.invoicing && !p.invoicing.ready ? (
                <>
                  <Alerta tono="aviso">{`Está cobrado, pero no se ha emitido su factura: falta ${p.invoicing.missing.join(", ")} de ${p.invoicing.ownData ? "esta tienda" : "la organización"}.`}</Alerta>
                  {configura ? <Link prefetch={false} className="btn" href={p.invoicing.ownData ? `/tiendas/${tiendaId}` : "/configuracion/organizacion"}><Icono n="editar" />Poner los datos fiscales</Link> : null}
                </>
              ) : (
                <>
                  <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Está cobrado y todavía no tiene factura.</p>
                  {emite ? <button type="button" className="btn principal" disabled={ocupado} onClick={() => void hacer(() => pedir("POST", `${raiz}/orders/${p.id}/invoices`, undefined, { "idempotency-key": crypto.randomUUID() }), "Factura emitida")}><Icono n="plantilla" />{ocupado ? "Emitiendo…" : "Emitir la factura"}</button> : null}
                </>
              )}
          </Tarjeta>

          <Tarjeta titulo="Quién compra">
            <dl className="dl">
              {p.customerName ? <><dt>Cliente</dt><dd>{p.customerName}</dd></> : null}
              <dt>Correo</dt><dd>{sinDatos(p.email) ? "Borrado a petición del cliente" : p.email}</dd>
              <dt>{p.source === "manual" ? "Apuntado el" : "Hecho el"}</dt><dd>{aFechaYHora(p.placedAt)}</dd>
              <dt>Desde</dt><dd>{p.source === "manual" ? "El panel, a mano" : p.source === "web" ? "La tienda online" : p.source}</dd>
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
              {haSalido ? <p className="apagado">{enParte ? "Una parte de este pedido ya ha salido: no se cancela." : "Este pedido ya ha salido: no se cancela."} Si el cliente devuelve algo, apúntalo en «Devoluciones».</p>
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

      <Hoja abierta={hoja === "confirmar"} alCerrar={cerrar} titulo="¿Ha llegado el dinero?" sub={`El pedido ${p.name} quedará cobrado: ${importe} por «${aLaEspera?.methodName ?? ""}».${aLaEspera?.provider === "redsys" ? " Hazlo solo si ves el cobro autorizado en el portal de Redsys: normalmente Redsys lo avisa solo." : ""} Esto no se puede deshacer desde aquí.`}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Todavía no</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => aLaEspera && void hacer(() => pedir("POST", `${raiz}/payments/${aLaEspera.id}/capture`, undefined, { "idempotency-key": clave }), "Pedido cobrado", cerrar)}>{ocupado ? "Guardando…" : "Sí, ha llegado"}</button>
        </div>
      </Hoja>

      <Hoja abierta={hoja === "devolver-tarjeta"} alCerrar={cerrar} titulo={`¿Devolver ${regalo ? aEuros(regalo.amount, p.currency) : ""} a la tarjeta?`}
        sub={`El pedido ${p.name} lo pagó entero la tarjeta regalo que termina en ${regalo?.last4 ?? ""}. El saldo vuelve a esa tarjeta y el pedido queda devuelto, con su factura rectificativa. Esto no se puede deshacer.`}>
        {hoja === "devolver-tarjeta" ? (
          <form onSubmit={devolverALaTarjeta} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="reason" etiqueta="Motivo (opcional)" maxLength={300} autoComplete="off" error={errorDe(problema, "reason")} placeholder="Por ejemplo: lo ha pedido el cliente" />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Devolviendo…" : "Devolver a la tarjeta"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja === "devolver"} alCerrar={cerrar} titulo={enLinea ? `¿Devolver ${cobrado ? aEuros(cobrado.amount, cobrado.currency) : importe}?` : "¿Has devuelto el dinero?"}
        sub={enLinea && cobrado ? `${enLinea.proveedor} devolverá ahora ${aEuros(cobrado.amount, cobrado.currency)} ${cobrado.provider === "gocardless" ? "a la cuenta del banco" : "a la tarjeta"} del cliente${cobrado === principal ? ` y el pedido ${p.name} quedará devuelto, con su factura rectificativa` : ` (es un cobro de más: el pedido ${p.name} no cambia)`}.${regalo && cobrado === principal ? ` Los ${aEuros(regalo.amount, p.currency)} que pagó la tarjeta regalo vuelven solos a la tarjeta.` : ""} Esto no se puede deshacer.`
          : `Quedará apuntado que has devuelto ${cobrado ? aEuros(cobrado.amount, cobrado.currency) : importe} del pedido ${p.name}. ZOCO no mueve el dinero: con una transferencia lo devuelves tú desde tu banco, y con el pago de prueba no hay nada que devolver.${regalo && cobrado === principal ? ` Los ${aEuros(regalo.amount, p.currency)} que pagó la tarjeta regalo vuelven solos a la tarjeta.` : ""}`}>
        {hoja === "devolver" ? (
          <form onSubmit={devolver} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="reason" etiqueta="Motivo (opcional)" maxLength={300} autoComplete="off" error={errorDe(problema, "reason")} placeholder="Por ejemplo: lo ha pedido el cliente" />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Todavía no</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? (enLinea ? "Devolviendo…" : "Guardando…") : enLinea ? "Devolver el dinero" : "Sí, lo he devuelto"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja === "salida"} alCerrar={cerrar} titulo={enParte ? "Dar salida a lo que falta" : seEnvia ? "Dar salida al pedido" : "Dar por entregado"}
        sub={seEnvia ? `Las unidades que salgan en este paquete del pedido ${p.name} dejarán de estar apartadas y saldrán del almacén. Esto no se puede deshacer desde aquí.` : `El pedido ${p.name} quedará entregado. Esto no se puede deshacer desde aquí.`}>
        {hoja === "salida" ? (
          <form onSubmit={darSalida} onInput={() => setMalo("")} noValidate>
            {malo || general ? <Alerta>{malo || general}</Alerta> : null}
            {sinCobrar ? <Alerta tono="aviso">Este pedido todavía no está cobrado.</Alerta> : null}
            {seEnvia && unidadesQueFaltan > 1 ? (
              <div className="campo">
                <span className="et" id="que-sale">¿Qué sale en este paquete?</span>
                <div className="seg" role="group" aria-labelledby="que-sale">
                  <button type="button" aria-pressed={!parte} onClick={() => { setParte(false); setMalo(""); }}>{enParte ? "Todo lo que falta" : "Todo el pedido"}</button>
                  <button type="button" aria-pressed={parte} onClick={() => setParte(true)}>Solo una parte</button>
                </div>
                <div className="ayuda">{parte ? "Escribe cuántas unidades de cada producto van en este paquete. Deja en 0 lo que sale más tarde." : `Salen ${cuantas(unidadesQueFaltan)} en un solo paquete.`}</div>
              </div>
            ) : null}
            {parte ? faltan.map((l) => <Campo key={l.id} id={"sale-" + l.id} etiqueta={`${nombreDeLinea(l)} · ${l.quantity - l.shipped === 1 ? "falta 1" : `faltan ${l.quantity - l.shipped}`}`} defaultValue={String(l.quantity - l.shipped)} inputMode="numeric" autoComplete="off" />) : null}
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

      <Hoja abierta={hoja === "envio" && envio !== null} alCerrar={cerrar} titulo="Actualizar el envío" sub={envio ? `Cómo va ${p.shipments.length > 1 ? `el paquete ${p.shipments.findIndex((x) => x.id === envio.id) + 1}` : "el paquete"} del pedido ${p.name}. Ahora: ${ESTADOS_DE_ENVIO[envio.status].nombre.toLowerCase()}.` : ""}>
        {hoja === "envio" && envio ? (
          <form onSubmit={cambiarEnvio} onInput={() => setMalo("")} noValidate>
            {malo || general ? <Alerta>{malo || general}</Alerta> : null}
            <Seleccion id="status" etiqueta="¿Cómo va?" error={errorDe(problema, "status")} defaultValue=""
              opciones={[{ valor: "", nombre: `Igual: ${ESTADOS_DE_ENVIO[envio.status].nombre.toLowerCase()}` }, ...(["in_transit", "delivered", "failed"] as const).filter((x) => x !== envio.status).map((x) => ({ valor: x, nombre: x === "delivered" ? "Ya lo tiene el cliente" : x === "failed" ? "No se pudo entregar" : "En camino" }))]} />
            <Campo id="carrier" etiqueta="Transportista (opcional)" maxLength={80} autoComplete="off" defaultValue={envio.carrier ?? ""} error={errorDe(problema, "carrier")} />
            <Campo id="trackingNumber" etiqueta="Número de seguimiento (opcional)" maxLength={80} autoComplete="off" defaultValue={envio.trackingNumber ?? ""} error={errorDe(problema, "trackingNumber")} />
            <Campo id="trackingUrl" etiqueta="Dirección para seguir el envío (opcional)" type="url" inputMode="url" maxLength={500} autoComplete="off" defaultValue={envio.trackingUrl ?? ""} error={errorDe(problema, "trackingUrl")} placeholder="https://…" />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja === "devolucion"} alCerrar={cerrar} titulo="Apuntar una devolución" sub={`Lo que ha vuelto del pedido ${p.name}. Deja en 0 lo que no vuelve. Los gastos de envío no se devuelven.`}>
        {hoja === "devolucion" ? (
          <form onSubmit={apuntarDevolucion} onInput={() => setMalo("")} noValidate>
            {malo || general ? <Alerta>{malo || general}</Alerta> : null}
            {porDevolver.map((l) => <Campo key={l.id} id={"vuelve-" + l.id} etiqueta={`${nombreDeLinea(l)} · ${l.shipped - l.returned === 1 ? "queda 1" : `quedan ${l.shipped - l.returned}`} por devolver`} defaultValue="0" inputMode="numeric" autoComplete="off" />)}
            <Seleccion id="restock" etiqueta="¿Vuelve al almacén?" opciones={[{ valor: "si", nombre: "Sí, se puede volver a vender" }, { valor: "no", nombre: "No, llega estropeado o no se puede vender" }]} />
            {cobra && cobradoAun ? <Seleccion id="refund" etiqueta="¿Devuelves el dinero de esas unidades?" opciones={[{ valor: "si", nombre: "Sí, lo devuelvo" }, { valor: "no", nombre: "No devuelvo dinero" }]}
              ayuda={principal && EN_LINEA[principal.provider] ? `${EN_LINEA[principal.provider].proveedor} lo devuelve al cliente en ese momento. Los gastos de envío no se devuelven.` : "ZOCO no mueve el dinero: queda apuntado que lo has devuelto tú."} /> : null}
            <Campo id="reason" etiqueta="Motivo (opcional)" maxLength={300} autoComplete="off" error={errorDe(problema, "reason")} placeholder="Por ejemplo: talla equivocada" />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Apuntar la devolución"}</button>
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
