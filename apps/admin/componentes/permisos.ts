// Nombres en español de los permisos y de las acciones del registro de actividad.
export const GRUPOS_DE_PERMISOS: { nombre: string; claves: string[] }[] = [
  { nombre: "Organización", claves: ["organizacion.administrar", "usuarios.gestionar", "claves_api.gestionar", "auditoria.ver", "seguridad.ver"] },
  { nombre: "Tiendas", claves: ["tiendas.ver", "tiendas.gestionar", "tiendas.publicar", "diseno.editar"] },
  { nombre: "Catálogo y existencias", claves: ["productos.ver", "productos.gestionar", "existencias.ver", "existencias.gestionar", "compras.gestionar", "descuentos.gestionar", "datos.importar"] },
  { nombre: "Clientes", claves: ["clientes.ver", "clientes.gestionar", "clientes.exportar"] },
  { nombre: "Pedidos y pagos", claves: ["pedidos.ver", "pedidos.gestionar", "pagos.ver", "pagos.reembolsar", "facturas.emitir"] },
  { nombre: "Cifras", claves: ["analitica.ver", "informes.gestionar", "alertas.gestionar"] },
];

const ACCIONES: Record<string, string> = {
  "organizacion.crear": "Creó la organización", "organizacion.cambiar": "Cambió los datos de la organización",
  "persona.cambiar": "Cambió el rol de una persona", "persona.quitar": "Quitó a una persona de la organización",
  "invitacion.crear": "Invitó a una persona", "invitacion.anular": "Anuló una invitación", "invitacion.aceptar": "Aceptó su invitación",
  "rol.crear": "Creó un rol", "rol.cambiar": "Cambió un rol", "rol.borrar": "Borró un rol",
  "clave_api.crear": "Creó una clave de la API", "clave_api.anular": "Anuló una clave de la API",
  "tienda.crear": "Creó una tienda", "tienda.cambiar": "Cambió una tienda", "tienda.duplicar": "Duplicó una tienda", "tienda.archivar": "Archivó una tienda", "tienda.recuperar": "Recuperó una tienda",
  "tienda.configurar": "Cambió la configuración de una tienda",
  "impuesto.crear": "Añadió un impuesto", "impuesto.cambiar": "Cambió un impuesto", "impuesto.borrar": "Borró un impuesto",
  "forma_de_pago.crear": "Añadió una forma de pago", "forma_de_pago.cambiar": "Cambió una forma de pago", "forma_de_pago.borrar": "Quitó una forma de pago",
  "envio.crear": "Añadió un envío", "envio.cambiar": "Cambió un envío", "envio.borrar": "Borró un envío",
};
/** Una acción del registro contada como una frase. Si no se conoce, se enseña tal cual: mejor eso que esconderla. */
export const aFrase = (accion: string): string => ACCIONES[accion] ?? accion;

export const GRUPOS_DE_ACCIONES: { valor: string; nombre: string }[] = [
  { valor: "", nombre: "Toda la actividad" }, { valor: "persona.", nombre: "Personas" }, { valor: "invitacion.", nombre: "Invitaciones" },
  { valor: "rol.", nombre: "Roles" }, { valor: "clave_api.", nombre: "Claves de la API" }, { valor: "organizacion.", nombre: "Organización" }, { valor: "tienda.", nombre: "Tiendas" }, { valor: "impuesto.", nombre: "Impuestos" }, { valor: "forma_de_pago.", nombre: "Pagos" }, { valor: "envio.", nombre: "Envíos" },
];
