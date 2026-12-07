import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Apartados } from "../../../../componentes/Apartados";
import { Alerta, Cabecera, Pildora, SinPermiso } from "../../../../componentes/piezas";
import { ESTADOS, nombreDePais, TIPOS } from "../../../../componentes/tiendas";
import { leerTienda } from "./tienda";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ tiendaId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const datos = await leerTienda((await params).tiendaId);
  return { title: datos?.tienda.name ?? "Tiendas" };
}

export default async function Tienda({ children, params }: Props & { children: ReactNode }) {
  const { tiendaId } = await params;
  const datos = await leerTienda(tiendaId);
  if (!datos) return <><Cabecera titulo="Tiendas" /><SinPermiso /></>;
  const { tienda } = datos, raiz = `/tiendas/${tienda.id}`;
  return (
    <>
      <Cabecera titulo={tienda.name} sub={`${TIPOS[tienda.kind].nombre} · ${nombreDePais(tienda.country)}`}>
        <Pildora tono={ESTADOS[tienda.status].tono} punto>{ESTADOS[tienda.status].nombre}</Pildora>
      </Cabecera>
      <Apartados nombre="Apartados de la tienda" enlaces={[{ ruta: raiz, nombre: "General" }, { ruta: raiz + "/impuestos", nombre: "Impuestos" }, { ruta: raiz + "/pagos", nombre: "Pagos" }, { ruta: raiz + "/envios", nombre: "Envíos" }, { ruta: raiz + "/aspecto", nombre: "Aspecto" }, { ruta: raiz + "/paginas", nombre: "Páginas" }, { ruta: raiz + "/menus", nombre: "Menús" }, { ruta: raiz + "/traducciones", nombre: "Traducciones" }, { ruta: raiz + "/dominios", nombre: "Dominios" }, { ruta: raiz + "/traer", nombre: "Traer de otra tienda" }]} />
      {tienda.status === "archived" ? <Alerta tono="aviso">Esta tienda está archivada: se puede consultar, pero no cambiar. Para volver a usarla, recupérala en el apartado General.</Alerta> : null}
      {children}
    </>
  );
}
