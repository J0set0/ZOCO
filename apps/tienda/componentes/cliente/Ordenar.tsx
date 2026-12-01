"use client";
// El desplegable de orden de la colección: al cambiarlo, la lista se vuelve a pedir ordenada. Sin JavaScript, con su botón.
import { useRef } from "react";
import { ORDENES } from "../../lib/ordenes";

export function Ordenar({ actual, q }: { actual: string; q: string }) {
  const formulario = useRef<HTMLFormElement>(null);
  return (
    <form ref={formulario} className="ordenar" method="get">
      {q ? <input type="hidden" name="q" value={q} /> : null}
      <label htmlFor="orden">Ordenar</label>
      <select id="orden" name="orden" defaultValue={actual} onChange={() => formulario.current?.requestSubmit()}>
        {ORDENES.map((o) => <option key={o.valor} value={o.valor}>{o.nombre}</option>)}
      </select>
      <noscript><button type="submit">Aplicar</button></noscript>
    </form>
  );
}
