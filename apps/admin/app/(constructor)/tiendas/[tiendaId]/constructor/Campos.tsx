"use client";

// Las piezas pequeñas de los formularios del constructor visual: elegir entre pocas opciones, una foto, un color y adónde lleva un botón.
import { useEffect, useRef, useState } from "react";
import { Icono } from "../../../../../componentes/Icono";
import { textoDe } from "../../../../../componentes/pedir";
import { Campo, Seleccion } from "../../../../../componentes/piezas";
import { ACEPTA, subirArchivo } from "../../../../../componentes/subir";

/** Elegir entre pocas opciones, todas a la vista. */
export function Segmento<T extends string | number>({ etiqueta, valor, opciones, alCambiar, ayuda }: { etiqueta: string; valor: T; opciones: { valor: T; nombre: string }[]; alCambiar: (v: T) => void; ayuda?: string }) {
  return (
    <div className="campo">
      <span className="et">{etiqueta}</span>
      <div className="cv-seg" role="group" aria-label={etiqueta}>
        {opciones.map((o) => <button key={String(o.valor)} type="button" aria-pressed={o.valor === valor} onClick={() => alCambiar(o.valor)}>{o.nombre}</button>)}
      </div>
      {ayuda ? <div className="ayuda">{ayuda}</div> : null}
    </div>
  );
}

/** Una foto de la tienda: se ve en pequeño, se sube otra o se quita. */
export function FotoCampo({ tiendaId, etiqueta, valor, alCambiar, sinFoto, clase, puedeSubir, obligatoria = false, error }: {
  tiendaId: string; etiqueta: string; valor: string | null; alCambiar: (id: string | null) => void; sinFoto: string; clase: "logo" | "portada"; puedeSubir: boolean; obligatoria?: boolean; error?: string;
}) {
  const elegir = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false), [fallo, setFallo] = useState("");
  async function subir(archivo: File | undefined) {
    if (!archivo) return;
    setFallo(""); setSubiendo(true);
    const r = await subirArchivo(tiendaId, archivo, "image");
    setSubiendo(false);
    if (!r.ok) { setFallo(textoDe(r.problema) || "No se ha podido subir la foto. Inténtalo otra vez."); return; }
    alCambiar(r.datos.id);
  }
  return (
    <div className="campo">
      <span className="et">{etiqueta}</span>
      <div className="ajuste-foto">
        {/* eslint-disable-next-line @next/next/no-img-element -- una foto de la tienda, servida por la API del propio panel */}
        {valor ? <img src={`/api/v1/stores/${tiendaId}/assets/${valor}/content`} alt={etiqueta} className={clase} /> : <span className="apagado mini">{sinFoto}</span>}
        {puedeSubir ? (
          <>
            <input ref={elegir} type="file" accept={ACEPTA.image} hidden aria-label={`Subir ${etiqueta.toLowerCase()}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void subir(f); }} />
            <button type="button" className="btn mini" disabled={subiendo} onClick={() => elegir.current?.click()}><Icono n="subir" />{subiendo ? "Subiendo…" : valor ? "Cambiar" : "Subir foto"}</button>
          </>
        ) : null}
        {valor && !obligatoria ? <button type="button" className="discreto" onClick={() => alCambiar(null)}>Quitar</button> : null}
      </div>
      {!puedeSubir ? <div className="ayuda">Subir fotos lo hace quien tiene permiso para gestionar los productos.</div> : null}
      {fallo || error ? <div className="err" role="alert">{fallo || error}</div> : null}
    </div>
  );
}

const HEX = /^#[0-9a-fA-F]{6}$/;
/** Un color: con la paleta del navegador o escribiéndolo. Vacío es «el de la plantilla». Solo se da por bueno cuando está bien escrito. */
export function ColorCampo({ id, etiqueta, valor, dePlantilla, alCambiar, ayuda, error, quitar = true }: {
  id: string; etiqueta: string; valor: string; dePlantilla: string; alCambiar: (v: string) => void; ayuda?: string; error?: string; quitar?: boolean;
}) {
  const [escrito, setEscrito] = useState(valor), [mal, setMal] = useState(false);
  useEffect(() => { setEscrito(valor); setMal(false); }, [valor]);
  function escribir(v: string) {
    const limpio = v.trim();
    setEscrito(limpio); setMal(false);
    if (limpio === "" || HEX.test(limpio)) alCambiar(limpio.toUpperCase());
  }
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <div className="ajuste-color">
        <input type="color" value={HEX.test(valor) ? valor : dePlantilla} onChange={(e) => alCambiar(e.target.value.toUpperCase())} aria-label={`Elegir ${etiqueta.toLowerCase()}`} />
        <input id={id} value={escrito} onChange={(e) => escribir(e.target.value)} onBlur={() => setMal(escrito !== "" && !HEX.test(escrito))} placeholder={dePlantilla} maxLength={7} autoComplete="off" spellCheck={false}
          aria-invalid={mal || Boolean(error) || undefined} />
        {valor && quitar ? <button type="button" className="discreto" onClick={() => alCambiar("")}>Quitar</button> : null}
      </div>
      {ayuda ? <div className="ayuda">{ayuda}</div> : null}
      {mal ? <div className="err" role="alert">Escribe el color como #RRGGBB, por ejemplo {dePlantilla}</div> : error ? <div className="err" role="alert">{error}</div> : null}
    </div>
  );
}

export interface Destino { valor: string; nombre: string }
/** El botón de una sección: su texto y adónde lleva (una parte de la tienda de la lista, u otra dirección escrita a mano). */
export function BotonCampos({ id, boton, enlace, destinos, alCambiar, error }: { id: string; boton: string; enlace: string; destinos: Destino[]; alCambiar: (cambio: { boton?: string; enlace?: string }) => void; error?: string }) {
  // Sin nada elegido, el botón lleva a toda la colección. Lo que no está en la lista es «otra dirección».
  const otra = !destinos.some((d) => d.valor === (enlace || "/coleccion"));
  return (
    <>
      <Campo id={`${id}-boton`} etiqueta="Texto del botón" value={boton} onChange={(e) => alCambiar({ boton: e.target.value })} maxLength={30} autoComplete="off" ayuda="Si lo dejas vacío, no sale botón." />
      {boton.trim() ? (
        <>
          <Seleccion id={`${id}-destino`} etiqueta="El botón lleva a" value={otra ? "otra" : enlace || "/coleccion"} error={otra ? undefined : error}
            onChange={(e) => alCambiar({ enlace: e.target.value === "otra" ? "https://" : e.target.value })}
            opciones={[...destinos, { valor: "otra", nombre: "Otra dirección…" }]} />
          {otra ? <Campo id={`${id}-enlace`} etiqueta="Dirección" value={enlace} onChange={(e) => alCambiar({ enlace: e.target.value })} maxLength={500} autoComplete="off" inputMode="url" spellCheck={false}
            error={error} ayuda="Una dirección de fuera, que empiece por https://. Se abre en otra pestaña." /> : null}
        </>
      ) : null}
    </>
  );
}
