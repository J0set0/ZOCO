# Requisitos

Resumen en español de lo que pide el documento maestro («AI Commerce OS – Master Prompt V2»), con el nombre definitivo, ZOCO, y lo añadido después por quien dirige el proyecto. Sirve para comprobar, al cerrar cada fase, que no se ha dejado nada.

## Qué es

Una plataforma privada para crear y llevar varias tiendas online desde un solo sitio, con agentes de IA que investigan, proponen y, dentro de unos límites, actúan. De uso propio: un administrador principal, personas autorizadas, varias organizaciones, marcas y tiendas. Se construye desde el principio para poder abrirse a clientes externos más adelante, aunque hoy no se venda.

## Módulos del documento

| Módulo | Qué cubre | Fase |
| --- | --- | --- |
| M01 Centro de mando | Panel global, cifras de todas las tiendas, alertas y aprobaciones pendientes | 3 |
| M02 Gestión de tiendas | Crear, duplicar, archivar, publicar; dominios, idiomas, monedas, impuestos, pagos, envíos, usuarios | 1 y 2 |
| M03 Constructor de tiendas | Editor visual, constructor por IA y modo para programadores | 2 y 5 |
| M04 Motor de comercio | Productos, variantes, pedidos, clientes, existencias y pagos | 1 |
| M05 Núcleo de IA | Agente director y 15 agentes especializados | 5 |
| M06 Investigación de mercado | Tendencias, competencia y oportunidades | 5 |
| M07 Inteligencia de producto | Análisis y puntuación de productos | 5 |
| M08 Conversión | Pruebas A/B y mejora de páginas | 6 |
| M09 Marketing | Campañas, correo y automatizaciones | 7 |
| M10 Clientes | Grupos, valor de cliente y riesgo de pérdida | 7 |
| M11 Existencias y logística | Almacenes, proveedores, compras, envíos y previsión | 1 y 6 |
| M12 Analítica | Cifras, informes, comparativas y exportaciones | 3 |
| M13 SEO | SEO técnico y de contenidos | 7 |
| M14 Integraciones | Pagos, envíos, anuncios, correo | 7 |
| M15 Seguridad y administración | Usuarios, permisos, doble paso, sesiones, auditoría, copias | 1 y 8 |
| M16 Plantillas | Formato propio, importador, conversión, biblioteca, versiones, asignación | 0, 2 y 4 |

## Añadido por quien dirige el proyecto

| Fecha | Qué | Dónde queda |
| --- | --- | --- |
| 29 nov 2026 | Aspecto igual a la imagen de referencia, sin portada de venta | Decisión 12 |
| 29 nov 2026 | Productos físicos y digitales por igual; el asistente de creación adapta la tienda a lo que vende | Decisiones 13 y 14 |
| 30 nov 2026 | Tomar de Amboras el asistente de IA en cada pantalla y cuatro grupos de funciones | Decisión 24 y REFERENCIAS.md |

## Lo que debe demostrar el primer producto utilizable

Son los 26 puntos del documento. La columna «Estado» se actualiza al cerrar cada fase.

| N.º | Punto | Fase | Estado |
| --- | --- | --- | --- |
| 1 | Entrada segura | 1 | Hecho y probado (entrega 1.2): contraseña, sesiones, doble paso y límite de intentos |
| 2 | Crear una organización | 1 | Hecho y probado (entrega 1.3): la primera se crea al instalar; desde Configuración se cambia su nombre, se crean más y se pasa de una a otra |
| 3 | Varias tiendas independientes | 1 | Hecho y probado (entrega 1.4): cada tienda con su tipo de producto, idiomas, monedas, impuestos, formas de pago y envíos. Faltan su catálogo, sus clientes y sus pedidos (entregas 1.5 a 1.8) |
| 4 | Dominios separados | 2 | Pendiente |
| 5 | Gestión de productos | 1 | Hecho y probado (entrega 1.5): crear, cambiar, poner a la venta, duplicar, archivar y borrar, con categorías y buscador. Faltan las fotos y los archivos de descarga (entrega 1.5b) |
| 6 | Gestión de variantes | 1 | Hecho y probado (entrega 1.5): variantes con talla, color u otras características, referencia, peso y precio con historial |
| 7 | Existencias | 1 | Hecho y probado (entrega 1.6): por variante y almacén, con ajustes, traspasos, movimientos que no se borran y aviso de pocas unidades. Las compras a proveedor dan entrada al género (entrega 1.6b). Los pedidos apartan el género y lo descuentan al darles salida (entrega 1.8a) |
| 8 | Publicar una tienda | 2 | Pendiente |
| 9 | Pago de prueba que funciona | 1 y 2 | Hecho y probado en el panel (entrega 1.8a): cobra un pedido al momento sin mover dinero. Falta en la tienda pública (fase 2) |
| 10 | Gestión de pedidos | 1 | Hecho y probado: apuntar pedidos, apartar género, cobrar, dar salida, devolver el dinero y cancelar (1.8a); gastos de envío y devoluciones de género (1.8b); facturas y rectificativas (1.8c). Faltan los envíos por partes (1.8d) y VeriFactu (1.8e) |
| 11 | Gestión de clientes | 1 | Hecho y probado (entrega 1.7): alta, datos, direcciones, grupos, permisos con historial, copia de sus datos y borrado a petición. Su ficha lleva a sus pedidos y la copia de sus datos los incluye (entrega 1.8a) |
| 12 | Analítica con datos reales | 3 | Hecho y probado (entrega 3.2): la pantalla «Análisis», con visitas contadas sin cookies, conversión, ventas y margen |
| 13 | Centro de mando de IA | 5 | En parte (entrega 5.1): Configuración › IA, con la parada, el tope de gasto, lo pendiente de aprobar, el agente y lo que ha trabajado. Desde la 5.2, con los dos agentes y la memoria |
| 14 | Investigación de producto | 5 | Pendiente |
| 15 | Páginas generadas por IA | 5 | Pendiente |
| 16 | Importar una plantilla en ZIP | 4 | Hecho y probado (entrega 4.2): una plantilla de ZOCO, un tema de Shopify o una web o proyecto. Se convierte su aspecto; su código no se ejecuta ni se convierte |
| 17 | Biblioteca de plantillas propia | 4 | Hecho y probado (entrega 4.1) |
| 18 | Vista previa de plantillas | 4 | Hecho y probado (entrega 4.1): una muestra en el panel y «Ver cómo queda» en la tienda, sin cambiar lo que ve el público |
| 19 | Edición de plantillas | 4 | Hecho (entrega 4.1): se edita en el constructor visual de una tienda y se guarda como versión nueva de la plantilla |
| 20 | Duplicar plantillas | 4 | Hecho y probado (entrega 4.1) |
| 21 | Asignación independiente a tiendas | 4 | Hecho y probado (entrega 4.1): una plantilla se pone en las tiendas que se quiera, cada una con su versión |
| 22 | Versiones de plantillas | 4 | Hecho y probado (entrega 4.1): cada guardado es una versión, se vuelve a cualquiera y se guardan las últimas 50 |
| 23 | Adaptación de plantillas por IA | 5 | En parte (entrega 5.2): el agente de diseño prepara un aspecto nuevo para una tienda (colores, letras, botones, textos de la portada) y, al aprobarlo, queda como plantilla en la biblioteca. No toca fotos ni secciones |
| 24 | Acciones de IA auditables | 5 | Hecho y probado (entrega 5.1): cada pregunta queda con lo que consultó, lo que contestó y lo que costó, y cada propuesta, con quién la aprobó o la descartó |
| 25 | Control de permisos | 1 | Hecho y probado para lo construido (entrega 1.3): cada dirección de la API exige su permiso, hay roles propios y nadie puede dar más permisos de los que tiene. Cada entrega nueva añade los suyos |
| 26 | Copia y restauración probadas | 1 | Probado sobre PostgreSQL real (5 pruebas). Falta la copia automática de cada noche (fase 8) |

## Normas que no se negocian

Vienen del documento y se aplican en todas las fases:

- Nunca se guardan números de tarjeta ni códigos de seguridad.
- El código de plantillas importadas no se ejecuta dentro de la aplicación.
- Los agentes no tienen acceso libre a la base de datos ni a producción: solo herramientas autorizadas.
- No se inventan credenciales ni se simulan integraciones de producción. Si falta una credencial, se construye el adaptador y se documenta qué hace falta.
- No se dice que algo funciona si no se ha construido y probado.
- No se redistribuyen plantillas de terceros sin los derechos necesarios.
- Una función no está terminada solo porque su pantalla se vea.
