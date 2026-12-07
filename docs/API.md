# API · Diseño de las fases 1 a 3

Documento generado a partir de `apps/api/diseno/definicion.py`. El contrato completo, en formato OpenAPI 3.1, está en `apps/api/diseno/openapi-fases-1-3.json`.

**350 direcciones**: 1 ya construida, 181 de la fase 1, 114 de la fase 2 y 29 de la fase 3. Todas empiezan por `/api/v1`. Lo que aquí figura es el contrato; los datos exactos de cada petición se detallan al construir cada módulo.

## Normas comunes

- **Versión:** va en la dirección (`/api/v1`). Un cambio que rompa algo sale como `/api/v2`; la anterior sigue funcionando un tiempo anunciado.
- **Quién llama:** el panel entra con una sesión guardada en una cookie protegida, y en todo lo que cambia datos envía además una cabecera contra peticiones falsas. Otros programas usan una clave de la API. La tienda pública no necesita entrar, salvo la cuenta del cliente.
- **Organización y tienda:** la organización sale de la sesión o de la clave, nunca de lo que envía quien llama. La tienda va en la dirección (`/stores/{storeId}/…`).
- **Permisos:** se comprueban siempre en el servidor. Además, la base de datos impide ver datos de otra organización aunque la API se equivocara.
- **No repetir operaciones:** lo que mueve dinero o crea pedidos exige la cabecera `Idempotency-Key`. Repetir la petición con la misma clave devuelve la misma respuesta sin hacerla dos veces.
- **Listas por páginas:** `?limit=50&cursor=…`. La respuesta trae `data` y `nextCursor`. Se filtra con parámetros (`status`, `q`, `created_from`…) y se ordena con `sort` (`-created_at`).
- **Fechas e importes:** fechas en formato ISO 8601 y en UTC. Los importes viajan como texto decimal (`"49.90"`) con su moneda, nunca como número con coma flotante.
- **Nombres de los datos:** en inglés y sin guiones (`createdAt`, `storeId`), como en la base de datos. Los textos que lee una persona (títulos y explicaciones de los errores) van en español.
- **Idioma de la tienda pública:** lo que empieza por `/storefront/{storeId}` contesta en el idioma que diga la cabecera `X-ZOCO-Idioma` (`en`, `fr`…), si la tienda lo tiene; si no, en su idioma principal. Salen traducidos los textos de la tienda (solo lo revisado), los avisos de error y los correos que se manden; la respuesta de la tienda dice en qué idioma va (`language`) y trae los textos fijos traducidos (`ui`). El resto de la API contesta siempre en español.
- **Errores:** todos con la misma forma (`application/problem+json`): código, título en español, qué se puede hacer, los campos que fallan y un identificador para localizarlo.
- **Avisos del proveedor de pagos:** se comprueba la firma, se apunta cada aviso y uno repetido no se atiende dos veces.

## Sistema

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/salud` | Estado de la API, la base de datos y las colas | Cualquiera | Hecha |  |
| GET | `/system/update` | Qué versión hay instalada, si hay una nueva en GitHub y cómo va la actualización | Quien haya entrado | 2 |  |
| POST | `/system/update/check` | Mirar en GitHub si hay versión nueva. No cambia lo instalado | Quien haya entrado | 2 |  |
| POST | `/system/update/apply` | Pedir al servidor que actualice ZOCO. Vuelve a pedir la contraseña | Quien haya entrado | 2 |  |

## Analítica

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/analytics` | Visitas, conversión, ventas, margen, comparación con el periodo anterior y entre tiendas, productos, y lo que merece atención | `analitica.ver` | 3 |  |
| POST | `/storefront/{storeId}/visits` | Apunta una página vista en la tienda. No guarda la dirección de quien visita ni usa cookies | Cualquiera | 3 |  |
| GET | `/overview` | La pantalla de inicio: lo cobrado hoy y este mes, lo que hay por hacer (por preparar, por cobrar, pocas unidades) y los últimos pedidos, en las tiendas a las que llega quien llama | `pedidos.ver` | 3 |  |
| GET | `/analytics/overview` | Cifras de todas las tiendas: vendido, cobrado, margen, pedidos y conversión | `analitica.ver` | 3 |  |
| GET | `/analytics/stores` | Comparativa entre tiendas | `analitica.ver` | 3 |  |
| GET | `/analytics/timeseries` | Evolución día a día de una cifra, por tienda | `analitica.ver` | 3 |  |
| GET | `/stores/{storeId}/analytics/summary` | Cifras de una tienda en un periodo, comparadas con el anterior | `analitica.ver` | 3 |  |
| GET | `/stores/{storeId}/analytics/products` | Productos más vendidos y más rentables | `analitica.ver` | 3 | Por páginas |
| GET | `/stores/{storeId}/analytics/funnel` | Embudo: visitas, carritos, pagos empezados y compras | `analitica.ver` | 3 |  |
| GET | `/stores/{storeId}/analytics/breakdown` | Reparto por canal, país o dispositivo | `analitica.ver` | 3 |  |

## Acceso

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/auth/setup` | Si falta hacer la instalación inicial | Cualquiera | 1 |  |
| POST | `/auth/setup` | Instalación inicial: crea la primera cuenta y su organización. Exige el código de instalación | Cualquiera | 1 |  |
| POST | `/auth/login` | Entrar con correo y contraseña | Cualquiera | 1 |  |
| POST | `/auth/mfa/verify` | Segundo paso: comprobar el código del móvil o uno de rescate | Cualquiera | 1 |  |
| POST | `/auth/logout` | Salir | Quien haya entrado | 1 |  |
| GET | `/auth/session` | Quién ha entrado, en qué organización y con qué permisos | Quien haya entrado | 1 |  |
| POST | `/auth/switch-organization` | Cambiar de organización | Quien haya entrado | 1 |  |
| GET | `/auth/sessions` | Mis sesiones abiertas | Quien haya entrado | 1 |  |
| DELETE | `/auth/sessions/{sessionId}` | Cerrar una de mis sesiones | Quien haya entrado | 1 |  |
| POST | `/auth/sessions/revoke-others` | Cerrar todas mis sesiones menos esta | Quien haya entrado | 1 |  |
| POST | `/auth/password/forgot` | Pedir el enlace para cambiar la contraseña | Cualquiera | 1 |  |
| POST | `/auth/password/reset` | Cambiar la contraseña con el enlace recibido | Cualquiera | 1 |  |
| POST | `/auth/password/change` | Cambiar mi contraseña | Quien haya entrado | 1 |  |
| POST | `/auth/mfa/setup` | Empezar a activar el doble paso | Quien haya entrado | 1 |  |
| POST | `/auth/mfa/enable` | Confirmar el doble paso con un código | Quien haya entrado | 1 |  |
| POST | `/auth/mfa/disable` | Desactivar el doble paso | Quien haya entrado | 1 |  |
| POST | `/auth/mfa/recovery-codes` | Generar códigos de rescate nuevos | Quien haya entrado | 1 |  |
| GET | `/auth/invitations/{token}` | Ver una invitación antes de aceptarla | Cualquiera | 1 |  |
| POST | `/auth/invitations/{token}/accept` | Aceptar una invitación | Cualquiera | 1 |  |

## Organización

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/organizations` | Organizaciones a las que pertenezco | Quien haya entrado | 1 |  |
| POST | `/organizations` | Crear una organización | Quien haya entrado | 1 |  |
| GET | `/organizations/current` | Datos de la organización en la que estoy | Quien haya entrado | 1 |  |
| PATCH | `/organizations/current` | Cambiar los datos de la organización | `organizacion.administrar` | 1 |  |
| GET | `/members` | Personas de la organización | `usuarios.gestionar` | 1 | Por páginas |
| PATCH | `/members/{memberId}` | Cambiar el rol de una persona o su tienda | `usuarios.gestionar` | 1 |  |
| DELETE | `/members/{memberId}` | Quitar a una persona de la organización | `usuarios.gestionar` | 1 |  |
| GET | `/invitations` | Lista de invitaciones | `usuarios.gestionar` | 1 | Por páginas |
| POST | `/invitations` | Crear una invitación | `usuarios.gestionar` | 1 |  |
| DELETE | `/invitations/{invitacionId}` | Borrar una invitación | `usuarios.gestionar` | 1 |  |
| GET | `/roles` | Lista de roles | `usuarios.gestionar` | 1 | Por páginas |
| POST | `/roles` | Crear un rol | `organizacion.administrar` | 1 |  |
| GET | `/roles/{rolId}` | Ver un rol | `usuarios.gestionar` | 1 |  |
| PATCH | `/roles/{rolId}` | Cambiar un rol | `organizacion.administrar` | 1 |  |
| DELETE | `/roles/{rolId}` | Borrar un rol | `organizacion.administrar` | 1 |  |
| GET | `/permissions` | Catálogo de permisos | Quien haya entrado | 1 |  |
| GET | `/api-keys` | Lista de claves de la API | `claves_api.gestionar` | 1 | Por páginas |
| POST | `/api-keys` | Crear una clave | `claves_api.gestionar` | 1 |  |
| DELETE | `/api-keys/{claveId}` | Borrar una clave | `claves_api.gestionar` | 1 |  |
| GET | `/audit-logs` | Registro de actividad: quién hizo qué y cuándo | `auditoria.ver` | 1 | Por páginas |
| GET | `/security-events` | Sucesos de seguridad | `seguridad.ver` | 3 | Por páginas |

## Tiendas

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/stores` | Lista de tiendas | `tiendas.ver` | 1 | Por páginas |
| POST | `/stores` | Crear una tienda | `tiendas.gestionar` | 1 |  |
| GET | `/stores/{storeId}` | Ver una tienda | `tiendas.ver` | 1 |  |
| PATCH | `/stores/{storeId}` | Cambiar una tienda | `tiendas.gestionar` | 1 |  |
| POST | `/stores/{storeId}/duplicate` | Duplicar una tienda como punto de partida de otra | `tiendas.gestionar` | 1 | No se repite |
| POST | `/stores/{storeId}/archive` | Archivar una tienda | `tiendas.gestionar` | 1 |  |
| POST | `/stores/{storeId}/restore` | Recuperar una tienda archivada | `tiendas.gestionar` | 1 |  |
| GET | `/stores/{storeId}/settings` | Marca, SEO y configuración de IA de la tienda | `tiendas.ver` | 1 |  |
| PATCH | `/stores/{storeId}/settings` | Cambiar la marca, el SEO o la configuración de IA | `tiendas.gestionar` | 1 |  |
| PUT | `/stores/{storeId}/languages` | Fijar los idiomas de la tienda | `tiendas.gestionar` | 1 |  |
| PUT | `/stores/{storeId}/currencies` | Fijar las monedas de la tienda | `tiendas.gestionar` | 1 |  |
| GET | `/stores/{storeId}/tax-classes` | Lista de tipos de impuesto | `tiendas.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/tax-classes` | Crear un tipo de impuesto | `tiendas.gestionar` | 1 |  |
| PATCH | `/stores/{storeId}/tax-classes/{impuestoId}` | Cambiar un tipo de impuesto | `tiendas.gestionar` | 1 |  |
| DELETE | `/stores/{storeId}/tax-classes/{impuestoId}` | Borrar un tipo de impuesto | `tiendas.gestionar` | 1 |  |
| GET | `/stores/{storeId}/tax-rates` | Lista de porcentajes de impuesto | `tiendas.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/tax-rates` | Crear un porcentaje de impuesto | `tiendas.gestionar` | 1 |  |
| PATCH | `/stores/{storeId}/tax-rates/{porcentajeId}` | Cambiar un porcentaje de impuesto | `tiendas.gestionar` | 1 |  |
| DELETE | `/stores/{storeId}/tax-rates/{porcentajeId}` | Borrar un porcentaje de impuesto | `tiendas.gestionar` | 1 |  |
| GET | `/stores/{storeId}/payment-methods` | Lista de formas de pago | `tiendas.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/payment-methods` | Crear una forma de pago | `tiendas.gestionar` | 1 |  |
| PATCH | `/stores/{storeId}/payment-methods/{formaDePagoId}` | Cambiar una forma de pago | `tiendas.gestionar` | 1 |  |
| DELETE | `/stores/{storeId}/payment-methods/{formaDePagoId}` | Borrar una forma de pago | `tiendas.gestionar` | 1 |  |
| PUT | `/stores/{storeId}/payment-methods/{formaDePagoId}/credentials` | Conectar una forma de pago con tarjeta o banco con las claves de su proveedor (se guardan cifradas y no se vuelven a enseñar) | `tiendas.gestionar` | 2 |  |
| DELETE | `/stores/{storeId}/payment-methods/{formaDePagoId}/credentials` | Desconectar una forma de pago: se borran sus claves y se desactiva | `tiendas.gestionar` | 2 |  |
| POST | `/stores/{storeId}/payment-methods/{formaDePagoId}/test` | Comprobar con el proveedor que las claves de una forma de pago valen | `tiendas.gestionar` | 2 |  |
| GET | `/stores/{storeId}/shipping-zones` | Lista de zonas de envío | `tiendas.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/shipping-zones` | Crear una zona de envío | `tiendas.gestionar` | 1 |  |
| PATCH | `/stores/{storeId}/shipping-zones/{zonaId}` | Cambiar una zona de envío | `tiendas.gestionar` | 1 |  |
| DELETE | `/stores/{storeId}/shipping-zones/{zonaId}` | Borrar una zona de envío | `tiendas.gestionar` | 1 |  |
| GET | `/stores/{storeId}/shipping-methods` | Lista de formas de envío | `tiendas.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/shipping-methods` | Crear una forma de envío | `tiendas.gestionar` | 1 |  |
| PATCH | `/stores/{storeId}/shipping-methods/{formaDeEnvioId}` | Cambiar una forma de envío | `tiendas.gestionar` | 1 |  |
| DELETE | `/stores/{storeId}/shipping-methods/{formaDeEnvioId}` | Borrar una forma de envío | `tiendas.gestionar` | 1 |  |
| GET | `/stores/{storeId}/domains` | Lista de dominios | `tiendas.ver` | 2 | Por páginas |
| POST | `/stores/{storeId}/domains` | Crear un dominio | `tiendas.gestionar` | 2 |  |
| DELETE | `/stores/{storeId}/domains/{dominioId}` | Borrar un dominio | `tiendas.gestionar` | 2 |  |
| POST | `/stores/{storeId}/domains/{dominioId}/verify` | Comprobar que el dominio apunta a la tienda | `tiendas.gestionar` | 2 |  |
| POST | `/stores/{storeId}/domains/{dominioId}/primary` | Hacer principal un dominio | `tiendas.gestionar` | 2 |  |
| GET | `/storefront/domains/lookup` | De qué tienda es un dominio comprobado (lo usa la tienda pública) | Cualquiera | 2 |  |
| GET | `/storefront/domains/tls-allowed` | Si se puede pedir un certificado para un dominio (lo pregunta el servidor web) | Cualquiera | 2 |  |
| GET | `/stores/{storeId}/publications` | Historial de publicaciones de la tienda | `tiendas.ver` | 2 | Por páginas |
| GET | `/stores/{storeId}/publish` | Qué le falta a la tienda para publicarla | `tiendas.ver` | 2 |  |
| POST | `/stores/{storeId}/publish` | Publicar la tienda | `tiendas.publicar` | 2 | No se repite |
| POST | `/stores/{storeId}/unpublish` | Retirar la tienda de internet | `tiendas.publicar` | 2 |  |
| POST | `/stores/{storeId}/publications/{publicacionId}/restore` | Volver a una publicación anterior | `tiendas.publicar` | 2 | No se repite |

## Catálogo

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/stores/{storeId}/products` | Lista de productos | `productos.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/products` | Crear un producto | `productos.gestionar` | 1 |  |
| GET | `/stores/{storeId}/products/{productoId}` | Ver un producto | `productos.ver` | 1 |  |
| PATCH | `/stores/{storeId}/products/{productoId}` | Cambiar un producto | `productos.gestionar` | 1 |  |
| DELETE | `/stores/{storeId}/products/{productoId}` | Borrar un producto | `productos.gestionar` | 1 |  |
| POST | `/stores/{storeId}/products/{productoId}/archive` | Archivar un producto | `productos.gestionar` | 1 |  |
| POST | `/stores/{storeId}/products/{productoId}/duplicate` | Duplicar un producto | `productos.gestionar` | 1 | No se repite |
| GET | `/stores/{storeId}/products/{productoId}/variants` | Lista de variantes de un producto | `productos.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/products/{productoId}/variants` | Crear una variante | `productos.gestionar` | 1 |  |
| GET | `/stores/{storeId}/products/{productoId}/variants/{varianteId}` | Ver una variante | `productos.ver` | 1 |  |
| PATCH | `/stores/{storeId}/products/{productoId}/variants/{varianteId}` | Cambiar una variante | `productos.gestionar` | 1 |  |
| DELETE | `/stores/{storeId}/products/{productoId}/variants/{varianteId}` | Borrar una variante | `productos.gestionar` | 1 |  |
| PUT | `/stores/{storeId}/products/{productoId}/variants/{varianteId}/prices` | Fijar el precio, el precio anterior y el coste de una variante | `productos.gestionar` | 1 |  |
| GET | `/stores/{storeId}/products/{productoId}/variants/{varianteId}/prices` | Precios de una variante y su historial | `productos.ver` | 1 |  |
| POST | `/stores/{storeId}/products/{productoId}/images` | Añadir una foto a un producto (los vídeos llegarán más adelante) | `productos.gestionar` | 1 |  |
| PUT | `/stores/{storeId}/products/{productoId}/images/order` | Ordenar las fotos de un producto | `productos.gestionar` | 1 |  |
| PATCH | `/stores/{storeId}/products/{productoId}/images/{imagenId}` | Cambiar el texto de una foto o la variante que enseña | `productos.gestionar` | 1 |  |
| DELETE | `/stores/{storeId}/products/{productoId}/images/{imagenId}` | Quitar una foto de un producto | `productos.gestionar` | 1 |  |
| PUT | `/stores/{storeId}/products/{productoId}/categories` | Fijar las categorías de un producto | `productos.gestionar` | 1 |  |
| GET | `/stores/{storeId}/products/{productoId}/bundle/options` | Lo que puede llevar un pack: lo que se envía, con su mismo impuesto, sin archivar y que no es otro pack | `productos.ver` | 2 |  |
| PUT | `/stores/{storeId}/products/{productoId}/bundle` | Convertir un producto en pack con lo que lleva, cambiar lo que lleva o, sin nada, dejar de ser pack | `productos.gestionar` | 2 |  |
| PUT | `/stores/{storeId}/products/{productoId}/relations` | Fijar los productos relacionados | `productos.gestionar` | 1 |  |
| PUT | `/stores/{storeId}/products/{productoId}/variants/{varianteId}/digital-file` | Fijar el archivo que se descarga al comprar una variante digital | `productos.gestionar` | 1 |  |
| PUT | `/stores/{storeId}/products/{productoId}/variants/{varianteId}/bundle-items` | Fijar de qué se compone un pack | `productos.gestionar` | 2 |  |
| GET | `/stores/{storeId}/categories` | Lista de categorías | `productos.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/categories` | Crear una categoría | `productos.gestionar` | 1 |  |
| GET | `/stores/{storeId}/categories/{categoriaId}` | Ver una categoría | `productos.ver` | 1 |  |
| PATCH | `/stores/{storeId}/categories/{categoriaId}` | Cambiar una categoría | `productos.gestionar` | 1 |  |
| DELETE | `/stores/{storeId}/categories/{categoriaId}` | Borrar una categoría | `productos.gestionar` | 1 |  |
| GET | `/stores/{storeId}/attributes` | Lista de características (talla, color, formato) | `productos.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/attributes` | Crear una característica | `productos.gestionar` | 1 |  |
| PATCH | `/stores/{storeId}/attributes/{caracteristicaId}` | Cambiar una característica | `productos.gestionar` | 1 |  |
| DELETE | `/stores/{storeId}/attributes/{caracteristicaId}` | Borrar una característica | `productos.gestionar` | 1 |  |
| GET | `/stores/{storeId}/translations` | Cuánto hay traducido, por revisar y sin traducir en cada idioma de la tienda, y si la IA está conectada | `tiendas.ver` | 2 |  |
| GET | `/stores/{storeId}/translations/{language}` | Los textos de un grupo en un idioma: el original, su traducción y su estado | `tiendas.ver` | 2 |  |
| PUT | `/stores/{storeId}/translations/{language}` | Escribir o corregir una traducción a mano. Queda revisada y se ve en la tienda | `tiendas.gestionar` | 2 |  |
| POST | `/stores/{storeId}/translations/{language}/propose` | Pedir a la IA que proponga traducciones. Quedan por revisar: no se ven en la tienda | `tiendas.gestionar` | 2 |  |
| POST | `/stores/{storeId}/translations/{language}/review` | Dar por buenas las propuestas de la IA | `tiendas.gestionar` | 2 |  |
| POST | `/stores/{storeId}/translations/{language}/remove` | Quitar unas traducciones | `tiendas.gestionar` | 2 |  |

## Archivos

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| POST | `/stores/{storeId}/assets` | Apuntar un archivo para subirlo (devuelve dónde subirlo) | `productos.gestionar` | 1 |  |
| PUT | `/stores/{storeId}/assets/{archivoId}/content` | Subir el contenido de un archivo apuntado: se comprueba qué es mirando su contenido | `productos.gestionar` | 1 |  |
| GET | `/stores/{storeId}/assets/{archivoId}/content` | Ver o descargar un archivo | `productos.ver` | 1 |  |
| POST | `/stores/{storeId}/assets/{archivoId}/complete` | Confirmar que un archivo subido directamente al almacén ha llegado (subida directa, para archivos muy grandes) | `productos.gestionar` | 2 |  |
| GET | `/stores/{storeId}/assets` | Lista de archivos | `productos.ver` | 1 | Por páginas |
| DELETE | `/stores/{storeId}/assets/{archivoId}` | Borrar un archivo | `productos.gestionar` | 1 |  |

## Existencias

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/warehouses` | Lista de almacenes | `existencias.ver` | 1 | Por páginas |
| POST | `/warehouses` | Crear un almacén | `existencias.gestionar` | 1 |  |
| GET | `/warehouses/{almacenId}` | Ver un almacén | `existencias.ver` | 1 |  |
| PATCH | `/warehouses/{almacenId}` | Cambiar un almacén | `existencias.gestionar` | 1 |  |
| DELETE | `/warehouses/{almacenId}` | Borrar un almacén | `existencias.gestionar` | 1 |  |
| PUT | `/stores/{storeId}/warehouses` | Fijar qué almacenes usa la tienda | `existencias.gestionar` | 1 |  |
| GET | `/stores/{storeId}/inventory` | Existencias de la tienda por variante y almacén | `existencias.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/inventory/adjustments` | Ajustar existencias a mano, con su motivo | `existencias.gestionar` | 1 | No se repite |
| POST | `/stores/{storeId}/inventory/transfers` | Mover existencias de un almacén a otro | `existencias.gestionar` | 1 | No se repite |
| GET | `/stores/{storeId}/inventory/movements` | Entradas y salidas de existencias | `existencias.ver` | 1 | Por páginas |
| PATCH | `/stores/{storeId}/inventory/{varianteId}/threshold` | Fijar a partir de cuántas unidades avisar | `existencias.gestionar` | 1 |  |

## Compras

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/suppliers` | Lista de proveedores | `existencias.ver` | 1 | Por páginas |
| POST | `/suppliers` | Crear un proveedor | `compras.gestionar` | 1 |  |
| GET | `/suppliers/{proveedorId}` | Ver un proveedor | `existencias.ver` | 1 |  |
| PATCH | `/suppliers/{proveedorId}` | Cambiar un proveedor | `compras.gestionar` | 1 |  |
| DELETE | `/suppliers/{proveedorId}` | Borrar un proveedor | `compras.gestionar` | 1 |  |
| PUT | `/stores/{storeId}/variants/{varianteId}/suppliers` | Fijar qué proveedores sirven una variante | `compras.gestionar` | 1 |  |
| GET | `/purchase-orders` | Lista de pedidos de compra | `existencias.ver` | 1 | Por páginas |
| POST | `/purchase-orders` | Crear un pedido de compra | `compras.gestionar` | 1 |  |
| GET | `/purchase-orders/{pedidoDeCompraId}` | Ver un pedido de compra | `existencias.ver` | 1 |  |
| PATCH | `/purchase-orders/{pedidoDeCompraId}` | Cambiar un pedido de compra | `compras.gestionar` | 1 |  |
| DELETE | `/purchase-orders/{pedidoDeCompraId}` | Borrar un pedido de compra | `compras.gestionar` | 1 |  |
| POST | `/purchase-orders/{pedidoDeCompraId}/send` | Dar por enviado al proveedor un pedido de compra | `compras.gestionar` | 1 |  |
| POST | `/purchase-orders/{pedidoDeCompraId}/receive` | Apuntar lo recibido de un pedido de compra | `compras.gestionar` | 1 | No se repite |

## Clientes

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/stores/{storeId}/customers` | Lista de clientes | `clientes.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/customers` | Crear un cliente | `clientes.gestionar` | 1 |  |
| GET | `/stores/{storeId}/customers/{clienteId}` | Ver un cliente | `clientes.ver` | 1 |  |
| PATCH | `/stores/{storeId}/customers/{clienteId}` | Cambiar un cliente | `clientes.gestionar` | 1 |  |
| GET | `/stores/{storeId}/customers/{clienteId}/addresses` | Lista de direcciones de un cliente | `clientes.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/customers/{clienteId}/addresses` | Crear una dirección | `clientes.gestionar` | 1 |  |
| PATCH | `/stores/{storeId}/customers/{clienteId}/addresses/{direccionId}` | Cambiar una dirección | `clientes.gestionar` | 1 |  |
| DELETE | `/stores/{storeId}/customers/{clienteId}/addresses/{direccionId}` | Borrar una dirección | `clientes.gestionar` | 1 |  |
| GET | `/stores/{storeId}/customers/{clienteId}/consents` | Permisos que ha dado y retirado un cliente | `clientes.ver` | 1 |  |
| POST | `/stores/{storeId}/customers/{clienteId}/consents` | Apuntar un permiso dado o retirado | `clientes.gestionar` | 1 |  |
| GET | `/stores/{storeId}/customers/{clienteId}/orders` | Pedidos de un cliente | `pedidos.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/customers/{clienteId}/anonymize` | Borrar los datos personales de un cliente (derecho al olvido) | `clientes.gestionar` | 1 | No se repite |
| GET | `/stores/{storeId}/customers/{clienteId}/export` | Todos los datos de un cliente, para entregárselos | `clientes.exportar` | 1 |  |
| GET | `/stores/{storeId}/segments` | Lista de grupos de clientes | `clientes.ver` | 1 | Por páginas |
| POST | `/stores/{storeId}/segments` | Crear un grupo de clientes | `clientes.gestionar` | 1 |  |
| GET | `/stores/{storeId}/segments/{grupoId}` | Ver un grupo de clientes | `clientes.ver` | 1 |  |
| PATCH | `/stores/{storeId}/segments/{grupoId}` | Cambiar un grupo de clientes | `clientes.gestionar` | 1 |  |
| DELETE | `/stores/{storeId}/segments/{grupoId}` | Borrar un grupo de clientes | `clientes.gestionar` | 1 |  |

## Pedidos

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/stores/{storeId}/orders` | Lista de pedidos | `pedidos.ver` | 1 | Por páginas |
| GET | `/stores/{storeId}/orders/{pedidoId}` | Ver un pedido | `pedidos.ver` | 1 |  |
| PATCH | `/stores/{storeId}/orders/{pedidoId}` | Cambiar un pedido | `pedidos.gestionar` | 1 |  |
| POST | `/stores/{storeId}/orders` | Crear un pedido a mano | `pedidos.gestionar` | 1 | No se repite |
| POST | `/stores/{storeId}/orders/{pedidoId}/cancel` | Cancelar un pedido | `pedidos.gestionar` | 1 | No se repite |
| GET | `/stores/{storeId}/orders/{pedidoId}/history` | Cambios de estado de un pedido | `pedidos.ver` | 1 |  |
| POST | `/stores/{storeId}/orders/{pedidoId}/shipments` | Crear un envío | `pedidos.gestionar` | 1 | No se repite |
| PATCH | `/stores/{storeId}/orders/{pedidoId}/shipments/{envioId}` | Cambiar el estado o el seguimiento de un envío | `pedidos.gestionar` | 1 |  |
| POST | `/stores/{storeId}/orders/{pedidoId}/returns` | Abrir una devolución | `pedidos.gestionar` | 1 | No se repite |
| PATCH | `/stores/{storeId}/orders/{pedidoId}/returns/{devolucionId}` | Aprobar, rechazar o recibir una devolución | `pedidos.gestionar` | 1 |  |
| GET | `/stores/{storeId}/orders/{pedidoId}/invoices` | Facturas de un pedido | `pedidos.ver` | 1 |  |
| POST | `/stores/{storeId}/orders/{pedidoId}/invoices` | Emitir la factura de un pedido | `facturas.emitir` | 1 | No se repite |
| POST | `/stores/{storeId}/orders/{pedidoId}/invoices/{facturaId}/rectify` | Emitir una factura rectificativa | `facturas.emitir` | 1 | No se repite |
| GET | `/stores/{storeId}/orders/{pedidoId}/invoices/{facturaId}/pdf` | Descargar una factura en PDF | `pedidos.ver` | 1 |  |
| POST | `/stores/{storeId}/orders/{pedidoId}/downloads` | Dar los enlaces de descarga que falten (por ejemplo, si el archivo se subió después de cobrar) | `pedidos.gestionar` | 1 |  |
| POST | `/stores/{storeId}/orders/{pedidoId}/downloads/{descargaId}/link` | Hacer un enlace de descarga nuevo para mandárselo al cliente (el anterior deja de valer) | `pedidos.gestionar` | 1 |  |
| POST | `/stores/{storeId}/orders/{pedidoId}/downloads/{descargaId}/extend` | Dar más descargas o más días a un enlace de descarga | `pedidos.gestionar` | 1 |  |
| GET | `/stores/{storeId}/invoices` | Facturas y rectificativas de la tienda | `pedidos.ver` | 1 | Por páginas |
| GET | `/stores/{storeId}/invoices/{facturaId}` | Ver una factura | `pedidos.ver` | 1 |  |

## Pagos

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/stores/{storeId}/orders/{pedidoId}/payments` | Cobros y reembolsos de un pedido | `pagos.ver` | 1 |  |
| POST | `/stores/{storeId}/orders/{pedidoId}/payments` | Empezar un cobro con el proveedor de pagos | `pagos.reembolsar` | 1 | No se repite |
| POST | `/stores/{storeId}/payments/{pagoId}/capture` | Cobrar un pago que estaba solo autorizado | `pagos.reembolsar` | 1 | No se repite |
| POST | `/stores/{storeId}/payments/{pagoId}/refunds` | Reembolsar un cobro, entero o en parte | `pagos.reembolsar` | 1 | No se repite |
| POST | `/payments/webhooks/{provider}` | Aviso del proveedor de pagos. Se comprueba su firma y no se atiende dos veces | El proveedor de pagos, con su firma | 1 |  |

## Datos

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| POST | `/stores/{storeId}/imports` | Comprobar un CSV de productos o clientes (sin guardar nada) o empezar a importarlo. Entiende el CSV de ZOCO y el de Shopify | `datos.importar` | 1 | No se repite |
| GET | `/stores/{storeId}/imports` | Importaciones hechas y en marcha | `datos.importar` | 1 | Por páginas |
| GET | `/stores/{storeId}/imports/{importacionId}` | Avance de una importación | `datos.importar` | 1 |  |
| GET | `/stores/{storeId}/imports/{importacionId}/errors` | Filas que no se han podido traer, con el motivo | `datos.importar` | 1 | Por páginas |
| POST | `/stores/{storeId}/imports/{importacionId}/cancel` | Parar una importación | `datos.importar` | 1 |  |
| POST | `/exports` | Exportar productos, clientes o pedidos de una tienda a un archivo CSV (para Excel o estándar) | `clientes.exportar` | 1 | No se repite |
| GET | `/exports` | Exportaciones pedidas | `clientes.exportar` | 1 | Por páginas |
| GET | `/exports/{exportacionId}` | Estado de una exportación y enlace de descarga | `clientes.exportar` | 1 |  |
| GET | `/exports/{exportacionId}/download` | Descargar el archivo de una exportación (durante 7 días) | `clientes.exportar` | 1 |  |

## Descuentos

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/stores/{storeId}/discounts` | Lista de descuentos | `productos.ver` | 2 | Por páginas |
| POST | `/stores/{storeId}/discounts` | Crear un descuento | `descuentos.gestionar` | 2 |  |
| GET | `/stores/{storeId}/discounts/{descuentoId}` | Ver un descuento | `productos.ver` | 2 |  |
| PATCH | `/stores/{storeId}/discounts/{descuentoId}` | Cambiar un descuento | `descuentos.gestionar` | 2 |  |
| DELETE | `/stores/{storeId}/discounts/{descuentoId}` | Borrar un descuento | `descuentos.gestionar` | 2 |  |
| GET | `/stores/{storeId}/discounts/{descuentoId}/coupons` | Lista de cupones de un descuento | `productos.ver` | 2 | Por páginas |
| POST | `/stores/{storeId}/discounts/{descuentoId}/coupons` | Crear un cupón | `descuentos.gestionar` | 2 |  |
| PATCH | `/stores/{storeId}/discounts/{descuentoId}/coupons/{cuponId}` | Cambiar un cupón | `descuentos.gestionar` | 2 |  |
| DELETE | `/stores/{storeId}/discounts/{descuentoId}/coupons/{cuponId}` | Borrar un cupón | `descuentos.gestionar` | 2 |  |
| GET | `/stores/{storeId}/gift-cards` | Lista de tarjetas regalo | `pagos.ver` | 2 | Por páginas |
| POST | `/stores/{storeId}/gift-cards` | Crear una tarjeta regalo. El código se enseña una sola vez | `descuentos.gestionar` | 2 | No se repite |
| GET | `/stores/{storeId}/gift-cards/{tarjetaId}` | Ver una tarjeta regalo y sus movimientos | `pagos.ver` | 2 |  |
| POST | `/stores/{storeId}/gift-cards/{tarjetaId}/disable` | Anular una tarjeta regalo | `descuentos.gestionar` | 2 |  |
| POST | `/stores/{storeId}/orders/{pedidoId}/gift-card/refund` | Devolver a su tarjeta regalo un pedido que la tarjeta pagó entero | `pagos.reembolsar` | 2 | No se repite |

## Diseño

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/stores/{storeId}/themes` | Lista de temas | `tiendas.ver` | 2 | Por páginas |
| POST | `/stores/{storeId}/themes` | Crear un tema | `diseno.editar` | 2 |  |
| GET | `/stores/{storeId}/themes/{temaId}` | Ver un tema | `tiendas.ver` | 2 |  |
| PATCH | `/stores/{storeId}/themes/{temaId}` | Cambiar un tema | `diseno.editar` | 2 |  |
| DELETE | `/stores/{storeId}/themes/{temaId}` | Borrar un tema | `diseno.editar` | 2 |  |
| POST | `/stores/{storeId}/themes/{temaId}/activate` | Activar un tema | `diseno.editar` | 2 |  |
| PUT | `/stores/{storeId}/themes/{temaId}/draft` | Guardar el borrador del constructor visual (lo ve la vista previa, no el público) | `diseno.editar` | 2 |  |
| POST | `/stores/{storeId}/themes/{temaId}/draft/publish` | Publicar el borrador del constructor visual | `diseno.editar` | 2 | No se repite |
| DELETE | `/stores/{storeId}/themes/{temaId}/draft` | Descartar el borrador del constructor visual | `diseno.editar` | 2 |  |
| GET | `/library/templates` | La biblioteca de plantillas de la organización, con las tiendas donde se usa cada una | `tiendas.ver` | 4 |  |
| POST | `/library/templates` | Guardar una plantilla nueva: en blanco sobre una de serie o con el aspecto de un tema de una tienda | `diseno.editar` | 4 |  |
| POST | `/library/templates/import` | Importar una plantilla de un archivo: una de ZOCO exportada, un tema de Shopify en ZIP o una web o proyecto en ZIP. Solo se leen datos: nada se ejecuta | `diseno.editar` | 4 |  |
| GET | `/library/templates/{templateId}` | Una plantilla de la biblioteca, con sus versiones y dónde se usa | `tiendas.ver` | 4 |  |
| GET | `/library/templates/{templateId}/export` | Descargar una plantilla de la biblioteca en un archivo, para guardarla o llevarla a otro ZOCO | `tiendas.ver` | 4 |  |
| PATCH | `/library/templates/{templateId}` | Cambiar el nombre o la descripción de una plantilla | `diseno.editar` | 4 |  |
| DELETE | `/library/templates/{templateId}` | Borrar una plantilla de la biblioteca. Las tiendas que la usan no cambian | `diseno.editar` | 4 |  |
| POST | `/library/templates/{templateId}/versions` | Guardar una versión nueva con el aspecto que tiene ahora un tema de una tienda | `diseno.editar` | 4 |  |
| POST | `/library/templates/{templateId}/restore` | Volver a una versión anterior (se guarda como versión nueva) | `diseno.editar` | 4 |  |
| POST | `/library/templates/{templateId}/duplicate` | Duplicar una plantilla | `diseno.editar` | 4 | No se repite |
| POST | `/library/templates/{templateId}/apply` | Poner una plantilla en una o varias tiendas, como tema guardado de cada una, y activarla si se pide | `diseno.editar` | 4 |  |
| GET | `/stores/{storeId}/pages` | Lista de páginas | `tiendas.ver` | 2 | Por páginas |
| POST | `/stores/{storeId}/pages` | Crear una página | `diseno.editar` | 2 |  |
| GET | `/stores/{storeId}/pages/{paginaId}` | Ver una página | `tiendas.ver` | 2 |  |
| PATCH | `/stores/{storeId}/pages/{paginaId}` | Cambiar una página | `diseno.editar` | 2 |  |
| DELETE | `/stores/{storeId}/pages/{paginaId}` | Borrar una página | `diseno.editar` | 2 |  |
| GET | `/stores/{storeId}/pages/{paginaId}/versions` | Versiones guardadas de una página | `tiendas.ver` | 2 | Por páginas |
| POST | `/stores/{storeId}/pages/{paginaId}/versions` | Guardar una versión nueva de una página (se valida el formato) | `diseno.editar` | 2 |  |
| GET | `/stores/{storeId}/pages/{paginaId}/versions/{versionId}` | Ver una versión de una página | `tiendas.ver` | 2 |  |
| POST | `/stores/{storeId}/pages/{paginaId}/versions/{versionId}/restore` | Recuperar una versión anterior como borrador | `diseno.editar` | 2 |  |
| GET | `/stores/{storeId}/sections` | Lista de secciones guardadas | `tiendas.ver` | 2 | Por páginas |
| POST | `/stores/{storeId}/sections` | Crear una sección guardada | `diseno.editar` | 2 |  |
| GET | `/stores/{storeId}/sections/{seccionId}` | Ver una sección guardada | `tiendas.ver` | 2 |  |
| PATCH | `/stores/{storeId}/sections/{seccionId}` | Cambiar una sección guardada | `diseno.editar` | 2 |  |
| DELETE | `/stores/{storeId}/sections/{seccionId}` | Borrar una sección guardada | `diseno.editar` | 2 |  |
| GET | `/components` | Catálogo de piezas para montar páginas | Quien haya entrado | 2 |  |
| GET | `/templates` | Plantillas que se pueden elegir para una tienda | Quien haya entrado | 2 |  |
| GET | `/stores/{storeId}/menus` | Los dos menús de la tienda (el de arriba y el del pie) | `tiendas.ver` | 2 |  |
| GET | `/stores/{storeId}/menus/{menu}` | Ver un menú («principal» o «pie») | `tiendas.ver` | 2 |  |
| PUT | `/stores/{storeId}/menus/{menu}` | Guardar un menú entero, con sus enlaces en orden | `diseno.editar` | 2 |  |
| DELETE | `/stores/{storeId}/menus/{menu}` | Quitar el menú propio: la tienda vuelve al de siempre | `diseno.editar` | 2 |  |
| GET | `/stores/{storeId}/redirects` | Lista de redirecciones | `tiendas.ver` | 2 | Por páginas |
| POST | `/stores/{storeId}/redirects` | Crear una redirección | `diseno.editar` | 2 |  |
| PATCH | `/stores/{storeId}/redirects/{redireccionId}` | Cambiar una redirección | `diseno.editar` | 2 |  |
| DELETE | `/stores/{storeId}/redirects/{redireccionId}` | Borrar una redirección | `diseno.editar` | 2 |  |
| POST | `/stores/{storeId}/preview-links` | Crear un enlace privado para ver la tienda sin publicarla | `diseno.editar` | 2 |  |
| POST | `/stores/{storeId}/preview-links/builder` | La dirección con la que el constructor visual enseña la tienda dentro del panel, con los cambios sin publicar | `diseno.editar` | 2 |  |
| DELETE | `/stores/{storeId}/preview-links` | Anular todos los enlaces de vista previa dados hasta ahora | `diseno.editar` | 2 |  |

## Tienda pública

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/storefront/{storeId}` | Datos públicos de la tienda: nombre, marca, idiomas y monedas | Cualquiera | 2 |  |
| GET | `/storefront/{storeId}/pages/{slug}` | Una página publicada | Cualquiera | 2 |  |
| GET | `/storefront/{storeId}/menus/{key}` | Un menú de la tienda | Cualquiera | 2 |  |
| GET | `/storefront/{storeId}/products` | Productos a la venta, con filtros | Cualquiera | 2 | Por páginas |
| GET | `/storefront/{storeId}/products/{slug}` | Un producto a la venta | Cualquiera | 2 |  |
| GET | `/storefront/{storeId}/categories` | Categorías de la tienda | Cualquiera | 2 |  |
| GET | `/storefront/{storeId}/categories/{slug}` | Una categoría con sus productos | Cualquiera | 2 | Por páginas |
| GET | `/storefront/{storeId}/images/{archivoId}` | Una foto de un producto a la venta | Cualquiera | 2 |  |
| POST | `/storefront/{storeId}/carts` | Crear un carrito | Cualquiera | 2 |  |
| GET | `/storefront/{storeId}/carts/{cartToken}` | Ver un carrito con sus importes calculados | Cualquiera | 2 |  |
| POST | `/storefront/{storeId}/carts/{cartToken}/items` | Añadir un producto al carrito | Cualquiera | 2 |  |
| PATCH | `/storefront/{storeId}/carts/{cartToken}/items/{lineaId}` | Cambiar la cantidad de una línea | Cualquiera | 2 |  |
| DELETE | `/storefront/{storeId}/carts/{cartToken}/items/{lineaId}` | Quitar una línea del carrito | Cualquiera | 2 |  |
| POST | `/storefront/{storeId}/carts/{cartToken}/coupon` | Aplicar un cupón al carrito | Cualquiera | 2 |  |
| DELETE | `/storefront/{storeId}/carts/{cartToken}/coupon` | Quitar el cupón del carrito | Cualquiera | 2 |  |
| POST | `/storefront/{storeId}/carts/{cartToken}/gift-card` | Usar una tarjeta regalo en el carrito | Cualquiera | 2 |  |
| DELETE | `/storefront/{storeId}/carts/{cartToken}/gift-card` | Quitar la tarjeta regalo del carrito | Cualquiera | 2 |  |
| GET | `/storefront/{storeId}/carts/{cartToken}/shipping-options` | Formas de envío posibles para una dirección | Cualquiera | 2 |  |
| POST | `/storefront/{storeId}/carts/{cartToken}/checkout` | Pasar el carrito a pedido y empezar el pago | Cualquiera | 2 | No se repite |
| GET | `/storefront/{storeId}/orders/{orderToken}` | Ver un pedido con el enlace recibido por correo | Cualquiera | 2 |  |
| POST | `/storefront/{storeId}/orders/{orderToken}/pay` | Empezar (o volver a intentar) el pago con tarjeta o desde el banco de un pedido: dice adónde mandar a quien compra | Cualquiera | 2 |  |
| POST | `/storefront/{storeId}/orders/{orderToken}/pay/check` | Preguntar al proveedor cómo va el pago de un pedido (al volver de su página) | Cualquiera | 2 |  |
| GET | `/storefront/{storeId}/downloads/{downloadToken}` | Descargar un producto digital comprado | Cualquiera | 1 |  |
| POST | `/storefront/{storeId}/customers/register` | Crear una cuenta de cliente | Cualquiera | 2 |  |
| POST | `/storefront/{storeId}/customers/login-code` | Mandar un código por correo para entrar como cliente | Cualquiera | 2 |  |
| POST | `/storefront/{storeId}/customers/login` | Entrar como cliente (con código o contraseña) | Cualquiera | 2 |  |
| POST | `/storefront/{storeId}/customers/logout` | Salir de la cuenta de cliente | El cliente, en su cuenta | 2 |  |
| GET | `/storefront/{storeId}/customers/me` | Mis datos de cliente | El cliente, en su cuenta | 2 |  |
| PATCH | `/storefront/{storeId}/customers/me` | Cambiar mis datos de cliente | El cliente, en su cuenta | 2 |  |
| POST | `/storefront/{storeId}/customers/me/password` | Poner o cambiar mi contraseña de cliente | El cliente, en su cuenta | 2 |  |
| GET | `/storefront/{storeId}/customers/me/orders` | Mis pedidos | El cliente, en su cuenta | 2 | Por páginas |
| GET | `/storefront/{storeId}/customers/me/orders/{number}` | Uno de mis pedidos | El cliente, en su cuenta | 2 |  |
| POST | `/storefront/{storeId}/customers/me/orders/{number}/pay` | Empezar (o volver a intentar) el pago con tarjeta o desde el banco de uno de mis pedidos | El cliente, en su cuenta | 2 |  |
| POST | `/storefront/{storeId}/customers/me/orders/{number}/pay/check` | Preguntar al proveedor cómo va el pago de uno de mis pedidos (al volver de su página) | El cliente, en su cuenta | 2 |  |
| GET | `/storefront/{storeId}/customers/me/downloads` | Mis descargas | El cliente, en su cuenta | 2 |  |
| POST | `/storefront/{storeId}/customers/me/downloads/{downloadId}/link` | Un enlace para descargar ahora uno de mis productos digitales | El cliente, en su cuenta | 2 |  |
| POST | `/storefront/{storeId}/consents` | Guardar los permisos de un visitante (publicidad, analítica) | Cualquiera | 2 |  |
| POST | `/storefront/{storeId}/events` | Apuntar lo que pasa en la tienda para la analítica (sin datos personales) | Cualquiera | 3 |  |

## Informes

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/reports` | Lista de informes | `analitica.ver` | 3 | Por páginas |
| POST | `/reports` | Crear un informe | `informes.gestionar` | 3 |  |
| GET | `/reports/{informeId}` | Ver un informe | `analitica.ver` | 3 |  |
| PATCH | `/reports/{informeId}` | Cambiar un informe | `informes.gestionar` | 3 |  |
| DELETE | `/reports/{informeId}` | Borrar un informe | `informes.gestionar` | 3 |  |
| POST | `/reports/{informeId}/run` | Generar un informe ahora | `informes.gestionar` | 3 | No se repite |
| GET | `/reports/{informeId}/runs` | Veces que se ha generado un informe, con su archivo | `analitica.ver` | 3 | Por páginas |

## Alertas

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/alert-rules` | Lista de reglas de alerta | `analitica.ver` | 3 | Por páginas |
| POST | `/alert-rules` | Crear una regla de alerta | `alertas.gestionar` | 3 |  |
| PATCH | `/alert-rules/{reglaId}` | Cambiar una regla de alerta | `alertas.gestionar` | 3 |  |
| DELETE | `/alert-rules/{reglaId}` | Borrar una regla de alerta | `alertas.gestionar` | 3 |  |
| GET | `/alerts` | Alertas levantadas | `analitica.ver` | 3 | Por páginas |
| POST | `/alerts/{alertaId}/acknowledge` | Darse por enterado de una alerta | `alertas.gestionar` | 3 |  |
| POST | `/alerts/{alertaId}/resolve` | Dar por resuelta una alerta | `alertas.gestionar` | 3 |  |
| GET | `/notifications` | Mis avisos | Quien haya entrado | 3 | Por páginas |
| POST | `/notifications/{avisoId}/read` | Marcar un aviso como leído | Quien haya entrado | 3 |  |
| POST | `/notifications/read-all` | Marcar todos mis avisos como leídos | Quien haya entrado | 3 |  |

## Inteligencia

| Método | Dirección | Qué hace | Quién puede | Fase | Notas |
| --- | --- | --- | --- | --- | --- |
| GET | `/ai` | Cómo está la IA: si está conectada, si está parada, cuánto ha gastado este mes y cuántas propuestas esperan | `ia.usar` | 5 |  |
| PATCH | `/ai` | Parar o reanudar la IA de la organización, o cambiar su tope de gasto del mes | `ia.gestionar` | 5 |  |
| GET | `/ai/agents` | Los agentes: de qué se ocupa cada uno, qué herramientas tiene y hasta dónde puede llegar | `ia.usar` | 5 |  |
| PATCH | `/ai/agents/{agentKey}` | Encender o apagar un agente, bajarle el nivel o darle instrucciones propias | `ia.gestionar` | 5 |  |
| POST | `/ai/runs` | Preguntar al asistente. Contesta enseguida con la ejecución; cómo avanza se mira aparte | `ia.usar` | 5 |  |
| GET | `/ai/runs` | Lo que ha trabajado la IA: cada pregunta con su respuesta y lo que costó | `ia.usar` | 5 | Por páginas |
| GET | `/ai/runs/{runId}` | Una ejecución, con los pasos que ha dado y las propuestas que ha dejado | `ia.usar` | 5 |  |
| POST | `/ai/runs/{runId}/stop` | Parar una ejecución que está trabajando | `ia.usar` | 5 |  |
| GET | `/ai/proposals` | Los cambios que la IA ha dejado preparados | `ia.usar` | 5 | Por páginas |
| POST | `/ai/proposals/{proposalId}/approve` | Aprobar una propuesta: se hace el cambio, con los permisos de quien la aprueba | `ia.usar` | 5 |  |
| POST | `/ai/proposals/{proposalId}/discard` | Descartar una propuesta: no se cambia nada | `ia.usar` | 5 |  |
| GET | `/ai/memories` | Lo que la IA tiene apuntado de la organización: cómo quiere que trabaje, datos del negocio y decisiones | `ia.usar` | 5 | Por páginas |
| POST | `/ai/memories` | Apuntar a mano una nota en la memoria de la IA | `ia.gestionar` | 5 |  |
| DELETE | `/ai/memories/{memoryId}` | Borrar una nota de la memoria de la IA | `ia.gestionar` | 5 |  |

## Errores

| Número | Código | Qué significa |
| --- | --- | --- |
| 400 | `peticion.invalida` | La petición no se entiende |
| 401 | `acceso.requerido` | Hay que entrar |
| 401 | `acceso.sesion_caducada` | La sesión ha caducado |
| 401 | `acceso.datos_incorrectos` | El correo, la contraseña o el código no son correctos |
| 403 | `acceso.sin_permiso` | No tienes permiso para hacer esto |
| 403 | `acceso.doble_paso_requerido` | Hace falta el segundo paso |
| 404 | `no_encontrado` | No existe, o no es de tu organización |
| 409 | `conflicto` | Choca con algo que ya existe |
| 409 | `idempotencia.en_curso` | Esa misma petición se está atendiendo |
| 422 | `validacion` | Algún dato no es válido. Se dice cuál y por qué |
| 422 | `idempotencia.distinta` | Esa clave ya se usó con otros datos |
| 422 | `existencias.insuficientes` | No hay existencias suficientes |
| 422 | `pago.rechazado` | El proveedor ha rechazado el pago |
| 429 | `demasiadas_peticiones` | Demasiadas peticiones. Se dice cuándo volver a intentarlo |
| 500 | `error_interno` | Algo ha fallado en el servidor. Se da un código para localizarlo |
| 503 | `servicio_no_disponible` | Un servicio del que depende no responde |

## Límite de peticiones

Por minuto. Son valores de partida, que se ajustarán con el uso real. Al superarlo se responde con el error 429 y cuándo volver a intentarlo.

| Qué | Límite |
| --- | --- |
| Entrar, segundo paso y cambio de contraseña | 5 por dirección de internet y 5 por correo |
| Resto del panel, con sesión | 300 por persona |
| Claves de la API | 600 por clave |
| Buscar y pedir actualizaciones del programa | 12 cada diez minutos por persona |
| Tienda pública: lectura | 600 por dirección de internet |
| Tienda pública: carrito y pago | 60 por dirección de internet |
| Apuntar sucesos de analítica | 120 por visitante |
| Avisos del proveedor de pagos | Sin límite, pero con firma obligatoria |

## Sucesos

Lo que la plataforma anuncia por dentro cuando pasa algo, para que otras partes reaccionen (avisos, analítica, agentes de IA). Se apuntan en la misma operación que el cambio, así no se pierde ninguno.

| Suceso | Cuándo | Fase |
| --- | --- | --- |
| `store.created` | Se crea una tienda | 1 |
| `store.published` | Se publica una tienda | 2 |
| `product.created` | Se crea un producto | 1 |
| `product.updated` | Cambia un producto | 1 |
| `inventory.low_stock` | Una variante baja de su mínimo | 1 |
| `inventory.out_of_stock` | Una variante se agota | 1 |
| `customer.created` | Se da de alta un cliente | 1 |
| `customer.anonymized` | Se borran los datos personales de un cliente | 1 |
| `order.created` | Se crea un pedido | 1 |
| `order.paid` | Se cobra un pedido | 1 |
| `order.cancelled` | Se cancela un pedido | 1 |
| `order.fulfilled` | Se envía o se entrega todo un pedido | 1 |
| `order.partially_fulfilled` | Sale una parte de un pedido | 1 |
| `shipment.delivered` | Llega un paquete a su destino | 1 |
| `order.refunded` | Se reembolsa un pedido | 1 |
| `payment.failed` | Falla un cobro | 1 |
| `payment.unexpected` | Llega un cobro de más (de un pedido cancelado o ya cobrado) | 1 |
| `return.requested` | Un cliente pide una devolución | 1 |
| `import.completed` | Termina una importación | 1 |
| `cart.abandoned` | Un carrito se queda sin terminar | 2 |
| `discount.redeemed` | Un pedido usa un descuento | 2 |
| `gift_card.redeemed` | Se gasta una tarjeta regalo | 2 |
| `download.granted` | Se entrega un producto digital | 1 |
| `alert.raised` | Se levanta una alerta | 3 |
| `report.generated` | Se genera un informe | 3 |
| `theme.activated` | Cambia el aspecto de una tienda | 2 |
| `theme.published` | Se publican los cambios del constructor visual | 2 |
