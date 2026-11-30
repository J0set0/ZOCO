import type { Metadata } from "next";
import Link from "next/link";
import { Cabecera, SinPermiso } from "../../../../componentes/piezas";
import { leerSesion } from "../../../servidor";
import { Asistente } from "./Asistente";

export const metadata: Metadata = { title: "Crear tienda" };
export const dynamic = "force-dynamic";

export default async function CrearTienda() {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  const puede = s.sesion.permissions.includes("tiendas.gestionar") && s.sesion.storeId === null;
  return (
    <>
      <Cabecera titulo="Crear tienda"><Link className="btn" href="/tiendas">Salir</Link></Cabecera>
      {puede ? <Asistente /> : <SinPermiso />}
    </>
  );
}
