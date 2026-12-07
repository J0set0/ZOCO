# Hoja de ruta

| Fase | Contenido | Estado |
| --- | --- | --- |
| 0 | Descubrimiento y arquitectura | Cerrada el 30 nov 2026 |
| 1 | Comercio básico: acceso, organizaciones, tiendas, productos, existencias, clientes, pedidos y pagos. Importar y exportar datos por CSV | Hecha, salvo VeriFactu (1.8e), que va más adelante |
| 2 | Tienda pública: motor, temas, constructor visual, formato de plantillas, dominios y publicación. Cupones, packs, tarjetas regalo y traducciones | Hecha |
| 3 | Centro de mando: panel global, analítica, comparativas y alertas | Hecha (3.1 y 3.2). Que la IA explique las alertas es de la fase 5 |
| 4 | Plantillas inteligentes: biblioteca, importadores, conversión, versiones y asignación. Traer una tienda entera desde Shopify, WooCommerce o PrestaShop | Hecha (4.1, 4.2 y 4.3). Probada con archivos hechos aquí con la forma de los de verdad: falta probarla con un tema y unas exportaciones reales tuyas. Que la IA adapte plantillas es de la fase 5 |
| 5 | Inteligencia: agente director, registro de agentes, memoria, investigación y constructor por IA. Asistente de IA en cada pantalla | En parte: el asistente, el director, las propuestas, los frenos (5.1), la memoria, el agente de diseño y el aspecto por IA (5.2) están hechos. Falta la investigación de producto y de mercado (5.3) |
| 6 | Comercio autónomo: conversión, pruebas A/B, precios, previsión y motor de límites | Pendiente |
| 7 | Funciones avanzadas: marketing, SEO, clientes, integraciones. Reseñas, ventanas emergentes, fidelización y blog. Suscripciones y venta a empresas | Pendiente |
| 8 | Producción: auditoría, rendimiento, copias, vigilancia y despliegue | En parte: la instalación en un servidor está hecha (8.1). Falta lo demás |

## Fase 0, por entregas

| Entrega | Contenido | Estado |
| --- | --- | --- |
| 0.1 | Esqueleto, primer esquema con separación entre organizaciones, formato de plantillas, servicios y documentación | Hecha |
| 0.2 | Maqueta navegable del centro de mando para elegir el aspecto | Hecha, pendiente de tu elección |
| 0.3 | Maqueta rehecha con el aspecto de la referencia y adaptada a producto físico y digital | Hecha, pendiente de tu visto bueno |
| 0.4 | Maqueta rehecha como réplica de la imagen de referencia | Hecha, pendiente de tu visto bueno |
| 0.5 | Sistema de diseño (piezas comunes) en el panel real y tipo de producto de cada tienda en la base de datos | Hecha |
| 0.6 | Diseño completo de la base de datos de las fases 1 a 3 y de la API, con lo tomado de Amboras. Asistente de IA en la maqueta | Hecha |

## Fase 1, por entregas

| Entrega | Contenido | Estado |
| --- | --- | --- |
| 1.1 | Las tablas de la fase 1 en la base de datos real, cliente con tipos y copia y restauración probadas | Hecha |
| 1.2 | Entrada al programa: contraseñas, sesiones, doble paso, límite de intentos y pantallas de entrada | Hecha |
| 1.3 | Organización: personas, invitaciones, roles, claves de la API y registro de actividad | Hecha |
| 1.4 | Tiendas: crear, cambiar, duplicar, archivar y configurar (impuestos, pagos, envíos) | Hecha |
| 1.5 | Catálogo: productos, variantes, precios, categorías y características | Hecha |
| 1.5b | Archivos: fotos de producto y archivos que se descargan al comprar, con sus enlaces de descarga | Hecha |
| 1.6 | Existencias: almacenes, ajustes, traspasos, movimientos y aviso de pocas unidades | Hecha |
| 1.6b | Compras: proveedores y pedidos de compra que dan entrada al género | Hecha |
| 1.7 | Clientes: datos, direcciones, grupos, permisos, llevarse sus datos y derecho al olvido | Hecha |
| 1.8a | Pedidos a mano: apuntarlos, apartar el género, cobrar (de prueba o confirmando una transferencia), darles salida, devolver el dinero y cancelar | Hecha |
| 1.8b | Gastos de envío en los pedidos y devoluciones de lo ya entregado (género y dinero) | Hecha |
| 1.8c | Facturas: datos fiscales, factura al cobrar, rectificativas y documento imprimible | Hecha |
| 1.8d | Envíos por partes: cada paquete con lo suyo, su seguimiento y su estado | Hecha |
| 1.8e | VeriFactu: firma, código QR y envío de las facturas a Hacienda (obligatorio desde el 6 de octubre de 2028, según el Real Decreto-ley 43/2026) | Más adelante |
| 1.9a | Exportar productos, clientes y pedidos a CSV (para Excel o estándar) | Hecha |
| 1.9b | Importar productos y clientes desde CSV (también desde un CSV de Shopify) | Hecha |

## Fase 2, por entregas

| Entrega | Contenido | Estado |
| --- | --- | --- |
| 2.0 | Maqueta navegable de las ocho plantillas de la tienda | Hecha |
| 2.1 | Publicar la tienda y lo que ve el público: datos de la tienda, categorías, productos a la venta y sus fotos | Hecha |
| 2.2 | Carrito y compra: carrito sin entrar, envíos, pagar por transferencia o contra reembolso y ver el pedido con su enlace | Hecha |
| 2.2b | Pago en línea: tarjeta con Stripe o Redsys y pago desde el banco con GoCardless; cada tienda conecta el suyo. Probado contra simuladores, falta probarlo con cuentas de verdad | Hecha (sin probar con los proveedores de verdad) |
| 2.3 | El motor de la tienda: una aplicación aparte que pinta la tienda con su plantilla y datos reales (primera plantilla: Lujo sereno) | Hecha |
| 2.4 | Las otras siete plantillas en el motor, y elegir la plantilla de cada tienda en el panel | Hecha |
| 2.5 | Temas, páginas, menús, versiones y enlace privado de vista previa, desde el panel | Hecha |
| 2.6 | Constructor visual: cambiar secciones, textos, fotos, colores y letras viendo la tienda al lado, con borrador y «Publicar» | Hecha |
| 2.7 | Dominios propios con su certificado | Hecha (falta probarla con un dominio y un servidor de verdad) |
| 2.8 | Descuentos y cupones | Hecha |
| 2.9 | Tarjetas regalo: se venden en la tienda y también se dan desde el panel | Hecha (sin IVA al venderla, IVA al canjearla; pendiente de que lo confirme el gestor) |
| 2.10 | Packs de productos | Hecha |
| 2.11 | Traducciones: la tienda en varios idiomas. La IA propone y quien lleva la tienda revisa; inglés de serie para botones, avisos y correos | Hecha (la IA, probada solo contra un simulador) |
| 2.12 | Cuentas de cliente en la tienda: entrar con código por correo o con contraseña, sus pedidos y sus descargas | Hecha |

## Fase 3, por entregas

| Entrega | Contenido | Estado |
| --- | --- | --- |
| 3.1 | Inicio con cifras de verdad: ventas de hoy y del mes, lo que hay por hacer, los últimos pedidos, las ventas de 30 días y las de cada tienda | Hecha |
| 3.2 | Analítica: visitas, conversión, margen, comparativas entre tiendas y periodos, y alertas | Hecha y probada (pantalla «Análisis»; los avisos son reglas fijas: que la IA los explique es de la fase 5) |

## Fase 4, por entregas

| Entrega | Contenido | Estado |
| --- | --- | --- |
| 4.1 | Biblioteca de plantillas: guardar el aspecto de una tienda con nombre, versiones, duplicar, ponerla en varias tiendas y verla antes de activarla | Hecha y probada |
| 4.2 | Importar y exportar plantillas: una de ZOCO, un tema de Shopify en ZIP o una web o proyecto en ZIP. Se convierte el aspecto; el código no se ejecuta | Hecha y probada (con archivos hechos aquí con la forma de los de verdad; falta probar con un tema real tuyo) |
| 4.3 | Traer una tienda entera desde Shopify, WooCommerce o PrestaShop: productos con sus variantes, categorías, existencias, clientes y fotos, con una guía paso a paso en cada tienda | Hecha y probada (con archivos hechos aquí con las mismas columnas que los de verdad; falta probar con exportaciones reales tuyas). No se traen pedidos, cupones, opiniones, páginas ni contraseñas |

## Fase 5, por entregas

| Entrega | Contenido | Estado |
| --- | --- | --- |
| 5.1 | El asistente de IA en cada pantalla, el agente director con sus herramientas (mirar cifras, productos, pedidos y existencias), propuestas que se aprueban o se descartan (textos de un producto), frenos (parada, tope de gasto, límites por pregunta) y Configuración › IA | Hecha y probada con una IA de mentira que sigue un guion. Falta probarla con una clave de Anthropic de verdad |
| 5.2 | Memoria de la IA (notas que se ven y se borran), un agente de diseño al que el director le encarga el aspecto de una tienda, y el aspecto como propuesta: colores, letras, botones y textos de la portada, que al aprobarse queda en la biblioteca y en la tienda sin activar | Hecha y probada con una IA de mentira. Falta probarla con una clave de Anthropic de verdad |
| 5.3 | Investigación de producto y de mercado (buscar fuera de la tienda), más especialistas y que la IA monte secciones de la portada | Pendiente. La investigación necesita la búsqueda en internet de Anthropic, que no se puede probar sin una clave |

## Fase 8, por entregas

| Entrega | Contenido | Estado |
| --- | --- | --- |
| 8.1 | Instalación en un servidor con una orden: https, arranque automático, copia de cada noche, restaurar, actualizar y cabeceras de seguridad del panel | Hecha y ensayada (falta instalarla en un servidor de verdad) |
| 8.1b | Actualizar desde el panel: Configuración › Actualizaciones mira en GitHub si hay versión nueva y la pone con un botón; copia antes y vuelta atrás sola si falla | Hecha, ensayada y comprobada en el servidor el 7 dic 2026 (de la 0.5.0 a la 0.5.1 desde el móvil) |
| 8.1c | El programa en marcha no puede cambiar su propia carpeta ni las órdenes del administrador: dos usuarios (uno ejecuta, otro compila) y las órdenes del servidor en una carpeta del administrador | Hecha y ensayada con usuarios de verdad (falta verla en el servidor) |
| 8.2 | Auditoría de seguridad, rendimiento con mucha carga, vigilancia y avisos si algo se cae, copias fuera del servidor | Pendiente |
