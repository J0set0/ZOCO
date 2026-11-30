# Cambios

## 0.4.0 · en curso (fase 1)

- Facturas: datos fiscales de la organización (y de una tienda si los necesita), factura que sale sola al cobrar, rectificativas al devolver dinero, lista de facturas y documento imprimible. Las facturas no se pueden cambiar ni borrar.
- Migración 6: datos fiscales de la organización y de cada tienda, y motivo de las rectificativas.
- Pedidos: gastos de envío según la forma de envío de la tienda, y devoluciones de género ya entregado con su dinero.
- Pedidos: apuntarlos a mano, apartar el género, cobrar con el pago de prueba o confirmando una transferencia, darles salida (el género sale del almacén como venta), apuntar la devolución del dinero, cancelar, y verlos desde la ficha del cliente.
- Compras: proveedores y pedidos de compra en borrador, enviados, recibidos por partes o cancelados; lo recibido entra en el almacén.
- El aviso de error de un campo se quita al corregirlo. Las tablas se leen bien en portátiles pequeños.
- Clientes: lista con buscador y filtro por grupo, alta, ficha con datos, permisos con historial, direcciones y grupos, descarga de todos sus datos y borrado de sus datos personales.
- Existencias: almacenes, recuento y ajustes, traspasos entre almacenes, registro de entradas y salidas y aviso de que quedan pocas unidades.
- Catálogo: lista de productos con buscador, alta de producto, ficha con variantes y precios (con historial), categorías en árbol y características (talla, color…).
- Tiendas: asistente de creación en cuatro pasos adaptado a lo que vende cada tienda; lista con buscador y archivadas; datos, idiomas y monedas, contacto, impuestos, formas de pago y envíos de cada tienda; duplicar, archivar y recuperar.
- La portada enseña las tiendas que hay y cuántas están publicadas.
- El panel hace menos peticiones a la API por pantalla.
- Migraciones 3, 4 y 5: las 61 tablas de la fase 1, la entrada al programa, las invitaciones y las claves de la API. La base de datos tiene 71 tablas.
- Entrada al programa: instalación inicial con código, contraseñas, sesiones, doble paso con códigos de rescate, límite de intentos y recuperación por correo.
- Organización: cambiar su nombre, crear más y pasar de una a otra; personas e invitaciones; roles propios; claves de la API; registro de actividad.
- Panel: pantallas de instalar, entrar, recuperar, restablecer, aceptar una invitación y Configuración con seis apartados.
- Recorrido del panel con un navegador de verdad (`scripts/recorrido-panel.sh`).

## 0.3.0 · 30 nov 2026

- Diseño de la base de datos de las fases 1 a 3: 87 tablas nuevas, probado sobre PostgreSQL.
- Diseño de la API de las fases 1 a 3: 280 direcciones en formato OpenAPI 3.1.
- Lo tomado de Amboras entra en el plan: asistente de IA en cada pantalla, traer datos de otra tienda, cupones, packs, tarjetas regalo, traducciones, reseñas, fidelización, blog, suscripciones y venta a empresas.
- Maqueta 0.6: asistente de IA en todas las pantallas.
- Panel: las dos columnas y las cuatro cifras en fila pasan a pantallas de 1.300 px o más.
- El control de diseño mide también en 1.100 px.

## 0.2.0 · 30 nov 2026

- Panel con el aspecto aprobado en la maqueta: menú lateral oscuro, barra inferior en móvil, tarjetas, cifras, píldoras, listas, pestañas, interruptores, gráfico de áreas y estados vacíos.
- Diez secciones en el menú, cada una con su pantalla; página de muestra con todas las piezas (`/muestra`) y página de «no encontrado».
- Tipografías servidas desde el propio panel.
- Migración 2: tipo de producto de cada tienda (físicos, dropshipping, digitales, o físicos y digitales).
- El control de diseño también mide el panel real.

## 0.1.0 · 29 nov 2026

- Primer esqueleto del proyecto.
- Migración 1: organizaciones, usuarios, roles, permisos, pertenencias, tiendas, dominios, ajustes y auditoría, con separación entre organizaciones.
- Formato propio de plantillas 1.0 con validador y esquema JSON.
- API con comprobación de estado y documentación automática.
- Trabajador de tareas en segundo plano con reintentos.
- Panel inicial con el estado de los servicios.
