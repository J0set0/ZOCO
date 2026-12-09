"use client";

// El menú del móvil es un desplegable del navegador (details), que funciona sin código. Esta pieza solo lo hace más seguro: abre y
// cierra ella misma al tocar el botón (en algunos móviles el desplegable se abría pero no volvía a cerrarse) y lo cierra al tocar
// fuera o al elegir una opción.
import { useEffect } from "react";

export function MenuMovil() {
  useEffect(() => {
    const menu = document.querySelector<HTMLDetailsElement>("details.menu-movil"), boton = menu?.querySelector("summary");
    if (!menu || !boton) return;
    const alTocar = (e: Event) => { e.preventDefault(); menu.open = !menu.open; };
    const fuera = (e: Event) => { if (menu.open && e.target instanceof Node && !boton.contains(e.target) && (!menu.contains(e.target) || (e.target as Element).closest?.("a"))) menu.open = false; };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape" && menu.open) { menu.open = false; (boton as HTMLElement).focus(); } };
    boton.addEventListener("click", alTocar);
    document.addEventListener("click", fuera);
    document.addEventListener("keydown", tecla);
    return () => { boton.removeEventListener("click", alTocar); document.removeEventListener("click", fuera); document.removeEventListener("keydown", tecla); };
  }, []);
  return null;
}
