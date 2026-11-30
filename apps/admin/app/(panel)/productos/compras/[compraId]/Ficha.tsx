"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { nombreDeVariante, unidades, type CompraEntera } from "../../../../../componentes/compras";
import { aEuros, aFecha } from "../../../../../componentes/formato";
import { Icono } from "../../../../../componentes/Icono";
import { Hoja } from "../../../../../componentes/Interactivas";
import { pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Campo, Fila, Pildora, Tarjeta } from "../../../../../componentes/piezas";
import { useAccion } from "../../../../../componentes/usarAccion";

type Abierta = "recibir" | "borrar" | "cancelar" | null;

export function Ficha({ compra: c, tiendaId, lista, puedo }: { compra: CompraEntera; tiendaId: string; lista: string; puedo: boolean }) {
  const router = useRouter();
  const { ocupado, problema, limpiar, hacer } = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [malo, setMalo] = useState("");
  const [clave, setClave] = useState("");
  const cerrar = () => { setHoja(null); limpiar(); setMalo(""); };
  const general = problema ? (textoDe(problema) || problema.errors?.[0]?.message || "") : "";
  const raiz = "/purchase-orders/" + c.id, porLlegar = c.items.filter((l) => l.pending > 0);
  const pedidas = c.items.reduce((n, l) => n + l.quantityOrdered, 0), recibidas = c.items.reduce((n, l) => n + l.quantityReceived, 0);
  const abierta = c.status === "sent" || c.status === "partially_received";

  function recibir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), llegado: { itemId: string; quantity: number }[] = [];
    for (const l of porLlegar) {
      const texto = String(f.get("llega-" + l.id) ?? "").trim();
      if (texto === "" || texto === "0") continue;
      if (!/^\d{1,7}$/.test(texto)) { setMalo(`En «${nombreDeVariante(l)}» escribe un número de unidades, sin decimales`); return; }
      if (Number(texto) > l.pending) { setMalo(`De «${nombreDeVariante(l)}» solo faltan por llegar ${l.pending}`); return; }
      llegado.push({ itemId: l.id, quantity: Number(texto) });
    }
    if (llegado.length === 0) { setMalo("Apunta al menos una unidad que haya llegado"); return; }
    setMalo("");
    void hacer(() => pedir("POST", raiz + "/receive", { items: llegado }, { "idempotency-key": clave }), "Género recibido: ya está en el almacén", cerrar);
  }

  return (
    <>
      {!hoja && general ? <Alerta>{general}</Alerta> : null}
      {c.status === "draft" ? <Alerta tono="info">Es un borrador: todavía no cuenta como pedido. Cuando se lo hayas mandado al proveedor, dalo por enviado para poder apuntar lo que vaya llegando.</Alerta> : null}
      {c.status === "cancelled" && recibidas > 0 ? <Alerta tono="aviso">{`Se canceló con ${unidades(recibidas)} ya recibidas, que siguen en el almacén.`}</Alerta> : null}
      <div className="pila doble">
        <Tarjeta titulo="Datos del pedido">
          <dl className="dl">
            <dt>Proveedor</dt><dd>{c.supplierName}</dd>
            <dt>Llega a</dt><dd>{c.warehouseName}</dd>
            <dt>Creado el</dt><dd>{aFecha(c.createdAt)}</dd>
            {c.orderedAt ? <><dt>Enviado al proveedor el</dt><dd>{aFecha(c.orderedAt)}</dd></> : null}
            <dt>Llegada prevista</dt><dd>{c.expectedAt ? aFecha(c.expectedAt) : "Sin fecha"}</dd>
            {c.receivedAt ? <><dt>Recibido entero el</dt><dd>{aFecha(c.receivedAt)}</dd></> : null}
            <dt>Unidades recibidas</dt><dd className="num">{`${recibidas.toLocaleString("es-ES")} de ${pedidas.toLocaleString("es-ES")}`}</dd>
            <dt>Total</dt><dd className="num">{aEuros(c.total, c.currency)}</dd>
          </dl>
          {puedo && c.status === "draft" ? (
            <div className="acciones sueltas">
              <button type="button" className="btn principal" disabled={ocupado} onClick={() => void hacer(() => pedir("POST", raiz + "/send"), "Pedido dado por enviado")}><Icono n="camion" />{ocupado ? "Guardando…" : "Dar por enviado"}</button>
              <Link prefetch={false} className="btn" href={`/productos/compras/${c.id}/cambiar${tiendaId ? `?tienda=${tiendaId}` : ""}`}><Icono n="editar" />Cambiar</Link>
              <button type="button" className="discreto" onClick={() => setHoja("borrar")}>Borrar el borrador</button>
            </div>
          ) : null}
          {puedo && abierta ? (
            <div className="acciones sueltas">
              <button type="button" className="btn principal" onClick={() => { setClave(crypto.randomUUID()); setHoja("recibir"); }}><Icono n="archivar" />Apuntar lo recibido</button>
              <button type="button" className="discreto" onClick={() => setHoja("cancelar")}>Cancelar el pedido</button>
            </div>
          ) : null}
        </Tarjeta>

        <Tarjeta titulo={`Qué se pidió (${c.items.length})`}>
          <ul className="lista plana">
            {c.items.map((l) => (
              <Fila key={l.id} plana larga titulo={<>{nombreDeVariante(l)} · <span className="num">{aEuros(l.lineTotal, c.currency)}</span></>}
                detalle={<>
                  {[l.sku ? `Ref. ${l.sku}` : "", `${l.quantityOrdered.toLocaleString("es-ES")} × ${aEuros(l.unitCost, c.currency)}`, c.status === "draft" ? "" : `${l.quantityReceived.toLocaleString("es-ES")} recibidas`].filter(Boolean).join(" · ")}
                  {c.status === "draft" ? null : <span className="extra">{l.pending === 0 ? <Pildora tono="bien">Ha llegado todo</Pildora> : c.status === "cancelled" ? <Pildora>{`Quedaron ${l.pending} sin llegar`}</Pildora> : <Pildora tono="aviso">{`Faltan ${l.pending}`}</Pildora>}</span>}
                </>} />
            ))}
          </ul>
        </Tarjeta>
      </div>
      <div className="pie-asis solo-movil"><Link prefetch={false} className="btn" href={lista}>Volver a compras</Link></div>

      <Hoja abierta={hoja === "recibir"} alCerrar={cerrar} titulo="Apuntar lo recibido" sub={`Lo que apuntes entra ahora en ${c.warehouseName}. Deja en 0 lo que no haya llegado todavía.`}>
        {hoja === "recibir" ? (
          <form onSubmit={recibir} onInput={() => setMalo("")} noValidate>
            {malo || general ? <Alerta>{malo || general}</Alerta> : null}
            {porLlegar.map((l) => <Campo key={l.id} id={"llega-" + l.id} etiqueta={`${nombreDeVariante(l)} · faltan ${l.pending}`} defaultValue={l.pending} inputMode="numeric" autoComplete="off" />)}
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Dar entrada al género"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja === "borrar"} alCerrar={cerrar} titulo="¿Borrar este borrador?" sub={`El pedido ${c.number} no llegó a salir: se borra sin dejar rastro en el almacén.`}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => void hacer(() => pedir("DELETE", raiz), "Borrador borrado", () => router.push(lista))}>{ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>

      <Hoja abierta={hoja === "cancelar"} alCerrar={cerrar} titulo="¿Cancelar este pedido?" sub={recibidas > 0 ? `Ya no se podrá apuntar más género del pedido ${c.number}. Las ${recibidas.toLocaleString("es-ES")} unidades que ya llegaron se quedan en el almacén.` : `Ya no se podrá apuntar género del pedido ${c.number}. No ha llegado nada, así que el almacén no cambia.`}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>No, dejarlo como está</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => void hacer(() => pedir("DELETE", raiz), "Pedido cancelado", cerrar)}>{ocupado ? "Cancelando…" : "Sí, cancelar el pedido"}</button>
        </div>
      </Hoja>
    </>
  );
}
