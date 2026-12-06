// Los órdenes posibles de la colección, con su nombre. Los usan el servidor (para pedir la lista) y el desplegable.
import { n } from "./marcar";

export const ORDENES = [
  { valor: "destacados", nombre: n("Destacados") }, { valor: "novedades", nombre: n("Lo último") },
  { valor: "precio_asc", nombre: n("Precio, de menos a más") }, { valor: "precio_desc", nombre: n("Precio, de más a menos") }, { valor: "nombre", nombre: n("Por nombre") },
] as const;
