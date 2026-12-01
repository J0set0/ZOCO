// Los órdenes posibles de la colección, con su nombre. Los usan el servidor (para pedir la lista) y el desplegable.
export const ORDENES = [
  { valor: "destacados", nombre: "Destacados" }, { valor: "novedades", nombre: "Lo último" },
  { valor: "precio_asc", nombre: "Precio, de menos a más" }, { valor: "precio_desc", nombre: "Precio, de más a menos" }, { valor: "nombre", nombre: "Por nombre" },
] as const;
