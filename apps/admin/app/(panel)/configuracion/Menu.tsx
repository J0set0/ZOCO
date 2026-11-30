"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function MenuDeConfiguracion({ enlaces }: { enlaces: { ruta: string; nombre: string }[] }) {
  const ruta = usePathname();
  if (enlaces.length < 2) return null;
  return (
    <nav className="pestanas" aria-label="Apartados de la configuración">
      {enlaces.map((e) => <Link key={e.ruta} href={e.ruta} aria-current={e.ruta === ruta ? "page" : undefined}>{e.nombre}</Link>)}
    </nav>
  );
}
