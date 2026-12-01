"use client";
// Una dirección de la tienda que no existe: se queda dentro de la tienda, con su cabecera y su pie.
import { usePathname } from "next/navigation";

export default function NoEncontrada() {
  const base = "/" + (usePathname()?.split("/")[1] ?? "");
  return (
    <div className="contenedor vacio">
      <h1 className="serif">Esta página no existe</h1>
      <p>Puede que el enlace esté mal escrito o que lo que buscas ya no esté a la venta.</p>
      <a className="boton" href={`${base}/coleccion`}>Ver la colección</a>
    </div>
  );
}
