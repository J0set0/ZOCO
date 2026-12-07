// Las secciones del panel, en el orden del menú. «fase» dice cuándo se conecta cada una.
export interface Seccion {
  ruta: string;
  nombre: string;
  icono: string;
  titulo: string;
  vacio: string;
  detalle: string;
  fase: number;
  /** Ya tiene su pantalla de verdad: no pasa por la de «se conecta en la fase N». */
  hecha?: boolean;
}

export const SECCIONES: Seccion[] = [
  { ruta: "tiendas", nombre: "Tiendas", icono: "tienda", titulo: "Tiendas", vacio: "Aún no tienes tiendas", detalle: "Aquí crearás cada tienda y elegirás si vende productos físicos, digitales o los dos.", fase: 1, hecha: true },
  { ruta: "productos", nombre: "Productos", icono: "producto", titulo: "Productos", vacio: "Aún no hay productos", detalle: "Aquí darás de alta lo que se envía y lo que se descarga, con sus precios y existencias.", fase: 1, hecha: true },
  { ruta: "pedidos", nombre: "Pedidos", icono: "pedido", titulo: "Pedidos", vacio: "Aún no hay pedidos", detalle: "Aquí verás los pedidos de todas tus tiendas y su estado.", fase: 1, hecha: true },
  { ruta: "clientes", nombre: "Clientes", icono: "cliente", titulo: "Clientes", vacio: "Aún no hay clientes", detalle: "Cada tienda guardará sus clientes por separado.", fase: 1, hecha: true },
  { ruta: "marketing", nombre: "Marketing IA", icono: "marketing", titulo: "Marketing IA", vacio: "Aún no hay campañas", detalle: "Aquí la IA preparará campañas para que tú las apruebes.", fase: 7 },
  { ruta: "automatizaciones", nombre: "Automatizaciones", icono: "auto", titulo: "Automatizaciones IA", vacio: "Aún no hay automatizaciones", detalle: "Aquí activarás lo que la plataforma hace sola en cada tienda.", fase: 6 },
  { ruta: "analisis", nombre: "Análisis", icono: "analisis", titulo: "Análisis", vacio: "Aún no hay datos que analizar", detalle: "Aquí verás las visitas, la conversión, las ventas y el margen.", fase: 3, hecha: true },
  { ruta: "plantillas", nombre: "Plantillas", icono: "plantilla", titulo: "Plantillas", vacio: "Tu biblioteca está vacía", detalle: "Aquí guardarás, importarás y asignarás plantillas a tus tiendas.", fase: 4, hecha: true },
  { ruta: "apps", nombre: "Apps", icono: "apps", titulo: "Apps e integraciones", vacio: "Aún no hay apps conectadas", detalle: "Aquí conectarás pagos, envíos, anuncios y correo.", fase: 7 },
];
