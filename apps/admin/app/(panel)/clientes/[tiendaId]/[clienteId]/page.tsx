import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Cliente, Grupo, Permiso } from "../../../../../componentes/clientes";
import { Alerta, Cabecera, Pildora, SinPermiso } from "../../../../../componentes/piezas";
import type { Tienda } from "../../../../../componentes/tiendas";
import { leerDatos, leerSesion } from "../../../../servidor";
import { FichaDeCliente } from "./Ficha";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ tiendaId: string; clienteId: string }> };
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function leer(tiendaId: string, clienteId: string) {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  const permisos = s.sesion.permissions;
  if (!permisos.includes("clientes.ver")) return { permiso: false as const };
  if (!ID.test(tiendaId) || !ID.test(clienteId)) notFound();
  const [tienda, cliente] = await Promise.all([leerDatos<Tienda>("/stores/" + tiendaId), leerDatos<Cliente>(`/stores/${tiendaId}/customers/${clienteId}`)]);
  if (!tienda || !cliente) notFound();
  return { permiso: true as const, tienda, cliente, puedo: permisos.includes("clientes.gestionar") && tienda.status !== "archived" && !cliente.anonymizedAt, puedeExportar: permisos.includes("clientes.exportar") };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tiendaId, clienteId } = await params;
  const d = await leer(tiendaId, clienteId);
  return { title: d?.permiso ? (d.cliente.anonymizedAt ? "Cliente sin datos" : d.cliente.name) : "Clientes" };
}

export default async function PaginaDeCliente({ params }: Props) {
  const { tiendaId, clienteId } = await params;
  const d = await leer(tiendaId, clienteId);
  if (!d) return null;
  if (!d.permiso) return <><Cabecera titulo="Clientes" /><SinPermiso /></>;
  const raiz = `/stores/${tiendaId}`, borrado = Boolean(d.cliente.anonymizedAt);
  const [grupos, permisos] = await Promise.all([leerDatos<{ data: Grupo[] }>(raiz + "/segments?limit=100"), leerDatos<{ history: Permiso[] }>(`${raiz}/customers/${clienteId}/consents`)]);
  return (
    <>
      <Cabecera titulo={borrado ? "Cliente sin datos" : d.cliente.name} sub={`Cliente de «${d.tienda.name}»`}>
        {borrado ? <Pildora tono="aviso">Datos borrados</Pildora> : null}
        <Link className="btn solo-ordenador" href={`/clientes?tienda=${tiendaId}`}>Volver a clientes</Link>
      </Cabecera>
      {borrado ? <Alerta tono="aviso">Este cliente pidió que se borraran sus datos personales. Solo queda este hueco, para que sus pedidos y facturas sigan cuadrando. No se puede cambiar.</Alerta> : null}
      <FichaDeCliente tiendaId={tiendaId} cliente={d.cliente} grupos={grupos?.data ?? []} historial={permisos?.history ?? []} puedo={d.puedo} puedeExportar={d.puedeExportar} />
    </>
  );
}
