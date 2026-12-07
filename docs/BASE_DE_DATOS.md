# Base de datos

PostgreSQL 16. El esquema está en `packages/database/prisma/schema.prisma` y los cambios se aplican con migraciones numeradas en `packages/database/prisma/migrations`.

## Normas

- Identificadores: UUID generados por la base de datos.
- Fechas: siempre con zona horaria, guardadas en UTC.
- Dinero (desde la fase 1): decimal exacto con su moneda, nunca números con coma flotante.
- JSON: solo para ajustes que cambian de forma (marca, SEO, configuración de IA).
- Borrado: las organizaciones y las tiendas se marcan como borradas (`deleted_at`); no se eliminan.
- Toda tabla con datos de una organización lleva `organization_id`.

## Tablas de la migración 1

| Tabla | Qué guarda | Separada por organización |
| --- | --- | --- |
| `organizations` | Las organizaciones | Sí |
| `users` | Las personas con acceso | No: una persona puede estar en varias |
| `roles` | Roles de sistema y roles propios de cada organización | Sí (los de sistema se ven desde todas) |
| `permissions` | El catálogo de permisos | No: es común |
| `role_permissions` | Qué permisos tiene cada rol | A través del rol |
| `memberships` | Quién pertenece a qué organización, con qué rol y, si se quiere, en qué tienda | Sí |
| `stores` | Las tiendas | Sí |
| `store_domains` | Los dominios de cada tienda | Sí |
| `store_settings` | Marca, SEO y configuración de IA de cada tienda | Sí |
| `audit_logs` | Quién hizo qué y cuándo. Solo se puede leer y añadir | Sí |

Roles de partida: Propietario, Administrador y Solo lectura.

## Migración 2 · Tipo de producto de cada tienda

La tabla `stores` gana la columna `kind`, obligatoria, con cuatro valores posibles:

| Valor | Lo que ve la persona | Qué decide |
| --- | --- | --- |
| `physical` | Productos físicos | Envíos y existencias propias |
| `dropshipping` | Dropshipping | Envíos del proveedor, sin existencias propias |
| `digital` | Productos digitales | Entrega por descarga, sin envíos |
| `mixed` | Físicos y digitales | Las dos cosas |

Las tiendas que ya existieran quedan como `physical`. La base de datos rechaza cualquier otro valor.

## Separación entre organizaciones

La aplicación se conecta con el usuario `zoco_app`, que no es administrador ni puede saltarse las reglas de seguridad por filas (RLS). En cada transacción se fijan dos valores:

- `app.organization_id`: la organización con la que se trabaja.
- `app.user_id`: la persona que ha entrado.

Sin organización fijada, las tablas protegidas no devuelven nada. Las migraciones las aplica otro usuario, el dueño de la base de datos.

Además, un dominio o unos ajustes no pueden apuntar a una tienda de otra organización: lo impide una clave compuesta (`store_id`, `organization_id`).

Hay dos usuarios más, que no inician sesión y solo son dueños de unas pocas operaciones: `zoco_acceso` (la entrada al programa) y, desde la migración 7, `zoco_descargas` (descargar un producto digital con su enlace, sin haber entrado). La aplicación puede pedir esas operaciones, pero no leer sus tablas por su cuenta.

## Migración 7 · Archivos

- `assets.uploaded_at`: un archivo se apunta antes de subirlo y no se puede usar hasta que llega entero y comprobado.
- Una variante digital tiene un solo archivo de descarga, y cada producto comprado un solo enlace por archivo.
- `descarga_gastar(tienda, huella)`: comprueba que el enlace vale, suma la descarga y dice qué archivo servir, o por qué no (anulado, caducado, agotado).

## Migración 8 · Lo que ve el público

- Usuario `zoco_escaparate`, sin entrada propia, que solo puede leer cuatro columnas de las tiendas (identificador, organización, estado y borrado).
- `tienda_publica(tienda)`: dice a qué organización pertenece una tienda y si está publicada, sin dejar ver nada más. Es la puerta de toda la parte pública.

## Migración 9 · Comprar en la tienda pública

- `orders.access_key_hash`: la huella de la clave del enlace con el que quien compra ve su pedido. Única.
- `cart_items`: como mucho 99 unidades por línea (lo comprueba la propia base de datos).

## Migración 10 · Temas

- `themes`: el aspecto de cada tienda, con la plantilla que usa (`template_key`) y sus ajustes. Cada organización solo ve los suyos y la base de datos no deja tener dos activos en la misma tienda. La plantilla solo puede ser un nombre en minúsculas con guiones.

## Migración 11 · Páginas propias

- `pages`: las páginas de cada tienda, con su título, su dirección (única por tienda e idioma entre las no borradas), si está publicada y qué versión ve el público. Se borran marcándolas, y la dirección queda libre.
- `page_versions`: cada versión guardada del contenido. La base de datos no deja cambiarlas ni borrarlas, y cada organización solo ve las suyas.

## Migración 12 · Menús

- `navigation_menus`: los menús propios de cada tienda. Solo puede haber uno «principal» (arriba) y uno «pie» por tienda.
- `navigation_items`: los enlaces de cada menú, en orden. Cada uno lleva a una sola cosa (una página, un producto, una categoría o una dirección) y la base de datos comprueba que sea la que dice su tipo. Las direcciones solo pueden ser de la tienda («/…») o seguras («https://…»).

## Migración 13 · Vista previa

- `store_settings.previews_valid_from`: los enlaces de vista previa de la tienda dados antes de esta fecha ya no valen. Los enlaces no se guardan: van firmados.

## Migración 14 · Descuentos y cupones

- `discounts`: cada descuento, con lo que rebaja, si es automático, sus fechas, sus límites y cuántas veces se ha usado. Se borran marcándolos.
- `discount_targets`: a qué productos o categorías se aplica (sin filas, a todo).
- `coupons`: los códigos, únicos por tienda sin distinguir mayúsculas, solo letras, números, guiones y subrayados.
- `discount_redemptions`: cada pedido que usa un descuento y cuánto ahorró. No se cambian ni se borran.
- `carts.coupon_id`: el cupón que ha puesto quien compra.

## Migración 15 · Dominios propios

- `store_domains` (ya existía): ahora solo admite nombres de dominio en minúsculas y en ASCII.
- `tienda_por_dominio()`: dice de qué tienda es un dominio comprobado (con la tienda publicada) y cuál es su principal. La usa la tienda pública, que no sabe de qué organización es la tienda.
- `dominio_en_uso()`: dice si un dominio ya está en alguna tienda, sin decir en cuál.

## Migración 16 · Cuentas de cliente

- `customer_sessions`: las sesiones de los clientes en la tienda pública (solo la huella de la clave), con su caducidad y cuándo se cerraron.
- `customer_login_codes`: los códigos para entrar, guardados solo como huella firmada con el secreto de la instalación, con sus intentos (como mucho 10) y su caducidad.
- `customers.password_hash` (ya existía): la contraseña del cliente, cifrada como las del panel.

## Migración 17 · Pago en línea

- `pedidos_sin_pagar()`: dice qué pedidos pagados con tarjeta o desde el banco llevan más de un tiempo sin pagarse (de qué organización y tienda son, nada más), para cancelarlos y soltar su género. Es del usuario aparte de lo público (`zoco_escaparate`), que solo puede leer el número, la organización, la tienda, el proveedor, el estado y la fecha de los cobros, y el estado de los pedidos.
- `payment_methods.credentials_ref` (ya existía): ahora solo admite las claves cifradas (con el formato del cifrado de ZOCO), nunca en claro.
- `payment_methods`: una forma de pago con tarjeta o banco no puede estar activa sin claves.
- `webhook_events` (ya existía): cada aviso de un proveedor se apunta una vez, con lo justo para saber qué pasó.

## Migración 18 · Constructor visual

- `themes.draft_tokens` y `themes.draft_updated_at`: el borrador del constructor (secciones de la portada, sus textos y fotos, colores y letras). Lo ve la vista previa, no el público. Al publicarlo pasa a `design_tokens` y se vacía. Los dos van juntos: o hay borrador con su fecha, o no hay ninguno.

## Migración 19 · Packs de productos

- `bundle_items` (estaba en el diseño): lo que lleva cada pack, con cuántas de cada cosa (de 1 a 99) y su orden. Un pack no se lleva a sí mismo. Protegida como las demás tablas de una organización.
- `order_items.bundle_items`: lo que llevaba un pack cuando se vendió, tal cual. Así su salida y su devolución no cambian si después se cambia el pack.
- `carts.coupon_id`: el cupón puesto en un carrito tiene que ser de la misma tienda (la referencia lleva la tienda) y tiene su índice. Lo encontró la prueba del diseño al rehacerlo: el diseño guardado no lo tenía en cuenta.

## Migración 20 · Aviso de pago recibido

- `orders.paid_notice_sent_at`: cuándo se avisó a quien compró de que su pago había llegado. Así el correo sale una sola vez.
- `cobros_por_avisar(desde)`: dice qué pedidos de la tienda están cobrados y sin avisar (de qué organización y tienda son, y su número interno; nada más). Como el barrido de pedidos sin pagar, el aviso no es de ninguna organización; después, cada correo se prepara dentro de la organización del pedido.

## Migración 21 · Aviso de paquete que ha salido

- `shipments.notified_at`: cuándo se avisó a quien compró de que ese paquete había salido. El correo sale una vez por paquete.
- `envios_por_avisar(desde)`: dice qué paquetes de pedidos de la tienda han salido y no se han avisado, igual que `cobros_por_avisar`.

## Migración 22 · Tarjetas regalo

- `gift_cards` y `gift_card_transactions` (estaban en el diseño): cada tarjeta con su moneda, su saldo inicial y el que le queda, su caducidad y cuándo se anuló; y cada movimiento de su saldo (negativo lo gastado, positivo lo devuelto), con su pedido y, si viene de una devolución, con ella. Los movimientos solo se añaden: no se cambian ni se borran. El saldo nunca baja de cero ni pasa del inicial.
- Del código solo se guarda una huella (`code_hash`, que no permite recuperarlo) y sus cuatro últimos caracteres. Las tarjetas vendidas en la tienda guardan además el código cifrado (`code_encrypted`), para enseñárselo a quien la compró.
- `carts.gift_card_id`: la tarjeta puesta en un carrito. `orders.gift_card_id` y `orders.gift_card_amount`: la tarjeta con la que se pagó un pedido y cuánto pagó (entre cero y el total; si hay importe, hay tarjeta).
- `products.is_gift_card` y `order_items.is_gift_card`: el producto que es una tarjeta regalo (siempre digital, sin impuesto y nunca un pack) y las líneas de pedido que lo son, para crear una tarjeta por unidad al cobrarse.

## Migración 23 · Traducciones

- `translations` (estaba en el diseño): una fila por texto, idioma y tienda. Dice de qué es el texto (un producto, una página, un texto fijo de la tienda…), qué parte (el título, la descripción), lo que dice traducido, si lo propuso la IA, cuándo se revisó (vacío mientras está por revisar) y la huella del original del que salió (`source_hash`), con la que se sabe si el original ha cambiado. No puede haber dos traducciones del mismo texto al mismo idioma. Cada organización ve solo las suyas.
- `orders.language`: el idioma en el que se hizo el pedido, para escribir en él los correos que salen después.

## Migración 24 · Quién administra la instalación

- `acceso_administra_la_instalacion(usuario)`: dice si una persona es propietaria (con el rol de sistema, y sin estar limitada a una tienda) de la primera organización que se creó y no está borrada. Es quien puede actualizar ZOCO desde el panel. Como las demás funciones de acceso, es del usuario `zoco_acceso` y solo la puede llamar la aplicación.
- Para poder contestar, `zoco_acceso` puede leer las pertenencias (`memberships`); no puede cambiarlas.

## Migración 25 · Visitas

- `store_visits`: una fila por visitante, día y tienda. Guarda cuántas páginas vio, si vio un producto, si añadió al carrito, si empezó a pagar y si compró, de qué web venía (solo el nombre del sitio), con qué aparato (móvil, tableta u ordenador) y por qué clase de página entró. El visitante es una huella de 32 letras que cambia cada día y en cada tienda: no hay columna para la dirección de internet ni para el navegador.
- `product_views`: una fila por producto y día, con las veces que se vio su ficha y las veces que se añadió al carrito.
- Las dos van separadas por organización como el resto (RLS) y se borran con su tienda. Las cifras de Análisis se calculan al leer; no hay tablas de resumen.

## Migración 26 · Biblioteca de plantillas

- `library_templates`: las plantillas de la biblioteca de cada organización. Su nombre, para qué es, de qué plantilla de serie parte, de dónde viene (propia o importada, y de qué), con qué licencia se usa, el informe de la importación si la hubo y cuál es su versión vigente. Se marcan como borradas.
- `library_template_versions`: cada versión guardada, con su aspecto (sin fotos, logotipo ni categorías), su nota, quién la guardó y cuándo. La aplicación no puede cambiarlas: solo añadirlas, leerlas y borrarlas (al podar las más antiguas).
- `themes` gana dos columnas: de qué plantilla de la biblioteca salió el tema y qué versión lleva puesta. Si la plantilla se borra, el tema se queda como está, sin esa relación.
- Las dos tablas nuevas van separadas por organización (RLS), como el resto.

## Migración 27 · Inteligencia

Seis tablas para la IA (fase 5). Todas son de la organización y llevan la misma separación entre organizaciones que las demás.

- `ai_settings`: una fila por organización, con la parada general (cuándo y quién) y el tope de gasto del mes en céntimos de dólar.
- `ai_agents`: lo que la organización ha cambiado de cada agente (si está activo, su nivel de 0 a 2 y sus instrucciones propias). Los agentes en sí están en el programa.
- `ai_runs`: cada vez que un agente trabaja: quién se lo pidió, desde qué pantalla y tienda, la pregunta, la respuesta o el motivo por el que no terminó, el modelo, los tokens y el coste en millonésimas de dólar.
- `ai_run_steps`: cada herramienta que usó, con lo que pidió y un resumen de lo que recibió. La aplicación no puede cambiarlos.
- `ai_proposals`: los cambios preparados, con lo que había antes, su estado (pendiente, aplicada, descartada) y quién decidió.
- `ai_memories`: lo que la IA recuerda. Se crea ya, pero no se usa hasta la entrega 5.2.

Añade dos permisos, `ia.usar` e `ia.gestionar`, a los roles de propietario y administrador.

## Diseño de las fases 1 a 3

El detalle está en `BASE_DE_DATOS_FASES_1_3.md`: 87 tablas nuevas, que con las 11 de fuera del diseño (las 10 del principio y los códigos de entrada de los clientes) suman 98. Las 61 de la fase 1 ya están en la base de datos real (migración 3). De las 26 de las fases 2 y 3, 13 están ya construidas; las otras 13 siguen como diseño en `packages/database/diseno` y pasan a migraciones cuando se construye cada parte.

**Cómo se ha comprobado.** Las pruebas crean una base de datos aparte, le aplican las migraciones reales, después el paso que lleva del esquema actual al diseñado y después las reglas. Sobre esa base de datos comprueban, con 27 pruebas:

- Que lo aplicado coincide exactamente con el esquema diseñado.
- Que todas las tablas con datos de una organización están protegidas, y que las que no lo están son las siete previstas.
- Que ninguna referencia puede cruzar de una organización a otra, ni de una tienda a otra.
- Que el dinero es decimal exacto, las fechas llevan zona horaria y todas las referencias tienen índice.
- Que la historia (movimientos, facturas, permisos de clientes, auditoría) solo se puede añadir, y que pedidos y cobros no se pueden borrar.
- Que no existe ninguna columna donde guardar una tarjeta.
- Que una compra completa, con producto físico y digital, se guarda y otra organización no ve nada de ella.
- Que la aplicación no puede leer contraseñas y que se entra por las funciones de acceso.

**Lo que aporta al esquema actual.** Tres índices que faltaban en referencias de las tablas actuales, y la relación de `memberships` con su tienda pasa a llevar también la organización.

**Para cambiar el diseño:** se edita `packages/database/diseno/definicion.py` y se ejecuta `pnpm --filter @zoco/database disenar`.

## Pendiente conocido

- (Resuelto en la migración 3) La tabla `users` ya no se puede leer entera: cada persona ve a quienes comparten su organización y nunca las contraseñas.
- La contraseña de los clientes de las tiendas (`customers.password_hash`) tendrá el mismo trato que la de las personas del panel cuando se construya la cuenta de cliente (fase 2).
- La tabla de sucesos de analítica (`diseno/eventos-clickhouse.sql`) no se ha podido ejecutar: en el entorno de trabajo no hay ClickHouse.
- La extensión `pgvector` se activa en la fase 5, con las tablas de memoria de la IA.
- El resto de dominios del documento (catálogo, existencias, clientes, pedidos, plantillas, IA, experimentos, analítica) entran con su fase.
