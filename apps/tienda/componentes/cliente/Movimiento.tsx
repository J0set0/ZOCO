"use client";

// Lo que se mueve en la tienda y necesita al navegador: el salto del icono de la cesta al añadir algo y las secciones que aparecen
// al bajar por la página. Qué se mueve lo elige la tienda en el constructor; cómo, lo dice el CSS (base.css), que además lo apaga
// todo a quien ha pedido menos movimiento en su aparato. También enseña una muestra cuando el constructor lo pide («zoco:probar»).
import { usePathname } from "next/navigation";
import { useEffect } from "react";

export const ANADIDO = "zoco:anadido", PROBAR = "zoco:probar";
export interface Prueba { zona: string; valor: string }
const aLaVista = (el: Element) => { const r = el.getBoundingClientRect(); return r.height >= 2 && r.bottom > 0 && r.top < window.innerHeight; };

function saltar() {
  const icono = document.querySelector<HTMLElement>(".cesta-icono");
  if (!icono) return;
  icono.classList.remove("salta"); void icono.offsetWidth; icono.classList.add("salta");
  window.setTimeout(() => icono.classList.remove("salta"), 900);
}
const entero = (el: Element) => { const r = el.getBoundingClientRect(); return r.height >= 2 && r.top >= 0 && r.bottom <= window.innerHeight; };
/** Enseña un momento cómo queda lo que se pasa por encima, sobre lo primero que haya a la vista; si no hay nada, se baja hasta lo primero que haya. */
function muestra(selector: string, ms: number) {
  const todos = [...document.querySelectorAll<HTMLElement>(selector)].filter((x) => x.getBoundingClientRect().height >= 2);
  const el = todos.find(entero) ?? todos[0];
  if (!el) return;
  const espera = entero(el) ? 0 : 550;
  if (espera) el.scrollIntoView({ block: "center", behavior: "smooth" });
  window.setTimeout(() => { el.classList.add("demo"); window.setTimeout(() => el.classList.remove("demo"), ms); }, espera);
}

export function Movimiento({ salto, secciones }: { salto: boolean; secciones: boolean }) {
  const ruta = usePathname();

  useEffect(() => {
    const anadido = () => { if (salto) saltar(); };
    const probar = (e: Event) => {
      const { zona, valor } = (e as CustomEvent<Prueba>).detail ?? { zona: "", valor: "" };
      if (zona === "cesta" && (valor === "salto" || valor === "las-dos")) saltar();
      if (zona === "botones" && valor !== "ninguna") muestra("#contenido .boton:not(:disabled)", 1100);
      if (zona === "fotos" && valor !== "ninguna") muestra("#contenido .tarjeta", 1400);
      if (zona === "secciones" && valor !== "ninguna") {
        // Las secciones que hay a la vista vuelven a aparecer, para ver el efecto sin tener que subir y bajar.
        const raiz = document.querySelector<HTMLElement>(".raiz"), todas = [...document.querySelectorAll<HTMLElement>("#contenido > [data-id]")];
        if (!raiz) return;
        for (const s of todas) s.classList.toggle("visto", !aLaVista(s));
        raiz.dataset.aparicion = "lista"; void raiz.offsetWidth;
        window.setTimeout(() => { for (const s of todas) s.classList.add("visto"); }, 120);
      }
    };
    window.addEventListener(ANADIDO, anadido); window.addEventListener(PROBAR, probar);
    return () => { window.removeEventListener(ANADIDO, anadido); window.removeEventListener(PROBAR, probar); };
  }, [salto]);

  useEffect(() => {
    const raiz = document.querySelector<HTMLElement>(".raiz"), contenido = document.getElementById("contenido");
    if (!secciones || !raiz || !contenido || !("IntersectionObserver" in window)) return;
    // Solo se esconde lo que aún no se ha visto, y solo cuando esto ya está en marcha: sin JavaScript, la página se ve entera.
    const visor = new IntersectionObserver((entradas) => {
      for (const e of entradas) if (e.isIntersecting) { e.target.classList.add("visto"); visor.unobserve(e.target); }
    }, { rootMargin: "0px 0px -8% 0px" });
    const mirar = () => {
      for (const s of contenido.querySelectorAll<HTMLElement>(":scope > [data-id]:not(.visto)")) {
        // Lo que ya está a la vista al llegar (o queda por encima) no se anima: no se le hace esperar a quien entra.
        if (raiz.dataset.aparicion !== "lista" && s.getBoundingClientRect().top < window.innerHeight * 0.92) s.classList.add("visto"); else visor.observe(s);
      }
    };
    mirar(); raiz.dataset.aparicion = "lista";
    const cambios = new MutationObserver(mirar);
    cambios.observe(contenido, { childList: true });
    return () => { visor.disconnect(); cambios.disconnect(); delete raiz.dataset.aparicion; for (const s of contenido.querySelectorAll(":scope > [data-id]")) s.classList.add("visto"); };
  }, [secciones, ruta]);

  return null;
}
