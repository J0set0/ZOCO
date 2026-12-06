"use client";

// La cesta que se abre desde un lado al añadir algo: lo que se lleva y los botones para pagar o ver la cesta entera. Lo de dentro
// lo pinta el servidor (CestaAlLado); aquí solo se abre y se cierra. Se cierra con su botón, con «Seguir comprando», tocando fuera
// o con la tecla Escape, y mientras está abierta el resto de la página no se puede tocar.
import { useEffect, useRef, type ReactNode } from "react";
import { Icono } from "../Iconos";
import { ANADIDO, PROBAR, type Prueba } from "./Movimiento";
import { useU } from "./textos";

export function CestaDeslizante({ children, alAnadir, deMuestra }: { children: ReactNode; alAnadir: boolean; deMuestra: boolean }) {
  const u = useU();
  const caja = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const abrir = () => { const d = caja.current; if (d && !d.open) d.showModal(); };
    const anadido = () => { if (alAnadir) abrir(); };
    let cierre = 0;
    // Dentro del constructor no se puede tocar nada: la muestra se abre y se cierra sola.
    const probar = (e: Event) => {
      const p = (e as CustomEvent<Prueba>).detail;
      if (!deMuestra || p?.zona !== "cesta") return;
      window.clearTimeout(cierre);
      if (p.valor === "deslizante" || p.valor === "las-dos") { abrir(); cierre = window.setTimeout(() => caja.current?.close(), 3200); } else caja.current?.close();
    };
    window.addEventListener(ANADIDO, anadido); window.addEventListener(PROBAR, probar);
    return () => { window.removeEventListener(ANADIDO, anadido); window.removeEventListener(PROBAR, probar); window.clearTimeout(cierre); };
  }, [alAnadir, deMuestra]);
  const cerrar = () => caja.current?.close();
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/click-events-have-key-events -- tocar fuera cierra; con el teclado se cierra con Escape, que ya lo hace el propio diálogo
    <dialog ref={caja} className="cesta-lado" aria-labelledby="t-cesta-lado" onClick={(e) => { if (e.target === caja.current) cerrar(); }}>
      <div className="cesta-lado-caja">
        <header>
          <h2 className="serif" id="t-cesta-lado">{u("Tu cesta")}</h2>
          <button type="button" className="icono-btn" aria-label={u("Cerrar la cesta")} onClick={cerrar}><Icono n="cerrar" /></button>
        </header>
        {children}
        <button type="button" className="seguir subrayado" onClick={cerrar}>{u("Seguir comprando")}</button>
      </div>
    </dialog>
  );
}
