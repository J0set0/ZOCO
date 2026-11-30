"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { aFechaYHora } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { Hoja } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../componentes/pedir";
import { Alerta, Campo, Casillas, Fila, Pildora, Seleccion, Tarjeta, Vacio } from "../../../../componentes/piezas";
import { TIPOS, type Tienda } from "../../../../componentes/tiendas";
import { useAccion } from "../../../../componentes/usarAccion";

export interface Linea { id: string; title: string; sku: string | null; productId: string; productTitle: string; onHand: number; reserved: number; available: number; lowStockThreshold: number | null; low: boolean; warehouses: { warehouseId: string; name: string; onHand: number; reserved: number }[] }
export interface Almacen { id: string; code: string; name: string; city: string | null; postalCode: string | null; isActive: boolean; stores: { id: string; name: string }[] }
export interface Movimiento { id: string; createdAt: string; quantity: number; reason: string; note: string | null; productTitle: string; variantTitle: string; warehouseName: string; by: string | null }
type Abierta = { tipo: "ajustar"; de: Linea } | { tipo: "traspasar"; de: Linea } | { tipo: "aviso"; de: Linea } | { tipo: "almacen"; antes?: Almacen } | { tipo: "borrar-almacen"; antes: Almacen } | null;

const MOTIVOS: Record<string, string> = { purchase: "Compra a proveedor", sale: "Venta", return: "Devolución", adjustment: "Ajuste a mano", transfer_in: "Traspaso: entrada", transfer_out: "Traspaso: salida" };
const uds = (n: number) => (n === 1 ? "1 unidad" : `${n.toLocaleString("es-ES")} unidades`);
const nombreDe = (l: Linea) => (l.title === "Única" ? l.productTitle : `${l.productTitle} · ${l.title}`);

export function Existencias({ tienda, lineas, siguiente, deLaTienda, almacenes, movimientos, busca, pocas, conCursor, puedo }: {
  tienda: Tienda; lineas: Linea[]; siguiente: string | null; deLaTienda: { id: string; name: string }[]; almacenes: Almacen[]; movimientos: Movimiento[]; busca: string; pocas: boolean; conCursor: boolean; puedo: boolean;
}) {
  const { ocupado, problema, limpiar, hacer } = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [malo, setMalo] = useState("");
  const [clave, setClave] = useState("");
  const cerrar = () => { setHoja(null); limpiar(); setMalo(""); };
  const abrir = (h: Abierta) => { setClave(crypto.randomUUID()); setHoja(h); };
  const raiz = `/stores/${tienda.id}`, general = problema ? textoDe(problema) : "";
  const con = (extra: Record<string, string>) => "/productos/existencias?" + new URLSearchParams({ tienda: tienda.id, ...(busca ? { q: busca } : {}), ...(pocas ? { ver: "pocas" } : {}), ...extra }).toString();
  const entero = (texto: string): number | null => (/^\d{1,7}$/.test(texto.trim()) ? Number(texto.trim()) : null);

  function ajustar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "ajustar") return;
    const f = new FormData(e.currentTarget), n = entero(String(f.get("unidades"))), modo = String(f.get("modo"));
    if (n === null || (modo !== "contar" && n === 0)) { setMalo(modo === "contar" ? "Escribe cuántas unidades hay, sin decimales" : "Escribe cuántas unidades, sin decimales y más de cero"); return; }
    setMalo("");
    const cuerpo = { variantId: hoja.de.id, warehouseId: String(f.get("warehouseId")), note: String(f.get("note")).trim() || null, ...(modo === "contar" ? { onHand: n } : { quantity: modo === "restar" ? -n : n }) };
    void hacer(() => pedir("POST", raiz + "/inventory/adjustments", cuerpo, { "idempotency-key": clave }), "Existencias ajustadas", cerrar);
  }
  function traspasar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "traspasar") return;
    const f = new FormData(e.currentTarget), n = entero(String(f.get("unidades")));
    if (!n) { setMalo("Escribe cuántas unidades, sin decimales y más de cero"); return; }
    setMalo("");
    void hacer(() => pedir("POST", raiz + "/inventory/transfers", { variantId: hoja.de.id, fromWarehouseId: String(f.get("fromWarehouseId")), toWarehouseId: String(f.get("toWarehouseId")), quantity: n, note: String(f.get("note")).trim() || null }, { "idempotency-key": clave }), "Traspaso hecho", cerrar);
  }
  function avisar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "aviso") return;
    const texto = String(new FormData(e.currentTarget).get("umbral")).trim(), n = texto === "" ? null : entero(texto);
    if (texto !== "" && n === null) { setMalo("Escribe un número de unidades, o déjalo vacío para no avisar"); return; }
    setMalo("");
    void hacer(() => pedir("PATCH", `${raiz}/inventory/${hoja.de.id}/threshold`, { lowStockThreshold: n }), n === null ? "Aviso quitado" : "Aviso guardado", cerrar);
  }
  function guardarAlmacen(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "almacen") return;
    const f = new FormData(e.currentTarget), o = (campo: string) => String(f.get(campo)).trim() || null;
    const datos = { name: String(f.get("name")).trim(), city: o("city"), postalCode: o("postalCode") };
    if (hoja.antes) void hacer(() => pedir("PATCH", "/warehouses/" + hoja.antes!.id, datos), "Almacén guardado", cerrar);
    else void hacer(() => pedir("POST", "/warehouses", datos), "Almacén creado", cerrar);
  }
  const usar = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void hacer(() => pedir("PUT", raiz + "/warehouses", { warehouseIds: new FormData(e.currentTarget).getAll("warehouseIds").map(String) }), "Almacenes de la tienda guardados"); };

  if (!TIPOS[tienda.kind].envia)
    return <section className="tarjeta"><Vacio titulo="Esta tienda no lleva existencias" icono="descarga">Vende productos digitales: no se agotan ni ocupan sitio en un almacén.</Vacio></section>;

  return (
    <>
      <form className="barra-f" method="get" action="/productos/existencias" role="search">
        <input type="hidden" name="tienda" value={tienda.id} />
        {pocas ? <input type="hidden" name="ver" value="pocas" /> : null}
        <div className="buscador">
          <Icono n="buscar" />
          <label htmlFor="busca-existencias" className="oculto">Buscar por producto o referencia</label>
          <input id="busca-existencias" name="q" type="search" placeholder="Buscar por producto o referencia…" defaultValue={busca} autoComplete="off" enterKeyHint="search" />
        </div>
        <button type="submit" className="btn">Buscar</button>
      </form>
      <nav className="pestanas" aria-label="Qué existencias ver">
        <Link prefetch={false} href={`/productos/existencias?tienda=${tienda.id}`} aria-current={pocas ? undefined : "page"}>Todas</Link>
        <Link prefetch={false} href={`/productos/existencias?tienda=${tienda.id}&ver=pocas`} aria-current={pocas ? "page" : undefined}>Quedan pocas</Link>
      </nav>

      <section className="tarjeta" id="lista-existencias">
        {!hoja && general ? <Alerta>{general}</Alerta> : null}
        {deLaTienda.length === 0 ? <Alerta tono="aviso">Esta tienda no usa ningún almacén todavía. Marca abajo dónde guarda su género para poder apuntar existencias.</Alerta> : null}
        {lineas.length === 0 ? (
          busca ? <Vacio titulo="Nada coincide" icono="buscar">{`No hay nada con «${busca}» que lleve existencias en esta tienda.`}</Vacio>
            : pocas ? <Vacio titulo="No queda poco de nada" icono="ok">Aquí aparecerán las variantes que lleguen al número de aviso que les pongas.</Vacio>
            : <Vacio titulo="Aún no hay nada que contar" icono="producto">{tienda.kind === "dropshipping" ? "En dropshipping el género lo tiene tu proveedor. Si guardas algo tú, activa el control de existencias en la variante." : "Cuando des de alta productos que se envían, aparecerán aquí para apuntar cuántos tienes."}</Vacio>
        ) : (
          <ul className="lista">
            {lineas.map((l) => (
              <Fila key={l.id} larga titulo={<>{nombreDe(l)} · <span className="num">{uds(l.available)}</span></>}
                detalle={<>
                  {[l.sku ? `Ref. ${l.sku}` : "", ...(deLaTienda.length > 1 ? l.warehouses.map((w) => `${w.onHand.toLocaleString("es-ES")} en ${w.name}`) : []), l.reserved ? (l.reserved === 1 ? "1 unidad apartada para pedidos" : `${uds(l.reserved)} apartadas para pedidos`) : "", l.lowStockThreshold !== null ? `aviso con ${l.lowStockThreshold}` : ""].filter(Boolean).join(" · ") || "Disponibles para vender"}
                  {l.low || l.available === 0 ? <span className="extra">{l.available === 0 ? <Pildora tono="error">Agotado</Pildora> : <Pildora tono="aviso">Quedan pocas</Pildora>}</span> : null}
                </>}
                derecha={puedo && deLaTienda.length > 0 ? (
                  <div className="acc-f">
                    <button type="button" className="btn mini" onClick={() => abrir({ tipo: "ajustar", de: l })}>Ajustar</button>
                    {deLaTienda.length > 1 ? <button type="button" className="btn mini" onClick={() => abrir({ tipo: "traspasar", de: l })}>Traspasar</button> : null}
                    <button type="button" className="btn mini" onClick={() => abrir({ tipo: "aviso", de: l })}>Aviso</button>
                  </div>
                ) : undefined} />
            ))}
          </ul>
        )}
        {conCursor || siguiente ? (
          <div className="acciones" style={{ marginTop: "var(--e4)" }}>
            {conCursor ? <Link prefetch={false} className="btn" href={con({})}>Volver al principio</Link> : null}
            {siguiente ? <Link prefetch={false} className="btn" href={con({ cursor: siguiente })}>Ver más</Link> : null}
          </div>
        ) : null}
      </section>

      <div className="pila doble" style={{ marginTop: "var(--e4)" }}>
        <Tarjeta titulo={`Almacenes (${almacenes.length})`} accion={puedo ? <button type="button" className="btn" onClick={() => abrir({ tipo: "almacen" })}><Icono n="mas" />Crear almacén</button> : undefined}>
          <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Los almacenes son de toda la organización. Marca los que usa esta tienda: solo en esos puede tener género.</p>
          {almacenes.length === 0 ? <Vacio titulo="Aún no hay almacenes" icono="archivar">Crea uno para empezar a apuntar existencias.</Vacio> : (
            <form onSubmit={usar} noValidate key={deLaTienda.map((a) => a.id).join()}>
              <fieldset className="sin-marco" disabled={!puedo}>
                <Casillas nombre="warehouseIds" etiqueta="Los usa esta tienda" marcadas={deLaTienda.map((a) => a.id)} error={errorDe(problema, "warehouseIds")}
                  opciones={almacenes.map((a) => ({ valor: a.id, nombre: a.name, detalle: [a.city, a.stores.length === 0 ? "ninguna tienda lo usa" : a.stores.length <= 2 ? `lo usa ${a.stores.map((s) => s.name).join(" y ")}` : `lo usan ${a.stores.length} tiendas`].filter(Boolean).join(" · ") }))} />
                {puedo ? <button type="submit" className="btn suave" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar los almacenes de la tienda"}</button> : null}
              </fieldset>
            </form>
          )}
          {puedo && almacenes.length > 0 ? (
            <ul className="lista plana" style={{ marginTop: "var(--e3)" }}>
              {almacenes.map((a) => <Fila key={a.id} plana larga titulo={a.name} detalle={`Código ${a.code}`}
                derecha={<div className="acc-f"><button type="button" className="btn mini" onClick={() => abrir({ tipo: "almacen", antes: a })}>Cambiar</button><button type="button" className="btn mini" onClick={() => abrir({ tipo: "borrar-almacen", antes: a })}>Borrar</button></div>} />)}
            </ul>
          ) : null}
        </Tarjeta>

        <Tarjeta titulo="Últimas entradas y salidas">
          {movimientos.length === 0 ? <Vacio titulo="Aún no hay movimientos" icono="auto">Cada ajuste, traspaso, compra y venta quedará apuntado aquí. No se pueden borrar.</Vacio> : (
            <ul className="lista plana">
              {movimientos.map((m) => (
                <Fila key={m.id} plana larga titulo={<><span className="num" style={{ color: m.quantity > 0 ? "var(--bien-fuerte)" : "var(--error)" }}>{m.quantity > 0 ? `+${m.quantity}` : `−${Math.abs(m.quantity)}`}</span> · {m.variantTitle === "Única" ? m.productTitle : `${m.productTitle} · ${m.variantTitle}`}</>}
                  detalle={[MOTIVOS[m.reason] ?? m.reason, m.warehouseName, m.by ?? "", aFechaYHora(m.createdAt), m.note ? `«${m.note}»` : ""].filter(Boolean).join(" · ")} />
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>

      <Hoja abierta={hoja?.tipo === "ajustar"} alCerrar={cerrar} titulo="Ajustar existencias" sub={hoja?.tipo === "ajustar" ? `${nombreDe(hoja.de)} · ahora hay ${uds(hoja.de.onHand)}` : undefined}>
        {hoja?.tipo === "ajustar" ? (
          <form onSubmit={ajustar} onInput={() => setMalo("")} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            {errorDe(problema, "quantity") ? <Alerta>{errorDe(problema, "quantity")}</Alerta> : null}
            <Seleccion id="warehouseId" etiqueta="Almacén" error={errorDe(problema, "warehouseId")} opciones={deLaTienda.map((a) => ({ valor: a.id, nombre: `${a.name} (${hoja.de.warehouses.find((w) => w.warehouseId === a.id)?.onHand ?? 0})` }))} />
            <Seleccion id="modo" etiqueta="Qué quieres hacer" opciones={[{ valor: "contar", nombre: "He contado: decir cuántas hay" }, { valor: "sumar", nombre: "Sumar unidades" }, { valor: "restar", nombre: "Restar unidades" }]} />
            <Campo id="unidades" etiqueta="Unidades" error={malo || errorDe(problema, "onHand")} inputMode="numeric" autoComplete="off" required />
            <Campo id="note" etiqueta="Motivo (opcional)" error={errorDe(problema, "note")} maxLength={300} autoComplete="off" placeholder="Por ejemplo: inventario de noviembre" />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "traspasar"} alCerrar={cerrar} titulo="Traspasar entre almacenes" sub={hoja?.tipo === "traspasar" ? nombreDe(hoja.de) : undefined}>
        {hoja?.tipo === "traspasar" ? (
          <form onSubmit={traspasar} onInput={() => setMalo("")} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <div className="par">
              <Seleccion id="fromWarehouseId" etiqueta="Sale de" error={errorDe(problema, "fromWarehouseId")} defaultValue={deLaTienda[0]?.id} opciones={deLaTienda.map((a) => ({ valor: a.id, nombre: `${a.name} (${hoja.de.warehouses.find((w) => w.warehouseId === a.id)?.onHand ?? 0})` }))} />
              <Seleccion id="toWarehouseId" etiqueta="Llega a" error={errorDe(problema, "toWarehouseId")} defaultValue={deLaTienda[1]?.id} opciones={deLaTienda.map((a) => ({ valor: a.id, nombre: a.name }))} />
            </div>
            <Campo id="unidades" etiqueta="Unidades" error={malo || errorDe(problema, "quantity")} inputMode="numeric" autoComplete="off" required />
            <Campo id="note" etiqueta="Motivo (opcional)" error={errorDe(problema, "note")} maxLength={300} autoComplete="off" />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Moviendo…" : "Traspasar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "aviso"} alCerrar={cerrar} titulo="Aviso de pocas existencias" sub={hoja?.tipo === "aviso" ? nombreDe(hoja.de) : undefined}>
        {hoja?.tipo === "aviso" ? (
          <form onSubmit={avisar} onInput={() => setMalo("")} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="umbral" etiqueta="Avisar cuando queden estas unidades o menos" defaultValue={hoja.de.lowStockThreshold ?? ""} error={malo || errorDe(problema, "lowStockThreshold")} inputMode="numeric" autoComplete="off" placeholder="Sin aviso"
              ayuda="Cuenta lo disponible: lo que hay menos lo apartado para pedidos. Déjalo vacío para no avisar." />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "almacen"} alCerrar={cerrar} titulo={hoja?.tipo === "almacen" && hoja.antes ? "Cambiar el almacén" : "Crear un almacén"} sub={hoja?.tipo === "almacen" && !hoja.antes ? "Después márcalo en la lista para que esta tienda lo use." : undefined}>
        {hoja?.tipo === "almacen" ? (
          <form onSubmit={guardarAlmacen} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="name" etiqueta="Nombre" defaultValue={hoja.antes?.name ?? ""} error={errorDe(problema, "name")} maxLength={80} autoComplete="off" placeholder="Por ejemplo: Nave del polígono" required />
            <div className="par">
              <Campo id="city" etiqueta="Localidad (opcional)" defaultValue={hoja.antes?.city ?? ""} error={errorDe(problema, "city")} maxLength={80} autoComplete="off" />
              <Campo id="postalCode" etiqueta="Código postal (opcional)" defaultValue={hoja.antes?.postalCode ?? ""} error={errorDe(problema, "postalCode")} maxLength={16} autoComplete="off" inputMode="numeric" />
            </div>
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "borrar-almacen"} alCerrar={cerrar} titulo="¿Borrar este almacén?" sub={hoja?.tipo === "borrar-almacen" ? `«${hoja.antes.name}» dejará de existir para todas las tiendas. Solo se puede si está vacío.` : undefined}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => hoja?.tipo === "borrar-almacen" && void hacer(() => pedir("DELETE", "/warehouses/" + hoja.antes.id), "Almacén borrado", cerrar)}>{ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>
    </>
  );
}
