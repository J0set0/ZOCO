"use client";
// El cambio de idioma, en el pie de la tienda: lleva a la misma página en el otro idioma. Solo sale si la tienda tiene más de uno.
import type { MouseEvent } from "react";
import { IDIOMAS } from "../../lib/marcar";
import { useU } from "./textos";

/** «base» es la dirección de la tienda sin idioma: el principal va sin nada detrás y los demás con su código (…/en, …/fr). */
export function Idiomas({ idiomas, actual, principal, base }: { idiomas: string[]; actual: string; principal: string; base: string }) {
  const u = useU();
  if (idiomas.length < 2) return null;
  const baseDe = (idioma: string) => (idioma === principal ? base : `${base}/${idioma}`);
  const ir = (idioma: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    // El enlace lleva a la portada; con el clic se va a la página en la que se está ahora, que puede no ser la que pintó el servidor.
    const aqui = baseDe(actual), ruta = window.location.pathname;
    const resto = ruta === aqui || ruta.startsWith(`${aqui}/`) ? ruta.slice(aqui.length) : "";
    e.preventDefault();
    window.location.assign((baseDe(idioma) + resto || "/") + window.location.search);
  };
  return (
    <nav className="idiomas" aria-label={u("Idioma")}>
      {idiomas.map((i) => i === actual
        ? <span key={i} aria-current="true" lang={i}>{IDIOMAS[i] ?? i}</span>
        : <a key={i} href={baseDe(i) || "/"} lang={i} hrefLang={i} onClick={ir(i)}>{IDIOMAS[i] ?? i}</a>)}
    </nav>
  );
}
