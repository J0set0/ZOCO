# Decisiones técnicas

Cada decisión importante se anota aquí con su motivo.

| N.º | Fecha | Decisión | Motivo |
| --- | --- | --- | --- |
| 1 | 29 nov 2026 | Arquitectura completa del documento, sin recortes | Decisión de quien dirige el proyecto |
| 2 | 29 nov 2026 | Un único programa por módulos, no microservicios | Lo pide el documento; es más fácil de mantener por una sola persona y se puede separar después |
| 3 | 29 nov 2026 | Monorepo con pnpm | Todas las piezas comparten versión y pruebas |
| 4 | 29 nov 2026 | Separación entre organizaciones en la base de datos (RLS) y no solo en el código | Un fallo de programación no puede enseñar datos ajenos |
| 5 | 29 nov 2026 | Dos usuarios de base de datos: el dueño (migraciones) y `zoco_app` (aplicación) | El de la aplicación no puede saltarse las reglas ni cambiar la estructura |
| 6 | 29 nov 2026 | Las reglas RLS se escriben a mano dentro de cada migración | Prisma no sabe expresarlas; así quedan versionadas junto a las tablas |
| 7 | 29 nov 2026 | En la fase 0 las consultas van con el controlador `pg` directamente | Es lo mínimo para probar la separación; el cliente de Prisma se conecta en la fase 1, pasando por la misma función `conOrganizacion` |
| 8 | 29 nov 2026 | Formato de plantillas estricto: rechaza campos desconocidos y cualquier código | Seguridad y previsibilidad: una plantilla son datos, no un programa |
| 9 | 29 nov 2026 | Nombres técnicos (tablas, campos) en inglés; todo lo que ve una persona, en español | El documento fija los nombres de las tablas; la interfaz y la documentación son en español |
| 10 | 29 nov 2026 | Tipografía del sistema en el panel de la fase 0 (sustituida por la 15) | Las tipografías propias se añaden servidas desde el programa cuando se elija el aspecto |
| 11 | 29 nov 2026 | Prueba de copia y restauración adelantada a la fase 1 | No trabajar meses sin haber probado que una copia se recupera |
| 12 | 29 nov 2026 | El aspecto del panel sigue la imagen de referencia enviada: lateral oscuro, fondo claro y acento violeta. Sin portada de venta | Decisión de quien dirige el proyecto; sustituye a la dirección «grafito con acento azul» del documento inicial |
| 13 | 29 nov 2026 | Cada tienda tiene un tipo de producto: físicos, dropshipping, digitales, o físicos y digitales. Cada producto es «se envía» o «se descarga» | La plataforma debe servir igual para producto físico y digital; el tipo decide envíos, existencias, entrega por descarga, pago y plantilla |
| 14 | 29 nov 2026 | El asistente de creación pregunta el tipo de producto y prepara la tienda según la respuesta | Petición expresa: que cada tienda nazca adaptada a lo que vende |
| 15 | 30 nov 2026 | Las tipografías (Inter y Plus Jakarta Sans) van dentro del propio panel, instaladas como paquetes | El panel no depende de internet ni de Google para verse bien, y no se envía ningún dato de quien lo usa a terceros |
| 16 | 30 nov 2026 | El panel se monta solo con las piezas de `apps/admin/componentes`, y todas se ven juntas en `/muestra` | Un fallo de una pieza se arregla una vez y queda arreglado en todas las pantallas |
| 17 | 30 nov 2026 | Las secciones aún sin conectar enseñan un estado vacío que dice en qué fase llegan; no se dibujan botones que no hacen nada | No aparentar que funciona lo que todavía no existe |
| 18 | 30 nov 2026 | El tipo de producto de la tienda se guarda como lista cerrada en la base de datos (`store_kind`) | Que ningún error de programación pueda guardar un tipo que no existe |
| 19 | 30 nov 2026 | Toda referencia entre tablas de datos lleva consigo la tienda o la organización (clave de dos columnas) | Aunque la aplicación se equivocara, la base de datos no deja que un pedido apunte a un producto de otra tienda ni de otra organización |
| 20 | 30 nov 2026 | La aplicación no puede leer contraseñas ni claves de sesión: se entra por funciones de acceso que pertenecen a otro usuario de la base de datos (`zoco_acceso`) | Un fallo en una consulta de la aplicación no puede exponer contraseñas |
| 21 | 30 nov 2026 | El diseño de las fases 1 a 3 se guarda aparte (`packages/database/diseno`) y se prueba en una base de datos propia; pasa a migraciones reales cuando se construye cada parte | El diseño se comprueba de verdad sin comprometer la estructura antes de usarla |
| 22 | 30 nov 2026 | Los sucesos de analítica van a ClickHouse sin datos personales; PostgreSQL guarda solo los resúmenes diarios | El panel va rápido y no se acumulan datos de visitantes |
| 23 | 30 nov 2026 | Las direcciones de la API siguen el documento (en inglés: `/stores`, `/products`); `/salud` se queda como está | Son nombres técnicos; lo que ve una persona sigue en español |
| 24 | 30 nov 2026 | Se toma de Amboras: el asistente de IA en cada pantalla y cuatro grupos de funciones (traer datos de otra tienda; cupones, packs y tarjetas regalo; reseñas, fidelización y blog; suscripciones y venta a empresas). El aspecto de ZOCO no cambia | Decisión de quien dirige el proyecto. El reparto por fases está en la hoja de ruta y en REFERENCIAS.md |
| 25 | 30 nov 2026 | WooCommerce y PrestaShop entran como origen de **datos** (productos, clientes, pedidos). El diseño de esas tiendas no se convierte: se rehace con plantillas de ZOCO | Resuelve la duda pendiente. Convertir temas solo está previsto para Shopify, HTML, React y Next.js |
| 26 | 30 nov 2026 | El asistente propone y la persona aprueba. Solo actúa por su cuenta en lo que se le autorice expresamente, con límites, y todo queda en el registro de actividad | Coincide con el motor de límites del documento (fase 6) |
| 27 | 30 nov 2026 | En el panel real el asistente no aparece hasta que funcione (fase 5); en la maqueta sí, simulado | No se dibujan botones que no hacen nada |
| 28 | 30 nov 2026 | En ordenador el botón del asistente va en el menú lateral; el contenido se aparta al abrirlo solo desde 1.500 px de ancho | Un botón flotante tapaba cifras e interruptores, y en pantallas más estrechas las tablas no caben al lado del asistente |
| 29 | 30 nov 2026 | Dos columnas en el panel desde 1.300 px de ancho, no desde 1.000 o 1.100 | Al medir en 1.100 px, las cifras y las tarjetas estrechas partían el texto letra a letra |
| 30 | 30 nov 2026 | La primera cuenta se crea en una pantalla del panel, con un código de instalación que genera `pnpm arrancar` | Más fácil que una orden de terminal, y nadie puede adelantarse a crear la cuenta |
| 31 | 30 nov 2026 | El navegador habla solo con el panel, y el panel pasa las peticiones a la API | Las cookies son del propio panel y la API no se abre a otros orígenes |
| 32 | 30 nov 2026 | La conexión a la base de datos va siempre en hora universal (UTC) | Evita desfases de fechas según cómo esté configurado el servidor |
| 33 | 30 nov 2026 | Los datos de la API se llaman en inglés y sin guiones (`createdAt`), como en la base de datos; los mensajes para personas, en español | Una sola forma de nombrar de punta a punta |
| 34 | 30 nov 2026 | El panel muestra las horas en hora de Madrid | Es un programa para un negocio español; se podrá elegir por persona más adelante |
| 35 | 30 nov 2026 | Sin Redis no se deja entrar | Sin poder contar los intentos, la entrada quedaría sin límite |
| 36 | 30 nov 2026 | El recorrido del panel con navegador (prueba de principio a fin y control de diseño) va en un guion aparte de `pnpm probar` | Necesita un navegador instalado; las demás pruebas, no |
| 37 | 30 nov 2026 | Nadie puede dar más permisos de los que tiene: ni al crear o cambiar un rol, ni al invitar, ni al crear una clave de la API | Evita que alguien con pocos permisos se suba a sí mismo o a otro por un rodeo |
| 38 | 30 nov 2026 | Los tres roles de sistema (Propietario, Administrador y Solo lectura) no se pueden cambiar; cada organización crea los suyos propios. Una organización no puede quedarse sin propietario | Siempre hay un punto de partida seguro y alguien que puede administrar |
| 39 | 30 nov 2026 | Una clave de la API se enseña entera una sola vez; ZOCO guarda solo su huella. Sirve únicamente para lo que lleva un permiso expreso: no puede cambiar la cuenta, las sesiones ni la contraseña de nadie | Si alguien copia la base de datos no obtiene claves que funcionen |
| 40 | 30 nov 2026 | Al invitar, el enlace se enseña una vez para copiarlo, haya o no correo configurado. Vale siete días y solo puede haber una invitación viva por correo | ZOCO funciona sin servidor de correo, y no promete envíos que no ha hecho |
| 41 | 30 nov 2026 | Quien no tiene permiso para un apartado no lo ve en el menú; si escribe la dirección, se le dice «No tienes permiso» y no se le enseña ningún dato. La comprobación que cuenta es la del servidor | Esconder botones no es seguridad |
| 42 | 30 nov 2026 | Al abrirse una hoja emergente se retira el aviso breve que hubiera a la vista | El aviso tapaba el botón de cancelar de la hoja |
| 43 | 30 nov 2026 | Una tienda nueva no nace en blanco: según el país y lo que vende, se le preparan los impuestos, las formas de pago y, si envía paquetes, el envío que se indique en el asistente | Es lo que pidió quien dirige: que cada tienda salga adaptada a su producto |
| 44 | 30 nov 2026 | Solo se preparan solos los impuestos de España (IVA del 21, 10 y 4 %). En otro país se crea un tipo general sin porcentaje, para que lo ponga quien lleva la tienda | No se inventan porcentajes de impuestos de otros países |
| 45 | 30 nov 2026 | Formas de pago disponibles hoy: pago de prueba, transferencia y contra reembolso (este, solo si la tienda envía paquetes propios). Stripe, PayPal y Redsys llegan con las integraciones (fase 7) | No se simulan pasarelas sin sus credenciales |
| 46 | 30 nov 2026 | Archivar una tienda no borra nada: deja de aparecer entre las que están en uso y no se puede cambiar hasta recuperarla. Recuperada vuelve como borrador | Archivar tiene vuelta atrás; borrar no |
| 47 | 30 nov 2026 | Duplicar copia la configuración (marca, idiomas, monedas, impuestos, formas de pago y envíos), no las credenciales. Repetir la misma petición no crea dos tiendas | Cada tienda conecta sus propias cuentas de cobro |
| 48 | 30 nov 2026 | Un país solo puede estar en una zona de envío de la tienda, y en un tipo de impuesto no puede haber dos porcentajes para el mismo país y región | Si hubiera dos, no se sabría cuál aplicar |
| 49 | 30 nov 2026 | En el asistente de crear tienda no aparece el paso «Activar IA» de la maqueta hasta que la IA funcione (fase 5). Los cuatro pasos reales son: tu negocio, país y moneda, envíos o entrega, y resumen | Decisión 27: no se dibuja nada que no haga algo |
| 50 | 30 nov 2026 | El panel pregunta cada dato a la API una sola vez por pantalla y no adelanta la carga de los enlaces del menú. El tope de peticiones por persona sube de 300 a 600 por minuto | Al recorrer el panel deprisa, el tope cortaba la sesión y la pantalla decía «No tienes permiso» |
| 51 | 30 nov 2026 | Todos los paquetes del proyecto llevan el mismo número de versión, y la API lo lee de su propio paquete | La portada enseñaba 0.1.0 cuando el proyecto iba por otra |
| 52 | 30 nov 2026 | Un producto nace en borrador con una variante («Única»). No se puede poner a la venta si alguna variante no tiene precio en la moneda principal de la tienda | Sin precio no se podría cobrar |
| 53 | 30 nov 2026 | Los precios no se pisan: cada cambio se guarda como una fila nueva con su fecha, y el vigente es el último. Guardar el mismo precio no añade nada | Queda el historial para informes y para saber qué precio había en cada pedido |
| 54 | 30 nov 2026 | Lo que se envía y lo que se descarga tiene que cuadrar con el tipo de la tienda. Para vender de los dos hay que pasar la tienda a «Físicos y digitales». Un producto que se descarga no lleva peso ni existencias | Así la tienda no ofrece envíos de algo que no se envía |
| 55 | 30 nov 2026 | Borrar un producto lo retira del catálogo y suelta su dirección y sus referencias, pero la fila se conserva para los pedidos que ya lo tengan. Archivar solo lo esconde y tiene vuelta atrás desde el panel | Un pedido antiguo no puede quedarse sin su producto |
| 56 | 30 nov 2026 | Las características (talla, color, formato) son de la tienda y se reutilizan en todos sus productos. Una variante lleva un valor de cada una como mucho, y en un producto no hay dos variantes con la misma combinación | Evita variantes repetidas y permitirá filtrar por talla o color en la tienda |
| 57 | 30 nov 2026 | En el menú, «Productos» trabaja sobre una tienda cada vez: la primera en uso o la que se elija arriba. Los productos no se comparten entre tiendas | Cada tienda es independiente; compartir catálogo se estudiará si hace falta |
| 58 | 30 nov 2026 | La entrega 1.5 se parte en dos: el catálogo (hecho) y los archivos, 1.5b (fotos y descargas), que necesitan el almacén de archivos | Entregar lo que ya está probado sin esperar a lo que falta |
| 59 | 30 nov 2026 | Los almacenes son de la organización y cada tienda elige cuáles usa. Una tienda con género propio (física, o física y digital) nace usando el primer almacén de la organización; si no hay ninguno, se crea «Almacén principal» | Varias tiendas pueden vender el género de un mismo almacén, y ninguna nace sin dónde apuntarlo |
| 60 | 30 nov 2026 | Las tiendas digitales no llevan existencias. En dropshipping el género es del proveedor: sus variantes nacen sin control de existencias, y se puede activar en la que haga falta | Así no se pide contar lo que no se tiene |
| 61 | 30 nov 2026 | Toda entrada o salida de género queda apuntada con quién la hizo, y la aplicación no puede cambiarla ni borrarla. Lo que hay es siempre la suma de sus movimientos | Para poder explicar cualquier descuadre |
| 62 | 30 nov 2026 | Nunca puede quedar menos género del que ya está apartado para pedidos, ni menos de cero. Un almacén con género no se borra y una tienda no puede dejar de usarlo: antes hay que traspasarlo | No se pierde género por un error ni se vende lo que ya está comprometido |
| 63 | 30 nov 2026 | El aviso de pocas existencias se pone por variante y cuenta lo disponible (lo que hay menos lo apartado), sumando todos los almacenes de la tienda | Es lo que de verdad se puede vender |
| 64 | 30 nov 2026 | La entrega 1.6 se parte en dos: existencias (hecha) y compras a proveedor (1.6b). En el panel, las existencias van como un apartado más dentro de Productos | El menú principal sigue siendo el de la imagen de referencia |
| 65 | 30 nov 2026 | Cada tienda guarda sus clientes por separado: el mismo correo puede ser cliente de dos tiendas sin que se mezclen | Las tiendas son independientes, y así un cliente de una no recibe nada de otra |
| 66 | 30 nov 2026 | Los permisos del cliente (recibir correos, mensajes al móvil…) se apuntan uno detrás de otro y ni la aplicación puede cambiarlos ni borrarlos. Vale el último de cada tipo | Es la prueba de qué aceptó y cuándo, por si alguien la pide |
| 67 | 30 nov 2026 | Derecho al olvido: se borran nombre, correo, teléfono, notas, contraseña y direcciones, se retiran sus permisos y queda un cliente sin datos para que sus pedidos y facturas sigan cuadrando. El historial de permisos se conserva. No tiene vuelta atrás | La ley obliga a borrar, pero también a conservar las facturas |
| 68 | 30 nov 2026 | El registro de actividad no guarda datos personales de los clientes: apunta qué se hizo y sobre qué ficha, no el nombre ni el correo | Si no, borrar a un cliente dejaría sus datos en el registro, que no se puede borrar |
| 69 | 30 nov 2026 | Las notas internas de un cliente salen en la copia de sus datos, y la pantalla lo avisa | El cliente tiene derecho a ver todo lo que se guarda de él |
| 70 | 30 nov 2026 | En España el código postal de una dirección se comprueba (cinco cifras, provincia del 01 al 52); en otros países es libre | Evita envíos devueltos por un código mal escrito |
| 71 | 30 nov 2026 | Los grupos de clientes son, por ahora, listas hechas a mano. Los grupos que se llenan solos según reglas (por ejemplo, «han comprado más de tres veces») llegan con la analítica (fase 3) | Hacen falta los pedidos para calcularlos |
| 72 | 30 nov 2026 | Una hoja emergente solo se prepara (cursor en el primer campo, fondo bloqueado) en el momento de abrirse, nunca al repintarse. El recorrido con navegador escribe con el teclado en al menos dos hojas para comprobarlo | El cursor saltaba de campo mientras se escribía y un precio se guardó mal |
| 73 | 30 nov 2026 | Los proveedores y los pedidos de compra son de toda la organización, no de una tienda. Quien tiene acceso a una sola tienda no los lleva | Un almacén y un proveedor sirven a varias tiendas; repartir las compras por tienda obligaría a duplicarlos |
| 74 | 30 nov 2026 | Los pedidos de compra se numeran seguidos por organización (OC-000001…). Un borrador borrado deja libre su número; uno enviado ya no se borra, se cancela | El número solo tiene valor cuando el pedido ha salido de casa |
| 75 | 30 nov 2026 | El género entra en el almacén al apuntar que ha llegado, no al hacer el pedido. Se puede recibir por partes, nunca más de lo pedido, y una petición repetida no entra dos veces | Las existencias tienen que decir lo que hay de verdad en la estantería |
| 76 | 30 nov 2026 | Cancelar un pedido de compra conserva lo que ya había llegado. Uno recibido entero no se cancela. Un proveedor con pedidos a medias no se borra; borrado, sus pedidos antiguos conservan su nombre | No se pierde rastro de género que ya está en el almacén |
| 77 | 30 nov 2026 | Qué proveedor sirve cada variante y a qué coste queda hecho en la API y sin pantalla hasta la reposición automática. Mientras, el coste se escribe en cada pedido | Sin reposición automática esa pantalla no ahorra trabajo; se evita construir algo que luego habría que rehacer |
| 78 | 30 nov 2026 | El error de un campo se quita en cuanto se corrige y vuelve a salir si al guardar sigue mal. Va en la pieza del campo, para todas las pantallas | Un campo ya corregido que sigue en rojo hace dudar de si se ha entendido |
| 79 | 30 nov 2026 | Entre 1.000 y 1.300 píxeles de ancho las tablas guardan sus columnas secundarias (país y fecha en Tiendas; entrega y variantes en Productos; correos y alta en Clientes). Esos datos siguen en la ficha | El nombre bajaba letra a letra en un portátil pequeño |
| 80 | 30 nov 2026 | El control de diseño mide también el «texto estrujado en una columna demasiado estrecha», y el recorrido compila solo cuando el código es más nuevo que lo compilado | Dos fallos que se escaparon: uno de diseño que ninguna medida veía y tres pasadas hechas sobre una versión vieja |

## Decisiones pendientes de quien dirige

| Tema | Qué hay que decidir |
| --- | --- |
| (ninguna) | La de WooCommerce y PrestaShop quedó resuelta el 30 nov 2026: ver la decisión 25. |

## Versiones instaladas

Node.js 22, pnpm 10, TypeScript 7, NestJS 12, Next.js 16, React 19, Tailwind 4, Prisma 7.10, BullMQ 6, Zod 4, PostgreSQL 16, Redis 7.
