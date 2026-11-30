import type { Metadata } from "next";
import Link from "next/link";
import type { Grupo } from "../../../../componentes/clientes";
import { Cabecera, SinPermiso, Vacio } from "../../../../componentes/piezas";
import { leerDatos } from "../../../servidor";
import { tiendaElegida } from "../../productos/elegida";
import { BarraDeClientes } from "../Barra";
import { Grupos } from "./Grupos";

export const metadata: Metadata = { title: "Grupos de clientes" };
export const dynamic = "force-dynamic";

export default async function PaginaDeGrupos({ searchParams }: { searchParams: Promise<{ tienda?: string }> }) {
  const e = await tiendaElegida((await searchParams).tienda, "clientes.ver");
  if (!e) return null;
  if (!e.ver) return <><Cabecera titulo="Clientes" /><SinPermiso /></>;
  if (!e.tienda) return <><Cabecera titulo="Clientes" /><section className="tarjeta"><Vacio titulo="Primero necesitas una tienda" icono="tienda" accion={<Link className="btn principal" href="/tiendas">Ir a Tiendas</Link>}>Los grupos son de cada tienda.</Vacio></section></>;
  const grupos = await leerDatos<{ data: Grupo[] }>(`/stores/${e.tienda.id}/segments?limit=100`);
  return (
    <>
      <Cabecera titulo="Clientes" />
      <BarraDeClientes tiendas={e.tiendas} tienda={e.tienda} />
      <Grupos tiendaId={e.tienda.id} grupos={grupos?.data ?? []} puedo={e.permisos.includes("clientes.gestionar") && e.tienda.status !== "archived"} />
    </>
  );
}
