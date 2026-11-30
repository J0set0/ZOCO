"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ESTADOS_DE_COMPRA, lineas, type Compra, type Proveedor } from "../../../../componentes/compras";
import { aEuros, aFecha } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { Hoja } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../componentes/pedir";
import { Alerta, Area, Campo, Fila, Pildora, Seleccion, Tarjeta, Vacio } from "../../../../componentes/piezas";
import { PAISES, conValor, type Tienda } from "../../../../componentes/tiendas";
import { useAccion } from "../../../../componentes/usarAccion";

type Abierta = { tipo: "proveedor"; antes?: Proveedor } | { tipo: "borrar"; antes: Proveedor } | null;

export function Compras({ tienda, compras, siguiente, todos, conCursor, proveedores, conAlmacen, puedo, archivada }: {
  tienda: Tienda; compras: Compra[]; siguiente: string | null; todos: boolean; conCursor: boolean; proveedores: Proveedor[]; conAlmacen: boolean; puedo: boolean; archivada: boolean;
}) {
  const { ocupado, problema, limpiar, hacer } = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [malo, setMalo] = useState("");
  const cerrar = () => { setHoja(null); limpiar(); setMalo(""); };
  const general = problema ? textoDe(problema) : "";
  const aqui = (extra: Record<string, string>) => "/productos/compras?" + new URLSearchParams({ tienda: tienda.id, ...(todos ? { ver: "todos" } : {}), ...extra }).toString();
  const puedeCrear = puedo && !archivada && conAlmacen && proveedores.length > 0;
  const falta = !puedo ? "" : archivada ? "Esta tienda está archivada: recupérala para pedir género para ella." : proveedores.length === 0 ? "Da de alta abajo a tu primer proveedor para poder hacerle un pedido."
    : !conAlmacen ? "Esta tienda no usa ningún almacén todavía. Márcalo en «Existencias» para decir adónde llega el género." : "";

  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "proveedor") return;
    const f = new FormData(e.currentTarget), o = (campo: string) => String(f.get(campo) ?? "").trim() || null, plazo = o("leadTimeDays");
    if (plazo !== null && !/^\d{1,3}$/.test(plazo)) { setMalo("Escribe un número de días, sin decimales, o déjalo vacío"); return; }
    setMalo("");
    const datos = { name: String(f.get("name") ?? "").trim(), email: o("email"), phone: o("phone"), country: o("country"), leadTimeDays: plazo === null ? null : Number(plazo), isDropshipper: f.get("trabaja") === "directo", notes: o("notes") };
    if (hoja.antes) void hacer(() => pedir("PATCH", "/suppliers/" + hoja.antes!.id, datos), "Proveedor guardado", cerrar);
    else void hacer(() => pedir("POST", "/suppliers", datos), "Proveedor dado de alta", cerrar);
  }

  return (
    <>
      <nav className="pestanas" aria-label="Qué pedidos de compra ver">
        <Link prefetch={false} href={`/productos/compras?tienda=${tienda.id}`} aria-current={todos ? undefined : "page"}>Por llegar</Link>
        <Link prefetch={false} href={`/productos/compras?tienda=${tienda.id}&ver=todos`} aria-current={todos ? "page" : undefined}>Todos</Link>
      </nav>

      <Tarjeta titulo="Pedidos de compra" accion={puedeCrear ? <Link prefetch={false} className="btn principal" href={`/productos/compras/nuevo?tienda=${tienda.id}`}><Icono n="mas" />Nuevo pedido de compra</Link> : undefined}>
        {!hoja && general ? <Alerta>{general}</Alerta> : null}
        {falta ? <Alerta tono="aviso">{falta}</Alerta> : null}
        {compras.length === 0 ? (
          todos ? <Vacio titulo="Aún no has pedido nada" icono="camion">Aquí quedará cada pedido que hagas a un proveedor, con lo que pediste, lo que ha llegado y lo que costó.</Vacio>
            : <Vacio titulo="No hay nada por llegar" icono="ok">Cuando hagas un pedido a un proveedor aparecerá aquí hasta que llegue todo el género.</Vacio>
        ) : (
          <ul className="lista">
            {compras.map((c) => (
              <Fila key={c.id} larga titulo={<>{c.number} · {c.supplierName}</>}
                detalle={<>
                  {[lineas(c.lines ?? 0), aEuros(c.total, c.currency), `llega a ${c.warehouseName}`, c.status === "received" && c.receivedAt ? `recibido el ${aFecha(c.receivedAt)}` : c.expectedAt && c.status !== "cancelled" ? `previsto para el ${aFecha(c.expectedAt)}` : ""].filter(Boolean).join(" · ")}
                  <span className="extra"><Pildora tono={ESTADOS_DE_COMPRA[c.status].tono} punto>{ESTADOS_DE_COMPRA[c.status].nombre}</Pildora></span>
                </>}
                derecha={<div className="acc-f"><Link prefetch={false} className="btn mini" href={`/productos/compras/${c.id}?tienda=${tienda.id}`} aria-label={`Abrir el pedido ${c.number}`}>Abrir</Link></div>} />
            ))}
          </ul>
        )}
        {conCursor || siguiente ? (
          <div className="acciones" style={{ marginTop: "var(--e4)" }}>
            {conCursor ? <Link prefetch={false} className="btn" href={aqui({})}>Volver al principio</Link> : null}
            {siguiente ? <Link prefetch={false} className="btn" href={aqui({ cursor: siguiente })}>Ver más</Link> : null}
          </div>
        ) : null}
        <p className="apagado mini" style={{ marginTop: "var(--e3)" }}>Los pedidos de compra son de toda la organización: se ven los mismos desde cualquier tienda.</p>
      </Tarjeta>

      <div style={{ marginTop: "var(--e4)" }}>
        <Tarjeta titulo={`Proveedores (${proveedores.length})`} accion={puedo ? <button type="button" className="btn" onClick={() => setHoja({ tipo: "proveedor" })}><Icono n="mas" />Añadir proveedor</button> : undefined}>
          {proveedores.length === 0 ? <Vacio titulo="Aún no hay proveedores" icono="usuarios">Da de alta a quien te vende el género para poder hacerle pedidos de compra.</Vacio> : (
            <ul className="lista plana">
              {proveedores.map((p) => (
                <Fila key={p.id} plana larga titulo={p.name}
                  detalle={[p.email, p.phone, p.countryName, p.leadTimeDays !== null ? (p.leadTimeDays === 1 ? "tarda 1 día" : `tarda ${p.leadTimeDays} días`) : "", p.isDropshipper ? "envía directamente al cliente" : ""].filter(Boolean).join(" · ") || "Sin datos de contacto"}
                  derecha={puedo ? <div className="acc-f"><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "proveedor", antes: p })} aria-label={`Cambiar ${p.name}`}>Cambiar</button><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "borrar", antes: p })} aria-label={`Borrar ${p.name}`}>Borrar</button></div> : undefined} />
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>

      <Hoja abierta={hoja?.tipo === "proveedor"} alCerrar={cerrar} titulo={hoja?.tipo === "proveedor" && hoja.antes ? "Cambiar el proveedor" : "Añadir un proveedor"}>
        {hoja?.tipo === "proveedor" ? (
          <form onSubmit={guardar} onInput={() => setMalo("")} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="name" etiqueta="Nombre" defaultValue={hoja.antes?.name ?? ""} error={errorDe(problema, "name")} maxLength={120} autoComplete="off" placeholder="Por ejemplo: Textiles Manchegos, S. L." required />
            <div className="par">
              <Campo id="email" etiqueta="Correo (opcional)" type="email" defaultValue={hoja.antes?.email ?? ""} error={errorDe(problema, "email")} maxLength={254} autoComplete="off" inputMode="email" />
              <Campo id="phone" etiqueta="Teléfono (opcional)" type="tel" defaultValue={hoja.antes?.phone ?? ""} error={errorDe(problema, "phone")} maxLength={30} autoComplete="off" inputMode="tel" />
            </div>
            <div className="par">
              <Seleccion id="country" etiqueta="País" defaultValue={hoja.antes?.country ?? ""} error={errorDe(problema, "country")} opciones={[{ valor: "", nombre: "Sin indicar" }, ...conValor(PAISES, hoja.antes?.country ?? "ES")]} />
              <Campo id="leadTimeDays" etiqueta="Días que tarda en servir" defaultValue={hoja.antes?.leadTimeDays ?? ""} error={malo || errorDe(problema, "leadTimeDays")} inputMode="numeric" autoComplete="off" placeholder="Opcional" />
            </div>
            <Seleccion id="trabaja" etiqueta="Cómo trabaja" defaultValue={hoja.antes?.isDropshipper ? "directo" : "almacen"} opciones={[{ valor: "almacen", nombre: "Me manda el género a mí" }, { valor: "directo", nombre: "Lo envía él directamente al cliente (dropshipping)" }]} />
            <Area id="notes" etiqueta="Notas (opcional)" defaultValue={hoja.antes?.notes ?? ""} error={errorDe(problema, "notes")} maxLength={2000} rows={3} placeholder="Pedido mínimo, persona de contacto, condiciones…" />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "borrar"} alCerrar={cerrar} titulo="¿Borrar este proveedor?" sub={hoja?.tipo === "borrar" ? `«${hoja.antes.name}» dejará de salir en la lista. Sus pedidos antiguos lo conservan. No se puede si tiene un pedido a medias.` : undefined}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => hoja?.tipo === "borrar" && void hacer(() => pedir("DELETE", "/suppliers/" + hoja.antes.id), "Proveedor borrado", cerrar)}>{ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>
    </>
  );
}
