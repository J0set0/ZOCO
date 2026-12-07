// Nombres en español de los permisos y de las acciones del registro de actividad.
export const GRUPOS_DE_PERMISOS: { nombre: string; claves: string[] }[] = [
  { nombre: "Organización", claves: ["organizacion.administrar", "usuarios.gestionar", "claves_api.gestionar", "auditoria.ver", "seguridad.ver"] },
  { nombre: "Tiendas", claves: ["tiendas.ver", "tiendas.gestionar", "tiendas.publicar", "diseno.editar"] },
  { nombre: "Catálogo y existencias", claves: ["productos.ver", "productos.gestionar", "existencias.ver", "existencias.gestionar", "compras.gestionar", "descuentos.gestionar", "datos.importar"] },
  { nombre: "Clientes", claves: ["clientes.ver", "clientes.gestionar", "clientes.exportar"] },
  { nombre: "Pedidos y pagos", claves: ["pedidos.ver", "pedidos.gestionar", "pagos.ver", "pagos.reembolsar", "facturas.emitir"] },
  { nombre: "Cifras", claves: ["analitica.ver", "informes.gestionar", "alertas.gestionar"] },
  { nombre: "IA", claves: ["ia.usar", "ia.gestionar"] },
];

const ACCIONES: Record<string, string> = {
  "organizacion.crear": "Creó la organización", "organizacion.cambiar": "Cambió los datos de la organización",
  "sistema.actualizar": "Pidió actualizar ZOCO a la última versión",
  "persona.cambiar": "Cambió el rol de una persona", "persona.quitar": "Quitó a una persona de la organización",
  "invitacion.crear": "Invitó a una persona", "invitacion.anular": "Anuló una invitación", "invitacion.aceptar": "Aceptó su invitación",
  "rol.crear": "Creó un rol", "rol.cambiar": "Cambió un rol", "rol.borrar": "Borró un rol",
  "clave_api.crear": "Creó una clave de la API", "clave_api.anular": "Anuló una clave de la API",
  "tienda.crear": "Creó una tienda", "tienda.cambiar": "Cambió una tienda", "tienda.duplicar": "Duplicó una tienda", "tienda.archivar": "Archivó una tienda", "tienda.recuperar": "Recuperó una tienda",
  "tienda.configurar": "Cambió la configuración de una tienda",
  "impuesto.crear": "Añadió un impuesto", "impuesto.cambiar": "Cambió un impuesto", "impuesto.borrar": "Borró un impuesto",
  "forma_de_pago.crear": "Añadió una forma de pago", "forma_de_pago.cambiar": "Cambió una forma de pago", "forma_de_pago.borrar": "Quitó una forma de pago",
  "producto.crear": "Creó un producto", "producto.cambiar": "Cambió un producto", "producto.archivar": "Archivó un producto", "producto.borrar": "Borró un producto", "producto.duplicar": "Duplicó un producto", "producto.pack": "Cambió lo que lleva un pack",
  "variante.crear": "Añadió una variante", "variante.cambiar": "Cambió una variante", "variante.borrar": "Borró una variante", "precio.cambiar": "Cambió un precio",
  "categoria.crear": "Creó una categoría", "categoria.cambiar": "Cambió una categoría", "categoria.borrar": "Borró una categoría",
  "caracteristica.crear": "Creó una característica", "caracteristica.cambiar": "Cambió una característica", "caracteristica.borrar": "Borró una característica",
  "existencias.ajustar": "Ajustó existencias", "existencias.traspasar": "Traspasó existencias entre almacenes", "existencias.aviso": "Cambió un aviso de pocas existencias",
  "almacen.crear": "Creó un almacén", "almacen.cambiar": "Cambió un almacén", "almacen.borrar": "Borró un almacén",
  "proveedor.crear": "Dio de alta a un proveedor", "proveedor.cambiar": "Cambió los datos de un proveedor", "proveedor.borrar": "Borró un proveedor", "proveedor.asignar": "Cambió los proveedores de una variante",
  "pedido.crear": "Creó un pedido a mano", "pedido.cobrar": "Dio por cobrado un pedido", "pedido.cancelar": "Canceló un pedido", "pedido.enviar": "Dio salida a un pedido", "pedido.devolver": "Apuntó la devolución del dinero de un pedido", "pedido.devolucion": "Apuntó una devolución de género",
  "compra.crear": "Creó un pedido de compra", "compra.cambiar": "Cambió un pedido de compra", "compra.enviar": "Dio por enviado un pedido de compra", "compra.recibir": "Apuntó género recibido de un pedido de compra", "compra.borrar": "Borró un pedido de compra en borrador", "compra.cancelar": "Canceló un pedido de compra",
  "cliente.crear": "Dio de alta a un cliente", "cliente.cambiar": "Cambió los datos de un cliente", "cliente.permiso": "Apuntó un permiso de un cliente", "cliente.exportar": "Sacó los datos de un cliente", "cliente.olvidar": "Borró los datos personales de un cliente",
  "grupo.crear": "Creó un grupo de clientes", "grupo.cambiar": "Cambió un grupo de clientes", "grupo.borrar": "Borró un grupo de clientes",
  "envio.crear": "Añadió un envío", "envio.cambiar": "Cambió un envío", "envio.borrar": "Borró un envío",
  "pedido.envio.cambiar": "Cambió un envío de un pedido", "factura.emitir": "Emitió una factura", "factura.rectificar": "Emitió una factura rectificativa", "organizacion.facturacion": "Cambió los datos fiscales",
  "archivo.subir": "Subió un archivo", "archivo.borrar": "Borró un archivo", "datos.exportar": "Exportó datos a CSV", "datos.importar": "Importó datos desde CSV", "datos.importar.parar": "Paró una importación",
  "descarga.enlace": "Sacó un enlace de descarga nuevo", "descarga.dar": "Dio más descargas", "descarga.ampliar": "Dio más días para descargar",
  "producto.foto.anadir": "Añadió una foto a un producto", "producto.foto.cambiar": "Cambió una foto de un producto", "producto.foto.ordenar": "Ordenó las fotos de un producto", "producto.foto.quitar": "Quitó una foto de un producto",
  "producto.descarga.fijar": "Puso el archivo que se descarga de un producto", "producto.descarga.quitar": "Quitó el archivo que se descarga de un producto",
  "tienda.publicar": "Publicó una tienda", "tienda.retirar": "Retiró una tienda de internet", "tienda.vista_previa": "Sacó un enlace de vista previa", "tienda.vista_previa.anular": "Anuló los enlaces de vista previa",
  "tema.crear": "Creó un tema", "tema.cambiar": "Cambió el aspecto de una tienda", "tema.activar": "Cambió la plantilla de una tienda", "tema.borrar": "Borró un tema",
  "tema.actualizar_de_plantilla": "Actualizó el tema de una tienda desde la biblioteca",
  "plantilla.crear": "Guardó una plantilla en la biblioteca", "plantilla.cambiar": "Cambió el nombre de una plantilla", "plantilla.version": "Guardó una versión nueva de una plantilla",
  "plantilla.restaurar": "Volvió a una versión anterior de una plantilla", "plantilla.duplicar": "Duplicó una plantilla", "plantilla.borrar": "Borró una plantilla de la biblioteca",
  "plantilla.importar": "Importó una plantilla de un archivo", "plantilla.exportar": "Descargó una plantilla de la biblioteca",
  "ia.parar": "Paró la IA de la organización", "ia.reanudar": "Reanudó la IA de la organización", "ia.cambiar": "Cambió el tope de gasto de la IA", "ia.agente.cambiar": "Cambió un agente de IA",
  "ia.propuesta.aprobar": "Aprobó una propuesta de la IA", "ia.propuesta.descartar": "Descartó una propuesta de la IA",
  "pagina.crear": "Creó una página", "pagina.cambiar": "Cambió los datos de una página", "pagina.publicar": "Publicó una página", "pagina.retirar": "Retiró una página", "pagina.recuperar": "Recuperó una versión de una página", "pagina.borrar": "Borró una página",
  "descuento.crear": "Creó un descuento", "descuento.cambiar": "Cambió un descuento", "descuento.pausar": "Pausó un descuento", "descuento.activar": "Activó un descuento", "descuento.borrar": "Borró un descuento",
  "dominio.crear": "Añadió un dominio", "dominio.verificar": "Comprobó un dominio", "dominio.principal": "Cambió el dominio principal", "dominio.borrar": "Quitó un dominio",
  "menu.cambiar": "Cambió un menú de la tienda", "menu.quitar": "Volvió al menú de siempre de la tienda",
};
/** Una acción del registro contada como una frase. Si no se conoce, se enseña tal cual: mejor eso que esconderla. */
export const aFrase = (accion: string): string => ACCIONES[accion] ?? accion;

export const GRUPOS_DE_ACCIONES: { valor: string; nombre: string }[] = [
  { valor: "", nombre: "Toda la actividad" }, { valor: "persona.", nombre: "Personas" }, { valor: "invitacion.", nombre: "Invitaciones" },
  { valor: "rol.", nombre: "Roles" }, { valor: "clave_api.", nombre: "Claves de la API" }, { valor: "organizacion.", nombre: "Organización" }, { valor: "tienda.", nombre: "Tiendas" }, { valor: "producto.", nombre: "Productos" }, { valor: "precio.", nombre: "Precios" }, { valor: "existencias.", nombre: "Existencias" }, { valor: "compra.", nombre: "Compras" }, { valor: "proveedor.", nombre: "Proveedores" }, { valor: "pedido.", nombre: "Pedidos" }, { valor: "cliente.", nombre: "Clientes" }, { valor: "impuesto.", nombre: "Impuestos" }, { valor: "forma_de_pago.", nombre: "Pagos" }, { valor: "envio.", nombre: "Envíos" }, { valor: "factura.", nombre: "Facturas" }, { valor: "tema.", nombre: "Aspecto" }, { valor: "plantilla.", nombre: "Plantillas" }, { valor: "pagina.", nombre: "Páginas" }, { valor: "menu.", nombre: "Menús" }, { valor: "descuento.", nombre: "Descuentos" }, { valor: "ia.", nombre: "IA" },
];
