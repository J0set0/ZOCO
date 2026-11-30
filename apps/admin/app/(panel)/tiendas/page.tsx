import type { Metadata } from "next";
import { Cabecera, SinPermiso } from "../../../componentes/piezas";
import type { Tienda } from "../../../componentes/tiendas";
import { leerDatos, leerSesion } from "../../servidor";
import { ListaDeTiendas } from "./ListaDeTiendas";

export const metadata: Metadata = { title: "Tiendas" };
export const dynamic = "force-dynamic";

export default async function Tiendas() {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  if (!s.sesion.permissions.includes("tiendas.ver")) return <><Cabecera titulo="Tiendas" /><SinPermiso /></>;
  const tiendas = await leerDatos<{ data: Tienda[] }>("/stores?status=all&limit=100");
  return <ListaDeTiendas tiendas={tiendas?.data ?? []} puedoCrear={s.sesion.permissions.includes("tiendas.gestionar") && s.sesion.storeId === null} />;
}
