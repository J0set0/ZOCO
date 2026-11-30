import { BarraDeTienda } from "../../../componentes/BarraDeTienda";
import type { Tienda } from "../../../componentes/tiendas";

export function BarraDeClientes({ tiendas, tienda }: { tiendas: Tienda[]; tienda: Tienda }) {
  return <BarraDeTienda tiendas={tiendas} tienda={tienda} nombre="Apartados de clientes" enlaces={[{ ruta: "/clientes", nombre: "Clientes" }, { ruta: "/clientes/grupos", nombre: "Grupos" }]} />;
}
