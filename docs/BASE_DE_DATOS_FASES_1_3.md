# Base de datos · Diseño de las fases 1 a 3

Documento generado a partir de `packages/database/diseno/definicion.py`. Para cambiar el diseño se cambia ese archivo y se vuelve a generar.

**97 tablas nuevas** (61 en la fase 1, 19 en la fase 2, 9 en la fase 3), **27 listas cerradas** y **25 permisos nuevos**. Las 10 tablas que ya existen se mantienen; a tres se les añaden columnas.

**Construidas:** 85 de 97 (las de la fase 1 están en la base de datos real desde la migración 3). El resto sigue como diseño.

Las normas comunes (identificadores, fechas, dinero, separación) y cómo se ha comprobado están en `BASE_DE_DATOS.md`.

## Fase 1 · Comercio básico

| Tabla | Para qué sirve | De quién es | Borrado | Cambios | Estado |
| --- | --- | --- | --- | --- | --- |
| `sessions` | Sesiones abiertas de cada persona. Se guarda la huella de la clave de sesión, nunca la clave | De cada persona | Se borra | Sí | En la base de datos |
| `user_tokens` | Enlaces de un solo uso para cambiar la contraseña o confirmar el correo | Reservada: solo por funciones de acceso | Se borra | Sí | En la base de datos |
| `mfa_recovery_codes` | Códigos de rescate del doble paso, por si se pierde el móvil | De cada persona | Se borra | Sí | En la base de datos |
| `invitations` | Invitaciones a entrar en la organización, con el rol que tendrá la persona | De la organización o de una tienda | Se borra | Sí | En la base de datos |
| `api_keys` | Claves para conectar otros programas. Se guarda su huella y el principio, para reconocerla | De la organización o de una tienda | Se borra | Sí | En la base de datos |
| `security_events` | Sucesos de seguridad: entradas fallidas, bloqueos, cambios de contraseña, avisos falsos de pago | De la organización, o de nadie | No se borra | Solo se añade | En la base de datos |
| `idempotency_keys` | Recuerda las peticiones ya atendidas para que repetir una (un cobro, un pedido) no la haga dos veces | De la organización | Se borra | Sí | En la base de datos |
| `domain_events` | Lo que ha pasado (pedido pagado, producto creado) pendiente de avisar al resto del sistema | De la organización o de una tienda | Se borra | Sí | En la base de datos |
| `webhook_events` | Avisos recibidos del proveedor de pagos, para comprobar su firma y no atender dos veces el mismo | De la organización o de una tienda | Se borra | Sí | En la base de datos |
| `store_counters` | Contadores correlativos de cada tienda: número de pedido y de factura | De una tienda | Se borra | Sí | En la base de datos |
| `store_languages` | Idiomas de cada tienda | De una tienda | Se borra | Sí | En la base de datos |
| `store_currencies` | Monedas en las que vende cada tienda | De una tienda | Se borra | Sí | En la base de datos |
| `tax_classes` | Tipos de impuesto de la tienda: general, reducido, superreducido, exento | De una tienda | Se borra | Sí | En la base de datos |
| `tax_rates` | Porcentaje de cada tipo de impuesto según el país y la región de entrega | De una tienda | Se borra | Sí | En la base de datos |
| `payment_methods` | Formas de pago activadas. Las claves del proveedor no se guardan aquí: solo dónde están | De una tienda | Se borra | Sí | En la base de datos |
| `shipping_zones` | Zonas de envío: a qué países se envía | De una tienda | Se borra | Sí | En la base de datos |
| `shipping_methods` | Formas de envío de cada zona, con su precio y su plazo | De una tienda | Se borra | Sí | En la base de datos |
| `assets` | Archivos subidos: fotos, vídeos y lo que se descarga. Cada organización tiene su carpeta | De la organización o de una tienda | Se marca como borrado | Sí | En la base de datos |
| `product_categories` | Categorías de productos, que pueden ir unas dentro de otras | De una tienda | Se borra | Sí | En la base de datos |
| `products` | Los productos. Cada uno se envía o se descarga | De una tienda | Se marca como borrado | Sí | En la base de datos |
| `product_category_links` | En qué categorías está cada producto | De una tienda | Se borra | Sí | En la base de datos |
| `product_attributes` | Características que diferencian variantes: talla, color, formato | De una tienda | Se borra | Sí | En la base de datos |
| `product_attribute_values` | Valores de cada característica: M, L, rojo, PDF | De una tienda | Se borra | Sí | En la base de datos |
| `product_variants` | Variantes de cada producto: lo que de verdad se vende, con su referencia y su código de barras | De una tienda | Se marca como borrado | Sí | En la base de datos |
| `variant_attribute_values` | Qué valores tiene cada variante (talla M, color rojo) | De una tienda | Se borra | Sí | En la base de datos |
| `product_images` | Fotos y vídeos de cada producto, en su orden | De una tienda | Se borra | Sí | En la base de datos |
| `product_prices` | Precio, precio anterior y coste de cada variante en cada moneda, con su fecha de entrada en vigor | De una tienda | Se borra | Sí | En la base de datos |
| `product_relations` | Productos relacionados y sugerencias de venta | De una tienda | Se borra | Sí | En la base de datos |
| `digital_files` | El archivo que recibe quien compra una variante digital | De una tienda | Se borra | Sí | En la base de datos |
| `warehouses` | Almacenes de la organización | De la organización | Se marca como borrado | Sí | En la base de datos |
| `store_warehouses` | Qué almacenes usa cada tienda. Compartir existencias exige apuntarlo aquí | De una tienda | Se borra | Sí | En la base de datos |
| `stock_items` | Cuánto hay de cada variante en cada almacén, y cuánto está apartado | De una tienda | Se borra | Sí | En la base de datos |
| `stock_movements` | Cada entrada y salida de existencias, con su motivo | De una tienda | No se borra | Solo se añade | En la base de datos |
| `suppliers` | Proveedores, incluidos los de dropshipping | De la organización | Se marca como borrado | Sí | En la base de datos |
| `supplier_products` | Qué proveedor sirve cada variante, con su referencia y su coste | De una tienda | Se borra | Sí | En la base de datos |
| `purchase_orders` | Pedidos de compra a proveedores | De la organización | Se borra | Sí | En la base de datos |
| `purchase_order_items` | Líneas de cada pedido de compra | De la organización | Se borra | Sí | En la base de datos |
| `customers` | Clientes de cada tienda. Cada tienda guarda los suyos por separado | De una tienda | Se marca como borrado | Sí | En la base de datos |
| `customer_addresses` | Direcciones de envío y de facturación de cada cliente | De una tienda | Se borra | Sí | En la base de datos |
| `customer_segments` | Grupos de clientes, hechos a mano o con reglas | De una tienda | Se borra | Sí | En la base de datos |
| `customer_segment_members` | Qué clientes están en cada grupo | De una tienda | Se borra | Sí | En la base de datos |
| `customer_consents` | Cada permiso que da o retira un cliente (publicidad, condiciones), con su fecha y su origen | De una tienda | No se borra | Solo se añade | En la base de datos |
| `carts` | Carritos, también los de quien no ha entrado con su cuenta | De una tienda | Se borra | Sí | En la base de datos |
| `cart_items` | Lo que hay en cada carrito | De una tienda | Se borra | Sí | En la base de datos |
| `orders` | Los pedidos, con sus importes congelados en el momento de la compra | De una tienda | No se borra | Sí, pero no se borra | En la base de datos |
| `order_items` | Líneas de cada pedido, con el nombre, el precio y el coste de ese momento | De una tienda | Se borra | Sí | En la base de datos |
| `order_addresses` | Dirección de envío y de facturación de cada pedido, tal como eran al comprar | De una tienda | Se borra | Sí | En la base de datos |
| `order_status_history` | Cada cambio de estado de un pedido: quién lo hizo y cuándo | De una tienda | No se borra | Solo se añade | En la base de datos |
| `stock_reservations` | Existencias apartadas para un carrito o un pedido mientras se paga | De una tienda | Se borra | Sí | En la base de datos |
| `payments` | Cobros. Solo la referencia del proveedor y los cuatro últimos números: nunca la tarjeta ni su código | De una tienda | No se borra | Sí, pero no se borra | En la base de datos |
| `returns` | Devoluciones pedidas por los clientes | De una tienda | No se borra | Sí, pero no se borra | En la base de datos |
| `return_items` | Qué líneas del pedido se devuelven y si vuelven al almacén | De una tienda | Se borra | Sí | En la base de datos |
| `refunds` | Reembolsos de un cobro | De una tienda | No se borra | Sí, pero no se borra | En la base de datos |
| `shipments` | Envíos de cada pedido, desde un almacén propio o desde el proveedor de dropshipping | De una tienda | Se borra | Sí | En la base de datos |
| `shipment_items` | Qué líneas del pedido van en cada envío | De una tienda | Se borra | Sí | En la base de datos |
| `invoices` | Facturas y facturas rectificativas, con numeración correlativa. Una vez emitidas no se tocan | De una tienda | No se borra | Solo se añade | En la base de datos |
| `download_grants` | Permiso de descarga que recibe quien compra un producto digital | De una tienda | Se borra | Sí | En la base de datos |
| `import_jobs` | Cada importación de productos, clientes o pedidos desde un archivo o desde otra tienda, con su avance | De una tienda | Se borra | Sí | En la base de datos |
| `import_job_errors` | Las filas de una importación que no se han podido traer, con el motivo | De una tienda | Se borra | Sí | En la base de datos |
| `import_mappings` | Qué ficha de ZOCO corresponde a cada ficha de la tienda de origen, para no duplicar al repetir una importación | De una tienda | Se borra | Sí | En la base de datos |
| `export_jobs` | Cada exportación de datos a un archivo, que caduca a los pocos días | De la organización o de una tienda | Se borra | Sí | En la base de datos |

## Fase 2 · Tienda pública

| Tabla | Para qué sirve | De quién es | Borrado | Cambios | Estado |
| --- | --- | --- | --- | --- | --- |
| `bundle_items` | De qué variantes se compone un pack y cuántas unidades lleva de cada una | De una tienda | Se borra | Sí | En la base de datos |
| `discounts` | Descuentos: porcentaje, importe fijo, envío gratis o «lleva X y paga Y». Automáticos o con cupón | De una tienda | Se marca como borrado | Sí | En la base de datos |
| `discount_targets` | A qué productos o categorías se aplica un descuento. Sin filas, se aplica a todo el pedido | De una tienda | Se borra | Sí | En la base de datos |
| `coupons` | Códigos de cupón de un descuento | De una tienda | Se borra | Sí | En la base de datos |
| `discount_redemptions` | Cada vez que un pedido usa un descuento, con lo que ahorró | De una tienda | No se borra | Solo se añade | En la base de datos |
| `gift_cards` | Tarjetas regalo. Se guarda la huella del código y sus cuatro últimos caracteres, nunca el código | De una tienda | No se borra | Sí, pero no se borra | En la base de datos |
| `gift_card_transactions` | Cada carga y cada gasto de una tarjeta regalo | De una tienda | No se borra | Solo se añade | En la base de datos |
| `translations` | Traducciones de los textos de la tienda (productos, categorías, páginas, menús y textos fijos), propuestas por la IA o escritas a mano. Solo se enseñan en la tienda las revisadas, y mientras el original no cambie | De una tienda | Se borra | Sí | En la base de datos |
| `themes` | Temas de cada tienda: colores, tipografías y medidas. Solo uno está activo | De una tienda | Se borra | Sí | En la base de datos |
| `components` | Catálogo de piezas con las que se montan las páginas. Las de sistema las ven todas las organizaciones | De sistema y de cada organización | Se borra | Sí | Diseñada |
| `sections` | Secciones guardadas para reutilizar, como la cabecera y el pie | De una tienda | Se borra | Sí | Diseñada |
| `pages` | Páginas de cada tienda: portada, producto, categoría, carrito, pago, legales y las propias | De una tienda | Se marca como borrado | Sí | En la base de datos |
| `page_versions` | Cada versión guardada de una página, en el formato propio de plantillas. No se cambian: se crea otra | De una tienda | Se borra con su página | Solo se añade | En la base de datos |
| `navigation_menus` | Menús de la tienda: el principal y el del pie | De una tienda | Se borra | Sí | En la base de datos |
| `navigation_items` | Enlaces de cada menú, que pueden ir unos dentro de otros | De una tienda | Se borra | Sí | En la base de datos |
| `store_publications` | Cada publicación de la tienda. Permite volver a una anterior | De una tienda | No se borra | Solo se añade | Diseñada |
| `publication_pages` | Qué versión de cada página salió en cada publicación | De una tienda | No se borra | Solo se añade | Diseñada |
| `redirects` | Redirecciones de direcciones antiguas a nuevas | De una tienda | Se borra | Sí | Diseñada |
| `customer_sessions` | Sesiones de los clientes en la tienda pública | De una tienda | Se borra | Sí | En la base de datos |

## Fase 3 · Centro de mando

| Tabla | Para qué sirve | De quién es | Borrado | Cambios | Estado |
| --- | --- | --- | --- | --- | --- |
| `daily_store_metrics` | Resumen diario de cada tienda. Separa lo vendido, lo cobrado y el coste | De una tienda | Se borra | Sí | Diseñada |
| `daily_product_metrics` | Resumen diario de cada variante: visitas, carritos, unidades, ingresos y coste | De una tienda | Se borra | Sí | Diseñada |
| `store_visits` | Una fila por visitante y día en cada tienda: qué hizo (ver un producto, añadir al carrito, empezar a pagar, comprar), de dónde vino y con qué aparato. Sin datos personales | De una tienda | Se borra | Sí | En la base de datos |
| `product_views` | Cuántas veces se ha visto y se ha añadido al carrito cada producto, por día | De una tienda | Se borra | Sí | En la base de datos |
| `reports` | Informes guardados, con su programación y a quién se envían | De la organización o de una tienda | Se borra | Sí | Diseñada |
| `report_runs` | Cada vez que se genera un informe, con su archivo | De la organización | Se borra | Sí | Diseñada |
| `alert_rules` | Reglas de alerta: qué cifra vigilar y cuándo avisar | De la organización o de una tienda | Se borra | Sí | Diseñada |
| `alerts` | Alertas levantadas: pocas existencias, pagos que fallan, un servicio caído | De la organización o de una tienda | Se borra | Sí | Diseñada |
| `notifications` | Avisos para cada persona dentro del panel | De la organización | Se borra | Sí | Diseñada |

## Columnas que se añaden a tablas que ya existen

| Tabla | Columnas nuevas |
| --- | --- |
| `users` | `email_verified_at`, `last_login_at`, `mfa_enabled_at` |
| `stores` | `country`, `timezone`, `prices_include_tax`, `published_at`, `duplicated_from_store_id` |
| `store_domains` | `verification_token`, `verified_at`, `ssl_issued_at`, `ssl_expires_at` |

## Permisos

| Permiso | Qué permite | Solo lectura |
| --- | --- | --- |
| `organizacion.administrar` | Cambiar los datos y los usuarios de la organización | No |
| `tiendas.ver` | Ver las tiendas | Sí |
| `tiendas.gestionar` | Crear, editar, publicar y archivar tiendas | No |
| `auditoria.ver` | Consultar el registro de actividad | No |
| `usuarios.gestionar` | Invitar personas y cambiar sus permisos | No |
| `claves_api.gestionar` | Crear y anular claves de la API | No |
| `seguridad.ver` | Ver los sucesos de seguridad | No |
| `tiendas.publicar` | Publicar una tienda y volver a una publicación anterior | No |
| `productos.ver` | Ver productos, categorías y precios | Sí |
| `productos.gestionar` | Crear y cambiar productos, variantes, precios y archivos | No |
| `existencias.ver` | Ver almacenes y existencias | Sí |
| `existencias.gestionar` | Ajustar existencias y gestionar almacenes | No |
| `compras.gestionar` | Gestionar proveedores y pedidos de compra | No |
| `clientes.ver` | Ver clientes | Sí |
| `clientes.gestionar` | Crear, cambiar y anonimizar clientes | No |
| `clientes.exportar` | Exportar datos de clientes | No |
| `pedidos.ver` | Ver pedidos, envíos y devoluciones | Sí |
| `pedidos.gestionar` | Crear y cambiar pedidos, envíos y devoluciones | No |
| `pagos.ver` | Ver pagos y reembolsos | Sí |
| `pagos.reembolsar` | Cobrar y reembolsar | No |
| `facturas.emitir` | Emitir facturas y facturas rectificativas | No |
| `diseno.editar` | Editar temas, páginas, secciones y menús | No |
| `analitica.ver` | Ver la analítica y las comparativas | Sí |
| `informes.gestionar` | Crear y programar informes | No |
| `alertas.gestionar` | Configurar alertas y atenderlas | No |
| `datos.importar` | Traer productos, clientes y pedidos de un archivo o de otra tienda | No |
| `descuentos.gestionar` | Crear descuentos, cupones y tarjetas regalo | No |
| `ia.usar` | Preguntar a la IA y aprobar o descartar lo que propone | No |
| `ia.gestionar` | Parar la IA, fijar cuánto puede gastar y cambiar sus agentes y su memoria | No |

El propietario los tiene todos. El administrador, todos menos `organizacion.administrar`.

## Detalle de cada tabla

Todas llevan `id` y `created_at`; las que se pueden cambiar, `updated_at`; las que se marcan como borradas, `deleted_at`. Las de una tienda llevan `organization_id` y `store_id`. Un asterisco indica que el dato es obligatorio.

### `sessions`

Sesiones abiertas de cada persona. Se guarda la huella de la clave de sesión, nunca la clave.

- **Datos:** `token_hash`* (texto), `ip` (dirección IP), `user_agent` (texto), `mfa_verified_at` (fecha y hora), `last_seen_at`* (fecha y hora), `expires_at`* (fecha y hora), `revoked_at` (fecha y hora)
- **Apunta a:** `user_id`* → `users`, `active_organization_id` → `organizations`
- **No se puede repetir:** `token_hash`

### `user_tokens`

Enlaces de un solo uso para cambiar la contraseña o confirmar el correo.

- **Datos:** `purpose`* (lista cerrada), `token_hash`* (texto), `expires_at`* (fecha y hora), `used_at` (fecha y hora)
- **Apunta a:** `user_id`* → `users`
- **No se puede repetir:** `token_hash`

### `mfa_recovery_codes`

Códigos de rescate del doble paso, por si se pierde el móvil.

- **Datos:** `code_hash`* (texto), `used_at` (fecha y hora)
- **Apunta a:** `user_id`* → `users`
- **No se puede repetir:** `user_id` + `code_hash`

### `invitations`

Invitaciones a entrar en la organización, con el rol que tendrá la persona.

- **Datos:** `email`* (correo), `token_hash`* (texto), `expires_at`* (fecha y hora), `accepted_at` (fecha y hora), `revoked_at` (fecha y hora)
- **Apunta a:** `role_id`* → `roles`, `invited_by_id` → `users`
- **No se puede repetir:** `token_hash`

### `api_keys`

Claves para conectar otros programas. Se guarda su huella y el principio, para reconocerla.

- **Datos:** `name`* (texto), `key_prefix`* (texto), `key_hash`* (texto), `scopes`* (lista de textos), `last_used_at` (fecha y hora), `expires_at` (fecha y hora), `revoked_at` (fecha y hora)
- **Apunta a:** `created_by_id` → `users`
- **No se puede repetir:** `key_hash`

### `security_events`

Sucesos de seguridad: entradas fallidas, bloqueos, cambios de contraseña, avisos falsos de pago.

- **Datos:** `type`* (texto), `severity`* (lista cerrada), `ip` (dirección IP), `user_agent` (texto), `data`* (datos con forma libre)
- **Apunta a:** `user_id` → `users`

### `idempotency_keys`

Recuerda las peticiones ya atendidas para que repetir una (un cobro, un pedido) no la haga dos veces.

- **Datos:** `scope`* (texto), `key`* (texto), `request_hash`* (texto), `response_status` (número entero), `response_body` (datos con forma libre), `completed_at` (fecha y hora), `expires_at`* (fecha y hora)
- **No se puede repetir:** `organization_id` + `scope` + `key`

### `domain_events`

Lo que ha pasado (pedido pagado, producto creado) pendiente de avisar al resto del sistema.

- **Datos:** `type`* (texto), `entity_type`* (texto), `entity_id` (identificador), `payload`* (datos con forma libre), `occurred_at`* (fecha y hora), `published_at` (fecha y hora), `attempts`* (número entero)

### `webhook_events`

Avisos recibidos del proveedor de pagos, para comprobar su firma y no atender dos veces el mismo.

- **Datos:** `provider`* (texto), `external_id`* (texto), `type`* (texto), `payload`* (datos con forma libre), `signature_valid`* (sí o no), `received_at`* (fecha y hora), `processed_at` (fecha y hora), `error` (texto)
- **No se puede repetir:** `provider` + `external_id`

### `store_counters`

Contadores correlativos de cada tienda: número de pedido y de factura.

- **Datos:** `key`* (texto), `value`* (número entero largo)
- **No se puede repetir:** `store_id` + `key`
- **Comprobaciones propias:** 1

### `store_languages`

Idiomas de cada tienda.

- **Datos:** `language`* (texto), `is_default`* (sí o no)
- **No se puede repetir:** `store_id` + `language`
- **Comprobaciones propias:** 1

### `store_currencies`

Monedas en las que vende cada tienda.

- **Datos:** `currency`* (moneda), `is_default`* (sí o no)
- **No se puede repetir:** `store_id` + `currency`
- **Comprobaciones propias:** 1

### `tax_classes`

Tipos de impuesto de la tienda: general, reducido, superreducido, exento.

- **Datos:** `key`* (texto), `name`* (texto)
- **No se puede repetir:** `store_id` + `key`

### `tax_rates`

Porcentaje de cada tipo de impuesto según el país y la región de entrega.

- **Datos:** `country`* (país), `region` (texto), `name`* (texto), `rate`* (porcentaje)
- **Apunta a:** `tax_class_id`* → `tax_classes`
- **Comprobaciones propias:** 1

### `payment_methods`

Formas de pago activadas. Las claves del proveedor no se guardan aquí: solo dónde están.

- **Datos:** `provider`* (texto), `display_name`* (texto), `is_enabled`* (sí o no), `is_test_mode`* (sí o no), `credentials_ref` (texto), `config`* (datos con forma libre)
- **No se puede repetir:** `store_id` + `provider`

### `shipping_zones`

Zonas de envío: a qué países se envía.

- **Datos:** `name`* (texto), `countries`* (lista de textos)

### `shipping_methods`

Formas de envío de cada zona, con su precio y su plazo.

- **Datos:** `name`* (texto), `carrier` (texto), `price`* (dinero), `free_over` (dinero), `min_order_amount` (dinero), `max_order_amount` (dinero), `min_weight_grams` (número entero), `max_weight_grams` (número entero), `min_days` (número entero), `max_days` (número entero), `is_enabled`* (sí o no), `position`* (número entero)
- **Apunta a:** `zone_id`* → `shipping_zones`
- **Comprobaciones propias:** 6

### `assets`

Archivos subidos: fotos, vídeos y lo que se descarga. Cada organización tiene su carpeta.

- **Datos:** `storage_key`* (texto), `kind`* (lista cerrada), `mime_type`* (texto), `byte_size`* (número entero largo), `width` (número entero), `height` (número entero), `checksum_sha256`* (texto), `original_name`* (texto), `is_public`* (sí o no)
- **Apunta a:** `created_by_id` → `users`
- **No se puede repetir:** `storage_key`
- **Comprobaciones propias:** 2

### `product_categories`

Categorías de productos, que pueden ir unas dentro de otras.

- **Datos:** `name`* (texto), `slug`* (texto), `description` (texto), `position`* (número entero), `seo_title` (texto), `seo_description` (texto)
- **Apunta a:** `parent_id` → `product_categories`, `image_id` → `assets`
- **No se puede repetir:** `store_id` + `slug`

### `products`

Los productos. Cada uno se envía o se descarga.

- **Datos:** `title`* (texto), `slug`* (texto), `description` (texto), `status`* (lista cerrada), `delivery`* (lista cerrada), `is_bundle`* (sí o no), `vendor` (texto), `seo_title` (texto), `seo_description` (texto), `published_at` (fecha y hora)
- **Apunta a:** `tax_class_id` → `tax_classes`
- **No se puede repetir:** `store_id` + `slug`

### `product_category_links`

En qué categorías está cada producto.

- **Datos:** `position`* (número entero)
- **Apunta a:** `product_id`* → `products`, `category_id`* → `product_categories`
- **No se puede repetir:** `product_id` + `category_id`

### `product_attributes`

Características que diferencian variantes: talla, color, formato.

- **Datos:** `key`* (texto), `name`* (texto), `position`* (número entero)
- **No se puede repetir:** `store_id` + `key`

### `product_attribute_values`

Valores de cada característica: M, L, rojo, PDF.

- **Datos:** `value`* (texto), `position`* (número entero)
- **Apunta a:** `attribute_id`* → `product_attributes`
- **No se puede repetir:** `attribute_id` + `value`

### `product_variants`

Variantes de cada producto: lo que de verdad se vende, con su referencia y su código de barras.

- **Datos:** `title`* (texto), `sku` (texto), `barcode` (texto), `position`* (número entero), `is_default`* (sí o no), `weight_grams` (número entero), `track_inventory`* (sí o no)
- **Apunta a:** `product_id`* → `products`
- **No se puede repetir:** `store_id` + `sku`
- **Comprobaciones propias:** 2

### `variant_attribute_values`

Qué valores tiene cada variante (talla M, color rojo).

- **Apunta a:** `variant_id`* → `product_variants`, `attribute_value_id`* → `product_attribute_values`
- **No se puede repetir:** `variant_id` + `attribute_value_id`

### `product_images`

Fotos y vídeos de cada producto, en su orden.

- **Datos:** `alt` (texto), `position`* (número entero)
- **Apunta a:** `product_id`* → `products`, `variant_id` → `product_variants`, `asset_id`* → `assets`

### `product_prices`

Precio, precio anterior y coste de cada variante en cada moneda, con su fecha de entrada en vigor.

- **Datos:** `currency`* (moneda), `amount`* (dinero), `compare_at_amount` (dinero), `cost_amount` (dinero), `valid_from`* (fecha y hora)
- **Apunta a:** `variant_id`* → `product_variants`
- **No se puede repetir:** `variant_id` + `currency` + `valid_from`
- **Comprobaciones propias:** 3

### `product_relations`

Productos relacionados y sugerencias de venta.

- **Datos:** `kind`* (lista cerrada), `position`* (número entero)
- **Apunta a:** `product_id`* → `products`, `related_product_id`* → `products`
- **No se puede repetir:** `product_id` + `related_product_id` + `kind`
- **Comprobaciones propias:** 1

### `digital_files`

El archivo que recibe quien compra una variante digital.

- **Datos:** `name`* (texto), `version`* (texto), `download_limit` (número entero), `expires_days` (número entero)
- **Apunta a:** `variant_id`* → `product_variants`, `asset_id`* → `assets`
- **Comprobaciones propias:** 2

### `bundle_items`

De qué variantes se compone un pack y cuántas unidades lleva de cada una.

- **Datos:** `quantity`* (número entero), `position`* (número entero)
- **Apunta a:** `bundle_variant_id`* → `product_variants`, `component_variant_id`* → `product_variants`
- **No se puede repetir:** `bundle_variant_id` + `component_variant_id`
- **Comprobaciones propias:** 2

### `warehouses`

Almacenes de la organización.

- **Datos:** `code`* (texto), `name`* (texto), `line1` (texto), `city` (texto), `region` (texto), `postal_code` (texto), `country`* (país), `is_active`* (sí o no)
- **No se puede repetir:** `organization_id` + `code`

### `store_warehouses`

Qué almacenes usa cada tienda. Compartir existencias exige apuntarlo aquí.

- **Datos:** `priority`* (número entero)
- **Apunta a:** `warehouse_id`* → `warehouses`
- **No se puede repetir:** `store_id` + `warehouse_id`

### `stock_items`

Cuánto hay de cada variante en cada almacén, y cuánto está apartado.

- **Datos:** `on_hand`* (número entero), `reserved`* (número entero), `low_stock_threshold` (número entero)
- **Apunta a:** `warehouse_id`* → `warehouses`, `variant_id`* → `product_variants`
- **No se puede repetir:** `warehouse_id` + `variant_id`
- **Comprobaciones propias:** 3

### `stock_movements`

Cada entrada y salida de existencias, con su motivo.

- **Datos:** `quantity`* (número entero), `reason`* (lista cerrada), `reference_type` (texto), `reference_id` (identificador), `note` (texto)
- **Apunta a:** `warehouse_id`* → `warehouses`, `variant_id`* → `product_variants`, `created_by_id` → `users`
- **Comprobaciones propias:** 1

### `suppliers`

Proveedores, incluidos los de dropshipping.

- **Datos:** `name`* (texto), `email` (correo), `phone` (texto), `country` (país), `is_dropshipper`* (sí o no), `lead_time_days` (número entero), `notes` (texto)
- **Comprobaciones propias:** 1

### `supplier_products`

Qué proveedor sirve cada variante, con su referencia y su coste.

- **Datos:** `supplier_sku` (texto), `cost_amount`* (dinero), `currency`* (moneda), `is_primary`* (sí o no)
- **Apunta a:** `supplier_id`* → `suppliers`, `variant_id`* → `product_variants`
- **No se puede repetir:** `supplier_id` + `variant_id`
- **Comprobaciones propias:** 1

### `purchase_orders`

Pedidos de compra a proveedores.

- **Datos:** `number`* (texto), `status`* (lista cerrada), `currency`* (moneda), `total`* (dinero), `ordered_at` (fecha y hora), `expected_at` (fecha y hora), `received_at` (fecha y hora)
- **Apunta a:** `supplier_id`* → `suppliers`, `warehouse_id`* → `warehouses`, `created_by_id` → `users`
- **No se puede repetir:** `organization_id` + `number`
- **Comprobaciones propias:** 1

### `purchase_order_items`

Líneas de cada pedido de compra.

- **Datos:** `quantity_ordered`* (número entero), `quantity_received`* (número entero), `unit_cost`* (dinero)
- **Apunta a:** `purchase_order_id`* → `purchase_orders`, `variant_id`* → `product_variants`
- **Comprobaciones propias:** 3

### `customers`

Clientes de cada tienda. Cada tienda guarda los suyos por separado.

- **Datos:** `email`* (correo), `first_name` (texto), `last_name` (texto), `phone` (texto), `password_hash` (texto), `locale` (texto), `notes` (texto), `anonymized_at` (fecha y hora)
- **No se puede repetir:** `store_id` + `email`

### `customer_addresses`

Direcciones de envío y de facturación de cada cliente.

- **Datos:** `name`* (texto), `company` (texto), `tax_id` (texto), `line1`* (texto), `line2` (texto), `city`* (texto), `region` (texto), `postal_code`* (texto), `country`* (país), `phone` (texto), `is_default_shipping`* (sí o no), `is_default_billing`* (sí o no)
- **Apunta a:** `customer_id`* → `customers`

### `customer_segments`

Grupos de clientes, hechos a mano o con reglas.

- **Datos:** `name`* (texto), `is_dynamic`* (sí o no), `rules`* (datos con forma libre)
- **No se puede repetir:** `store_id` + `name`

### `customer_segment_members`

Qué clientes están en cada grupo.

- **Apunta a:** `segment_id`* → `customer_segments`, `customer_id`* → `customers`
- **No se puede repetir:** `segment_id` + `customer_id`

### `customer_consents`

Cada permiso que da o retira un cliente (publicidad, condiciones), con su fecha y su origen.

- **Datos:** `purpose`* (lista cerrada), `granted`* (sí o no), `source`* (texto), `policy_version` (texto), `ip` (dirección IP)
- **Apunta a:** `customer_id`* → `customers`

### `carts`

Carritos, también los de quien no ha entrado con su cuenta.

- **Datos:** `token_hash`* (texto), `currency`* (moneda), `status`* (lista cerrada), `email` (correo), `last_activity_at`* (fecha y hora), `abandoned_at` (fecha y hora), `expires_at` (fecha y hora)
- **Apunta a:** `customer_id` → `customers`
- **No se puede repetir:** `token_hash`

### `cart_items`

Lo que hay en cada carrito.

- **Datos:** `quantity`* (número entero), `unit_price`* (dinero)
- **Apunta a:** `cart_id`* → `carts`, `variant_id`* → `product_variants`
- **No se puede repetir:** `cart_id` + `variant_id`
- **Comprobaciones propias:** 2

### `orders`

Los pedidos, con sus importes congelados en el momento de la compra.

- **Datos:** `number`* (número entero largo), `email`* (correo), `status`* (lista cerrada), `payment_status`* (lista cerrada), `fulfillment_status`* (lista cerrada), `currency`* (moneda), `prices_include_tax`* (sí o no), `subtotal`* (dinero), `discount_total`* (dinero), `shipping_total`* (dinero), `tax_total`* (dinero), `total`* (dinero), `shipping_method_name` (texto), `customer_note` (texto), `source`* (texto), `ip` (dirección IP), `placed_at`* (fecha y hora), `paid_at` (fecha y hora), `cancelled_at` (fecha y hora), `cancel_reason` (texto)
- **Apunta a:** `customer_id` → `customers`, `cart_id` → `carts`
- **No se puede repetir:** `store_id` + `number`
- **Comprobaciones propias:** 5

### `order_items`

Líneas de cada pedido, con el nombre, el precio y el coste de ese momento.

- **Datos:** `product_title`* (texto), `variant_title` (texto), `sku` (texto), `delivery`* (lista cerrada), `quantity`* (número entero), `unit_price`* (dinero), `unit_cost` (dinero), `tax_rate`* (porcentaje), `tax_amount`* (dinero), `discount_amount`* (dinero), `total`* (dinero)
- **Apunta a:** `order_id`* → `orders`, `variant_id` → `product_variants`
- **Comprobaciones propias:** 6

### `order_addresses`

Dirección de envío y de facturación de cada pedido, tal como eran al comprar.

- **Datos:** `kind`* (lista cerrada), `name`* (texto), `company` (texto), `tax_id` (texto), `line1`* (texto), `line2` (texto), `city`* (texto), `region` (texto), `postal_code`* (texto), `country`* (país), `phone` (texto)
- **Apunta a:** `order_id`* → `orders`
- **No se puede repetir:** `order_id` + `kind`

### `order_status_history`

Cada cambio de estado de un pedido: quién lo hizo y cuándo.

- **Datos:** `from_status` (texto), `to_status`* (texto), `note` (texto), `actor_type`* (lista cerrada)
- **Apunta a:** `order_id`* → `orders`, `actor_user_id` → `users`

### `stock_reservations`

Existencias apartadas para un carrito o un pedido mientras se paga.

- **Datos:** `quantity`* (número entero), `status`* (lista cerrada), `expires_at`* (fecha y hora), `released_at` (fecha y hora)
- **Apunta a:** `warehouse_id`* → `warehouses`, `variant_id`* → `product_variants`, `cart_id` → `carts`, `order_id` → `orders`
- **Comprobaciones propias:** 1

### `payments`

Cobros. Solo la referencia del proveedor y los cuatro últimos números: nunca la tarjeta ni su código.

- **Datos:** `provider`* (texto), `provider_payment_id` (texto), `method_type` (texto), `status`* (lista cerrada), `amount`* (dinero), `currency`* (moneda), `card_brand` (texto), `card_last4` (texto), `idempotency_key`* (texto), `error_code` (texto), `error_message` (texto), `authorized_at` (fecha y hora), `captured_at` (fecha y hora)
- **Apunta a:** `order_id`* → `orders`, `payment_method_id` → `payment_methods`
- **No se puede repetir:** `store_id` + `idempotency_key`; `provider` + `provider_payment_id`
- **Comprobaciones propias:** 2

### `returns`

Devoluciones pedidas por los clientes.

- **Datos:** `status`* (lista cerrada), `reason` (texto), `customer_note` (texto), `requested_at`* (fecha y hora), `received_at` (fecha y hora)
- **Apunta a:** `order_id`* → `orders`

### `return_items`

Qué líneas del pedido se devuelven y si vuelven al almacén.

- **Datos:** `quantity`* (número entero), `restock`* (sí o no)
- **Apunta a:** `return_id`* → `returns`, `order_item_id`* → `order_items`
- **Comprobaciones propias:** 1

### `refunds`

Reembolsos de un cobro.

- **Datos:** `amount`* (dinero), `currency`* (moneda), `reason` (texto), `status`* (lista cerrada), `provider_refund_id` (texto), `idempotency_key`* (texto)
- **Apunta a:** `payment_id`* → `payments`, `order_id`* → `orders`, `return_id` → `returns`, `created_by_id` → `users`
- **No se puede repetir:** `store_id` + `idempotency_key`
- **Comprobaciones propias:** 1

### `shipments`

Envíos de cada pedido, desde un almacén propio o desde el proveedor de dropshipping.

- **Datos:** `carrier` (texto), `tracking_number` (texto), `tracking_url` (texto), `status`* (lista cerrada), `shipped_at` (fecha y hora), `delivered_at` (fecha y hora)
- **Apunta a:** `order_id`* → `orders`, `warehouse_id` → `warehouses`, `supplier_id` → `suppliers`

### `shipment_items`

Qué líneas del pedido van en cada envío.

- **Datos:** `quantity`* (número entero)
- **Apunta a:** `shipment_id`* → `shipments`, `order_item_id`* → `order_items`
- **Comprobaciones propias:** 1

### `invoices`

Facturas y facturas rectificativas, con numeración correlativa. Una vez emitidas no se tocan.

- **Datos:** `kind`* (lista cerrada), `series`* (texto), `number`* (número entero largo), `issued_at`* (fecha y hora), `currency`* (moneda), `subtotal`* (dinero), `tax_total`* (dinero), `total`* (dinero), `seller`* (datos con forma libre), `buyer`* (datos con forma libre), `lines`* (datos con forma libre)
- **Apunta a:** `order_id`* → `orders`, `rectifies_id` → `invoices`
- **No se puede repetir:** `store_id` + `series` + `number`

### `download_grants`

Permiso de descarga que recibe quien compra un producto digital.

- **Datos:** `token_hash`* (texto), `downloads_count`* (número entero), `download_limit` (número entero), `expires_at` (fecha y hora), `revoked_at` (fecha y hora)
- **Apunta a:** `order_item_id`* → `order_items`, `digital_file_id`* → `digital_files`, `customer_id` → `customers`
- **No se puede repetir:** `token_hash`
- **Comprobaciones propias:** 2

### `import_jobs`

Cada importación de productos, clientes o pedidos desde un archivo o desde otra tienda, con su avance.

- **Datos:** `source`* (texto), `entity`* (texto), `status`* (lista cerrada), `options`* (datos con forma libre), `total_rows`* (número entero), `processed_rows`* (número entero), `created_rows`* (número entero), `updated_rows`* (número entero), `failed_rows`* (número entero), `error` (texto), `started_at` (fecha y hora), `finished_at` (fecha y hora)
- **Apunta a:** `asset_id` → `assets`, `created_by_id` → `users`
- **Comprobaciones propias:** 5

### `import_job_errors`

Las filas de una importación que no se han podido traer, con el motivo.

- **Datos:** `row_number`* (número entero), `message`* (texto), `data`* (datos con forma libre)
- **Apunta a:** `import_job_id`* → `import_jobs`

### `import_mappings`

Qué ficha de ZOCO corresponde a cada ficha de la tienda de origen, para no duplicar al repetir una importación.

- **Datos:** `source`* (texto), `entity_type`* (texto), `external_id`* (texto), `entity_id`* (identificador)
- **No se puede repetir:** `store_id` + `source` + `entity_type` + `external_id`

### `export_jobs`

Cada exportación de datos a un archivo, que caduca a los pocos días.

- **Datos:** `entity`* (texto), `format`* (texto), `status`* (lista cerrada), `filters`* (datos con forma libre), `error` (texto), `finished_at` (fecha y hora), `expires_at` (fecha y hora)
- **Apunta a:** `asset_id` → `assets`, `created_by_id` → `users`
- **Comprobaciones propias:** 1

### `discounts`

Descuentos: porcentaje, importe fijo, envío gratis o «lleva X y paga Y». Automáticos o con cupón.

- **Datos:** `name`* (texto), `kind`* (lista cerrada), `percent` (porcentaje), `amount` (dinero), `currency` (moneda), `buy_quantity` (número entero), `get_quantity` (número entero), `min_order_amount` (dinero), `is_automatic`* (sí o no), `is_combinable`* (sí o no), `is_enabled`* (sí o no), `usage_limit` (número entero), `usage_limit_per_customer` (número entero), `times_used`* (número entero), `starts_at` (fecha y hora), `ends_at` (fecha y hora)
- **Comprobaciones propias:** 7

### `discount_targets`

A qué productos o categorías se aplica un descuento. Sin filas, se aplica a todo el pedido.

- **Apunta a:** `discount_id`* → `discounts`, `product_id` → `products`, `category_id` → `product_categories`
- **Comprobaciones propias:** 1

### `coupons`

Códigos de cupón de un descuento.

- **Datos:** `code`* (código), `usage_limit` (número entero), `times_used`* (número entero), `expires_at` (fecha y hora), `is_enabled`* (sí o no)
- **Apunta a:** `discount_id`* → `discounts`
- **No se puede repetir:** `store_id` + `code`
- **Comprobaciones propias:** 2

### `discount_redemptions`

Cada vez que un pedido usa un descuento, con lo que ahorró.

- **Datos:** `amount`* (dinero)
- **Apunta a:** `discount_id`* → `discounts`, `coupon_id` → `coupons`, `order_id`* → `orders`, `customer_id` → `customers`
- **Comprobaciones propias:** 1

### `gift_cards`

Tarjetas regalo. Se guarda la huella del código y sus cuatro últimos caracteres, nunca el código.

- **Datos:** `code_hash`* (texto), `code_last4`* (texto), `currency`* (moneda), `initial_amount`* (dinero), `balance_amount`* (dinero), `expires_at` (fecha y hora), `disabled_at` (fecha y hora), `note` (texto)
- **Apunta a:** `customer_id` → `customers`, `order_item_id` → `order_items`
- **No se puede repetir:** `code_hash`
- **Comprobaciones propias:** 2

### `gift_card_transactions`

Cada carga y cada gasto de una tarjeta regalo.

- **Datos:** `amount`* (dinero), `note` (texto)
- **Apunta a:** `gift_card_id`* → `gift_cards`, `order_id` → `orders`
- **Comprobaciones propias:** 1

### `translations`

Traducciones de los textos de la tienda (productos, categorías, páginas, menús y textos fijos), propuestas por la IA o escritas a mano. Solo se enseñan en la tienda las revisadas, y mientras el original no cambie.

- **Datos:** `entity_type`* (texto), `entity_id`* (identificador), `field`* (texto), `language`* (texto), `value`* (texto), `is_machine`* (sí o no), `reviewed_at` (fecha y hora), `source_hash`* (texto)
- **No se puede repetir:** `store_id` + `entity_type` + `entity_id` + `field` + `language`

### `themes`

Temas de cada tienda: colores, tipografías y medidas. Solo uno está activo.

- **Datos:** `name`* (texto), `design_tokens`* (datos con forma libre), `is_active`* (sí o no), `library_version` (número entero)
- **Apunta a:** `library_template_id` → `library_templates`
- **Comprobaciones propias:** 1

### `library_templates`

La biblioteca de plantillas de la organización: un aspecto guardado con nombre, para usarlo en cualquier tienda.

- **Datos:** `name`* (texto), `description` (texto), `base_key`* (texto), `origin`* (texto), `source` (texto), `license` (texto), `import_report` (datos con forma libre), `current_version`* (número entero)
- **Apunta a:** `created_by_id` → `users`
- **Comprobaciones propias:** 3

### `library_template_versions`

Cada versión guardada de una plantilla de la biblioteca. No se cambian: se añade otra.

- **Datos:** `number`* (número entero), `design`* (datos con forma libre), `note` (texto)
- **Apunta a:** `template_id`* → `library_templates`, `created_by_id` → `users`
- **No se puede repetir:** `template_id` + `number`
- **Comprobaciones propias:** 1

### `components`

Catálogo de piezas con las que se montan las páginas. Las de sistema las ven todas las organizaciones.

- **Datos:** `key`* (texto), `name`* (texto), `category`* (texto), `version`* (texto), `props_schema`* (datos con forma libre), `is_enabled`* (sí o no)
- **No se puede repetir:** `organization_id` + `key`

### `sections`

Secciones guardadas para reutilizar, como la cabecera y el pie.

- **Datos:** `key`* (texto), `name`* (texto), `kind`* (texto), `content`* (datos con forma libre), `format_version`* (texto), `is_global`* (sí o no)
- **No se puede repetir:** `store_id` + `key`

### `pages`

Páginas de cada tienda: portada, producto, categoría, carrito, pago, legales y las propias.

- **Datos:** `kind`* (lista cerrada), `slug`* (texto), `language`* (texto), `title`* (texto), `status`* (lista cerrada), `seo_title` (texto), `seo_description` (texto)
- **Apunta a:** `published_version_id` → `page_versions`
- **No se puede repetir:** `store_id` + `language` + `slug`

### `page_versions`

Cada versión guardada de una página, en el formato propio de plantillas. No se cambian: se crea otra.

- **Datos:** `version`* (número entero), `content`* (datos con forma libre), `format_version`* (texto), `note` (texto)
- **Apunta a:** `page_id`* → `pages`, `created_by_id` → `users`
- **No se puede repetir:** `page_id` + `version`
- **Comprobaciones propias:** 1

### `navigation_menus`

Menús de la tienda: el principal y el del pie.

- **Datos:** `key`* (texto), `name`* (texto)
- **No se puede repetir:** `store_id` + `key`

### `navigation_items`

Enlaces de cada menú, que pueden ir unos dentro de otros.

- **Datos:** `label`* (texto), `link_kind`* (lista cerrada), `url` (texto), `position`* (número entero)
- **Apunta a:** `menu_id`* → `navigation_menus`, `parent_id` → `navigation_items`, `page_id` → `pages`, `product_id` → `products`, `category_id` → `product_categories`

### `store_publications`

Cada publicación de la tienda. Permite volver a una anterior.

- **Datos:** `version`* (número entero), `design_tokens`* (datos con forma libre), `note` (texto)
- **Apunta a:** `theme_id`* → `themes`, `published_by_id` → `users`
- **No se puede repetir:** `store_id` + `version`
- **Comprobaciones propias:** 1

### `publication_pages`

Qué versión de cada página salió en cada publicación.

- **Apunta a:** `publication_id`* → `store_publications`, `page_id`* → `pages`, `page_version_id`* → `page_versions`
- **No se puede repetir:** `publication_id` + `page_id`

### `redirects`

Redirecciones de direcciones antiguas a nuevas.

- **Datos:** `from_path`* (texto), `to_path`* (texto), `status_code`* (número entero)
- **No se puede repetir:** `store_id` + `from_path`
- **Comprobaciones propias:** 1

### `customer_sessions`

Sesiones de los clientes en la tienda pública.

- **Datos:** `token_hash`* (texto), `ip` (dirección IP), `user_agent` (texto), `expires_at`* (fecha y hora), `revoked_at` (fecha y hora)
- **Apunta a:** `customer_id`* → `customers`
- **No se puede repetir:** `token_hash`

### `daily_store_metrics`

Resumen diario de cada tienda. Separa lo vendido, lo cobrado y el coste.

- **Datos:** `date`* (fecha), `currency`* (moneda), `orders_count`* (número entero), `units_sold`* (número entero), `gross_revenue`* (dinero), `discounts_total`* (dinero), `refunds_total`* (dinero), `tax_total`* (dinero), `shipping_total`* (dinero), `net_sales`* (dinero), `cost_of_goods`* (dinero), `cash_collected`* (dinero), `sessions`* (número entero), `carts`* (número entero), `checkouts`* (número entero), `new_customers`* (número entero)
- **No se puede repetir:** `store_id` + `date` + `currency`

### `daily_product_metrics`

Resumen diario de cada variante: visitas, carritos, unidades, ingresos y coste.

- **Datos:** `date`* (fecha), `currency`* (moneda), `views`* (número entero), `add_to_carts`* (número entero), `units_sold`* (número entero), `revenue`* (dinero), `cost`* (dinero)
- **Apunta a:** `product_id`* → `products`, `variant_id`* → `product_variants`
- **No se puede repetir:** `variant_id` + `date` + `currency`

### `store_visits`

Una fila por visitante y día en cada tienda: qué hizo (ver un producto, añadir al carrito, empezar a pagar, comprar), de dónde vino y con qué aparato. Sin datos personales.

- **Datos:** `date`* (fecha), `visitor`* (texto), `page_views`* (número entero), `saw_product`* (sí o no), `added_to_cart`* (sí o no), `began_checkout`* (sí o no), `purchased`* (sí o no), `source` (texto), `device`* (texto), `landing` (texto)
- **No se puede repetir:** `store_id` + `date` + `visitor`
- **Comprobaciones propias:** 5

### `product_views`

Cuántas veces se ha visto y se ha añadido al carrito cada producto, por día.

- **Datos:** `date`* (fecha), `views`* (número entero), `add_to_carts`* (número entero)
- **Apunta a:** `product_id`* → `products`
- **No se puede repetir:** `product_id` + `date`
- **Comprobaciones propias:** 1

### `reports`

Informes guardados, con su programación y a quién se envían.

- **Datos:** `name`* (texto), `definition`* (datos con forma libre), `schedule` (texto), `recipients`* (lista de textos), `last_run_at` (fecha y hora)
- **Apunta a:** `created_by_id` → `users`

### `report_runs`

Cada vez que se genera un informe, con su archivo.

- **Datos:** `status`* (lista cerrada), `period_start`* (fecha), `period_end`* (fecha), `started_at` (fecha y hora), `finished_at` (fecha y hora), `error` (texto)
- **Apunta a:** `report_id`* → `reports`, `asset_id` → `assets`

### `alert_rules`

Reglas de alerta: qué cifra vigilar y cuándo avisar.

- **Datos:** `name`* (texto), `metric`* (texto), `operator`* (texto), `threshold`* (número decimal), `window_minutes`* (número entero), `severity`* (lista cerrada), `is_enabled`* (sí o no), `channels`* (lista de textos)
- **Comprobaciones propias:** 2

### `alerts`

Alertas levantadas: pocas existencias, pagos que fallan, un servicio caído.

- **Datos:** `type`* (texto), `severity`* (lista cerrada), `title`* (texto), `body` (texto), `data`* (datos con forma libre), `status`* (lista cerrada), `acknowledged_at` (fecha y hora), `resolved_at` (fecha y hora)
- **Apunta a:** `rule_id` → `alert_rules`, `acknowledged_by_id` → `users`

### `notifications`

Avisos para cada persona dentro del panel.

- **Datos:** `title`* (texto), `body` (texto), `link` (texto), `read_at` (fecha y hora)
- **Apunta a:** `user_id`* → `users`, `alert_id` → `alerts`

### `ai_settings`

Cómo quiere la organización su IA: si está parada y cuánto puede gastar al mes.

- **Datos:** `paused_at` (fecha y hora), `monthly_limit_cents`* (número entero)
- **Apunta a:** `paused_by_id` → `users`
- **No se puede repetir:** `organization_id`
- **Comprobaciones propias:** 1

### `ai_agents`

Lo que la organización ha cambiado de cada agente: si está activo, hasta dónde puede llegar y sus instrucciones propias.

- **Datos:** `key`* (texto), `is_enabled`* (sí o no), `autonomy`* (número entero), `extra_instructions` (texto)
- **No se puede repetir:** `organization_id` + `key`
- **Comprobaciones propias:** 2

### `ai_runs`

Cada vez que un agente trabaja: quién se lo pidió, desde qué pantalla, qué contestó y cuánto costó.

- **Datos:** `agent_key`* (texto), `conversation_id`* (identificador), `parent_run_id` (identificador), `screen` (texto), `instruction`* (texto), `status`* (texto), `answer` (texto), `error` (texto), `model`* (texto), `input_tokens`* (número entero), `output_tokens`* (número entero), `cost_micros`* (número entero largo), `steps`* (número entero), `finished_at` (fecha y hora)
- **Apunta a:** `user_id` → `users`
- **Comprobaciones propias:** 5

### `ai_run_steps`

Cada herramienta que usa un agente en una ejecución, con lo que pidió y un resumen de lo que recibió.

- **Datos:** `position`* (número entero), `tool`* (texto), `input`* (datos con forma libre), `output` (texto), `is_error`* (sí o no)
- **Apunta a:** `run_id`* → `ai_runs`
- **No se puede repetir:** `run_id` + `position`

### `ai_proposals`

Un cambio que un agente deja preparado para que una persona lo apruebe o lo descarte.

- **Datos:** `agent_key`* (texto), `kind`* (texto), `title`* (texto), `summary`* (texto), `payload`* (datos con forma libre), `before` (datos con forma libre), `status`* (texto), `result` (datos con forma libre), `error` (texto), `decided_at` (fecha y hora)
- **Apunta a:** `run_id`* → `ai_runs`, `decided_by_id` → `users`
- **Comprobaciones propias:** 1

### `ai_memories`

Lo que la IA recuerda de la organización o de una tienda: datos, gustos, decisiones e investigaciones.

- **Datos:** `kind`* (texto), `text`* (texto), `agent_key` (texto)
- **Apunta a:** `run_id` → `ai_runs`, `created_by_id` → `users`
- **Comprobaciones propias:** 2
