"use client";

import { useState } from "react";
import type { Plantilla, Tema, Temas } from "../../../../../componentes/aspecto";
import { Icono } from "../../../../../componentes/Icono";
import { Hoja } from "../../../../../componentes/Interactivas";
import { pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Pildora, Tarjeta } from "../../../../../componentes/piezas";
import type { Tienda } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";

export type { Plantilla, Temas };

/** Elegir con qué plantilla se ve la tienda. Cambiarla cambia lo que ve el público al momento, y se puede volver atrás. */
export function Aspecto({ tienda: t, plantillas, temas, puedo, urlTienda }: { tienda: Tienda; plantillas: Plantilla[]; temas: Temas; puedo: boolean; urlTienda: string }) {
  const accion = useAccion();
  const [elegida, setElegida] = useState<Plantilla | null>(null);
  const actual = plantillas.find((p) => p.key === temas.activeTemplate);
  const activo = temas.data.find((x) => x.isActive) ?? null;
  const cerrar = () => { setElegida(null); accion.limpiar(); };

  async function usar(p: Plantilla) {
    // Si ya hay un tema guardado con esa plantilla se vuelve a él; si no, se crea uno.
    const ya = temas.data.find((x) => x.templateKey === p.key);
    await accion.hacer(async () => {
      let id = ya?.id;
      if (!id) {
        const r = await pedir<Tema>("POST", `/stores/${t.id}/themes`, { templateKey: p.key });
        if (!r.ok) return r;
        id = r.datos.id;
      }
      return pedir<Tema>("POST", `/stores/${t.id}/themes/${id}/activate`);
    }, `La tienda ya se ve con «${p.name}»`, () => setElegida(null));
  }

  return (
    <>
      <Tarjeta titulo="Plantilla de la tienda" accion={t.status === "published" ? <a className="btn mini" href={`${urlTienda}/${t.id}`} target="_blank" rel="noopener noreferrer"><Icono n="enlace" />Ver la tienda</a> : null}>
        <p className="apagado" style={{ marginBottom: "var(--e4)" }}>
          {`Ahora se ve con «${actual?.name ?? "Lujo sereno"}». `}
          {t.status === "published" ? "Si eliges otra, el público la ve al momento; puedes volver a la anterior cuando quieras." : "La tienda todavía no está publicada: nadie de fuera la ve."}
        </p>
        {!elegida && accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
        <ul className="elecciones">
          {plantillas.map((p) => {
            const enUso = p.key === temas.activeTemplate;
            return (
              <li key={p.key} className={enUso ? "eleccion elegida" : "eleccion"}>
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura fija del propio panel */}
                <img src={`/plantillas/${p.key}.jpg`} alt={`Así se ve una tienda con «${p.name}»`} width={640} height={400} loading="lazy" />
                <div className="txt">
                  <div className="titulo"><b>{p.name}</b>{enUso ? <Pildora tono="bien" punto>En uso</Pildora> : null}</div>
                  <span>{p.description}</span>
                </div>
                {puedo && !enUso && t.status !== "archived" ? <button type="button" className="btn mini" onClick={() => setElegida(p)}><Icono n="plantilla" />Usar esta</button> : null}
              </li>
            );
          })}
        </ul>
        {!puedo ? <p className="apagado mini" style={{ marginTop: "var(--e4)" }}>Cambiar el aspecto lo hace quien tiene permiso para editar el diseño.</p> : null}
      </Tarjeta>

      {/* La portada, los colores y las letras se cambian en el constructor visual, viendo cómo queda. */}
      <div className="bloque">
        <Tarjeta titulo="Portada, colores y letras" accion={activo?.draftTokens ? <Pildora tono="aviso" punto>Hay cambios sin publicar</Pildora> : null}>
          <p className="apagado" style={{ marginBottom: "var(--e4)" }}>
            Con el constructor visual montas la portada sección a sección y cambias las fotos, los textos, el logo, los colores y las letras viendo cómo queda la tienda. Nada llega al público hasta que pulsas «Publicar».
          </p>
          {puedo && t.status !== "archived"
            ? <a className="btn principal" href={`/tiendas/${t.id}/constructor`}><Icono n="pincel" />{activo?.draftTokens ? "Seguir con los cambios" : "Abrir el constructor"}</a>
            : <p className="apagado mini">{t.status === "archived" ? "La tienda está archivada: recupérala para cambiar su aspecto." : "Lo abre quien tiene permiso para editar el diseño."}</p>}
        </Tarjeta>
      </div>

      <Hoja abierta={elegida !== null} alCerrar={cerrar} titulo={`¿Usar «${elegida?.name ?? ""}»?`}
        sub={t.status === "published" ? "El público verá la tienda con esta plantilla en cuanto la elijas. Los productos, precios y datos no cambian." : "La tienda se verá con esta plantilla cuando la publiques. Los productos, precios y datos no cambian."}>
        {accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" onClick={() => elegida && void usar(elegida)} disabled={accion.ocupado}>{accion.ocupado ? "Cambiando…" : "Usar esta plantilla"}</button>
        </div>
      </Hoja>
    </>
  );
}
