"use client";

import { useState, type FormEvent } from "react";
import { Icono } from "../../../../../componentes/Icono";
import { Hoja } from "../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Campo, Pildora, Seleccion, Tarjeta } from "../../../../../componentes/piezas";
import type { Tienda } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";

type Tipo = "page" | "product" | "category" | "url";
interface Enlace { id?: string; label: string; kind: Tipo; pageId?: string | null; productId?: string | null; categoryId?: string | null; url?: string | null; target?: string | null; visible?: boolean }
export interface Menu { key: "principal" | "pie"; name: string; max: number; custom: boolean; updatedAt: string | null; items: Enlace[] }
type Opcion = { valor: string; nombre: string };
type Destinos = Record<"page" | "product" | "category", Opcion[]>;

const TIPOS: Opcion[] = [{ valor: "category", nombre: "Una categoría" }, { valor: "product", nombre: "Un producto" }, { valor: "page", nombre: "Una página" }, { valor: "url", nombre: "Una dirección" }];
const CAMPO = { page: "pageId", product: "productId", category: "categoryId" } as const;
const QUE = { principal: "Sustituye a las categorías que salen arriba, junto al nombre de la tienda.", pie: "Sustituye a los enlaces de la columna «Tienda» del pie." };
const NO_SE_VE: Record<Tipo, string> = { page: "La página no está publicada", product: "El producto no está a la venta", category: "", url: "" };

/** Los dos menús de la tienda. Mientras no se hace uno, la tienda enseña el de siempre (sus categorías). */
export function Menus({ tienda: t, menus, destinos, puedo }: { tienda: Tienda; menus: Menu[]; destinos: Destinos; puedo: boolean }) {
  return <div className="pila">{menus.map((m) => <EditorDeMenu key={`${m.key}-${m.updatedAt ?? "nuevo"}`} t={t} m={m} destinos={destinos} puedo={puedo} />)}</div>;
}

function EditorDeMenu({ t, m, destinos, puedo }: { t: Tienda; m: Menu; destinos: Destinos; puedo: boolean }) {
  const guardar = useAccion(), quitar = useAccion();
  const [enlaces, setEnlaces] = useState<Enlace[]>(m.items);
  const [editando, setEditando] = useState(m.custom);
  const [hoja, setHoja] = useState(false);
  const cambiado = JSON.stringify(enlaces.map(limpio)) !== JSON.stringify(m.items.map(limpio));
  const poner = (i: number, cambio: Partial<Enlace>) => setEnlaces((es) => es.map((e, j) => (j === i ? { ...e, ...cambio } : e)));
  const mover = (i: number, paso: number) => setEnlaces((es) => { const n = [...es]; const [e] = n.splice(i, 1); n.splice(i + paso, 0, e!); return n; });
  const nuevo = (): Enlace => { const c = destinos.category[0]; return c ? { label: c.nombre, kind: "category", categoryId: c.valor } : { label: "", kind: "url", url: "/coleccion" }; };

  function tipo(i: number, kind: Tipo) {
    const primero = kind === "url" ? undefined : destinos[kind][0];
    poner(i, { kind, pageId: null, productId: null, categoryId: null, url: kind === "url" ? "https://" : null, ...(primero ? { [CAMPO[kind as keyof typeof CAMPO]]: primero.valor } : {}), visible: undefined });
  }
  function destino(i: number, e: Enlace, valor: string) {
    const nombre = e.kind === "url" ? "" : destinos[e.kind].find((o) => o.valor === valor)?.nombre.replace(/ \((sin publicar|no está a la venta)\)$/, "") ?? "";
    const anterior = e.kind === "url" ? "" : destinos[e.kind].find((o) => o.valor === e[CAMPO[e.kind as keyof typeof CAMPO]])?.nombre.replace(/ \((sin publicar|no está a la venta)\)$/, "") ?? "";
    // Si el texto era el nombre de lo de antes (o estaba vacío), se pone el de lo nuevo; si lo había escrito a mano, se respeta.
    poner(i, { [CAMPO[e.kind as keyof typeof CAMPO]]: valor, ...(!e.label.trim() || e.label === anterior ? { label: nombre.slice(0, 40) } : {}), visible: undefined });
  }
  function enviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    void guardar.hacer(() => pedir<Menu>("PUT", `/stores/${t.id}/menus/${m.key}`, { items: enlaces.map(limpio) }), `${m.name} guardado`);
  }
  const volver = () => void quitar.hacer(() => pedir<Menu>("DELETE", `/stores/${t.id}/menus/${m.key}`), `${m.name}: vuelve el de siempre`, () => setHoja(false));

  return (
    <Tarjeta titulo={m.name} accion={<Pildora tono={m.custom ? "bien" : ""} punto>{m.custom ? "Propio" : "El de siempre"}</Pildora>}>
      <p className="apagado" style={{ marginBottom: "var(--e4)" }}>{QUE[m.key]}{m.custom ? "" : " Ahora la tienda enseña sus categorías con productos."}</p>
      {!editando ? (
        puedo ? <button type="button" className="btn" onClick={() => { setEnlaces([nuevo()]); setEditando(true); }}><Icono n="editar" />Hacer mi menú</button> : null
      ) : (
        <form onSubmit={enviar} noValidate>
          <fieldset className="sin-marco" disabled={!puedo}>
            {guardar.problema && !guardar.problema.errors?.some((x) => x.field.startsWith("items.")) ? <Alerta>{guardar.problema.errors?.[0]?.message ?? textoDe(guardar.problema)}</Alerta> : null}
            {enlaces.length === 0 ? <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Sin enlaces, la tienda no enseña nada en este sitio. Añade alguno o vuelve al de siempre.</p> : null}
            <ol className="bloques">
              {enlaces.map((e, i) => {
                const lista = e.kind === "url" ? [] : destinos[e.kind];
                const elegido = e.kind === "url" ? "" : (e[CAMPO[e.kind as keyof typeof CAMPO]] ?? "");
                return (
                  <li key={e.id ?? `nuevo-${i}`} className="bloque-texto">
                    <div className="cab-bloque">
                      <b>Enlace {i + 1}</b>
                      {puedo ? (
                        <div className="acciones-bloque">
                          <button type="button" className="btn mini icono" aria-label={`Subir el enlace ${i + 1}`} disabled={i === 0} onClick={() => mover(i, -1)}><Icono n="flecha" /></button>
                          <button type="button" className="btn mini icono abajo" aria-label={`Bajar el enlace ${i + 1}`} disabled={i === enlaces.length - 1} onClick={() => mover(i, 1)}><Icono n="flecha" /></button>
                          <button type="button" className="discreto" onClick={() => setEnlaces((es) => es.filter((_, j) => j !== i))}>Quitar</button>
                        </div>
                      ) : null}
                    </div>
                    {e.visible === false && NO_SE_VE[e.kind] ? <Alerta tono="aviso">{NO_SE_VE[e.kind]}: el público no ve este enlace hasta que lo esté.</Alerta> : null}
                    <div className="par">
                      <Seleccion id={`${m.key}-tipo-${i}`} etiqueta="Lleva a" value={e.kind} onChange={(ev) => tipo(i, ev.target.value as Tipo)} opciones={TIPOS} />
                      {e.kind === "url" ? (
                        <Campo id={`${m.key}-url-${i}`} etiqueta="Dirección" value={e.url ?? ""} onChange={(ev) => poner(i, { url: ev.target.value })} inputMode="url" autoCapitalize="none" spellCheck={false} maxLength={300}
                          error={errorDe(guardar.problema, `items.${i}.url`)} ayuda="De fuera, con https://; de la tienda, empezando por /, como /coleccion" />
                      ) : lista.length ? (
                        <Seleccion id={`${m.key}-destino-${i}`} etiqueta={e.kind === "page" ? "Página" : e.kind === "product" ? "Producto" : "Categoría"} value={elegido} onChange={(ev) => destino(i, e, ev.target.value)} opciones={lista}
                          error={errorDe(guardar.problema, `items.${i}.${CAMPO[e.kind as keyof typeof CAMPO]}`)} />
                      ) : (
                        <p className="apagado mini" style={{ alignSelf: "center" }}>{e.kind === "page" ? "Aún no hay páginas: créalas en «Páginas»." : e.kind === "product" ? "Aún no hay productos." : "Aún no hay categorías."}</p>
                      )}
                    </div>
                    <Campo id={`${m.key}-texto-${i}`} etiqueta="Texto del enlace" value={e.label} onChange={(ev) => poner(i, { label: ev.target.value })} maxLength={40} autoComplete="off" error={errorDe(guardar.problema, `items.${i}.label`)} />
                  </li>
                );
              })}
            </ol>
            {puedo ? (
              <div className="acciones sueltas" style={{ marginTop: "var(--e3)" }}>
                <button type="button" className="btn" disabled={enlaces.length >= m.max} onClick={() => setEnlaces((es) => [...es, nuevo()])}><Icono n="mas" />Añadir un enlace</button>
                <button type="submit" className="btn suave" disabled={guardar.ocupado || (m.custom && !cambiado)}>{guardar.ocupado ? "Guardando…" : m.custom && !cambiado ? "Guardado" : "Guardar el menú"}</button>
                {m.custom ? <button type="button" className="discreto" onClick={() => setHoja(true)}>Volver al de siempre</button>
                  : <button type="button" className="discreto" onClick={() => { setEnlaces(m.items); setEditando(false); guardar.limpiar(); }}>Cancelar</button>}
              </div>
            ) : null}
            {enlaces.length >= m.max ? <p className="apagado mini" style={{ marginTop: "var(--e2)" }}>Este menú lleva como mucho {m.max} enlaces.</p> : null}
          </fieldset>
        </form>
      )}
      <Hoja abierta={hoja} alCerrar={() => { setHoja(false); quitar.limpiar(); }} titulo={`¿Volver al ${m.name.toLowerCase()} de siempre?`} sub="Se borran estos enlaces y la tienda vuelve a enseñar sus categorías con productos.">
        {quitar.problema ? <Alerta>{textoDe(quitar.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={() => setHoja(false)}>Cancelar</button>
          <button type="button" className="btn principal" onClick={volver} disabled={quitar.ocupado}>{quitar.ocupado ? "Volviendo…" : "Volver al de siempre"}</button>
        </div>
      </Hoja>
    </Tarjeta>
  );
}

/** Lo que se manda (y se compara para saber si hay cambios): solo lo que guarda la API. */
function limpio(e: Enlace) {
  return { label: e.label.trim(), kind: e.kind, ...(e.kind === "url" ? { url: (e.url ?? "").trim() } : { [CAMPO[e.kind]]: e[CAMPO[e.kind]] ?? undefined }) };
}
