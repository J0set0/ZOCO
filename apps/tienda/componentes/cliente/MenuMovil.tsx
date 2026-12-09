"use client";

// El menú del móvil: un botón de verdad que lo abre y lo cierra, con su dibujo (tres rayas cerrado, una equis abierto) para que se
// vea en qué está. Antes era un desplegable del navegador (details) y en algunos iPhone se abría pero no volvía a cerrarse; un botón
// con su propio estado no depende de eso. Se cierra al volver a tocar el botón, al tocar fuera, al elegir una opción o con Escape.
import { useEffect, useId, useRef, useState } from "react";
import { Icono } from "../Iconos";
import { useU } from "./textos";

export interface EnlaceDelMenu { label: string; href: string; fuera: boolean }

export function MenuMovil({ enlaces }: { enlaces: EnlaceDelMenu[] }) {
  const u = useU(), id = useId(), [abierto, setAbierto] = useState(false), boton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { setAbierto(false); boton.current?.focus(); } };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [abierto]);
  return (
    <div className="menu-movil solo-movil" data-abierto={abierto ? "si" : undefined}>
      <button ref={boton} type="button" className="menu-boton" aria-expanded={abierto} aria-controls={id} aria-label={abierto ? u("Cerrar el menú") : u("Abrir el menú")}
        onClick={() => setAbierto((a) => !a)}><Icono n={abierto ? "cerrar" : "menu"} /></button>
      {/* Lo que hay detrás del menú abierto: tocarlo lo cierra. */}
      {abierto ? <button type="button" className="menu-fondo" tabIndex={-1} aria-hidden="true" onClick={() => setAbierto(false)} /> : null}
      <nav id={id} aria-label={u("Menú")} hidden={!abierto}>
        {enlaces.map((m, i) => m.fuera
          ? <a key={i} href={m.href} target="_blank" rel="noopener noreferrer" onClick={() => setAbierto(false)}>{m.label}</a>
          : <a key={i} href={m.href} onClick={() => setAbierto(false)}>{m.label}</a>)}
      </nav>
    </div>
  );
}
