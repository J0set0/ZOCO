"use client";

import { useState } from "react";
import { aFecha } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { Hoja } from "../../../../componentes/Interactivas";
import { pedir, textoDe } from "../../../../componentes/pedir";
import { Alerta, Comprobacion, Tarjeta } from "../../../../componentes/piezas";
import type { Estado } from "../../../../componentes/tiendas";
import { useAccion } from "../../../../componentes/usarAccion";

export interface EstadoDePublicacion { status: Estado; publishedAt: string | null; ready: boolean; checks: { key: string; ok: boolean; title: string; detail: string }[] }

/** Abrir la tienda al público y retirarla, con la lista de lo que necesita antes de abrir. */
export function Publicacion({ tiendaId, nombre, estado: e, publica, disena, urlTienda }: { tiendaId: string; nombre: string; estado: EstadoDePublicacion; publica: boolean; disena: boolean; urlTienda: string }) {
  const accion = useAccion();
  const [hoja, setHoja] = useState<"publicar" | "retirar" | null>(null);
  const cerrar = () => { setHoja(null); accion.limpiar(); };
  const faltan = e.checks.filter((c) => !c.ok).length;
  const publicar = () => void accion.hacer(() => pedir("POST", `/stores/${tiendaId}/publish`), "Tienda publicada", () => setHoja(null));
  const retirar = () => void accion.hacer(() => pedir("POST", `/stores/${tiendaId}/unpublish`), "Tienda retirada de internet", () => setHoja(null));

  return (
    <Tarjeta titulo="Publicación">
      {e.status === "archived" ? <p className="apagado">Archivada: no se puede publicar hasta recuperarla.</p> : null}
      {e.status === "published" ? (
        <>
          <Alerta tono="bien">Abierta al público desde el {aFecha(e.publishedAt ?? new Date())}. Cualquiera puede verla y comprar en ella.</Alerta>
          <a className="btn mini" style={{ marginTop: "var(--e3)" }} href={`${urlTienda}/${tiendaId}`} target="_blank" rel="noopener noreferrer"><Icono n="enlace" />Ver la tienda</a>
        </>
      ) : null}
      {e.status === "published" && faltan > 0 ? <Alerta tono="aviso">Ha dejado de tener algo que se pedía al publicarla. Revisa la lista: mientras falte, los clientes pueden encontrarse sin forma de pagar o de recibir el pedido.</Alerta> : null}
      {e.status === "draft" ? <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Mientras está en borrador nadie de fuera la ve. Para abrirla al público necesita esto:</p> : null}
      {!hoja && accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}

      {e.checks.length ? (
        <ul className="lista plana">
          {e.checks.map((c) => <Comprobacion key={c.key} hecho={c.ok} titulo={c.title} detalle={c.detail} />)}
        </ul>
      ) : null}

      {e.status === "draft" && publica ? (
        <div className="acciones sueltas" style={{ marginTop: "var(--e4)" }}>
          <button type="button" className="btn principal" onClick={() => setHoja("publicar")} disabled={!e.ready}><Icono n="mundo" />Publicar la tienda</button>
          {!e.ready ? <span className="apagado mini">{faltan === 1 ? "Falta 1 cosa" : `Faltan ${faltan} cosas`} para poder publicarla.</span> : null}
        </div>
      ) : null}
      {e.status === "draft" && disena ? <VistaPrevia tiendaId={tiendaId} /> : null}
      {e.status === "published" && publica ? (
        <div className="acciones" style={{ marginTop: "var(--e4)" }}>
          <button type="button" className="discreto" onClick={() => setHoja("retirar")}>Retirar de internet</button>
        </div>
      ) : null}
      {e.status !== "archived" && !publica ? <p className="apagado mini" style={{ marginTop: "var(--e3)" }}>Abrirla al público o retirarla lo hace quien tiene permiso para publicar tiendas.</p> : null}

      <Hoja abierta={hoja === "publicar"} alCerrar={cerrar} titulo="¿Publicar la tienda?" sub={`Desde ese momento cualquiera podrá ver los productos, precios y fotos de «${nombre}». Puedes retirarla cuando quieras.`}>
        {accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" onClick={publicar} disabled={accion.ocupado}><Icono n="mundo" />{accion.ocupado ? "Publicando…" : "Publicar"}</button>
        </div>
      </Hoja>

      <Hoja abierta={hoja === "retirar"} alCerrar={cerrar} titulo="¿Retirar la tienda de internet?" sub={`«${nombre}» vuelve a borrador y deja de verse al momento. No se borra nada: la puedes publicar otra vez cuando quieras.`}>
        {accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" onClick={retirar} disabled={accion.ocupado}>{accion.ocupado ? "Retirando…" : "Retirar"}</button>
        </div>
      </Hoja>
    </Tarjeta>
  );
}

/** Un enlace privado para ver la tienda en borrador tal como la verá el público, y anular los que ya se han dado. */
function VistaPrevia({ tiendaId }: { tiendaId: string }) {
  const accion = useAccion();
  const [enlace, setEnlace] = useState<{ url: string; expiresAt: string; copiado: boolean } | null>(null);
  const [anular, setAnular] = useState(false);
  const copiar = async (url: string) => { try { await navigator.clipboard.writeText(url); return true; } catch { return false; } };
  const sacar = () => void accion.hacer(() => pedir<{ url: string; expiresAt: string }>("POST", `/stores/${tiendaId}/preview-links`), undefined, async (r) => setEnlace({ ...r, copiado: await copiar(r.url) }));
  const cerrar = () => { setAnular(false); accion.limpiar(); };
  const anularTodos = () => void accion.hacer(() => pedir("DELETE", `/stores/${tiendaId}/preview-links`), "Enlaces de vista previa anulados", () => { setAnular(false); setEnlace(null); });
  return (
    <div className="vista-previa-panel">
      <h3>Vista previa</h3>
      <p className="apagado">Un enlace privado para ver la tienda como la verá el público antes de publicarla. Vale 7 días y quien lo tenga no puede comprar.</p>
      {!anular && accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
      {enlace ? (
        <div className="campo" style={{ marginTop: "var(--e3)" }}>
          <label htmlFor="enlace-vista">Enlace de vista previa</label>
          <input id="enlace-vista" readOnly value={enlace.url} onFocus={(ev) => ev.currentTarget.select()} />
          <div className="ayuda">{enlace.copiado ? "Copiado. " : ""}Vale hasta el {aFecha(enlace.expiresAt)}.</div>
        </div>
      ) : null}
      <div className="acciones sueltas" style={{ marginTop: "var(--e3)" }}>
        {enlace ? (
          <div style={{ display: "flex", gap: "var(--e2)", flexWrap: "wrap" }}>
            <a className="btn mini" href={enlace.url} target="_blank" rel="noopener noreferrer"><Icono n="enlace" />Abrir</a>
            <button type="button" className="btn mini" onClick={() => void copiar(enlace.url).then((ok) => setEnlace({ ...enlace, copiado: ok }))}><Icono n="copiar" />{enlace.copiado ? "Copiado" : "Copiar"}</button>
          </div>
        ) : <button type="button" className="btn" onClick={sacar} disabled={accion.ocupado}><Icono n="enlace" />{accion.ocupado ? "Sacando…" : "Sacar un enlace de vista previa"}</button>}
        <button type="button" className="discreto" onClick={() => setAnular(true)}>Anular los enlaces dados</button>
      </div>
      <Hoja abierta={anular} alCerrar={cerrar} titulo="¿Anular los enlaces de vista previa?" sub="Todos los enlaces dados hasta ahora dejan de funcionar al momento. Puedes sacar otro cuando quieras.">
        {accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" onClick={anularTodos} disabled={accion.ocupado}>{accion.ocupado ? "Anulando…" : "Anular"}</button>
        </div>
      </Hoja>
    </div>
  );
}
