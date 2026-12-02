"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Menú de segundo nivel de una pantalla (los apartados de Configuración o de una tienda). Marca el apartado en el que se está. */
export function Apartados({ enlaces, nombre, conConsulta = false }: { enlaces: { ruta: string; nombre: string }[]; nombre: string; conConsulta?: boolean }) {
  const ruta = usePathname();
  const barra = useRef<HTMLElement>(null);
  // En el móvil los apartados no caben todos: se lleva a la vista el que está abierto, sin mover la página.
  useEffect(() => {
    const caja = barra.current, actual = caja?.querySelector<HTMLElement>("[aria-current=page]");
    if (caja && actual) caja.scrollLeft = Math.max(0, actual.offsetLeft - caja.offsetLeft - (caja.clientWidth - actual.offsetWidth) / 2);
  }, [ruta]);
  if (enlaces.length < 2) return null;
  // Con «conConsulta» los enlaces llevan datos detrás de «?» (por ejemplo, la tienda): se compara solo el camino.
  const camino = (r: string) => (conConsulta ? r.split("?")[0] : r);
  // Dentro de una ficha (un descuento, una tarjeta regalo) sigue marcado su apartado: el de camino más largo que la contiene.
  const actual = enlaces.map((e) => camino(e.ruta)).filter((c) => ruta === c || ruta.startsWith(c + "/")).sort((a, b) => b.length - a.length)[0];
  return (
    <nav className="pestanas" aria-label={nombre} ref={barra}>
      {enlaces.map((e) => <Link prefetch={false} key={e.ruta} href={e.ruta} aria-current={camino(e.ruta) === actual ? "page" : undefined}>{e.nombre}</Link>)}
    </nav>
  );
}
