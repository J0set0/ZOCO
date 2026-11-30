# Pruebas

Se pasan todas con `pnpm probar`. Necesitan PostgreSQL y Redis arrancados (`pnpm servicios`).

| Parte | Qué comprueba | Pruebas |
| --- | --- | --- |
| Formato de plantillas | Validación, valores por defecto, enlaces, archivos, código escondido | 17 |
| Base de datos | Separación entre organizaciones, auditoría, roles y tipo de producto de la tienda; que la base de datos coincide con el esquema; copia y restauración reales; cliente con tipos (también con la base de datos en otra zona horaria); funciones de entrada al programa, de invitaciones y de claves de la API. Contra PostgreSQL real | 37 |
| Diseño de la base de datos (lo que falta de las fases 2 y 3, sobre la base de datos real) | Normas de todo el diseño, una compra completa, cupones, packs, tarjetas regalo, importaciones y entrada al programa, contra PostgreSQL real | 27 |
| API | Estado con servicios arrancados y caídos; claves, códigos y cifrado; la entrada al programa de principio a fin; envío de correo contra un servidor local; la organización (personas, invitaciones, roles propios, claves de la API, registro de actividad y separación entre organizaciones); las tiendas (creación según lo que venden, cambios, duplicado sin repetir, archivo, marca, idiomas, monedas, impuestos, formas de pago y envíos); el catálogo (categorías en árbol, características, productos, variantes, precios con historial, duplicado, archivo y borrado); las existencias (almacenes, ajustes, traspasos, movimientos que la aplicación no puede borrar y aviso de pocas unidades); los clientes (datos, direcciones, grupos, permisos que no se pueden cambiar, exportar y derecho al olvido); que todo lo construido está en el diseño. Contra PostgreSQL y Redis reales; los proveedores y los pedidos de compra (numeración, recibir por partes sin pasarse ni repetir, cancelar y borrar); los pedidos (precio, impuestos, numeración, género apartado, cobro de prueba y por transferencia, salida del género, devolución del dinero, gastos de envío con su impuesto, devoluciones de género, cancelar, permisos y qué queda al borrar los datos del cliente); las facturas (datos fiscales y NIF, factura al cobrar, rectificativas, numeración por tienda, que no se puedan tocar) | 117 |
| Diseño de la API (fases 1 a 3) | Contrato válido, permisos que existen, qué es público, operaciones que no se repiten, listas por páginas | 8 |
| Trabajador | Un trabajo se procesa; uno que falla se reintenta y se guarda | 2 |
| Panel | Instalación inicial, que sin entrar no se ve nada, las secciones, la configuración, la página de muestra, la dirección inexistente, las tipografías propias, que ningún enlace del menú esté muerto, la organización (renombrar, crear otra y pasar de una a otra), personas, roles, claves, actividad, aceptar una invitación, qué ve quien no tiene permiso, las tiendas (lista, asistente, apartados, tienda archivada y solo lectura), el catálogo (lista, ficha, categorías y características), las existencias, los clientes y qué pasa con la API caída; las compras (proveedores, pedidos por llegar, ficha y lo que entra en el almacén); los pedidos (lista, formulario, ficha con cobro e historial); las facturas (aviso de datos fiscales, lista y documento) | 26 |
| **Total** | | **234** |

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

Tampoco entra en `pnpm probar`. Arranca la API y el panel sobre una base de datos recién creada y hace, en cinco anchos de pantalla, lo que haría una persona: instalar, entrar, equivocarse, cambiar y recuperar la contraseña, activar el doble paso, entrar con un código, cerrar sesiones, invitar a una persona y aceptar la invitación, cambiar y quitar roles, crear y anular una clave de la API, filtrar la actividad, crear otra organización, pasar de una a otra, crear tiendas con el asistente (una física y una digital), cambiar sus datos, impuestos, formas de pago y envíos, duplicar, archivar y recuperar; crear características y categorías, dar de alta un producto físico y uno digital, añadir variantes, cambiar precios, duplicar, archivar, borrar y buscar; contar existencias, crear otro almacén, traspasar y poner un aviso; dar de alta a un proveedor, hacerle un pedido de compra, cambiarlo, darlo por enviado, recibirlo por partes, cancelar otro y borrar un borrador; apuntar un pedido a mano, cobrarlo por transferencia y confirmar el dinero, elegir su envío, poner los datos fiscales, emitir y abrir su factura (también tal como se imprime), darle salida con su seguimiento, apuntar una devolución, cobrar otro con el pago de prueba, devolver su dinero y cancelarlo, buscarlos y llegar a ellos desde la ficha del cliente; dar de alta a un cliente, cambiar sus permisos, añadirle una dirección y un grupo, descargar sus datos (el archivo se abre y se comprueba) y borrarlos; y salir. En cada pantalla y en cada estado mide y guarda una captura.

```bash
bash scripts/recorrido-panel.sh capturas-panel
```

Las pruebas crean y borran una base de datos llamada `zoco_prueba`. Nunca tocan la base de datos real.
