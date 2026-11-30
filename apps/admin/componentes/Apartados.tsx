"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Menú de segundo nivel de una pantalla (los apartados de Configuración o de una tienda). Marca el apartado en el que se está. */
export function Apartados({ enlaces, nombre, conConsulta = false }: { enlaces: { ruta: string; nombre: string }[]; nombre: string; conConsulta?: boolean }) {
  const ruta = usePathname();
  if (enlaces.length < 2) return null;
  // Con «conConsulta» los enlaces llevan datos detrás de «?» (por ejemplo, la tienda): se compara solo el camino.
  const camino = (r: string) => (conConsulta ? r.split("?")[0] : r);
  return (
    <nav className="pestanas" aria-label={nombre}>
      {enlaces.map((e) => <Link prefetch={false} key={e.ruta} href={e.ruta} aria-current={camino(e.ruta) === ruta ? "page" : undefined}>{e.nombre}</Link>)}
    </nav>
  );
}
