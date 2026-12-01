# Pruebas

Se pasan todas con `pnpm probar`. Necesitan PostgreSQL y Redis arrancados (`pnpm servicios`).

| Parte | Qué comprueba | Pruebas |
| --- | --- | --- |
| Formato de plantillas | Validación, valores por defecto, enlaces, archivos, código escondido | 17 |
| Base de datos | Separación entre organizaciones, auditoría, roles y tipo de producto de la tienda; que la base de datos coincide con el esquema; copia y restauración reales; cliente con tipos (también con la base de datos en otra zona horaria); funciones de entrada al programa, de invitaciones y de claves de la API. Contra PostgreSQL real | 37 |
| Diseño de la base de datos (lo que falta de las fases 2 y 3, sobre la base de datos real) | Normas de todo el diseño, una compra completa, cupones, packs, tarjetas regalo, importaciones y entrada al programa, contra PostgreSQL real | 27 |
| API | Estado con servicios arrancados y caídos; claves, códigos y cifrado; la entrada al programa de principio a fin; envío de correo contra un servidor local; la organización (personas, invitaciones, roles propios, claves de la API, registro de actividad y separación entre organizaciones); las tiendas (creación según lo que venden, cambios, duplicado sin repetir, archivo, marca, idiomas, monedas, impuestos, formas de pago y envíos); el catálogo (categorías en árbol, características, productos, variantes, precios con historial, duplicado, archivo y borrado); las existencias (almacenes, ajustes, traspasos, movimientos que la aplicación no puede borrar y aviso de pocas unidades); los clientes (datos, direcciones, grupos, permisos que no se pueden cambiar, exportar y derecho al olvido); que todo lo construido está en el diseño. Contra PostgreSQL y Redis reales; los proveedores y los pedidos de compra (numeración, recibir por partes sin pasarse ni repetir, cancelar y borrar); los pedidos (precio, impuestos, numeración, género apartado, cobro de prueba y por transferencia, salida del género, devolución del dinero, gastos de envío con su impuesto, devoluciones de género, cancelar, permisos y qué queda al borrar los datos del cliente); las facturas (datos fiscales y NIF, factura al cobrar, rectificativas, numeración por tienda, que no se puedan tocar); los archivos (subida comprobada por su contenido, programas disfrazados, tamaños, cada organización lo suyo, fotos de producto, archivo de descarga, enlaces con límite, caducidad, enlace nuevo y anulación, y el almacén S3 contra un servidor S3 de pruebas); exportar y leer CSV (formato para Excel y estándar, fórmulas que no se ejecutan, permisos, otra organización, repetir la misma petición, caducidad, comillas, saltos de línea y archivos del Excel antiguo); importar CSV (comprobar sin guardar, de una tienda a otra, el formato de Shopify, filas con errores, clientes con su permiso de correos, archivos que no valen, permisos, parar a medias); los envíos por partes (qué sale en cada paquete, lo apartado que se gasta según sale, no pasarse, solo devolver lo que ha salido, el estado y el seguimiento de cada paquete, otra organización); lo que ve el público (que una tienda sin publicar no se ve, qué le falta para publicarla, precios con IVA, que no salga nada interno, categorías, búsqueda y orden, la ficha con sus variantes, las fotos, los permisos para publicar y retirar, otra organización); el carrito y la compra (claves que no se adivinan, juntar y cambiar líneas, no pasar de lo que queda, precios de ahora, envíos por país y gratis desde un importe, pagar por transferencia y contra reembolso con su recargo, total que ha cambiado, repetir sin pagar dos veces, cliente nuevo o que ya existía, dos compras a la vez por lo último, el enlace del pedido, otra organización); los temas (las ocho plantillas, crear, activar y borrar, uno solo activo también en la base de datos, lo que ve el público, permisos, otra organización) | 155 |
| Diseño de la API (fases 1 a 3) | Contrato válido, permisos que existen, qué es público, operaciones que no se repiten, listas por páginas | 8 |
| Trabajador | Un trabajo se procesa; uno que falla se reintenta y se guarda | 2 |
| Panel | Instalación inicial, que sin entrar no se ve nada, las secciones, la configuración, la página de muestra, la dirección inexistente, las tipografías propias, que ningún enlace del menú esté muerto, la organización (renombrar, crear otra y pasar de una a otra), personas, roles, claves, actividad, aceptar una invitación, qué ve quien no tiene permiso, las tiendas (lista, asistente, apartados, tienda archivada y solo lectura), el catálogo (lista, ficha, categorías y características), las existencias, los clientes y qué pasa con la API caída; las compras (proveedores, pedidos por llegar, ficha y lo que entra en el almacén); los pedidos (lista, formulario, ficha con cobro e historial, y un pedido que sale en dos paquetes); las facturas (aviso de datos fiscales, lista y documento); las fotos y las descargas (subir a través del panel, portada en la lista, enlace de descarga sin entrar); exportar e importar (los botones y el archivo a través del panel) | 28 |
| Tienda pública | Que la plantilla pasa el validador, que el motor sabe pintar todas sus secciones, que están todas las páginas y que sus colores se leen bien | 4 |
| **Total** | | **278** |

Para usar otra base de datos u otro Redis en las pruebas:

```bash
ZOCO_PRUEBAS_ADMIN_URL=postgresql://usuario:clave@servidor:5432/postgres \
ZOCO_PRUEBAS_REDIS_URL=redis://servidor:6379 pnpm probar
```

## Control de diseño

No entra en `pnpm probar`: necesita un navegador (Playwright para Python). Mide cada pantalla en 360, 390, 768, 1100 y 1440 px y guarda capturas. Con `ZOCO_ANCHOS=1600x900` se repasa otro ancho.

```bash
python3 scripts/control-diseno.py docs/maqueta/index.html capturas-maqueta
```

## Recorrido del panel con un navegador de verdad

Tampoco entra en `pnpm probar`. Arranca la API y el panel sobre una base de datos recién creada y hace, en cinco anchos de pantalla, lo que haría una persona: instalar, entrar, equivocarse, cambiar y recuperar la contraseña, activar el doble paso, entrar con un código, cerrar sesiones, invitar a una persona y aceptar la invitación, cambiar y quitar roles, crear y anular una clave de la API, filtrar la actividad, crear otra organización, pasar de una a otra, crear tiendas con el asistente (una física y una digital), cambiar sus datos, impuestos, formas de pago y envíos, duplicar, archivar y recuperar; ver qué le falta a una tienda para publicarla; crear características y categorías, dar de alta un producto físico y uno digital, subirle fotos (y ver cómo se rechaza un programa disfrazado de foto), ordenarlas, describirlas y quitar una, ponerle al digital su archivo de descarga, añadir variantes, cambiar precios, duplicar, archivar, borrar y buscar; contar existencias, crear otro almacén, traspasar y poner un aviso; dar de alta a un proveedor, hacerle un pedido de compra, cambiarlo, darlo por enviado, recibirlo por partes, cancelar otro y borrar un borrador; apuntar un pedido a mano, cobrarlo por transferencia y confirmar el dinero, elegir su envío, poner los datos fiscales, emitir y abrir su factura (también tal como se imprime), darle salida con su seguimiento, apuntar una devolución, publicar la tienda cuando ya tiene todo, comprobar que quien no ha entrado ve sus productos, comprar desde fuera por transferencia, ver ese pedido en el panel y cancelarlo, y retirar la tienda; dar salida a otro en dos paquetes (primero una parte, marcar entregado el primero y después el resto), cobrar otro con el pago de prueba, devolver su dinero y cancelarlo, cobrar un pedido digital, sacar su enlace, descargar sin entrar y darle más descargas, buscarlos y llegar a ellos desde la ficha del cliente; exportar productos y pedidos y abrir el archivo descargado; importar productos de un CSV de Shopify y clientes de uno de Excel; dar de alta a un cliente, cambiar sus permisos, añadirle una dirección y un grupo, descargar sus datos (el archivo se abre y se comprueba) y borrarlos; y salir. En cada pantalla y en cada estado mide y guarda una captura.

```bash
bash scripts/recorrido-panel.sh capturas-panel
```

## Recorrido de la tienda pública

Tampoco entra en `pnpm probar`. Arranca la API y la tienda sobre una base de datos recién creada, siembra una tienda de ejemplo publicada (Casa Albar, marca inventada, con las fotos dibujadas de la maqueta) y, en cinco anchos de pantalla, hace lo que haría quien compra: mirar la portada y el menú del móvil, ordenar y buscar en la colección (también sin resultados), entrar en una categoría y en un producto, cambiar de color y ver cómo cambia la foto, añadir a la cesta, intentar añadir algo agotado, sumar y quitar en la cesta, intentar pagar sin datos, ver el recargo del contra reembolso, hacer el pedido por transferencia, comprobar el correo con su enlace, abrir el pedido con ese enlace, leer el aviso legal y la privacidad, y llegar a un producto, una tienda y un pedido que no existen. En cada pantalla mide lo mismo que el control de diseño del panel y guarda una captura.

```bash
bash scripts/recorrido-tienda.sh capturas-tienda
```

Las pruebas crean y borran una base de datos llamada `zoco_prueba`. Nunca tocan la base de datos real.
