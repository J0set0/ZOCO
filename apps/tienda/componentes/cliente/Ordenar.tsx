"use client";
// El desplegable de orden de la colección: al cambiarlo, la lista se vuelve a pedir ordenada. Sin JavaScript, con su botón.
import { useRef } from "react";
import { ORDENES } from "../../lib/ordenes";
import { useU } from "./textos";

export function Ordenar({ actual, q }: { actual: string; q: string }) {
  const u = useU();
  const formulario = useRef<HTMLFormElement>(null);
  return (
    <form ref={formulario} className="ordenar" method="get">
      {q ? <input type="hidden" name="q" value={q} /> : null}
      <label htmlFor="orden">{u("Ordenar")}</label>
      <select id="orden" name="orden" defaultValue={actual} onChange={() => formulario.current?.requestSubmit()}>
        {ORDENES.map((o) => <option key={o.valor} value={o.valor}>{u(o.nombre)}</option>)}
      </select>
      <noscript><button type="submit">{u("Aplicar")}</button></noscript>
    </form>
  );
}
