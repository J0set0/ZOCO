"use client";

// Las cifras que cuentan: al llegar a la sección, cada número sube desde cero hasta el suyo y su barra se llena a la vez. La página
// llega del servidor con los números ya puestos, así que sin código en el navegador se ven igual, solo que quietos. A quien ha pedido
// menos movimiento en su aparato no se le mueve nada.
import { useEffect, useRef } from "react";
import { miles } from "../../lib/miles";

const DURA = 1500;

export function Cuenta() {
  const ancla = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const seccion = ancla.current?.closest<HTMLElement>(".cifras");
    if (!seccion || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const numeros = [...seccion.querySelectorAll<HTMLElement>("[data-cuenta]")];
    // Lo que ya está a la vista al entrar se queda como está: solo se pone a cero lo que todavía no se ha visto.
    if (seccion.getBoundingClientRect().top < window.innerHeight * 0.85) return;
    for (const n of numeros) n.textContent = "0";
    seccion.classList.add("a-cero");
    let cuadro = 0;
    const visor = new IntersectionObserver((entradas) => {
      if (!entradas.some((e) => e.isIntersecting)) return;
      visor.disconnect(); seccion.classList.remove("a-cero"); seccion.classList.add("contando");
      const inicio = performance.now();
      const paso = (ahora: number) => {
        const t = Math.min(1, (ahora - inicio) / DURA), suave = 1 - Math.pow(1 - t, 3);
        for (const n of numeros) n.textContent = miles(Math.round(Number(n.dataset.cuenta) * suave));
        if (t < 1) cuadro = requestAnimationFrame(paso);
      };
      cuadro = requestAnimationFrame(paso);
    }, { threshold: 0.35 });
    visor.observe(seccion);
    return () => { visor.disconnect(); cancelAnimationFrame(cuadro); seccion.classList.remove("a-cero", "contando"); for (const n of numeros) n.textContent = miles(Number(n.dataset.cuenta)); };
  }, []);
  return <span ref={ancla} hidden />;
}
