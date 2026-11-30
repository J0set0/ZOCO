"use client";

// ZOCO · Los campos de formulario: texto, área de texto y lista desplegable.
import { useEffect, useRef, useState, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

/**
 * El error de un campo deja de enseñarse en cuanto la persona lo corrige, sin esperar a que vuelva a guardar.
 * Vuelve a salir si llega un error distinto o si se envía otra vez el formulario y el error sigue ahí.
 */
function useErrorVivo(error: string | undefined) {
  const caja = useRef<HTMLDivElement>(null);
  const [visto, setVisto] = useState(error);
  const [corregido, setCorregido] = useState(false);
  if (error !== visto) { setVisto(error); setCorregido(false); }
  useEffect(() => {
    const formulario = caja.current?.closest("form");
    if (!formulario) return;
    const alEnviar = () => setCorregido(false);
    formulario.addEventListener("submit", alEnviar);
    return () => formulario.removeEventListener("submit", alEnviar);
  }, []);
  return { caja, error: corregido ? undefined : error, corregir: () => { if (error) setCorregido(true); } };
}

/** Campo de formulario: la etiqueta siempre visible encima y el error, si lo hay, debajo. */
export function Campo({ id, etiqueta, error: recibido, ayuda, ...entrada }: { id: string; etiqueta: string; error?: string; ayuda?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const { caja, error, corregir } = useErrorVivo(recibido);
  const describe = [ayuda ? `${id}-ayuda` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="campo" ref={caja} onInput={corregir}>
      <label htmlFor={id}>{etiqueta}</label>
      <input id={id} name={id} aria-invalid={error ? true : undefined} aria-describedby={describe} {...entrada} />
      {ayuda ? <div className="ayuda" id={`${id}-ayuda`}>{ayuda}</div> : null}
      {error ? <div className="err" id={`${id}-error`} role="alert">{error}</div> : null}
    </div>
  );
}

/** Área de texto con su etiqueta encima, para textos de varias líneas. */
export function Area({ id, etiqueta, error: recibido, ayuda, ...resto }: { id: string; etiqueta: string; error?: string; ayuda?: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { caja, error, corregir } = useErrorVivo(recibido);
  return (
    <div className="campo" ref={caja} onInput={corregir}>
      <label htmlFor={id}>{etiqueta}</label>
      <textarea id={id} name={id} aria-invalid={error ? true : undefined} {...resto} />
      {ayuda ? <div className="ayuda">{ayuda}</div> : null}
      {error ? <div className="err" role="alert">{error}</div> : null}
    </div>
  );
}

/** Lista desplegable con su etiqueta encima. Para elegir entre más de seis opciones o cuando no cabe una selección rápida. */
export function Seleccion({ id, etiqueta, error: recibido, ayuda, opciones, ...resto }: { id: string; etiqueta: string; error?: string; ayuda?: string; opciones: { valor: string; nombre: string }[] } & SelectHTMLAttributes<HTMLSelectElement>) {
  const { caja, error, corregir } = useErrorVivo(recibido);
  return (
    <div className="campo" ref={caja} onInput={corregir} onChange={corregir}>
      <label htmlFor={id}>{etiqueta}</label>
      <select id={id} name={id} aria-invalid={error ? true : undefined} {...resto}>
        {opciones.map((o) => <option key={o.valor} value={o.valor}>{o.nombre}</option>)}
      </select>
      {ayuda ? <div className="ayuda">{ayuda}</div> : null}
      {error ? <div className="err" role="alert">{error}</div> : null}
    </div>
  );
}
