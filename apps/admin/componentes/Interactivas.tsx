"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Interruptor accesible. Avisa del cambio con «alCambiar». */
export function Interruptor({ nombre, inicial = false, alCambiar }: { nombre: string; inicial?: boolean; alCambiar?: (activo: boolean) => void }) {
  const [activo, setActivo] = useState(inicial);
  return (
    <button
      type="button"
      className="interruptor"
      role="switch"
      aria-checked={activo}
      aria-label={nombre}
      onClick={() => {
        setActivo(!activo);
        alCambiar?.(!activo);
      }}
    />
  );
}

/** Pestañas subrayadas. Enseña el contenido de la pestaña elegida. */
export function Pestanas({ pestanas }: { pestanas: { clave: string; nombre: string; contenido: ReactNode }[] }) {
  const [clave, setClave] = useState(pestanas[0]?.clave);
  return (
    <>
      <div className="pestanas" role="tablist">
        {pestanas.map((p) => (
          <button key={p.clave} type="button" role="tab" aria-selected={p.clave === clave} onClick={() => setClave(p.clave)}>
            {p.nombre}
          </button>
        ))}
      </div>
      {pestanas.find((p) => p.clave === clave)?.contenido}
    </>
  );
}

// ───────────── Hoja emergente ─────────────

/** Hoja emergente: desde abajo en móvil, centrada en ordenador. Se cierra tocando fuera, con Escape o con su botón. */
export function Hoja({ abierta, alCerrar, titulo, sub, children }: { abierta: boolean; alCerrar: () => void; titulo: string; sub?: string; children: ReactNode }) {
  const caja = useRef<HTMLDivElement>(null);
  // La función de cerrar suele ser nueva en cada pintado de la pantalla. Se guarda aparte para que la hoja solo se prepare
  // al abrirse: si se preparase en cada pintado, el cursor saltaría al primer campo mientras la persona escribe en otro.
  const cerrar = useRef(alCerrar);
  useEffect(() => { cerrar.current = alCerrar; });
  useEffect(() => {
    if (!abierta) return;
    const antes = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    window.dispatchEvent(new CustomEvent("zoco:aviso", { detail: "" })); // un aviso breve que siga a la vista taparía los botones de la hoja
    caja.current?.querySelector<HTMLElement>("input, select, textarea, button, a")?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && cerrar.current();
    window.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", tecla);
      antes?.focus?.();
    };
  }, [abierta]);
  // La hoja se cuelga del final de la página, no de la tarjeta que la abre: así nada la recorta ni la tapa.
  if (!abierta || typeof document === "undefined") return null;
  return createPortal(
    <div className="velo ver" onClick={(e) => e.target === e.currentTarget && alCerrar()}>
      <div className="hoja" role="dialog" aria-modal="true" aria-labelledby="hoja-tit" ref={caja}>
        <h2 id="hoja-tit">{titulo}</h2>
        {sub ? <p className="sub">{sub}</p> : null}
        {children}
      </div>
    </div>,
    document.body,
  );
}

// ───────────── Aviso breve ─────────────
/** Enseña un aviso breve sobre la barra inferior. Se llama desde cualquier sitio: avisar("Guardado"). */
export function avisar(texto: string): void {
  window.dispatchEvent(new CustomEvent("zoco:aviso", { detail: texto }));
}

/** Se coloca una vez en el armazón: es donde aparecen los avisos breves. */
export function Avisos() {
  const [texto, setTexto] = useState("");
  useEffect(() => {
    let reloj: ReturnType<typeof setTimeout>;
    const oir = (e: Event) => {
      const nuevo = (e as CustomEvent<string>).detail;
      setTexto(nuevo);
      clearTimeout(reloj);
      if (nuevo) reloj = setTimeout(() => setTexto(""), 2800);
    };
    window.addEventListener("zoco:aviso", oir);
    return () => { window.removeEventListener("zoco:aviso", oir); clearTimeout(reloj); };
  }, []);
  return <div className={texto ? "breve ver" : "breve"} role="status">{texto}</div>;
}
