"use client";
// Una dirección de la tienda que no existe: se queda dentro de la tienda, con su cabecera y su pie.
import { usePathname } from "next/navigation";
import { useU } from "../../componentes/cliente/textos";

export default function NoEncontrada() {
  const u = useU();
  const base = "/" + (usePathname()?.split("/")[1] ?? "");
  return (
    <div className="contenedor vacio">
      <h1 className="serif">{u("Esta página no existe")}</h1>
      <p>{u("Puede que el enlace esté mal escrito o que lo que buscas ya no esté a la venta.")}</p>
      <a className="boton" href={`${base}/coleccion`}>{u("Ver la colección")}</a>
    </div>
  );
}
