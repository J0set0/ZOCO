import { BarraDeTienda } from "../../../componentes/BarraDeTienda";
import type { Tienda } from "../../../componentes/tiendas";

/** Arriba de cada pantalla del catálogo: de qué tienda es (si hay más de una) y sus apartados. */
export function BarraDelCatalogo({ tiendas, tienda }: { tiendas: Tienda[]; tienda: Tienda }) {
  return <BarraDeTienda tiendas={tiendas} tienda={tienda} nombre="Apartados del catálogo"
    enlaces={[{ ruta: "/productos", nombre: "Productos" }, { ruta: "/productos/categorias", nombre: "Categorías" }, { ruta: "/productos/caracteristicas", nombre: "Características" }, { ruta: "/productos/existencias", nombre: "Existencias" }, { ruta: "/productos/compras", nombre: "Compras" }, { ruta: "/productos/descuentos", nombre: "Descuentos" }, { ruta: "/productos/tarjetas", nombre: "Tarjetas regalo" }]} />;
}
