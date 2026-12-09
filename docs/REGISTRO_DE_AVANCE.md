# Registro de avance

## Resumen de la noche del 29 al 30 de noviembre de 2026

Trabajo hecho mientras dormías, entrega por entrega y revisando cada una antes de pasar a la siguiente. El detalle de cada una está más abajo.

- **Hecho y probado:** la organización (1.3), las tiendas (1.4), el catálogo (1.5), las existencias (1.6), las compras a proveedor (1.6b), los clientes (1.7) y la primera parte de los pedidos (1.8a).
- **Pruebas:** 226 de 226 superadas. **Recorrido con navegador de verdad:** 833 comprobaciones y 963 vistas medidas en cinco anchos de pantalla, sin fallos en la última pasada, hecha sobre lo que está guardado en GitHub. Además, una copia limpia bajada de GitHub se instala, compila y pasa las 226 pruebas: lo guardado está completo.
- **Aprobado por delegación:** las decisiones 37 a 90 de `DECISIONES.md`. Ninguna es irreversible.
- **Fallos de fondo que encontré y corregí** (los cuento porque afectaban a lo ya dado por bueno): el cursor saltaba de campo en las hojas emergentes y un precio se guardó mal; en un portátil pequeño las tablas de Tiendas y Clientes estrujaban el nombre letra a letra; el aviso de error de un campo seguía en rojo después de corregirlo; y tres pasadas del recorrido se hicieron sobre una versión vieja del panel, así que no valían y se repitieron. Las cuatro cosas están arregladas en la pieza o en la herramienta, no pantalla a pantalla. La tabla, que era la pieza que falló, está ahora también en la página de muestra, donde el control de diseño la mide en cada pasada.
- **Lo que no se ha podido probar:** un móvil real y su teclado, un revisor independiente del diseño, el envío de correo por un proveedor real, el arranque con Docker (`pnpm arrancar`), y OpenSearch, ClickHouse y MinIO.
- **Lo que falta de la fase 1:** fotos de producto y archivos de descarga (1.5b), gastos de envío, envíos por partes y devoluciones de lo ya entregado (1.8b), facturas (1.8c) e importar y exportar por CSV (1.9). La fase 1 no está cerrada.
- **Para ti:** nada urgente ni nada que instalar. Cuando puedas: (1) la maqueta sigue esperando tu visto bueno; (2) dos decisiones conviene que las vea tu gestor antes de vender de verdad: la 83 (impuestos al vender a otro país) y la 87 (qué se conserva de un pedido cuando el cliente pide que se borren sus datos).

*Después de este resumen, ya por la mañana, quedó hecha también la entrega 1.8b (gastos de envío y devoluciones), que va justo debajo.*

## Entrega 5.3 · 9 de diciembre de 2026 · Portadas que venden: negrita, espaciado, recomendado y secciones que se tocan

Versión 0.10.0. Pedida para la tienda de ORDEN y hecha para todas.

**Qué hay**

- **Negrita** en los textos de la portada, escribiendo `**así**`.
- **Espaciado amplio**, que se elige en el constructor visual (pestaña «Estilo») y viaja con la plantilla.
- **Tres productos en fila en el móvil** cuando la rejilla enseña tres justos.
- **Recomendar un producto** de una rejilla, con su etiqueta.
- **Comparador, visor por pestañas y test**: tres secciones nuevas para la portada. El comparador y el visor funcionan sin código en el navegador; el test lleva una pieza pequeña.

**Lo que conviene saber**

- Las tres secciones nuevas **llegan con una plantilla importada**. En el constructor se mueven, se esconden y se quitan, y en el visor se pone la foto de cada pestaña; sus textos todavía no se cambian desde el constructor.
- El recomendado se marca **por posición dentro de la rejilla** (el segundo, por ejemplo), no en la ficha del producto: si cambia el orden de los productos, hay que revisarlo.
- La etiqueta es la recomendación de la tienda. No debe decir «recomendado por los clientes» si no hay datos que lo respalden.
- No trae cambios en la base de datos.

**Probado**

- La batería completa (`pnpm probar`) pasa entera, con una prueba nueva de la API para el espaciado, el recomendado y las tres secciones (lo que vale, lo que no vale y la foto de una pestaña del visor).
- **Con un navegador de verdad**, en móvil (390) y ordenador (1280), sobre una tienda sembrada en local a la que se le importó la plantilla de ORDEN por el mismo camino que usa el panel: 25 comprobaciones, 24 superadas (contestar el test dos veces, cambiar de pestaña en el visor, cambiar de opción en el comparador, negritas sin asteriscos sueltos, espaciado, etiqueta, tres en fila y sin desbordes laterales). La que no pasa es un aviso de la consola en la primera carga: la tienda de prueba no tiene icono de pestaña (favicon) y el navegador lo pide; no es de esta entrega.

**Lo que no se ha probado**

- El constructor visual del panel con estas secciones, en un navegador: compila y conserva lo guardado, pero no lo he recorrido a mano.
- Un móvil real.

## Entrega 5.2 · 7 de diciembre de 2026 · Memoria, agente de diseño y aspecto por IA

Versión 0.9.0.

**Qué hay**

- **El aspecto de una tienda, por IA.** En el apartado «Aspecto» de una tienda, el asistente ofrece preparar uno nuevo. El director se lo encarga a un **agente de diseño**, que mira cómo es ahora la tienda y deja una propuesta: colores (cada uno con su muestra), letras, botones y los textos de la portada, con el antes y el después.
- **Aprobar no cambia lo que ve el público.** Queda como plantilla en la biblioteca («preparada por la IA») y como tema guardado en la tienda, sin activar. En «Aspecto» sale con «Ver cómo queda» y «Activar».
- **Memoria.** Lo que le dices sobre cómo quieres que trabaje o sobre tu negocio lo apunta y lo tiene en cuenta en las conversaciones siguientes. En Configuración › IA se ve todo lo apuntado (y si lo apuntó la IA o lo escribió alguien), se escriben notas a mano y se borran.
- **Dos agentes** en Configuración › IA: el director y el de diseño. Se ven los pasos de cada uno en cada pregunta.

**Lo que conviene saber**

- Los colores que no se leerían no llegan a propuesta: se le devuelven al agente para que los corrija.
- La IA no toca las fotos, el logotipo ni las secciones de la portada.
- Aprobar un aspecto lo hace quien llega a todas las tiendas, porque entra en la biblioteca.
- **Queda fuera, y lo digo claro:** la investigación de producto y de mercado (que la IA busque fuera de tu tienda). Necesita la búsqueda en internet de Anthropic, que se cobra aparte y no puedo probar sin una clave de verdad. Prefiero hacerla cuando tengas clave y la probemos, antes que entregarte algo sin probar.

**Un fallo que encontró el recorrido y corregí antes de entregar:** una tienda que nunca ha tocado su aspecto no tiene ningún tema guardado, y el agente de diseño decía que no había de dónde partir. Es el caso más normal. Ahora parte de la plantilla de la tienda tal cual, y tiene su prueba.

**Probado**

- 3 pruebas nuevas de la API (461 en total), largas: la memoria de punta a punta, el encargo al agente de diseño con todo lo que recibe cada uno, la aprobación (plantilla en la biblioteca y tema sin activar, con la tienda pública igual que estaba), lo que no vale, los límites de los encargos y una tienda sin tema.
- **Con un navegador de verdad**, en cinco anchos: pedir un aspecto desde «Aspecto», ver el encargo y los pasos de cada agente, la propuesta con sus colores, aprobarla, verla en «Aspecto»; decirle una preferencia, verla en Configuración › IA, escribir una nota a mano y borrarla.
- **No probado en real:** una clave de Anthropic de verdad, igual que en la 5.1.
- **Un fallo que vi al hacerte las capturas, ya subida la 0.9.0, y corregí en la 0.9.1:** en el móvil las notas de la memoria salían cortadas con puntos suspensivos. El recorrido no lo cazó porque medía que estuvieran, no que se leyeran enteras; ahora lo mide.

## Entrega 5.1 · 7 de diciembre de 2026 · El asistente de IA en cada pantalla

Versión 0.8.0. Primera entrega de la fase de inteligencia.

**Qué hay**

- **El asistente**, en todas las pantallas del panel, donde lo ponía la maqueta que aprobaste: botón redondo abajo en el móvil y «Asistente de IA» en el menú del ordenador. Dice en qué pantalla estás y ofrece tres preguntas de esa pantalla.
- **Mira antes de contestar.** Tiene siete herramientas: el resumen de Inicio, las cifras de Análisis, buscar productos, leer una ficha, los últimos pedidos, lo que se agota y preparar textos de un producto. Mientras trabaja se ve qué consulta.
- **Propone y tú apruebas.** Desde la ficha de un producto, «Mejora los textos de este producto» deja una propuesta con el antes y el después. Se aprueba o se descarta ahí mismo o en Configuración › IA. Hasta entonces no cambia nada.
- **Configuración › IA**: si está conectada, lo gastado este mes y su tope, parar y reanudar, lo pendiente de aprobar, el agente (encenderlo, bajarle el nivel, darle instrucciones propias) y todo lo que ha trabajado, con lo que costó cada pregunta.
- **Dos permisos nuevos**: usar la IA y llevarla. Los tienen el propietario y el administrador.

**Lo que conviene saber**

- **Hace falta una clave de Anthropic** en el servidor. Es de pago por uso; con el modelo de partida (Haiku 5.5) una pregunta normal cuesta menos de una décima de céntimo. Sin clave ZOCO funciona igual, y el asistente y Configuración › IA explican cómo conectarla.
- **La IA ve lo mismo que quien le pregunta.** Si esa persona no puede ver las ventas, la IA tampoco.
- **No le llegan datos personales de clientes**: ni nombres, ni correos, ni direcciones.
- **Tope de gasto**: 5 dólares al mes de partida. Al llegar, deja de contestar hasta el mes siguiente. Se cambia en Configuración › IA.
- En esta entrega hay un agente, el director. Los especialistas, la memoria, la investigación y el constructor por IA van en la 5.2.

**Probado**

- 12 pruebas nuevas (458 en total): 11 de la API y 1 del panel. Entre ellas: que sin clave no se llama a nadie; que la IA recibe sus herramientas y la pantalla; que lo que ve de pedidos no lleva datos de la clienta; que una propuesta no cambia nada hasta aprobarla y no se aprueba dos veces; que si el producto cambió entretanto no se aplica; que quien no puede cambiar productos no puede aprobar; que quien lleva una sola tienda no ve las demás; la parada, el tope de gasto a media pregunta, las ocho vueltas y las doce herramientas; y que un texto con órdenes dentro de una descripción le llega como dato.
- **Con un navegador de verdad**, en cinco anchos: preguntar desde Análisis, ver los pasos y la respuesta, una propuesta desde la ficha de un producto, aprobarla y ver el producto cambiado, descartar otra, Configuración › IA, parar y reanudar. Es un recorrido nuevo (`scripts/recorrido-asistente.sh`).
- **No probado en real, y es importante:** una clave de Anthropic de verdad. Todo lo anterior está hecho con una IA de mentira que contesta lo que dice un guion. Está comprobado lo que hace ZOCO con lo que la IA pide y contesta; no lo bien que contesta el modelo ni que la API de verdad acepte cada petición tal cual. Lo primero que hay que hacer al poner la clave es una pregunta de prueba.

## Entrega 4.3 · 7 de diciembre de 2026 · Traer una tienda de otra plataforma

Con esto queda hecha la fase 4. Va en la misma versión (0.7.0) que las entregas 4.1 y 4.2.

**Qué hay**

- **«Traer de otra tienda»**, un apartado nuevo dentro de cada tienda. Eliges de dónde vienes (Shopify, WooCommerce o PrestaShop) y te lleva en tres pasos: los productos, los clientes y el aspecto. En cada paso dice qué archivo descargar en la otra plataforma y tiene el botón para subirlo aquí.
- **La importación entiende los archivos de WooCommerce y de PrestaShop**, en español y en inglés, además de los de Shopify y los de ZOCO. Trae los productos con sus variantes (talla, color…), las categorías, los precios con su precio anterior, las existencias, las referencias, el peso y las fotos. De los clientes, el nombre, el correo, el teléfono, la dirección y si quieren recibir el boletín.
- **Antes de guardar nada** enseña cuántos productos va a crear, cuáles va a actualizar y qué filas no valen y por qué. Volver a subir el mismo archivo no duplica nada.
- **Fotos**: con la casilla «Traer también las fotos» marcada, ZOCO las baja de la tienda vieja y las pone en cada producto. La que no se puede traer se dice con su dirección y su motivo, y el producto queda creado igual.
- **De Shopify** ahora se traen todas las fotos de cada producto, no solo la primera.

**Lo que no se trae, y la guía lo dice antes de empezar**

- Pedidos, cupones, opiniones, páginas y blog.
- Las contraseñas de los clientes: en ZOCO entran con un código que les llega al correo y, si quieren, se ponen después una contraseña nueva.
- De WooCommerce, los productos agrupados. De PrestaShop, las combinaciones (su exportación no las lleva) y la foto llega en pequeño.

**Probado**

- 8 pruebas nuevas (446 en total): 7 de la API y 1 del panel. Entre ellas: un archivo de WooCommerce con variantes y fotos y vuelto a subir sin duplicar, uno en inglés con el peso en libras, uno de PrestaShop con el precio con y sin IVA según la tienda, las fotos de más de Shopify, los clientes de las dos plataformas, y que un archivo no puede mandar al servidor a pedir direcciones de su propia red (se comprueba que al servidor de pruebas solo le llegan las peticiones permitidas).
- **Con un navegador de verdad:** la guía de las tres plataformas en móvil y en ordenador, y una importación de WooCommerce con fotos hecha desde el panel, de principio a fin.
- **Un fallo que encontré al repasar y corregí antes de entregar:** las fotos solo se traían si la dirección llevaba un número en vez de un nombre (las de las pruebas llevaban número; las de una tienda de verdad llevan nombre). Ahora hay una prueba que trae una foto por su nombre, y otra de que el permiso que usan las pruebas para ir a un servidor de la misma máquina no vale en un servidor de verdad.
- **No probado en real:** archivos descargados de una tienda de verdad de Shopify, WooCommerce o PrestaShop (los de las pruebas están hechos aquí con las mismas columnas), ni fotos traídas de una tienda de internet (en las pruebas las sirve un servidor de esta misma máquina).

## Entregas 4.1 y 4.2 · 7 de diciembre de 2026 · Biblioteca de plantillas e importar plantillas

La sección «Plantillas» del menú ya no es un cartel de «próximamente»: es la biblioteca de plantillas de la organización.

**Qué hay**

- **Guardar el aspecto de una tienda con nombre.** Desde el apartado «Aspecto» de la tienda o desde «Plantillas». Se guardan los colores, las letras, los botones, las animaciones y la portada sección a sección. No se guardan el logotipo ni las fotos: son de cada tienda.
- **Ponerla en otras tiendas** con «Usar en tiendas». Queda como un tema guardado en cada una y **no cambia lo que ve el público** hasta que la activas. Si la tienda ya la tenía, se actualiza conservando su logotipo y sus fotos.
- **Ver cómo queda** antes de activarla: abre la tienda con ese tema puesto, con tus productos de verdad. Solo lo ve quien tiene el enlace; arriba avisa de qué tema se está viendo.
- **Versiones.** Cada guardado es una versión nueva. Se vuelve a cualquiera sin perder ninguna, y la ficha dice qué tienda lleva qué versión y cuál se ha quedado atrás.
- **Duplicar, renombrar, descargar y borrar.** Borrar una plantilla no cambia ninguna tienda.
- **Importar** un archivo: una plantilla de ZOCO, un **tema de Shopify en ZIP**, o una **web o un proyecto (HTML, React, Next.js) en ZIP**. Se traen sus colores, sus letras (la más parecida de las de ZOCO), sus botones y, de un tema de Shopify, las secciones de la portada que ZOCO tiene, con sus textos. Al terminar, un informe dice qué se ha traído y qué no.

**Lo que conviene saber de importar**

- **Se convierte el aspecto, no el código.** ZOCO no ejecuta ni guarda nada del archivo (ni Liquid, ni JavaScript, ni HTML): lo lee como datos. Una sección hecha a medida, un boletín o un vídeo no se traen, y el informe lo dice.
- **Las fotos no se traen.** Cada tienda sube las suyas.
- **Hay que marcar que tienes derecho a usar la plantilla** (es tuya, la has comprado o su licencia lo permite). Queda apuntado y no sale de tu organización.

**Probado**

- 15 pruebas nuevas (438 en total): 13 de la API, 1 del panel y 1 de la tienda. Entre ellas: que nada de una tienda viaja en la plantilla, que un tema guardado no se ve sin el enlace de vista previa, que un ZIP hecho para tumbar el servidor (miles de archivos, o enorme al abrirlo) se rechaza, que el código y las etiquetas de un tema no aparecen en lo importado, y que lo importado se puede poner en una tienda y la tienda se ve con ello.
- **Con un navegador de verdad:** importar un tema en ZIP desde el panel, ver su informe, descargarlo, ponerlo en una tienda y abrir «Ver cómo queda».
- Las pantallas se han mirado en móvil, tableta y ordenador, y el recorrido del panel las incluye.

**Lo que no se ha podido probar:** un tema de Shopify de verdad (de pago) ni una web tuya. Los archivos de las pruebas están hechos aquí con la misma forma. Los temas guardan sus ajustes de maneras distintas: si importas uno y el informe se queda corto, dímelo y se afina con ese tema.

**Límites conocidos**

- Los temas antiguos de Shopify no guardan la portada en un archivo de datos: de ellos se traen colores, letras y botones, y la portada queda la de la plantilla de serie.
- De una web o de un proyecto React o Next.js se trae menos que de un tema: colores, letras, forma de los botones y el titular.
- Las letras se cambian por la más parecida de las doce de ZOCO.

## Entrega 3.2 · 7 de diciembre de 2026 · Análisis: visitas, conversión, margen y avisos

La sección «Análisis» del menú ya no es un cartel de «próximamente»: enseña cuánta gente entra en cada tienda, cuánta compra, lo que se vende y lo que queda.

**Qué hay**

- **Ocho cifras del periodo**, cada una comparada con los mismos días de antes: visitantes, pedidos cobrados, conversión, ventas, compra media, margen, unidades vendidas y páginas vistas. El periodo se elige con un toque: 7, 30 o 90 días, o lo que va de mes. Con varias tiendas, se miran todas juntas o una sola.
- **Dos gráficos**: visitantes por día y ventas por día.
- **De entrar a comprar**: cuántos entraron, cuántos vieron un producto, cuántos añadieron al carrito, cuántos empezaron a pagar y cuántos compraron. Se ve en qué paso se queda la gente.
- **De dónde vienen** (Google, Instagram, directo…) y con qué aparato (móvil, tableta, ordenador).
- **Tienda por tienda** y **los productos** más vistos y más vendidos, con sus vistas, sus ventas y su margen.
- **Lo que merece atención**, arriba del todo: visitas que caen, conversión que baja, una tienda publicada donde no entra nadie, un producto que se mira mucho y no se vende, algo vendido por debajo de su coste, mucho vendido sin coste puesto, y ventas que suben. Son reglas fijas que solo saltan cuando hay datos suficientes; no son de IA (eso es de la fase 5).

**Cómo se cuentan las visitas**

- **Sin cookies y sin datos personales.** No se guarda la dirección de internet ni el navegador de nadie: solo una huella que cambia cada día y en cada tienda. No hace falta aviso de cookies por esto, y la página de privacidad de cada tienda lo explica (también en inglés).
- **No se cuenta** a los robots, a quien tiene puesto que no se le siga, las vistas previas ni las tiendas sin publicar.
- **Empiezan a contarse al instalar esta versión**: de antes no hay visitas. Las ventas y el margen sí salen de todos los pedidos que ya había.
- **El margen** solo se calcula sobre lo que tiene coste puesto en su ficha, y la pantalla dice qué parte de lo vendido cubre.

**Probado**

- 12 pruebas nuevas (423 en total): 9 de la API, 2 del panel y 1 de la tienda.
- **De punta a punta con un navegador de verdad**: entra en la tienda desde un buscador, mira un producto y lo añade a la cesta. Queda una sola visita con tres páginas, «vio un producto», «añadió», «vino de google.com» y «móvil»; el navegador no recibe ninguna cookie ni guarda nada; y a quien pide que no se le siga no se le cuenta.
- La pantalla se ha mirado en móvil, tableta y ordenador: sin nada, sin visitas pero con ventas, con dos meses de datos, con dos tiendas (una con el nombre muy largo), con 7 días y con «este mes».
- El recorrido del panel la incluye ya, con una visita real a la tienda: 1.485 vistas medidas y 1.797 comprobaciones en cinco anchos, sin fallos. El de la tienda (387 vistas y 410 comprobaciones) y el ensayo de la instalación (99 comprobaciones y 15 con navegador) también salen limpios.

**Lo que no se ha podido probar:** visitas de gente de verdad en tu servidor (detrás de Caddy). Lo ensayado es lo mismo en local: la tienda pasa a la API la dirección de quien entra igual que ya hace para el tope de peticiones.

**Límites conocidos**

- Quien entra dos días distintos cuenta como dos visitantes, y dos personas con la misma conexión y el mismo modelo de móvil cuentan como una. Sirve para ver si una tienda va a más o a menos, no para contar personas una a una.
- Los avisos se ven al abrir la pantalla; todavía no llegan por correo ni al móvil.
- Con tiendas en monedas distintas, el dinero que se suma es solo el de la moneda principal, y la pantalla lo dice.
- «Ventas» es el dinero cobrado menos el devuelto (lo pagado con tarjeta regalo se contó al vender la tarjeta). La lista de productos cuenta lo vendido sin IVA y no resta todavía lo devuelto.

**Lo que encontré al probarlo**

- El gráfico de ventas de Inicio, con ventas pequeñas, ponía marcas raras en el eje («5 €, 4 €, 3 €, 1 €»). Arreglado en Inicio y en Análisis.
- Con nada de lo vendido con coste puesto, el aviso decía «solo el 0 %…». Ahora dice que lo vendido no tiene coste puesto y dónde se pone.

## Entrega 8.1c · 7 de diciembre de 2026 · El programa en marcha ya no puede cambiarse a sí mismo

Era lo que quedó apuntado al hacer el botón «Actualizar»: las órdenes que el servidor lanza como administrador estaban en la carpeta del programa, y esa carpeta era del mismo usuario que ejecuta el programa. Quien llegara a controlar el programa podía acabar controlando el servidor.

**Qué cambia**

- **Dos usuarios en vez de uno, y ninguno es administrador.** `zoco` ejecuta el programa y solo puede escribir en sus datos. `zoco-obra` es el dueño de la carpeta del programa: baja las versiones y las compila.
- **Lo que el servidor hace por su cuenta** (la copia de cada noche, volver a unir ZOCO a Caddy y actualizar) sale de una copia de las órdenes que solo escribe el administrador, en `/usr/local/lib/zoco`. Se renueva en cada actualización.
- **El panel mira si hay versión nueva sin tocar la carpeta del programa**: el servidor apunta qué versión hay instalada, y la API baja las novedades a una copia aparte del repositorio, en sus datos.
- **Para ti no cambia nada de lo que se ve.** Las órdenes que escribes a mano son las mismas y están donde estaban.

**Cómo llega a tu servidor.** Al poner esta versión desde el panel no cambia nada todavía, porque esa actualización la hacen las órdenes que ya tienes. El reparto nuevo se aplica solo en la actualización siguiente (o lanzando `actualizar.sh` una vez a mano). No hay que hacer nada más: crea el usuario nuevo, le pasa la carpeta del programa y se lleva los paquetes ya bajados para no volver a bajarlos.

**Probado**

- **El ensayo de la instalación se hace ahora con dos usuarios de verdad**, como en un servidor. Comprueba que quien ejecuta el programa no encuentra ni un archivo en el que pueda escribir en la carpeta del programa, en las órdenes del administrador, en lo que apunta el servidor ni en los ajustes; que los cuatro servicios corren con ese usuario; y que después de usar la tienda y el panel enteros con un navegador, ningún servicio se ha quejado de no poder escribir.
- **Ensaya también tu caso**: deja la instalación como un servidor de antes (todo de un solo usuario, con sus paquetes) y actualiza desde el panel. Termina bien, cada cosa queda con su dueño, los paquetes se aprovechan y el panel pasa a mirar las versiones de la manera nueva.
- 1 prueba nueva de la API (411 en total): con la versión apuntada por el servidor no toca la carpeta del programa; y lo que el servidor apunta, si no tiene la forma esperada (una dirección rara, una rama con órdenes escondidas), no se usa.

**Lo que encontré al ensayarlo**

- El ensayo dejaba a veces un Caddy vivo de una pasada anterior, que seguía contestando con la configuración vieja. No afecta a un servidor (ahí lo lleva systemd), pero el ensayo ahora espera a que cada servicio se haya ido de verdad antes de arrancar el siguiente.

**Lo que no se ha podido probar:** el cambio de dueño en tu servidor de verdad, con systemd. Lo que se ha ensayado es lo mismo con usuarios de verdad pero arrancando los servicios a mano.

**Lo que queda** (está en SEGURIDAD.md): las migraciones de la base de datos se aplican como administrador de PostgreSQL con la herramienta que está en la carpeta del programa. El programa en marcha ya no la puede tocar; lo que sí podría es un paquete malicioso al compilar, que es la misma confianza que se le da al repositorio y a su lista cerrada de paquetes.

## Entrega 8.1b · 7 de diciembre de 2026 · Actualizar ZOCO desde el panel

Preguntaste si se podía subir un zip de actualización desde Configuración. Te propuse dos caminos y elegiste el botón: ZOCO mira en tu GitHub si hay versión nueva y se actualiza con un toque.

**Qué funciona**

- **En Configuración hay un apartado nuevo, «Actualizaciones».** Dice la versión instalada. Al abrirlo (y con «Buscar actualizaciones») mira en tu repositorio de GitHub si hay una nueva y, si la hay, enseña su número y la lista de lo que trae.
- **«Actualizar ahora»** explica lo que va a pasar (el panel y las tiendas parados entre 5 y 15 minutos, copia de seguridad antes, vuelta atrás si falla) y te pide la contraseña otra vez.
- **Mientras actualiza**, la pantalla enseña los cinco pasos y por cuál va. Como ZOCO está parado, que no conteste es lo normal: la pantalla sigue preguntando y, al terminar, se pone al día sola. Puedes cerrarla; la actualización sigue en el servidor.
- **Al terminar** dice cómo fue. Si falló, dice por qué con palabras, ZOCO sigue con la versión anterior, y «Ver el detalle técnico» enseña las líneas del fallo con un botón para copiarlas.
- **Solo lo ve quien administra la instalación:** quien creó la cuenta al instalar (la persona propietaria de la primera organización). Si pasas la propiedad a otra persona, pasa a ser ella.
- **La actualización es ahora más segura, también desde el terminal.** Antes hacía la copia y después paraba; ahora para primero, y así la copia tiene hasta el último pedido. Antes solo volvía atrás si la versión nueva no compilaba; ahora también si compila pero no arranca. Y si la versión nueva cambiaba la base de datos, la deja como estaba en la copia. Pase lo que pase, ZOCO no se queda parado.
- **La primera instalación sigue siendo con las tres órdenes del terminal.** A partir de ahí, ya no hace falta entrar al servidor para actualizar.

**Cómo está hecho por dentro** (decisiones 263 a 268): el programa no se actualiza a sí mismo, porque no es administrador del servidor. Deja un aviso vacío en una carpeta suya; un vigilante del servidor lo ve y lanza la misma orden que se escribe a mano. Nada que venga de la web llega a esa orden: ni una versión, ni una dirección, ni un archivo. Lo que el servidor apunta, el programa lo puede leer pero no escribir.

**Probado**

- 8 pruebas nuevas (410 en total, todas superadas): 6 de la API con un «GitHub» de mentira en una carpeta, 1 de la base de datos y 1 del panel.
- **Ensayo de la instalación ampliado** (80 comprobaciones de las órdenes y 15 con el navegador, sin fallos en la última pasada): sobre una copia limpia, entra en el panel, ve la versión nueva, la pide con la contraseña, el servidor recoge el aviso, compila y arranca, y el panel —con la misma sesión— cuenta que se hizo. Después, una versión que no compila y otra que compila, no arranca y además cambia la base de datos: en las dos vuelve sola a la anterior, con los pedidos y los productos de antes, y el panel lo cuenta.
- **Recorrido del panel entero** con la pantalla nueva dentro: 1.465 vistas medidas y 1.757 comprobaciones en los cinco anchos, sin fallos. La pantalla nueva se mide en siete estados; aparte medí otros cuatro (falló, hecha, sin cambios y «aquí no se puede actualizar») en los mismos anchos, también sin fallos.

**Lo que encontré al ensayarlo y corregí**

- El detalle técnico de un fallo enseñaba las últimas líneas del registro, que eran las de volver atrás (que sale bien), no las del fallo. Ahora las líneas del fallo se apartan en el momento.
- En el ensayo, los servicios arrancados por la actualización se quedaban con el cerrojo que impide dos actualizaciones a la vez, y la siguiente decía «ya hay una en marcha». En un servidor no pasa (los arranca systemd), pero se ha cerrado igual.
- El mensaje de un fallo llevaba rutas del servidor; ahora el panel enseña el motivo y las rutas quedan para quien mira desde el terminal.

**Comprobado en tu servidor el 7 de diciembre de 2026** (con tus capturas)

- El servidor tenía una versión anterior al botón. La orden `actualizar.sh` de entonces lo llevó a la 0.5.0, y una segunda pasada dejó puesto el vigilante y reinició ZOCO. Ese caso no estaba previsto: lo arreglé esa misma mañana (la segunda pasada ahora reinicia sola).
- Después, desde el móvil: «Buscar actualizaciones» encontró la 0.5.1 en GitHub, «Actualizar ahora» con la contraseña, el servidor recogió el aviso, y en algo más de un minuto la pantalla se recargó sola con «ZOCO 0.5.1», «Al día» y «Hecha».
- Al verlo salieron dos fallos de presentación, corregidos en la 0.5.2: con ZOCO parado ningún paso salía marcado (ahora marca el primero como hecho y los tres siguientes en marcha), y si la actualización pasaba de dos minutos habría salido por error el aviso de «el servidor todavía no ha empezado».

**Lo que no se ha podido probar** (escrito antes de la comprobación de arriba; los dos primeros puntos ya están comprobados)

- **systemd recogiendo el aviso de verdad.** En el ensayo se lee el archivo del vigilante y se lanza a mano la orden que él lanzaría. Es lo primero que hay que mirar cuando lo instales: si al pulsar «Actualizar ahora» la pantalla dice a los dos minutos que el servidor no ha empezado, se actualiza con la orden de siempre y me lo dices.
- **GitHub de verdad** desde el servidor (en las pruebas el repositorio es una carpeta). Con el repositorio público no necesita nada; si lo pasas a privado, hará falta darle permiso al servidor.
- Un móvil real.

**Lo que no hace:** no avisa sola de que hay versión nueva (mira al abrir la pantalla), no deja elegir a qué versión ir ni volver a una anterior desde el panel (para eso está `restaurar.sh`), y no actualiza los programas del servidor (PostgreSQL, Node.js…).

**Para ti:** una cosa queda apuntada en «Pendiente de decidir» (DECISIONES.md) y en SEGURIDAD.md: las órdenes que el servidor lanza como administrador (la copia de cada noche y, ahora, la actualización) están en la carpeta del programa. No es nuevo ni afecta al uso normal, pero conviene cerrarlo antes de abrir ZOCO a más gente.

## Entrega 2.11 · 6 de diciembre de 2026 · Traducciones: la tienda en varios idiomas

Era lo último que quedaba de la fase 2. Decidiste que la IA propone y tú revisas, y así está hecho.

**Qué funciona**

- **En el panel, cada tienda tiene «Traducciones».** Para cada idioma que no sea el principal: cuánto hay traducido, por revisar, sin traducir y por actualizar, por grupos (productos, categorías, opciones, menús, páginas, portada, envíos y pagos, botones y avisos de la tienda, correos). En cada texto: el original, la traducción y sus botones («Dar por buena», «Corregir», «Traducir con IA», «Quitar»). Un botón traduce con la IA todo lo que falta de un grupo, por tandas, y otro da por buenas todas las propuestas.
- **En la tienda solo se ve lo revisado.** Lo que propone la IA no sale hasta que lo das por bueno. Si cambias el original, su traducción queda «por actualizar» y se ve el original hasta que se revise.
- **La tienda pública en cada idioma tiene su dirección** (…/en/…, …/fr/…; el principal va sin nada), dice a los buscadores dónde está cada página en cada idioma y tiene un cambio de idioma en el pie que lleva a la misma página.
- **Todo lo que lee quien compra sale en su idioma:** los productos y lo demás que escribes tú (si está traducido), los 354 botones, rótulos y textos legales de la tienda, los precios y las fechas con su formato, los avisos de error («Only 2 of “Bolso Alba” are left») y los correos.
- **Los correos van en el idioma en el que se compró:** el del pedido, el del pago recibido, el del paquete enviado y el del código para entrar en la cuenta. El pedido guarda su idioma, porque dos de esos correos salen solos días después.
- **El inglés de los botones, avisos y correos viene de serie** (488 textos traducidos y revisados uno a uno). Los demás idiomas los traduce cada tienda con la IA o a mano; y si a una tienda no le gusta una traducción de serie, la cambia y manda la suya.
- **La IA es opcional.** Se conecta poniendo una clave de Anthropic en el servidor con una orden. Sin ella, la pantalla lo dice y las traducciones se escriben a mano.

**Probado.** 27 pruebas nuevas (401 en total, todas superadas): 12 de las traducciones en el panel con una IA de mentira (también cuando falla, se corta o devuelve algo mal), 11 de la tienda en varios idiomas, 1 del panel y 3 de la tienda. El recorrido de la tienda con navegador compra ahora también en inglés, lee su correo, cambia de idioma y mira el francés (387 vistas medidas y 410 comprobaciones, sin fallos); el del panel abre la pantalla de traducciones, escribe una a mano y la quita (1.430 vistas y 1.702 comprobaciones, sin fallos). Vi las pantallas en móvil y ordenador con una tienda de ejemplo: la IA (de mentira) propuso los 447 textos fijos en francés en ocho tandas y, dados por buenos, la tienda salió con ellos.

**Lo que encontré al mirarlo y corregí:** con textos en inglés, dos enlaces («Bags», «Privacy») quedaban más estrechos de lo que se puede tocar con el dedo; el nombre del envío salía en español en el correo en inglés; y las frases «transferencia o contra reembolso» se montaban a trozos en español.

**Lo que no se ha podido probar:** la IA de verdad. El adaptador está hecho contra la documentación de la API de Anthropic y probado contra un simulador que contesta como ella; hasta que no haya una clave no se sabe cómo de bien traduce ni cuánto tarda.

**Lo que no hace:** traducir las direcciones (…/producto/bolso-alba es igual en todos los idiomas), buscar en el idioma traducido (el buscador busca en el original), ni traducir el nombre de un descuento. Un aviso de error poco frecuente que no esté en la lista sale en español. El panel sigue solo en español.

**Decisiones:** 250 a 260. Dos quedan para ti: conectar la IA y si quieres más idiomas de serie.

## Entrega 3.1 · 3 de diciembre de 2026 · Inicio con cifras de verdad

Al ensayar la instalación vi lo primero que ve quien entra: una pantalla de inicio con tres rayas y «Llegará con la analítica». Los datos para llenarla ya estaban en los pedidos, así que la he hecho de verdad. Es la primera pieza de la fase 3.

**Qué funciona**

- **Cuatro cifras:** ventas de hoy (con cuántos pedidos cobrados), ventas del mes (con la subida o la bajada respecto al mes pasado a estas alturas, dicha con palabras), pedidos del mes y compra media.
- **Por hacer**, tienda por tienda y con su botón: pedidos por preparar, transferencias por confirmar y productos con pocas unidades. Si no hay nada, «Todo al día».
- **Últimos pedidos:** los seis últimos, cada uno entero como enlace a su ficha, con quién compró, el importe y si está cobrado.
- **Ventas de los últimos 30 días**, con el gráfico que ya tenía el panel. Si hay varias tiendas, al lado, las ventas del mes de cada una.
- **Estado de los servicios** dice ahora también si el correo saliente está puesto.
- **En Pedidos**, dos vistas nuevas: «Por preparar» y «Por cobrar».
- Quien solo lleva una tienda ve solo lo de esa tienda. Quien no puede ver pedidos no ve cifras.

**Cómo se cuenta** (decisión 247): ventas es lo cobrado, el día en que se cobra, sin lo cancelado, sin lo devuelto y sin lo que pagó una tarjeta regalo.

**Probado.** 10 pruebas nuevas en la API (374 en total, todas superadas) y la del panel ampliada. Vista con datos en móvil, tableta y ordenador, medida sin fallos. Mirando las capturas corregí dos cosas: los pedidos recientes se salían de su tarjeta en el móvil con un nombre largo, y solo se podía tocar el número del pedido (ahora, la fila entera). El recorrido del panel, que usa tiendas de nombre muy largo, encontró una tercera: las ventas por tienda desbordaban la pantalla. Corregida, y repetido entero: 1.677 comprobaciones y 1.405 vistas en cinco anchos, sin fallos.

**Lo que no hace todavía:** visitas y tasa de conversión (hacen falta las visitas de la tienda, que es la analítica de la entrega 3.2), ni elegir otro periodo.

**Decisiones:** 246 a 249.

## Entrega 8.1 · 2 de diciembre de 2026 · Instalación en un servidor

Pediste «el programa listo para usar». Lo que faltaba para eso no era una función más, sino poder ponerlo en un servidor: hasta hoy solo arrancaba en un ordenador de desarrollo. Lo he adelantado de la fase 8.

**Qué funciona**

- **Instalar con una orden** (`infrastructure/servidor/instalar.sh`, con la dirección del panel, la de las tiendas y tu correo). En siete pasos deja PostgreSQL, Redis, Caddy y Node.js, crea los ajustes con sus claves al azar y el código de instalación, la base de datos, compila, y deja cuatro servicios que arrancan solos, https y una copia cada noche. Se puede lanzar más de una vez sin que borre nada.
- **Ver cómo está** (`estado.sh`): versión, servicios, si la API contesta, si falta el correo saliente, la última copia y el disco.
- **Actualizar** (`actualizar.sh`): copia antes, baja lo nuevo, compila y arranca. Si no compila, vuelve sola a la versión que había.
- **Copias** (`copia.sh`, sola cada noche): base de datos, archivos y ajustes. Comprueba que la copia se puede leer antes de darla por buena. Guarda 14 días.
- **Volver a una copia** (`restaurar.sh`): pide confirmación, guarda antes cómo está, y deja datos y archivos como estaban. Sirve también para pasar ZOCO a otro servidor.
- **Cambiar un ajuste** (`ajustar.sh`): el correo saliente, el remitente y poco más. Si con el valor nuevo ZOCO no arranca, vuelve al anterior.
- **Seguridad para salir a internet:** todo escucha solo dentro del servidor menos Caddy; https obligado; el panel con sus cabeceras (nadie lo enmarca, nada se carga de otras webs); ninguna contraseña de administrador de la base de datos guardada.

**Lo que encontró el ensayo (y era grave).** Una copia limpia bajada de GitHub **no compilaba**: la carpeta con el código de importar y exportar CSV nunca se había guardado en GitHub. La dejaba fuera una regla pensada para la carpeta de fotos, que se llama igual. En mi copia de trabajo estaba, y por eso las pruebas pasaban. Está corregido y la carpeta ya está en GitHub. Desde ahora el ensayo de la instalación parte siempre de una copia limpia.

**Probado.** `scripts/ensayo-servidor.sh`: 33 comprobaciones de las órdenes y 15 con un navegador entrando por https, sin fallos (entre ellas, 45 pantallas del panel abiertas con la política de contenido puesta). Incluye lo que estaba apuntado como «sin probar»: el constructor visual con el panel y las tiendas en dos dominios con https. Las 364 pruebas pasan, y el recorrido del panel se ha repetido entero después de los cambios (1.662 comprobaciones y 1.395 vistas, sin fallos).

**3 de diciembre: en el servidor de Fitora.** Dijiste que lo quieres alojar en el servidor de Fitora, que ya tiene su web y su gestor de proyectos en Caddy. El instalador ya no deja esa parte para hacerla a mano: conserva las otras webs y les añade ZOCO él solo, con copia antes y comprobando que el conjunto vale. También mira la memoria y el disco antes de empezar. Y como el instalador de la web de Fitora puede volver a escribir ese archivo cuando la actualices, queda un vigilante que vuelve a unir ZOCO solo en cuanto cambia. El ensayo se hace ahora sobre un servidor que ya tiene otra web (48 comprobaciones de las órdenes y 15 con navegador, sin fallos).

**Sin probar en real.** Un servidor de verdad: la instalación de los paquetes del sistema, systemd arrancando los servicios y los certificados de Let's Encrypt. Se verá la primera vez que lo instales.

**Decisiones:** 237 a 244 de `DECISIONES.md`. Dos son para ti: el repositorio de GitHub es público, y dónde instalarlo.

## Entrega 2.9 · 2 de diciembre de 2026 · Tarjetas regalo

Lo que decidiste: se venden en la tienda y también se dan desde el panel; sin IVA al venderlas, IVA al canjearlas.

**Qué funciona**

- **Darlas desde el panel.** Productos › «Tarjetas regalo» › «Dar una tarjeta»: saldo, una nota para ti y, si quieres, fecha de caducidad. El código (XXXX-XXXX-XXXX-XXXX) se enseña una sola vez, con su botón de copiar.
- **Llevarlas.** La lista dice el saldo que le queda a cada una y su estado (con saldo, gastada, caducada, anulada). La ficha enseña cada movimiento con su pedido. Se puede anular.
- **Usarlas en la tienda.** En la cesta, «¿Tienes una tarjeta regalo?». La cesta, el pago, la página del pedido y los correos dicen lo que paga la tarjeta y lo que queda. Lo que queda se paga como siempre (transferencia, contra reembolso, tarjeta, banco). Si la tarjeta lo paga todo, no se pregunta cómo pagar y el pedido queda pagado al momento.
- **Venderlas.** «Venderlas en la tienda» crea el producto, con un importe por opción (25 €, 50 €…). Cuando el pedido se cobra, se crea una tarjeta por unidad, y quien la compró ve el código en la página de su pedido y lo recibe por correo.
- **Devolver y cancelar.** Las devoluciones devuelven primero a la tarjeta regalo y después al pago. Cancelar un pedido devuelve su saldo. En el pedido del panel, «Devolver el saldo a la tarjeta» cuando se pagó entero con ella.
- **Lo que no deja hacer:** pagar una tarjeta regalo con otra, aplicarle cupones, gastar más de lo que tiene (tampoco con dos compras a la vez), ni devolver el pedido de una tarjeta vendida que ya se usó.

**Probado.** 22 pruebas nuevas en la API y una en el panel (363 en total, todas superadas). Con navegador de verdad: el recorrido del panel (1.662 comprobaciones y 1.395 vistas en cinco anchos, sin fallos) da una tarjeta, la ve, la anula y abre el formulario para venderlas; el de la tienda (380 comprobaciones y 365 vistas, sin fallos) paga una parte con una tarjeta, paga todo con otra, compra una y ve su código al cobrarse.

**Fallos que encontré mirando las capturas y corregí:** en el móvil, la etiqueta «Pago» del pedido se partía en dos líneas; las formas de pago seguían a la vista cuando la tarjeta lo pagaba todo; en la lista del panel el saldo se cortaba en el móvil; dentro de la ficha de una tarjeta (y de un descuento) no quedaba marcado su apartado; y al crear la tarjeta regalo se preguntaba por marca y código de barras, que no pintan nada, y se podía dejar sin importe.

**Decisiones:** 227 a 236 de `DECISIONES.md`.

**Sin probar en real.** Un móvil de verdad, y el envío del correo con el código por un servidor de correo real (las pruebas leen el correo que se habría enviado).

**Para tu gestor.** El IVA de las tarjetas regalo: están hechas como vale que sirve para cualquier producto (sin IVA al venderlo, IVA en lo que se compre). Conviene que lo confirme antes de venderlas de verdad.

## Entrega 2.6c · 2 de diciembre de 2026 · Animaciones y cesta que se abre desde un lado

Pedido por Jose Tomas: «También quiero poder meter animaciones en la tienda, carrito, botones, etc». Eligió por encuesta: animaciones por zonas y, al añadir a la cesta, las dos cosas (salto del icono y cesta deslizante).

**Qué funciona**

- **Dónde está.** En el constructor, pestaña «Estilo», grupo «Animaciones», debajo de «Botones».
- **Botones:** ninguna, se eleva, crece o brillo (al pasar el ratón); al pulsar se hunden un poco.
- **Fotos de producto:** se acercan al pasar por encima, o ninguna.
- **Secciones al bajar:** ninguna, aparecen o suben al llegar a cada una.
- **Al añadir a la cesta:** salta el icono y el botón lo confirma con un visto, se abre la cesta desde un lado, las dos cosas (lo de costumbre) o nada.
- **La cesta de al lado** (pieza nueva de la tienda): lo que se lleva con su foto, opciones, unidades y precio; el total; «Pagar», «Ver la cesta» y «Seguir comprando». Se cierra con su botón, tocando fuera o con Escape, y mientras está abierta no se puede tocar el resto.
- **Muestra al momento.** Al elegir algo en el constructor, la tienda de al lado lo enseña: un botón que se eleva, las secciones que vuelven a entrar, el icono que salta, la cesta que se abre y se cierra sola.
- **Menos movimiento.** Quien lo tiene pedido en su aparato no ve ninguna animación, y ninguna sección se queda escondida.

**Probado.** Pruebas nuevas en la API (lo que se acepta y lo que se guarda) y en la tienda (la API, la tienda y el panel conocen las mismas animaciones; el CSS sabe hacer cada una y todas respetan «menos movimiento»). Con navegador de verdad, en ordenador y en móvil: añadir abre la cesta bien colocada, salta el icono, el botón confirma, y se cierra de las cuatro maneras; el botón se eleva al pasar; las secciones de abajo esperan y aparecen al bajar; con «menos movimiento» nada se mueve ni se esconde; la muestra del constructor; publicar y volver a lo de costumbre. Los dos recorridos llevan sus pasos nuevos.

**Sin probar en real.** Un móvil de verdad (el tacto y la suavidad de las animaciones solo se han visto en un navegador de pruebas), y lo mismo que el constructor: panel y tiendas en dominios https distintos.

## Entrega 2.6b · 2 de diciembre de 2026 · Editor de botones en el constructor

Pedido por Jose Tomas al ver los vídeos del constructor: «Mete un editor de botones también, para los bordes, etc».

**Qué funciona**

- **Dónde está.** En el constructor, pestaña «Estilo» (antes «Colores y letras»), grupo «Botones», debajo de las letras.
- **Qué se cambia**, para todos los botones de la tienda a la vez: las esquinas (rectas, redondas o píldora), el estilo (relleno o solo borde), el grosor del borde (fino, medio o grueso), el color del botón, el de su letra y el del borde, y la letra (mayúsculas o normal).
- **Se ve al momento** en la tienda de al lado; si no hay ningún botón a la vista (en el móvil, el de la portada queda debajo de la foto), la tienda baja sola hasta uno.
- **Parte de la plantilla.** Sale marcado lo que trae la plantilla; «Volver a los botones de la plantilla» lo deshace todo.
- **Siempre se leen.** Una letra que no se lee sobre el botón, o un botón de solo borde que no se distingue del fondo, se avisan en su campo y no se guardan.
- Va con el borrador y «Publicar», como el resto del constructor.

**Probado.** Prueba nueva en la API (formas, colores que se leen, solo borde sobre fondo claro y oscuro, lo que se guarda limpio) y en la tienda (los botones de cada plantilla que dice la API son los de su archivo; el CSS usa las variables que pone la tienda). Con navegador de verdad, en ordenador y en móvil: cada opción cambia el botón de la tienda de al lado, se publica, la tienda pública lo pinta en la portada y en «Añadir a la cesta», y al pasar el ratón un botón de solo borde se rellena. El recorrido del panel lleva el paso nuevo.

**Sin probar en real.** Lo mismo que el constructor: el panel y las tiendas en dominios https distintos de verdad.

## Entrega 2.6 · 2 de diciembre de 2026 · Constructor visual

**Qué funciona**

- **Dónde está.** En la tienda › Aspecto, «Abrir el constructor». Ocupa toda la pantalla: a un lado lo que se cambia y al otro la tienda de verdad, tal como queda. En el móvil, la tienda arriba y el panel abajo (se puede recoger para ver más tienda).
- **Secciones de la portada.** Se cambia el texto y la foto de cada una, se añaden (texto con foto, anuncio con foto, productos, preguntas frecuentes), se quitan, se ocultan con el ojo y se mueven: arrastrando o con «Subir» y «Bajar» en ordenador, con las flechas en el móvil. Tocar una sección en la tienda abre su formulario.
- **Colores y letras.** El logo, el color de acento, el fondo y el texto (juntos, y solo si se leen bien) y la letra de títulos y de texto. Lo que no se toca se queda como en la plantilla.
- **Borrador y publicar.** Cada cambio se guarda solo como borrador y se ve al momento en la tienda de al lado; el público no lo ve hasta «Publicar». «Descartar» vuelve a lo publicado. «Vista previa» abre la tienda en otra pestaña con los cambios sin publicar.
- **Errores en su sitio.** Una sección sin terminar dice lo que le falta y no se guarda; un color que no se lee o una dirección mal escrita se dicen en su campo y no dejan publicar hasta corregirlos.
- **El formulario antiguo de «Aspecto» desaparece**: todo eso está ahora en el constructor, y lo que la tienda tuviera puesto pasa a sus secciones sin que cambie nada a la vista.
- **De paso:** un nombre de tienda muy largo (o un logo ancho) ya no se mete debajo del menú ni de los iconos en la cabecera de la tienda; y anular los enlaces de vista previa dos veces en el mismo segundo ya no deja vivo ninguno.

**Seguridad.** La tienda solo se deja ver dentro de un marco por la dirección del constructor y solo desde el panel; esa dirección lleva una clave que vale 12 horas y se anula con los demás enlaces de vista previa. Dentro del constructor no se navega ni se compra.

**Pruebas:** 338 de 338 superadas (3 nuevas). **Recorrido del panel:** 1.592 comprobaciones y 1.345 vistas, sin fallos, usando el constructor de punta a punta en los cinco anchos. **Recorrido de la tienda:** 350 comprobaciones y 349 vistas, sin fallos, en las ocho plantillas.

**Revisión de diseño:** las medidas automáticas (desbordes, textos cortados, tamaños de lo que se toca, contraste) salen limpias en los cinco anchos. Además he repasado a ojo las capturas en móvil, tableta y ordenador, y he probado el constructor con la plantilla oscura y con la de muchos productos.

**Lo que no se ha podido probar:** el constructor con el panel y las tiendas en sus direcciones de verdad con https (se ha probado con los dos en el mismo servidor, en puertos distintos).

## Entrega 2.10 · 1 de diciembre de 2026 · Packs de productos

**Qué funciona**

- **Montar un pack.** En la ficha de un producto de una sola variante, «Convertir en pack»: se elige lo que lleva y cuántas de cada cosa, y el pack tiene su propio precio. Solo lleva productos que se envían, con el mismo IVA que el pack, sin archivar, y no lleva otros packs. Se puede cambiar lo que lleva o dejar de ser pack.
- **Sin existencias propias.** Quedan tantos packs como salgan de lo que lleva. No se le ponen existencias ni se compra a un proveedor: se cuenta y se compra lo que lleva.
- **Vender, dar salida y devolver.** Al venderlo se aparta lo que lleva; al darle salida, sale lo que lleva; al devolverlo, vuelve lo que llevaba cuando se vendió (aunque después se haya cambiado el pack); al cancelarlo, lo apartado vuelve a la venta.
- **Si algo deja de venderse**, el pack tampoco se vende, y el panel dice qué es lo que falla.
- **En la tienda**, la ficha del pack tiene «Lo que lleva», y el pedido dice lo que lleva cada pack. En el panel, el pedido y la lista de productos también lo dicen.
- **Correo «Pago recibido».** Cuando un pedido de la tienda queda cobrado (con tarjeta, desde el banco o al confirmar tú la transferencia), quien compró recibe un correo con lo que ha pagado y lo que viene ahora. Sale una sola vez; los pedidos que haces a mano en el panel no lo mandan.
- **Correo «Tu pedido ha salido».** Por cada paquete: lo que lleva, el transportista, el número y el enlace de seguimiento si los pones al darle salida, y si falta otro paquete. Sale una sola vez por paquete.
- **De paso:** el cupón puesto en un carrito queda atado a su tienda en la base de datos, con su índice. Lo destapó la prueba del diseño al rehacerlo.

**Pruebas:** 335 de 335 superadas (3 nuevas de packs, 2 de los correos de pago y de paquete, y 1 cambiada de la base de datos). **Recorrido de la tienda:** 350 comprobaciones y 349 vistas, sin fallos, viendo y comprando un pack en dos anchos. **Recorrido del panel:** 1.480 comprobaciones y 1.305 vistas, sin fallos, convirtiendo un producto en pack (con sus errores) en los cinco anchos.

## Entrega 2.6 (por dentro) · 1 de diciembre de 2026 · Constructor visual, sin la pantalla todavía

**Qué funciona**

- **La portada por secciones.** Cada tienda puede montar su portada con ocho tipos de sección: portada con foto, presentación, categorías, productos (destacados o de una categoría), promesas, texto con foto, anuncio con foto y preguntas frecuentes. Cada una se puede ocultar y ordenar.
- **Colores y letras.** Se eligen el fondo y el texto juntos, y solo se aceptan si se leen bien (contraste de 4,5 a 1 o más); las tarjetas y las líneas salen de esos dos. Letras: doce familias para títulos y texto.
- **Borrador y publicar.** Los cambios se guardan como borrador: los ve el enlace de vista previa (también con la tienda ya publicada) y no el público. «Publicar» los vuelve a comprobar antes de ponerlos a la vista; «Descartar» los tira.
- **Fotos protegidas.** Una foto que sale en el aspecto de la tienda no se puede borrar del almacén de archivos sin quitarla antes.
- **Pagar desde «Mi cuenta».** Un pedido con tarjeta o banco que se quedó sin pagar tiene ahora su botón «Pagar ahora» también en la cuenta del cliente, sin buscar el correo; al volver de pagar se vuelve al pedido en la cuenta.

**Lo que falta:** la pantalla del panel para hacerlo a mano. Las tres propuestas (A, B y C) te las he mandado en capturas; en cuanto elijas, se construye la que digas.

**Pruebas:** 330 de 330 superadas (6 nuevas). **Recorrido del panel:** 1.445 comprobaciones y 1.285 vistas, sin fallos. **Recorrido de la tienda:** 346 comprobaciones y 345 vistas, sin fallos: monta una portada con siete secciones y otra letra, comprueba que el público no la ve, la ve en la vista previa, la publica en los cinco anchos y la deja como estaba; y paga desde «Mi cuenta» un pedido que se quedó sin pagar.

**Lo que no se ha podido probar:** sigue sin probarse ningún cobro con Stripe, Redsys ni GoCardless de verdad (solo contra simuladores).

## Entrega 2.2b · 1 de diciembre de 2026 · Pago con tarjeta y desde el banco

**Qué funciona**

- **Tres proveedores, y cada tienda conecta el suyo.** Tarjeta con Stripe, tarjeta con Redsys (el TPV virtual de tu banco) y «Pago desde tu banco» con GoCardless. En la tienda › Pagos se añaden, se pulsa «Conectar», se pegan las claves de tu cuenta, se pulsa «Comprobar» y se activan. Las claves se guardan cifradas y no vuelven a verse.
- **Quien compra paga en la página del proveedor.** Al terminar el pedido va directo a la página de pago (Stripe o GoCardless) o a la de su banco (Redsys). Al volver, su pedido dice si está pagado, si se espera al banco o si no se completó, con un botón para volver a intentarlo. ZOCO nunca ve los números de la tarjeta.
- **El pedido se da por cobrado solo**, con su factura y sus descargas, cuando llega el aviso firmado del proveedor. Uno falso se descarta.
- **Devolver el dinero** con tarjeta o banco lo hace el proveedor en ese momento, entero o el de unas unidades devueltas.
- **Lo raro queda a la vista:** si alguien paga dos veces, el cobro de más sale marcado en el pedido con un botón para devolverlo; si el importe no cuadra, no se da por pagado.
- **Pedidos abandonados:** los que no se pagan en 2 horas se cancelan solos y su género vuelve a estar a la venta.
- **GoCardless:** solo se ofrece con bancos de los países que elijas; de serie Alemania, Francia e Irlanda, que es lo que GoCardless documenta hoy. Con una dirección de España la tienda lo enseña como no disponible.

**Pruebas:** 324 de 324 superadas (10 nuevas del pago en línea). **Recorrido del panel:** 1.445 comprobaciones y 1.285 vistas, sin fallos, conectando y comprobando Stripe, Redsys y GoCardless en los cinco anchos. **Recorrido de la tienda:** 325 comprobaciones y 334 vistas, sin fallos, con dos compras pagadas con tarjeta de punta a punta (Stripe y Redsys, cancelando en el banco y volviendo a intentarlo) en móvil y en ordenador.

**Lo que no se ha podido probar:** ningún cobro con Stripe, Redsys ni GoCardless de verdad. Todo se ha probado contra simuladores hechos según su documentación pública (la firma de Redsys, además, contra una calculada aparte con OpenSSL). Antes de vender hay que hacer una compra con las claves de pruebas de cada proveedor que vayas a usar.

## Entrega 2.12 · 1 de diciembre de 2026 · «Mi cuenta» en la tienda

**Qué funciona**

- **Entrar.** En la cabecera de la tienda hay un icono de cuenta. Se escribe el correo, llega un código de 6 cifras y con él se entra; si era la primera vez, queda dado de alta. Quien se ponga una contraseña puede entrar también con ella.
- **Dentro.** Sus pedidos (y el detalle de cada uno), sus descargas con botón de descargar, su nombre y teléfono, poner o cambiar la contraseña y salir. Al pagar, su correo, nombre y teléfono salen ya escritos.
- **Seguridad.** El código caduca en 10 minutos, vale una vez y se anula con 5 fallos; no se puede saber si un correo es cliente; la sesión es de una tienda y solo la lee el servidor de la tienda.

**Pruebas:** 314 de 314 superadas (3 nuevas de cuentas). **Recorrido del panel:** 1.395 comprobaciones, sin fallos. **Recorrido de la tienda:** 309 comprobaciones y 328 vistas, sin fallos, entrando con código y con contraseña en los cinco anchos.

**Lo que no se ha podido probar:** que el correo con el código llegue a un buzón de verdad (sin servidor de correo, se comprueba en la bandeja de pruebas).

## Entrega 2.7 · 1 de diciembre de 2026 · Dominios propios

**Qué funciona**

- **En el panel.** Nuevo apartado «Dominios» en cada tienda: añadir un dominio (se limpia lo que se escribe: «https://WWW.MiTienda.es/» queda en «www.mitienda.es»), ver los registros que hay que poner en su DNS con botón de copiar, comprobarlo, hacerlo principal y quitarlo. Si falta algo en el DNS, se dice qué junto al dominio.
- **En la tienda.** Por un dominio comprobado, la tienda se ve con direcciones limpias (mitienda.es/producto/…). Por otro dominio de la misma tienda, lleva al principal con la misma página. Un dominio que no es de ninguna tienda da «no existe».
- **Certificados.** El servidor web puede preguntar a ZOCO a qué dominios pedir el candado: solo a los comprobados de tiendas publicadas. La guía de despliegue explica cómo hacerlo con Caddy.
- El correo del pedido lleva el enlace por el dominio principal.

**Pruebas:** 311 de 311 superadas (3 nuevas de dominios). **Recorrido del panel:** 1.395 comprobaciones y 1.255 vistas, sin fallos. **Recorrido de la tienda:** 269 comprobaciones, sin fallos, con la tienda pedida por su dominio propio.

**Lo que no se ha podido probar**

- El DNS de verdad y un certificado real: aquí no hay internet ni un dominio. La comprobación del DNS usa en las pruebas un DNS de mentira; el código que pregunta al DNS real está hecho, pero se estrenará en el servidor.

## Entrega 2.8 · 1 de diciembre de 2026 · Descuentos y cupones

**Qué funciona**

- **En el panel.** Nuevo apartado «Descuentos» en el catálogo: crear un descuento de porcentaje, de importe fijo, de «lleva X y paga Y» (como un 3x2) o de envío gratis; con un código de cupón o que se aplique solo; a todo el pedido o a unas categorías (con las que tienen dentro) o productos; con pedido mínimo, fechas, usos en total y por cliente. Pausar, activar y borrar. La lista dice qué rebaja, cómo se aplica, cuánto se ha usado y en qué está (activo, pausado, programado, caducado o agotado).
- **En la tienda.** Campo para el código en la cesta, con el motivo si no vale. El descuento sale en la cesta, en el pago, en la página del pedido y en el correo.
- **Las cuentas.** El descuento se reparte al céntimo entre las líneas a las que se aplica, el impuesto se calcula sobre lo que se paga y la factura lleva la base ya rebajada. Dos compras a la vez con un cupón de un solo uso: solo una lo consigue, la otra se avisa sin crear nada.

**Pruebas:** 308 de 308 superadas (9 nuevas de descuentos). **Recorrido del panel:** 1.375 comprobaciones y 1.240 vistas, sin fallos. **Recorrido de la tienda:** 264 comprobaciones y 308 vistas, sin fallos, comprando con cupón en los cinco anchos.

**Decisión que he tomado yo y puedes cambiar:** he adelantado los descuentos (2.8) al constructor visual (2.6), que prefiero hacer contigo delante (decisión 167).

**Límites conocidos**

- Un solo descuento por pedido (no se suman).
- Un pedido cancelado no devuelve el uso del cupón.

## Entregas 2.4 y 2.5 · 1 de diciembre de 2026 · El aspecto, las páginas, los menús y la vista previa de cada tienda

**Qué funciona**

- **Elegir plantilla (2.4).** Cada tienda tiene el apartado «Aspecto» con las ocho plantillas y su miniatura. Cambiar de plantilla pide confirmación y el público la ve al momento; volver a una que ya se usó la recupera tal como estaba.
- **Ajustar la plantilla (2.5).** En el mismo apartado: el logo, la foto y el titular de la portada, el texto del botón, la presentación, el color de acento (si no se lee bien con letra blanca encima, se rechaza en su campo) y si se enseña arriba el aviso de envíos.
- **Páginas propias (2.5).** Nuevo apartado «Páginas»: crear una en blanco o desde un modelo (Sobre nosotros, Envíos y devoluciones, Preguntas frecuentes), escribirla por bloques de título y texto, ordenarlos, guardar, publicar y retirar. Cada guardado es una versión que no se puede cambiar; lo guardado después de publicar se avisa como «cambios sin publicar» y el público no lo ve hasta publicarlo. Se puede recuperar cualquier versión. Las publicadas salen en el pie de la tienda. La dirección se limpia sola.
- **Menús (2.5).** Nuevo apartado «Menús»: el de arriba y el del pie, con enlaces a categorías, productos, páginas o direcciones (de la tienda o de fuera con https), en el orden que quieras. Mientras no haces uno, la tienda enseña sus categorías. El panel avisa de los enlaces que el público no puede ver (una página retirada, un producto que no está a la venta).
- **Vista previa (2.5).** En la tarjeta «Publicación» de una tienda sin publicar: un enlace privado que vale 7 días para verla como la verá el público, con un aviso arriba, la cesta de prueba y sin poder comprar. Se pueden anular todos los enlaces dados.

**Pruebas:** 299 de 299 superadas. **Recorrido del panel:** 1.335 comprobaciones y 1.215 vistas medidas en cinco anchos, sin fallos; ahora también elige plantilla, ajusta el aspecto, crea, publica, cambia, recupera y borra una página, hace un menú y saca y anula un enlace de vista previa. **Recorrido de la tienda pública:** 254 comprobaciones y 303 vistas, sin fallos, con las ocho plantillas, la tienda ajustada, el menú propio, una página propia y la vista previa.

**Lo que no se ha podido probar**

- Un móvil real y un revisor independiente del diseño: la revisión en frío la he hecho yo, mirando las capturas una a una.

**Límites conocidos**

- Los menús son de un solo nivel (sin submenús).
- Las páginas solo llevan texto: fotos y otros bloques llegarán con el editor de secciones.

## Entregas 2.1, 2.2 y 2.3 · noche del 30 de noviembre al 1 de diciembre de 2026 · La tienda abre al público

**Qué funciona**

- **Publicar (2.1).** En el apartado General de cada tienda hay una tarjeta «Publicación» con lo que le falta para abrirla al público (un producto a la venta, una forma de cobrar de verdad, una forma de envío, los datos de quien vende y un correo de atención), el botón «Publicar la tienda» y, ya publicada, «Retirar de internet». La cabecera dice si está publicada.
- **Lo que ve el público (2.1).** Por la API pública, sin entrar: los datos de la tienda, sus categorías, sus productos a la venta con el precio con IVA, la ficha de cada uno y sus fotos. Nunca salen costes ni referencias internas. Una tienda sin publicar no se ve.
- **Carrito y compra (2.2).** Carrito sin cuenta, formas de envío con su precio según el país, pagar por transferencia o contra reembolso (con su recargo, que ahora sí se cobra) y el enlace para ver el pedido. El pedido llega al panel como cualquier otro, dice «Desde: la tienda online», crea o junta la ficha del cliente y aparta el género. Si el total cambia mientras se paga, no se crea nada y se avisa. Pulsar dos veces no hace dos pedidos.
- **La tienda (2.3).** Una aplicación nueva que pinta cada tienda publicada con la plantilla «Lujo sereno» y sus datos reales: portada, colección con buscador, orden y páginas, categorías, ficha con fotos y opciones (al elegir color cambia la foto), cesta, hacer el pedido, la página del pedido y el aviso legal y la privacidad. A quien compra le llega un correo con su pedido y su enlace.

**Pruebas:** 274 de 274 superadas. **Recorrido del panel:** 1.200 comprobaciones y 1.140 vistas medidas en cinco anchos, que ahora también publican la tienda, compran desde fuera y ven ese pedido en el panel. **Recorrido de la tienda pública:** 153 comprobaciones y 83 vistas en cinco anchos, comprando de principio a fin, sin fallos.

**Lo que no se ha podido probar**

- El correo de verdad: sin servidor de correo, los correos se guardan en una bandeja de pruebas, que es donde se han comprobado.
- La tienda detrás de un dominio y un proxy con https: llega con los dominios (2.7).
- Un móvil real y un revisor independiente del diseño: la revisión en frío la he hecho yo, mirando las capturas una a una.

**Límites conocidos**

- Cada tienda vive en `/<número de la tienda>` hasta que lleguen los dominios (2.7).
- No se puede pagar con tarjeta: falta que elijas proveedor (2.2b).
- La foto de portada y los textos no se pueden cambiar todavía desde el panel: llegan con los temas (2.5).
- El aviso legal y la privacidad son un texto de partida: conviene que los revise tu gestor.

## Las ocho plantillas de la tienda · 1 dic 2026

Diste el visto bueno a las cuatro primeras, así que el lienzo «Plantillas de la tienda ZOCO» tiene ya las ocho: a las anteriores se suman **Imagen y movimiento** (Cierzo, ropa de montaña: fondo oscuro, letra enorme, una cinta que se mueve y vídeos), **Belleza** (Brote, cosmética natural: tipos de piel, ingredientes, rutina en tres pasos, suscripción con descuento y muestra de regalo), **Tecnología** (Núcleo, electrónica: datos técnicos a la vista, configurador de memoria y disco, tabla para comparar modelos) y **Alegre y de barrio** (La Despensa de Rosa: horario, recogida en tienda o reparto por el pueblo, mapa y nota para la tienda). En total 64 pantallas más la de entrada, revisadas igual que las primeras: sin fallos en 360, 390, 768 y 1440 px, y las cuentas de cada cesta cuadran.

## Maqueta de las plantillas de la tienda · 30 nov 2026

Con la fase 1 hecha (salvo VeriFactu, que pasa a octubre de 2028), está lista la maqueta navegable que pediste para elegir el aspecto de la tienda pública: **Lujo sereno, Vende rápido, Gran catálogo y Moda editorial**. Cada una con portada, colección, ficha de producto y cesta, en ordenador y en móvil (32 pantallas más la de entrada), enlazadas entre sí para recorrerlas tocando.

- Cada plantilla con una tienda inventada de su sector: Casa Albar (piel), Voltio (pequeño electrodoméstico), Almacenes Mancha (de todo para la casa) y Lino Sur (ropa).
- Revisada en el navegador en 360, 390, 768 y 1440 px: nada se sale a lo ancho, ningún texto se corta y todo lo que se toca mide al menos 44 px. Las cuentas de cada cesta cuadran.
- **Lo que no es todavía:** los productos son dibujos en lugar de fotos; en el navegador de revisión no cargaban las letras de Google, así que el tamaño exacto de algún texto puede variar un poco en el lienzo; no la ha visto un revisor independiente.
- Espera tu visto bueno antes de construir el motor de plantillas (fase 2).

## Entrega 1.8d · 30 nov 2026 · Envíos por partes

**Qué funciona**

- **Un pedido puede salir en varios paquetes.** Al darle salida se elige «Todo el pedido» (lo de siempre, un toque) o «Solo una parte», y entonces se escribe cuántas unidades de cada producto van en ese paquete. No deja sacar más de lo que falta.
- **El pedido sabe lo que falta.** Queda «Salido en parte», cada producto dice cuántas han salido («Han salido 1 de 2»), la tarjeta «Entrega» dice qué falta por salir y ofrece «Dar salida a lo que falta». Cuando sale todo y está cobrado, queda completado.
- **Las existencias cuadran en cada paquete**: lo que sale deja de estar apartado y sale del almacén como venta en ese momento; lo que falta sigue apartado.
- **Cada paquete por su cuenta**: con lo que lleva, su transportista y su seguimiento. Con «Actualizar» se dice que va en camino, que ya lo tiene el cliente o que no se pudo entregar, y se corrige el seguimiento. Un paquete entregado ya no cambia. Cada cambio queda en el historial del pedido diciendo de qué paquete se trata.
- **Devoluciones y cancelar**: solo se devuelve lo que ya ha salido, y un pedido con una parte fuera ya no se cancela.
- De paso: los avisos informativos tienen su propio icono (antes llevaban el de aviso) y «Importar» lleva la flecha de subir, para no confundirse con «Exportar». Las dos cosas, arregladas en la pieza y añadidas a la página de muestra.

**Pruebas:** 255 de 255 superadas. De esta entrega: 3 en la API y la prueba de pedidos del panel, que ahora da salida en dos paquetes.

**Recorrido con navegador de verdad:** en cada ancho da salida a un pedido de dos unidades en dos paquetes: intenta sacar más de lo que falta, saca una, marca entregado el primer paquete (y comprueba que guardar sin cambiar nada lo dice) y saca el resto. Las cifras están en la entrega 1.5b, porque todas se probaron en la misma pasada.

**Lo que no se ha podido probar**

- El seguimiento automático con un transportista real: el estado de cada paquete se cambia a mano.

**Límites conocidos**

- No se elige todavía de qué almacén sale cada paquete: sale de donde estaba apartado.
- El cliente no recibe todavía un correo con cada paquete; llegará con los correos de la tienda.

## Entrega 1.9b · 30 nov 2026 · Importar desde CSV

**Qué funciona**

- **Botón «Importar»** en Productos y Clientes. Se elige un CSV y, **antes de guardar nada**, ZOCO lo lee y dice cuántos se crearán, cuántos se cambiarán, qué filas tienen errores (con su número y el motivo) y qué columnas no se usan. Solo entonces se pulsa «Importar».
- **Entiende dos formatos**: el CSV que exporta ZOCO (también si lo has tocado en Excel, con punto y coma o con comas) y **el que exporta Shopify**, de productos y de clientes. Del de Shopify: las variantes, las opciones (talla, color), el «Type» como categoría, la descripción en HTML pasada a texto, el precio anterior, el coste, el peso, las unidades y el estado. Las filas que solo traen una foto se saltan.
- **No duplica**: un producto se reconoce por su identificador (el «Handle» de Shopify), una variante por su referencia y un cliente por su correo. Importar dos veces el mismo archivo cambia lo que había.
- **Completa lo que falta**: crea solas las características, valores y categorías que no existan, y pone las unidades en el almacén principal con un ajuste que dice de qué archivo vienen (si las unidades no cambian, no apunta nada).
- **Cada fila con las reglas del panel**: si un producto falla (por ejemplo, una referencia que ya usa otro), no se guarda a medias y la importación sigue con los demás. Al terminar se ve qué filas no se trajeron y por qué.
- **En segundo plano**: se ve el avance, se puede cerrar la pantalla y se puede parar. Si ZOCO se reiniciara a medias, lo dice, y basta con volver a importar el mismo archivo.
- **Clientes**: con su dirección y su teléfono. Si el archivo dice que aceptan correos, queda apuntado que ese permiso viene de una importación. A quien ya estaba no se le cambia el permiso desde un archivo.

**Pruebas:** 255 de 255 superadas. De esta entrega: 5 en la API (con un CSV de Shopify de verdad y con el que exporta otra tienda) y 1 en el panel.

**Recorrido con navegador de verdad:** en cada ancho importa productos de un CSV de Shopify (con una fila mala a propósito) y clientes de un CSV de Excel (con una dirección a medias), comprueba lo que dice antes y después, y que salen en las listas.

**Lo que no se ha podido probar**

- Un CSV exportado de una tienda de Shopify real y grande (sí con archivos con su mismo formato).

**Límites conocidos**

- Las fotos de Shopify no se traen todavía: hay que subirlas en cada producto. Llegarán con la importación completa de tiendas (fase 4).
- No se importan todavía pedidos antiguos.
- Hasta 20.000 filas y 20 MB por archivo.
- **Para tu gestor:** al borrar los datos de un cliente no queda ni su correo, así que si importas un archivo antiguo donde salía, se le vuelve a dar de alta. El panel avisa de usar archivos recientes. Se podría guardar una huella del correo para impedirlo; está en «Decisiones pendientes».

## Entrega 1.9a · 30 nov 2026 · Exportar a CSV

**Lo que elegiste** (encuesta del 30 nov): importar y exportar por CSV. Lo parto en dos: primero exportar (esta), después importar (1.9b), que leerá el mismo formato.

**Qué funciona**

- **Botón «Exportar»** en Productos, Clientes y Pedidos. Hace al momento un archivo con todo lo de la tienda elegida y lo descarga. Se puede volver a descargar durante 7 días.
- **Dos formatos**: «Para Excel» (el que viene elegido: punto y coma, coma decimal y fechas como dd/mm/aaaa, y las tildes se ven bien al abrirlo con doble clic) y «Estándar» (comas y punto decimal, para otros programas).
- **Qué sale**: productos, una fila por variante, con identificador, nombre, descripción, marca, estado, categorías, referencia, peso, opciones, precio, precio anterior, coste y unidades (las que hay y las apartadas); clientes, con su dirección, si aceptan correos y sus grupos (no salen los que pidieron borrar sus datos); y pedidos, uno por fila, con lo que llevan, sus estados e importes.
- **Seguro**: solo puede exportar quien tiene el permiso «Exportar datos de clientes», queda apuntado quién exportó qué y cuántas filas, y una fórmula escrita en un nombre (por ejemplo «=HIPERVINCULO(…)») sale como texto y no se ejecuta al abrir el archivo.

**Pruebas:** 255 de 255 superadas. De esta entrega: 5 en la API y 1 en el panel.

**Recorrido con navegador de verdad:** en cada ancho exporta los productos y los pedidos, descarga el archivo de verdad, lo abre y comprueba que trae las filas que dice la pantalla. Las cifras del recorrido están en la entrega 1.5b, porque las tres se probaron en la misma pasada.

**Límites conocidos**

- Exportar no tiene todavía filtros (por fechas o por estado): saca todo lo de la tienda.
- Las fotos no van en el archivo de productos.

## Entrega 1.5b · 30 nov 2026 · Fotos de producto y lo que se descarga

**Lo que elegiste** (encuesta del 30 nov): hacer las cuatro entregas que quedaban de la fase 1. Esta es la primera.

**Qué funciona**

- **Fotos de producto**: en la ficha de cada producto, «Subir fotos» deja elegir varias a la vez (en el ordenador también se pueden soltar encima). Se ve cuánto lleva cada una. Se ordenan con las flechas, se describen (lo leen los buscadores y quien no puede ver la foto), se puede decir qué variante enseña cada una y se quitan. La primera es la portada y sale en la lista de productos.
- **Comprobadas por dentro**: ZOCO mira el contenido de cada archivo, no su nombre. Un programa con nombre de foto se rechaza y se dice cuál. Fotos de hasta 15 MB en JPEG, PNG, WebP, AVIF o GIF.
- **Productos digitales**: cada variante tiene su archivo para descargar (PDF, ZIP, EPUB, Office, audio, vídeo, imagen o texto, hasta 500 MB), el nombre con el que se descarga, cuántas descargas da cada compra (5 si no dices otra cosa) y cuántos días vale el enlace (30). Si falta el archivo, la ficha lo avisa.
- **Enlaces de descarga**: al cobrar un pedido digital sale su enlace. En la ficha del pedido se ve cuántas veces se ha descargado y hasta cuándo vale. «Enlace» hace uno nuevo para mandárselo al cliente (y el anterior deja de valer); «Dar más» le da más descargas o más días. Quien compra descarga sin entrar en ningún sitio. Si se cancela el pedido o se devuelve su dinero, el enlace deja de valer. Si cambias el archivo, quien ya compró se lleva la versión nueva.
- **Dónde se guardan**: en un almacén compatible con S3 o, en un servidor pequeño, en una carpeta propia del servidor. Quitar una foto la borra si ningún otro producto la usa.

**Pruebas:** 255 de 255 superadas, junto con las entregas 1.9a, 1.9b y 1.8d (17 de plantillas, 64 de base de datos, 144 de API, 2 del trabajador y 28 del panel). De esta entrega: 6 en la API (una contra un servidor S3 de pruebas) y 1 en el panel.

**Recorrido con navegador de verdad** (junto con la 1.9a, la 1.9b y la 1.8d): 1.140 comprobaciones y 1.115 vistas medidas en cinco anchos de pantalla, sin fallos en la última pasada. En cada ancho sube tres fotos de verdad desde el navegador, intenta colar un programa disfrazado de foto, cambia la portada, describe una foto y quita otra; pone el archivo a un producto digital; cobra un pedido digital, saca su enlace, descarga el PDF sin entrar y le da más descargas.

**Revisión de las capturas, que corregí antes de dar la entrega por buena:** en un móvil de 360 px cada foto tenía tres filas de botones («Quitar» quedaba suelto en la última): ahora bajo cada foto solo están «Editar» y las flechas, y «Quitar esta foto» está dentro de «Editar», con confirmación. El nombre del archivo de descarga se salía de su píldora en el móvil: ahora la píldora dice solo «Se descarga» y el nombre va en la línea de detalle (apuntado como regla de la pieza en el sistema de diseño). Había tres botones principales en la ficha del producto: ahora solo «Poner a la venta». En un pedido digital, la tarjeta «Entrega» ahora explica que se entrega con el enlace.

**Lo que no se ha podido probar**

- Un móvil real (elegir fotos de la galería o hacerlas con la cámara), un revisor independiente del diseño y el almacén S3 contra MinIO o un proveedor real (sí contra un servidor S3 de pruebas).

**Límites conocidos**

- No se hacen todavía versiones pequeñas de las fotos: el panel enseña la original recortada. Llegarán con la tienda pública, que es donde importan para la velocidad.
- Todavía no hay vídeos de producto.
- El enlace de descarga se manda a mano (copiar y pegar); el correo al cliente con su enlace llegará con los correos de la tienda.
- No hay todavía una pantalla con todos los archivos de la tienda: se gestionan desde cada producto.
- Devolver parte del dinero de un pedido digital no anula su enlace; devolverlo entero, sí.

## Entrega 1.8c · 30 nov 2026 · Las facturas

**Lo que elegiste** (encuesta del 30 nov): que las facturas las emita ZOCO, con los mismos datos fiscales para todas las tiendas (y la opción de que una tienda tenga los suyos), y que se emitan solas al cobrar.

**Qué funciona**

- **Datos fiscales**: en Configuración, apartado Organización, se ponen la razón social, el NIF y el domicilio. En España se comprueban la letra o el dígito de control del NIF (DNI, NIE o NIF de sociedad) y el código postal. Una tienda puede facturar con datos propios desde su pestaña General.
- **La factura sale sola al cobrar** un pedido (con el pago de prueba o al confirmar una transferencia). Lleva una línea por producto y otra por los gastos de envío, con su base imponible, tipo, cuota y total, el desglose por tipo de impuesto y los datos del vendedor y del cliente.
- **Sin datos fiscales no se inventa nada**: el pedido se cobra igual y su ficha avisa de qué falta, con un botón para ir a ponerlo. Cuando están, el pedido ofrece «Emitir la factura».
- **Rectificativas**: al devolver dinero sale sola la rectificativa, entera si se anula la venta antes de salir o solo de las unidades devueltas (sin el envío), con su motivo y la factura que rectifica.
- **Numeración**: cada tienda tiene su serie por año, por ejemplo BS-2026-0001, y las rectificativas la suya, R-BS-2026-0001. El prefijo se pone solo con las iniciales de la tienda y, una vez emitida la primera factura, ya no cambia. Dos tiendas de la misma organización nunca comparten prefijo, así que los números no se repiten.
- **No se pueden tocar**: la base de datos solo deja leer y añadir facturas; ni cambiarlas ni borrarlas, ni siquiera desde dentro. Cada factura guarda su copia de los datos del vendedor y del cliente: cambiar después la razón social o borrar los datos de un cliente no altera ninguna factura emitida.
- **Pantallas**: tarjeta «Factura» en cada pedido, apartado «Facturas» en Pedidos (todas, facturas, rectificativas) y el documento de cada factura, que se imprime o se guarda en PDF en A4 desde el propio navegador, sin menús ni botones.

**Pruebas:** 234 de 234 superadas (17 de plantillas, 64 de base de datos, 125 de API, 2 del trabajador y 26 del panel). De las facturas: 5 en la API y 1 en el panel.

**Recorrido con navegador de verdad:** 919 comprobaciones y 1.001 vistas medidas en cinco anchos de pantalla, sin fallos en la última pasada. En el primer ancho cobra un pedido sin datos fiscales, sigue el aviso hasta la organización, se equivoca a propósito con el NIF, lo corrige, vuelve y emite la factura a mano; en los demás comprueba que sale sola. En todos abre el documento, comprueba lo que trae, lo mira tal como se imprime y en el último lo guarda en PDF; después comprueba las dos rectificativas y la lista de facturas.

**Arreglado de paso:** el aviso breve («Pedido cobrado») se quedaba a la vista al cambiar de pantalla y aparecía, por ejemplo, en Configuración. Ahora desaparece al cambiar de pantalla, salvo los cuatro que anuncian justo ese salto («Producto creado», «Tienda creada», «Pedido creado» y el del pedido de compra), que pasan a la pantalla siguiente. Se ha arreglado en la pieza, así que vale para todo el panel, y el recorrido comprueba los dos casos.

**Plantillas de la tienda:** elegiste 37 temas de pago de Shopify como referencia de aspecto. Serán 8 plantillas propias de ZOCO con 37 estilos (decisiones 101 y 102). Primero se termina la fase 1; después llega la maqueta con Lujo sereno, Vende rápido, Gran catálogo y Moda editorial.

**Lo que no se ha podido probar**

- Un móvil real, un revisor independiente del diseño y la impresión en una impresora de verdad (sí se ha generado y mirado el PDF).

**Límites conocidos**

- **VeriFactu**: las facturas de ZOCO todavía no van firmadas ni con el código QR ni se mandan a Hacienda como pide VeriFactu. Será una entrega aparte, antes de que sea obligatorio. La fecha que dice la ley vigente es 2027 (1 de enero para sociedades y 1 de julio para autónomos) y Hacienda anunció que la retrasará a octubre de 2028; he encontrado fuentes que dicen que ese retraso ya está en el BOE y otras que no. Confírmalo con tu gestor.
- **Factura completa o simplificada**: cuando el cliente no ha dado su dirección, la factura sale solo con su correo. Conviene que tu gestor confirme cuándo basta con una factura simplificada.
- El PDF lo genera el navegador al imprimir. El que haga el servidor, para mandarlo por correo al cliente, llegará con los correos al cliente.
- No se puede emitir a mano una rectificativa por otro motivo (por ejemplo, para corregir un dato mal puesto): de momento solo salen al devolver dinero.
- Si un pedido se cobró y se devolvió parte del dinero antes de tener los datos fiscales, la factura que se emita después es del pedido entero.

**Aprobado por delegación:** las decisiones 95 a 100 de `DECISIONES.md`. La 94 la elegiste tú.

**Para ti (sin prisa):** enséñale a tu gestor la factura de ejemplo y las decisiones 83, 87, 91, 97 y 100; y la fecha de VeriFactu.

**Siguiente:** entrega 1.5b, fotos de producto y archivos de descarga. Después la 1.9 (importar y exportar) y la 1.8d (envíos por partes).

## Entrega 1.8b · 30 nov 2026 · Gastos de envío y devoluciones de lo ya entregado

**Qué funciona**

- **Gastos de envío en los pedidos a mano**: al elegir la dirección del cliente, el formulario ofrece las formas de envío de la tienda que llegan a ese país, con su precio y desde qué importe salen gratis. El total se actualiza al momento y la cuenta definitiva la hace el servidor al guardar.
- **Impuesto del envío**: el envío lleva el mismo impuesto que los productos del pedido. Si hay productos con tipos distintos, se reparte en proporción.
- **Reglas de cada forma de envío**: no deja usar una que esté desactivada, que no llegue al país de la dirección o que sea para pedidos de otro importe o peso, y dice por qué.
- **Devoluciones de género**: en un pedido que ya ha salido se apunta lo que vuelve, línea a línea. Lo que se puede volver a vender entra otra vez en el almacén (como «devolución», con el número del pedido); lo que llega estropeado, no.
- **Dinero de la devolución**: si se indica, queda apuntado que se ha devuelto el importe de esas unidades (los gastos de envío no se devuelven). El pedido pasa a «devuelto en parte» o «dinero devuelto», y a «devuelto» cuando ha vuelto todo. ZOCO no mueve el dinero.
- **Permisos**: quien lleva pedidos pero no puede devolver dinero puede apuntar que el género ha vuelto, sin tocar el dinero.

**Pruebas:** 228 de 228 superadas (17 de plantillas, 64 de base de datos, 120 de API, 2 del trabajador y 25 del panel). De esta entrega: 2 en la API y comprobaciones nuevas en la del panel.

**Recorrido con navegador de verdad:** 868 comprobaciones y 983 vistas medidas en cinco anchos de pantalla, sin fallos en la última pasada. En cada ancho elige el envío del cliente, comprueba que con 66 € sale gratis y que al bajar a 50 € cuesta 4,95 €, cobra el total con el envío, da salida, apunta una devolución equivocándose a propósito (sin unidades y con más de las que se llevó) y comprueba que la unidad ha vuelto al almacén.

**Fallos encontrados por el camino y corregidos**

- En Existencias ponía «1 unidad apartadas para pedidos». Ahora dice «1 unidad apartada».
- En los formularios de pedido y de compra, el aviso de «no queda ninguna disponible» seguía en pantalla después de quitar esa línea. Ahora se va al quitarla.
- En el móvil, la cabecera de un pedido con dos píldoras («Género devuelto», «Dinero devuelto en parte») estrujaba el título letra a letra. Lo encontró el control de diseño. Ahora las píldoras bajan a la línea siguiente; está arreglado en la pieza de la cabecera, así que vale para todas las pantallas.
- Las etiquetas «Devuelto» y «Devuelto en parte» se confundían entre el género y el dinero. Ahora dicen «Género devuelto» y «Dinero devuelto en parte».

**Lo que no se ha podido probar**

- Un móvil real, el teclado del móvil abierto y un revisor independiente del diseño.
- Formas de envío por tramos de peso desde la pantalla (la regla está probada en la API con importes; por peso solo por dentro).

**Límites conocidos**

- **Envíos por partes**: la salida sigue siendo de todo el pedido a la vez.
- Las devoluciones se apuntan cuando el género ya ha vuelto. Que el cliente la pida desde la tienda y haya que aprobarla llega con la tienda pública (fase 2).
- Los gastos de envío no se devuelven en una devolución, y no hay etiquetas ni recogidas con el transportista.
- Al apuntar un pedido a mano, el envío solo se ofrece para direcciones guardadas del cliente.

**Aprobado por delegación:** las decisiones 91 a 93 de `DECISIONES.md`.

**Para ti (sin prisa):** la decisión 91 (qué impuesto lleva el envío) es otra que conviene enseñar a tu gestor, junto con la 83 y la 87.

**Siguiente:** entrega 1.8c, facturas. Después la 1.5b (fotos y archivos de descarga) y la 1.9 (CSV). Los envíos por partes quedan apuntados como 1.8d.

## Entrega 1.8a · 30 nov 2026 · Los pedidos (primera parte: apuntar, cobrar, dar salida, devolver el dinero y cancelar)

**Qué funciona**

- **Apuntar un pedido a mano** (una venta por teléfono o en el mostrador): eliges al cliente o escribes su correo, su dirección de envío si la tiene guardada, y los productos con sus unidades. El precio sale del catálogo y lo puedes cambiar en cada línea.
- **Cuentas del pedido**: cada pedido coge su número dentro de su tienda (#1001, #1002…) y calcula los impuestos con el tipo de cada producto, tanto si la tienda trabaja con impuestos incluidos como si los suma aparte.
- **Género apartado**: al guardar el pedido, sus unidades quedan apartadas en los almacenes de la tienda y dejan de estar disponibles para otros. Si no hay bastante de algo, el pedido no se guarda y dice de qué falta.
- **Cobro**: con el «pago de prueba» el pedido queda cobrado al momento, sin mover dinero. Con transferencia (o contra reembolso) queda a la espera hasta que confirmas que el dinero ha llegado.
- **Dar salida**: cuando entregas el pedido en mano o se lo lleva el transportista, le das salida. Sus unidades dejan de estar apartadas y salen del almacén como venta, con el número del pedido. Puedes apuntar el transportista, el número de seguimiento y la dirección para seguirlo. Un pedido cobrado y entregado queda **completado**. También se puede dar salida a uno sin cobrar (contra reembolso): avisa de que no está cobrado y queda completado al cobrarlo.
- **Devolver el dinero**: si un pedido cobrado no sigue adelante y todavía no ha salido, apuntas que has devuelto el dinero (ZOCO no lo mueve: una transferencia la devuelves tú desde tu banco) y entonces se puede cancelar.
- **Cancelar**: un pedido sin cobrar, o con el dinero ya devuelto, se cancela con su motivo; lo apartado vuelve a estar disponible y el cobro que estuviera a la espera se anula.
- **Pantallas**: la sección Pedidos deja de estar vacía. Lista con buscador por número o correo y pestañas (en marcha, todos, cancelados); formulario de pedido; ficha con las líneas, los importes, el cobro, la entrega, quién compra y el historial de cambios.
- **Clientes**: su ficha cuenta sus pedidos y lleva a verlos; la copia de sus datos los incluye; y si pide que se borren sus datos, sus pedidos se quedan con los importes pero sin su correo, su nombre, su calle, su teléfono ni su nota.
- **Permisos**: quien solo puede leer ve los pedidos sin botones; los cobros solo los ve quien tiene permiso para ver pagos; otra tienda y otra organización no ven nada.

**Pruebas:** 226 de 226 superadas (17 de plantillas, 64 de base de datos, 118 de API, 2 del trabajador y 25 del panel). De los pedidos: 9 en la API y 1 en el panel.

**Recorrido con navegador de verdad:** 833 comprobaciones y 963 vistas medidas en cinco anchos de pantalla, sin fallos en la última pasada. En cada ancho apunta un pedido equivocándose a propósito (sin cliente, sin productos, con una línea a medias, con un producto sin existencias, con un correo mal escrito), lo cobra por transferencia y confirma el dinero, le da salida con su seguimiento (equivocándose antes con la dirección), comprueba que las unidades han salido del almacén, apunta otro, lo cobra con el pago de prueba, apunta la devolución del dinero y lo cancela, busca por número, llega a los pedidos desde la ficha del cliente, descarga sus datos (comprueba que traen el pedido) y, tras borrar sus datos, comprueba que el pedido ya no enseña nada suyo. Capturas miradas a ojo una a una: unas treinta y cinco, en móvil, pantalla mediana y ordenador.

**Fallos encontrados por el camino y corregidos**

- Tras borrar los datos de un cliente, sus pedidos enseñaban un correo de relleno larguísimo en vez de decir «Cliente sin datos». Corregido en la lista y en la ficha.
- En el móvil, el botón de cobrar quedaba al final de la ficha, después del historial. Ahora el cobro va justo después de lo que lleva el pedido.
- En el móvil, la cabecera del pedido repetía el nombre de la tienda y ocupaba ocho líneas. Ahora dice solo de quién es.
- La portada decía «Sin datos todavía» en la cifra de pedidos aunque ya hubiera pedidos. Ahora dice que esas cifras llegarán con la analítica.
- Con el dinero devuelto, la tarjeta de entrega decía a la vez «dale salida» y «este pedido ya no sale». Ahora dice solo lo segundo.
- Dos cobros de pedidos distintos podían chocar si un programa de fuera mandaba la misma clave de «no repetir» en los dos. Corregido antes de que pudiera pasar, y probado.

**Lo que no se ha podido probar**

- Un móvil real, el teclado del móvil abierto y un revisor independiente del diseño.
- El contra reembolso por pantalla (sigue el mismo camino que la transferencia, que sí está probada).

**Límites conocidos (lo que falta de los pedidos)**

- **Envíos por partes y gastos de envío**: la salida es de todo el pedido a la vez, y los pedidos a mano no llevan gastos de envío todavía. *(Los gastos de envío quedaron hechos en la 1.8b.)*
- **Devoluciones de lo ya entregado**: un pedido que ya ha salido no se puede deshacer todavía (ni el género ni el dinero), y el dinero se devuelve entero, no por partes. *(Quedó hecho en la 1.8b.)*
- **Productos digitales**: se pueden vender y dar por entregados, pero el archivo no se manda solo: eso llega con los archivos de descarga (1.5b).
- **Facturas**: no se emiten todavía (1.8c).
- **Cobro con tarjeta**: no hay ningún proveedor conectado (Stripe, Redsys…). No se simula: lo que hay es el pago de prueba y los pagos que confirmas tú.
- Sin descuentos ni cupones, y en la moneda principal de la tienda.
- El formulario ofrece los 100 primeros clientes y solo las direcciones que el cliente ya tiene guardadas.
- No se manda ningún correo al cliente.

**Aprobado por delegación:** las decisiones 81 a 90 de `DECISIONES.md`.

**Para ti (sin prisa, no bloquea nada):** dos decisiones tocan temas de asesoría y conviene que las vea tu gestor antes de vender de verdad: la 83 (qué impuesto se aplica al vender a otro país) y la 87 (qué se conserva de un pedido cuando el cliente pide que se borren sus datos).

**Siguiente:** entrega 1.8b, gastos de envío, envíos por partes y devoluciones de lo ya entregado. Después la 1.8c (facturas), la 1.5b (fotos y archivos de descarga) y la 1.9 (CSV).

## Entrega 1.6b · 30 nov 2026 · Las compras a proveedor

**Qué funciona**

- **Proveedores**: alta con nombre, correo, teléfono, país, días que tarda en servir, si envía él directamente al cliente y notas. Se cambian y se borran; uno con un pedido a medias no se puede borrar, y borrado sigue saliendo con su nombre en sus pedidos antiguos.
- **Pedidos de compra**: se preparan en borrador eligiendo proveedor, almacén de llegada, fecha prevista y la lista de productos con unidades y coste de cada una. Cada pedido lleva su número (OC-000001, OC-000002…) y su total. El borrador se puede cambiar o borrar.
- **Enviado y recibido**: cuando se lo mandas al proveedor lo das por enviado, y a partir de ahí apuntas lo que va llegando, entero o por partes. Lo que apuntas entra en ese momento en el almacén y queda en «Últimas entradas y salidas» como compra, con el número del pedido. Nunca deja apuntar más de lo pedido, y si la petición se repite por un fallo de conexión no entra dos veces.
- **Cancelar**: un pedido enviado se puede cancelar; lo que ya había llegado se queda en el almacén. Uno recibido entero ya no se cancela.
- **Pantallas**: apartado «Compras» dentro de Productos, con los pedidos por llegar, todos los pedidos y los proveedores; formulario del pedido con buscador de productos; ficha del pedido con lo pedido, lo recibido y lo que falta de cada línea.
- **Permisos**: quien solo puede leer ve los pedidos y los proveedores sin botones. Las compras son de toda la organización: quien tiene acceso a una sola tienda no las lleva, y se le dice. Otra organización no ve nada.

**Pruebas:** 216 de 216 superadas (17 de plantillas, 64 de base de datos, 109 de API, 2 del trabajador y 24 del panel). De las compras: 5 en la API y 1 en el panel.

**Recorrido con navegador de verdad:** 668 comprobaciones y 843 vistas medidas en cinco anchos de pantalla, sin fallos en la última pasada. En cada ancho da de alta a un proveedor, prepara un pedido equivocándose a propósito, lo cambia, lo da por enviado, intenta recibir de más, recibe una parte, comprueba que esas unidades están en el almacén, recibe el resto, borra un borrador, cancela un pedido a medias y borra al proveedor. Capturas miradas a ojo una a una: once, en móvil, tableta y ordenador.

**Fallos encontrados por el camino y corregidos**

- **En pantallas medianas (entre 1.000 y 1.300 píxeles de ancho, un portátil pequeño) las tablas de Tiendas y de Clientes estrujaban el nombre**: bajaba letra a letra en una columna de dos dedos de ancho. Venía de entregas anteriores y se me había pasado porque miré las capturas del móvil y del ordenador grande. Ahora, en ese ancho, la tabla guarda las dos columnas menos importantes y el nombre tiene sitio. Afectaba a las tres tablas del panel y está arreglado en la pieza.
- La ficha del pedido de compra salía en el móvil con las etiquetas letra a letra, por el mismo motivo. Arreglado antes de darla por buena.
- **El control de diseño no veía ese tipo de fallo** (nada desbordaba ni se cortaba). Se le ha añadido una medida nueva, «texto estrujado en una columna demasiado estrecha», que fue la que encontró lo de las tablas.
- **El aviso de error de un campo seguía en rojo después de corregirlo**, hasta volver a pulsar Guardar. Ahora se quita en cuanto escribes. Arreglado en la pieza del campo, así que vale para todas las pantallas.
- **El recorrido podía pasar sobre una versión vieja del panel** si no se compilaba antes. Tres pasadas de esta entrega no valieron por eso (se repitieron). Ahora el propio recorrido compila cuando el código es más nuevo que lo compilado.

**Lo que no se ha podido probar**

- Un móvil real, el teclado del móvil abierto y un revisor independiente del diseño.
- El selector de fecha del formulario lo pinta el navegador: en el navegador de pruebas sale con el formato americano (12/15/2026). En un móvil o un ordenador en español sale como 15/12/2026, pero eso no lo he visto con mis ojos.

**Límites conocidos**

- **Qué proveedor sirve cada producto y a qué coste** está hecho y probado por dentro (en la API), pero todavía no tiene pantalla: por ahora el coste se escribe en cada pedido. Llegará con la reposición automática.
- Un pedido de compra no se manda solo al proveedor por correo: lo mandas tú y lo das por enviado.
- El formulario propone los productos de la tienda elegida. Un mismo pedido con productos de dos tiendas que comparten almacén se puede hacer por la API, no desde la pantalla.
- El coste de las compras todavía no actualiza el coste del producto ni el margen: irá con la analítica (fase 3).

**Aprobado por delegación:** las decisiones 73 a 80 de `DECISIONES.md`.

**Para ti:** nada todavía.

**Siguiente:** entrega 1.8, pedidos, pagos de prueba y facturas. Sigue apuntada la 1.5b (fotos y archivos de descarga).

## Entrega 1.7 · 30 nov 2026 · Los clientes

**Qué funciona**

- **Clientes de cada tienda**: lista con buscador por nombre, correo o teléfono y filtro por grupo; alta a mano de alguien que ha comprado por otro lado.
- **Ficha del cliente**: correo, nombre, teléfono y notas internas; cuántos pedidos tiene.
- **Permisos**: si ha dado permiso para recibir correos o mensajes al móvil. Se activan y desactivan con un interruptor, y cada cambio queda en un historial que nadie puede modificar.
- **Direcciones**: varias por cliente, con una habitual para envíos y otra para facturas. En España se comprueba el código postal.
- **Grupos**: listas hechas a mano («Clientes del club», «Mayoristas»); desde el grupo se va a sus clientes.
- **Sus derechos**: descargar en un archivo todo lo que la tienda guarda de un cliente, y borrar sus datos personales si lo pide. Al borrarlos queda un «cliente sin datos» para que sus pedidos y facturas sigan cuadrando.
- **Permisos de quien trabaja**: quien solo puede leer ve a los clientes, pero no puede cambiarlos, ni descargar sus datos, ni borrarlos. Otra tienda y otra organización no ven nada.

**Pruebas:** 210 de 210 superadas (17 de plantillas, 64 de base de datos, 104 de API, 2 del trabajador y 23 del panel). De los clientes: 7 en la API y 1 en el panel.

**Recorrido con navegador de verdad:** 523 comprobaciones y 718 vistas medidas en cinco anchos de pantalla, sin fallos en la última pasada. En cada ancho da de alta a un cliente, se equivoca a propósito con el correo y el código postal, cambia sus permisos, le añade dirección y grupo, descarga su archivo de datos (lo abre y comprueba lo que trae) y borra sus datos. Capturas miradas a ojo: dos montajes, en móvil y en ordenador.

**Fallos encontrados por el camino y corregidos**

- **El cursor saltaba de campo al escribir en una hoja emergente.** Si la pantalla se repintaba mientras escribías (al cargar el historial de precios, o al quitarse un aviso de error), el cursor volvía al primer campo y lo tecleado caía donde no era: en una pasada del recorrido, un «10» y un «5» acabaron guardados como 105,00 €. El fallo estaba en la pieza de la hoja, así que afectaba a todas las pantallas hechas esta noche. Arreglado en la pieza, y el recorrido escribe ahora con el teclado, despacio, en dos hojas para vigilarlo.
- Al cambiar solo el código postal de una dirección no se comprobaba, porque no venía el país. Ahora se comprueba con el país que ya tenía.
- En el móvil, las líneas del historial de permisos se cortaban con puntos suspensivos. Ahora ocupan las líneas que necesiten.

**Lo que no se ha podido probar**

- Un móvil real, el teclado del móvil abierto y un revisor independiente del diseño.

**Límites conocidos**

- Los pedidos de cada cliente se verán en su ficha cuando existan los pedidos (entrega 1.8); la copia de sus datos los incluirá entonces.
- El historial de permisos se conserva también tras borrar sus datos: es la prueba de lo que aceptó. No guarda su nombre ni su correo.
- La cuenta del cliente en la tienda (entrar con su contraseña) llega con la tienda pública (fase 2).
- Esto no sustituye a un asesor de protección de datos: deja preparado lo que la ley pide (consentimiento con prueba, copia y borrado), pero los textos legales de cada tienda hay que redactarlos.

**Aprobado por delegación:** las decisiones 65 a 71 de `DECISIONES.md`.

**Para ti:** nada todavía.

**Siguiente:** entrega 1.8, pedidos, pagos de prueba y facturas. Quedan apuntadas la 1.5b (fotos y archivos de descarga) y la 1.6b (compras a proveedor).

## Entrega 1.6 · 30 nov 2026 · Las existencias

**Qué funciona**

- **Existencias de cada tienda**, dentro de Productos: cuántas unidades hay de cada variante, cuántas en cada almacén, cuántas están apartadas para pedidos y cuántas quedan disponibles. Buscador por producto o referencia y pestaña «Quedan pocas».
- **Ajustar**: decir cuántas hay después de contar, o sumar o restar unidades, con su motivo.
- **Almacenes**: son de toda la organización y cada tienda marca cuáles usa. Una tienda con género propio nace ya con su «Almacén principal». Se crean, se cambian y se borran (solo vacíos).
- **Traspasar** unidades de un almacén a otro: o se mueve todo o no se mueve nada.
- **Aviso de pocas existencias** por variante: la marca como «Quedan pocas» o «Agotado».
- **Entradas y salidas**: cada ajuste y cada traspaso queda apuntado con quién lo hizo y cuándo. La aplicación no puede cambiar ni borrar esos apuntes.
- Las tiendas digitales no llevan existencias, y en dropshipping no se pide contar el género del proveedor.

**Pruebas:** 202 de 202 superadas (17 de plantillas, 64 de base de datos, 97 de API, 2 del trabajador y 22 del panel). De las existencias: 9 en la API y 1 en el panel.

**Recorrido con navegador de verdad:** 458 comprobaciones y 658 vistas medidas en cinco anchos de pantalla, sin fallos en la última pasada. En cada ancho hace un recuento, crea otro almacén, lo marca para la tienda, intenta traspasar más de lo que hay, traspasa bien, pone un aviso, intenta restar de más y borrar un almacén con género. Capturas miradas a ojo: cuatro montajes, en móvil y en ordenador.

**Fallos encontrados por el camino y corregidos**

- En la lista de almacenes, el texto «lo usan: …» enumeraba todas las tiendas y se hacía un párrafo. Ahora dice cuántas son.
- En el móvil, al abrir el cuarto apartado de Productos su pestaña quedaba cortada a la derecha. Ahora la barra se desplaza sola hasta el apartado abierto.

**Lo que no se ha podido probar**

- Un móvil real, el teclado del móvil abierto y un revisor independiente del diseño.

**Límites conocidos**

- Los pedidos todavía no apartan ni descuentan género: llegará con los pedidos (entrega 1.8). La cuenta de «apartadas» ya está preparada y probada.
- Las compras a proveedor, que dan entrada al género, van en la entrega 1.6b.
- El aviso de pocas existencias se ve en el panel; el aviso por correo o al móvil llegará con las alertas (fase 3).

**Aprobado por delegación:** las decisiones 59 a 64 de `DECISIONES.md`.

**Para ti:** nada todavía.

**Siguiente:** entrega 1.7, los clientes. Quedan apuntadas la 1.5b (fotos y archivos de descarga) y la 1.6b (compras a proveedor).

## Entrega 1.5 · 30 nov 2026 · El catálogo

**Qué funciona**

- **Productos** de cada tienda: lista con buscador por nombre o referencia, pestaña de archivados y precio «desde–hasta». Si hay varias tiendas, arriba se elige de cuál.
- **Alta de producto** en una pantalla: nombre, descripción, marca, categorías, precio, precio anterior tachado, lo que te cuesta, impuesto, referencia, código de barras y peso. En una tienda digital no pregunta el peso; en una de «físicos y digitales» pregunta si se envía o se descarga.
- **Ficha del producto**: cambiar sus datos, ponerlo a la venta o pasarlo a borrador, duplicarlo, archivarlo, recuperarlo y borrarlo. No se deja poner a la venta sin precio.
- **Variantes**: cada una con su nombre, su talla, color u otra característica, su referencia, su peso y su precio. Una es la principal. No se admiten dos con la misma combinación ni dos con la misma referencia.
- **Precios con historial**: cada cambio queda guardado con su fecha y se ve al abrir el precio. Admite precio en cada moneda de la tienda.
- **Categorías** en árbol (una dentro de otra) y **características** (talla, color, formato) con sus valores en orden.
- **Permisos**: quien solo puede leer ve el catálogo sin ningún botón para cambiarlo; nada de una tienda sirve en otra; otra organización no ve nada.
- Todo queda en el registro de actividad, que ahora filtra también por productos y precios.

**Pruebas:** 192 de 192 superadas (17 de plantillas, 64 de base de datos, 88 de API, 2 del trabajador y 21 del panel). Del catálogo: 12 en la API y 1 en el panel.

**Recorrido con navegador de verdad:** 413 comprobaciones y 608 vistas medidas en cinco anchos de pantalla, sin fallos en la última pasada. En cada ancho crea características y categorías, da de alta un producto físico con errores a propósito y luego bien, lo pone a la venta, le añade variantes, intenta repetir una referencia y una combinación, cambia precios, mira el historial, duplica, archiva, borra y busca; y da de alta un producto digital. Capturas miradas a ojo: unas veinte.

**Fallos encontrados por el camino y corregidos**

- En el alta de producto, el aviso de error de un campo seguía en rojo después de corregirlo. Ahora se quita al escribir.
- En el móvil, el nombre largo de una categoría hija perdía la sangría en la segunda línea.

**Lo que no se ha podido probar**

- Un móvil real, el teclado del móvil abierto y un revisor independiente del diseño: las capturas las he repasado yo en frío.

**Límites conocidos**

- **Faltan las fotos de los productos y los archivos de descarga**: van en la entrega 1.5b, porque necesitan el almacén de archivos. Hasta entonces un producto digital se puede dar de alta y poner precio, pero no tiene todavía el archivo que se entrega.
- Las existencias de cada variante llegan en la entrega 1.6.
- Productos relacionados, textos para buscadores (SEO) de producto y categoría, y packs: la base de datos y la API los contemplan; sus pantallas llegan con la tienda pública (fase 2).
- El buscador de productos busca por nombre y referencia tal cual; la búsqueda con tolerancia a erratas llega con OpenSearch (fase 2).

**Aprobado por delegación:** las decisiones 52 a 58 de `DECISIONES.md`.

**Para ti:** nada todavía.

**Siguiente:** entrega 1.5b, las fotos de producto y los archivos de descarga.

## Entrega 1.4 · 30 nov 2026 · Las tiendas

**Qué funciona**

- **Asistente de crear tienda**, en cuatro pasos: tu negocio (nombre y qué vendes: productos físicos, digitales, los dos o dropshipping), país y moneda, envíos —o «entrega» si la tienda es digital— y resumen. Antes de crear enseña lo que va a preparar.
- **Cada tienda nace adaptada a lo que vende**:
  - En España, con el IVA general (21 %), reducido (10 %) y superreducido (4 %).
  - Con el pago de prueba activo, y transferencia y contra reembolso preparados sin activar.
  - Si envía paquetes, con la zona de su país y el envío estándar que indiques (precio, gratis a partir de cierto importe y plazo).
  - Si es digital, sin envíos ni contra reembolso: se entrega por descarga.
- **Lista de tiendas** con buscador y pestaña de archivadas; la portada enseña las tiendas que hay.
- **Cada tienda tiene cuatro apartados**: General (nombre, dirección interna, tipo, país, zona horaria, precios con o sin impuestos, idiomas, monedas y datos de atención al cliente), Impuestos (tipos y porcentajes por país y región), Pagos (activar, renombrar, instrucciones de la transferencia, recargo del contra reembolso) y Envíos (zonas por países y formas de envío con precio, envío gratis y plazo).
- **Duplicar** una tienda con toda su configuración, **archivar** (no borra nada) y **recuperar**.
- **Permisos**: quien solo puede leer ve las tiendas pero no encuentra ningún botón para cambiarlas; quien tiene acceso a una sola tienda no ve las demás; otra organización no ve nada.
- Todo cambio queda en el registro de actividad, que ahora filtra también por impuestos, pagos y envíos.

**Pruebas:** 179 de 179 superadas (17 de plantillas, 64 de base de datos, 76 de API, 2 del trabajador y 20 del panel). De las tiendas: 14 en la API y 3 en el panel.

**Recorrido con navegador de verdad:** 298 comprobaciones y 473 vistas medidas en cinco anchos de pantalla, sin fallos en la última pasada. En cada ancho crea una tienda física y una digital con el asistente, cambia sus datos, impuestos, pagos y envíos, la duplica, archiva la copia, la recupera y comprueba que lo guardado sigue ahí. Capturas miradas a ojo: unas treinta, en móvil y en ordenador.

**Fallos encontrados por el camino y corregidos**

- **El panel se quedaba sin peticiones.** Al recorrerlo deprisa, la API cortaba por el tope de 300 peticiones por minuto y la pantalla decía «No tienes permiso» a la propietaria. Tres arreglos: el panel pregunta cada dato una sola vez por pantalla, ya no adelanta la carga de todos los enlaces del menú, y el tope sube a 600. Además, si la API corta, el panel ya no lo confunde con no tener permiso.
- «ZZ», «EU» y «UN» se aceptaban como países. Ya no.
- Los impuestos y las formas de pago de una tienda recién creada podían salir en distinto orden de una vez a otra, porque se daban de alta en el mismo instante. Ahora llevan un orden fijo. Lo destapó una prueba que falló una de cada varias pasadas.
- En el asistente, el aviso de error de un campo seguía en rojo después de corregirlo.
- En ordenador, la columna «País» partía «España» en dos líneas, y los nombres largos de monedas se cortaban a media palabra.
- El botón «Cambiar el nombre» ocupaba todo el ancho de la tarjeta, y el icono de los países quedaba solo en una línea.
- La portada enseñaba la versión 0.1.0: cada paquete llevaba un número distinto. Ahora todos van a la par (0.4.0).

**Lo que no se ha podido probar**

- Un móvil real, el teclado del móvil abierto y un revisor independiente del diseño: las capturas las he repasado yo en frío.

**Límites conocidos**

- Las tiendas son todavía borradores: publicarlas en internet llega con la tienda pública (fase 2).
- El nombre público y los datos de atención al cliente se guardan, pero aún no se usan en ningún sitio: se usarán en la tienda pública, los correos y las facturas.
- En los envíos, los tramos por peso y por importe del pedido ya están en la API; en el panel llegarán con el catálogo, cuando los productos tengan peso.
- El color de la marca, el SEO y el tono de la IA de cada tienda ya se guardan por la API; sus pantallas llegan con el editor de la tienda (fase 2) y con la IA (fase 5).
- El asistente no tiene el paso «Activar IA» de la maqueta: la IA llega en la fase 5 (decisión 49).
- El documento del diseño de la API no marca todavía qué direcciones están ya construidas; la lista de las construidas está en `/api/docs`.

**Aprobado por delegación:** las decisiones 43 a 51 de `DECISIONES.md`.

**Para ti:** nada todavía.

**Siguiente:** entrega 1.5, el catálogo (productos, variantes, precios, categorías y archivos).

## Entrega 1.3 · 30 nov 2026 · La organización

**Qué funciona**

- **Organización**: desde Configuración se cambia su nombre, se crean más organizaciones y se pasa de una a otra. Cada una tiene sus personas, sus roles, sus claves y su actividad por separado.
- **Personas**: lista de quién está en la organización, con su rol, su última entrada y si tiene el doble paso. Se cambia el rol y se quita a una persona; a quien se quita se le acaba el acceso en el acto. La organización no puede quedarse sin propietario.
- **Invitaciones**: se invita por correo con un rol. El enlace se enseña una vez para copiarlo (y se envía por correo si hay servidor de correo). Vale siete días y es de un solo uso. Quien lo abre ve a qué le invitan, crea su cuenta —o entra con la que ya tiene— y queda dentro. Se pueden anular.
- **Roles**: los tres de sistema (Propietario, Administrador y Solo lectura) más los que cree cada organización, eligiendo permisos por grupos. Un rol que alguien tiene no se puede borrar.
- **Claves de la API**: para que otro programa trabaje con ZOCO sin contraseña. Se enseña entera una sola vez, lleva solo los permisos que se le marquen y se anula al momento.
- **Registro de actividad**: quién hizo qué y cuándo, con filtro por tipo y páginas. No se puede modificar ni borrar.
- **Permisos de verdad**: cada dirección de la API exige su permiso. Quien no lo tiene no ve el apartado en el menú y, si escribe la dirección, se le dice «No tienes permiso» sin enseñarle ningún dato.
- **Nadie puede dar más permisos de los que tiene**, ni con un rol, ni con una invitación, ni con una clave.

**Pruebas:** 162 de 162 superadas (17 de plantillas, 64 de base de datos, 62 de API, 2 del trabajador y 17 del panel). De la organización: 16 en la API y 4 en el panel.

**Recorrido con navegador de verdad:** 163 comprobaciones y 283 vistas medidas en cinco anchos de pantalla, sin fallos en la última pasada. Incluye invitar, aceptar la invitación como persona nueva, ver qué ve quien solo puede leer, cambiar y quitar roles, crear y anular una clave, filtrar la actividad, crear otra organización y pasar de una a otra comprobando que no se mezcla nada. Capturas miradas a ojo: unas veinte, en móvil y en ordenador.

**Fallos encontrados por el camino y corregidos**

- En el móvil, los botones de una fila aplastaban el título hasta dejarlo sin sitio. Ahora los botones bajan debajo del texto. Arreglado en la pieza, así que vale para todas las listas.
- Un aviso breve («Nombre guardado») seguía a la vista al abrir una hoja y tapaba su botón de cancelar. Ahora se retira al abrirla.
- En ordenador, el botón de guardar ocupaba todo el ancho de la pantalla, y a quien no administra se le cortaba una frase con puntos suspensivos. Corregidos los dos.
- Las pruebas del panel fallaban si se pasaban dos veces en menos de un minuto, porque los intentos de entrada contados en la primera pasada seguían en Redis. Ahora empiezan con su zona de Redis vacía.

**Lo que no se ha podido probar**

- El correo de invitación contra un proveedor real (sí contra un servidor de correo local).
- Un móvil real, el teclado del móvil abierto y un revisor independiente del diseño: las capturas las he repasado yo en frío.

**Límites conocidos**

- Sin servidor de correo, la invitación no se envía sola: hay que copiar el enlace y mandarlo a mano. La pantalla lo dice.
- Todavía no se puede limitar a una persona o a una clave a una sola tienda desde el panel (la API ya lo admite); llegará con las tiendas, en la entrega 1.4.
- No hay todavía forma de borrar una organización. Es una acción sin vuelta atrás y se decidirá cómo hacerla con la copia de seguridad, en la fase 8.

**Aprobado por delegación** (me pediste seguir de noche y aprobar lo que estuviera bien): las decisiones 37 a 42 de `DECISIONES.md`.

**Para ti:** nada todavía.

**Siguiente:** entrega 1.4, las tiendas.

## Entrega 1.2 · 30 nov 2026 · Entrada al programa

**Qué funciona**

- **Instalación inicial**: la primera vez, el panel lleva a crear la cuenta del administrador. Pide un código de instalación que genera `pnpm arrancar`; sin él nadie puede adelantarse a crear esa cuenta. Solo se puede hacer una vez.
- **Entrar y salir**, con la misma respuesta si el correo no existe que si la contraseña está mal.
- **Límite de intentos**: al sexto intento fallido en un minuto hay que esperar, y se dice cuánto.
- **Sesiones**: la clave viaja en una cookie que ningún programa del navegador puede leer; en la base de datos solo queda su huella. Caducan a las 12 horas sin uso y, como mucho, a los 7 días. Se ven las abiertas y se pueden cerrar.
- **Protección contra peticiones falsas**: todo cambio debe traer un sello que solo el panel conoce.
- **Cambio de contraseña** (cierra las demás sesiones) y **recuperación por correo** con un enlace de un solo uso que vale una hora.
- **Doble paso** con aplicación de códigos: se activa escaneando un dibujo, entrega diez códigos de rescate, y un código ya usado no vale otra vez.
- **Pantallas**: instalar, entrar (con su segundo paso), recuperar, restablecer y Configuración (cuenta, contraseña, doble paso y sesiones abiertas). El panel enseña quién ha entrado y tiene botón de salir.
- **Sin entrar no se ve nada**: todas las pantallas del panel mandan a la entrada, y se comprueba en el servidor.

**Pruebas:** 141 de 141 superadas (17 de plantillas, 63 de base de datos, 46 de API, 2 del trabajador y 13 del panel).

**Recorrido con navegador de verdad** (`scripts/recorrido-panel.sh`): instala, entra, falla, cambia y recupera la contraseña, activa el doble paso, entra con código de rescate, cierra sesiones y sale, en cinco anchos de pantalla. 68 comprobaciones y 153 vistas medidas, sin fallos en la última pasada. Capturas miradas a ojo: 17.

**Fallos encontrados por el camino y corregidos**

- **Fechas desplazadas una hora.** El servidor de base de datos estaba en hora de Madrid y las fechas enviadas sin zona se guardaban una hora antes: un enlace de una hora nacía ya caducado. Ahora la conexión va siempre en hora universal, y hay una prueba que pone la base de datos en hora de Tokio para comprobarlo.
- **La aplicación podía cambiar los permisos de los roles de sistema** (venía de la primera migración). Cerrado en la migración 4, con su prueba.
- **La dirección de la API quedaba fijada al compilar el panel.** Ahora se lee en cada petición.
- Las hojas emergentes se dibujaban dentro de la tarjeta que las abría; ahora cuelgan del final de la página.
- Nombres largos de organización partidos en tres líneas en el menú; ahora se cortan con puntos suspensivos.

**Lo que no se ha podido probar**

- El envío de correo contra un proveedor real. Sí está probado contra un servidor de correo local: el mensaje llega con su remitente, su asunto y sus tildes.
- Un móvil real, el teclado del móvil abierto y un revisor independiente del diseño.
- Una aplicación de códigos real en un móvil: los códigos se han comprobado contra los ejemplos de la norma (RFC 6238).

**Límites conocidos**

- Sin servidor de correo configurado (`SMTP_URL`), ZOCO no puede enviar el enlace de recuperación. Lo avisa en la propia pantalla en vez de prometer un envío.
- El límite de intentos por dirección de internet se fía de la cabecera que pone el servidor de delante. Para internet hará falta un servidor intermedio que la fije (fase 8). El límite por correo no depende de eso.
- Todavía no se puede cambiar el nombre ni el correo de la cuenta, ni confirmar el correo con un enlace.

**Para ti:** nada todavía. Cuando arranques ZOCO en tu ordenador, `pnpm arrancar` te enseñará el código de instalación; con él creas tu cuenta en la primera pantalla.

**Siguiente:** entrega 1.3, la organización (personas, invitaciones, roles, claves de la API y registro de actividad).

## Entrega 1.1 · 30 nov 2026 · La base de datos de la fase 1, de verdad

**Qué queda hecho**

- **Migración 3**: las 61 tablas de la fase 1 pasan del diseño a la base de datos real, con sus reglas de separación, sus comprobaciones y la entrada al programa por funciones de acceso. La base de datos tiene ahora 71 tablas.
- **Cliente con tipos**: la aplicación ya puede leer y escribir con el cliente de Prisma, siempre dentro de una transacción con la organización y la persona fijadas (`conContexto`). Nunca devuelve contraseñas.
- **Copia y restauración probadas de verdad**: se saca una copia, se restaura en una base de datos vacía y se comprueba que vuelven los datos, los importes exactos y también las reglas de separación.
- El diseño de las fases 2 y 3 (26 tablas) sigue aparte y se sigue probando encima de la base de datos real.

**Pruebas:** 90 de 90 superadas (17 de plantillas, 52 de base de datos, 12 de API, 2 del trabajador y 7 del panel). De la base de datos: 16 de separación, 5 de copia y restauración, 4 del cliente con tipos y 27 del diseño.

**Límite conocido:** la migración 3 cambia el dueño de cuatro funciones a `zoco_acceso`. En un PostgreSQL gestionado donde quien migra no sea administrador habrá que dar ese permiso antes; se resolverá en la fase 8.

**Siguiente:** entrega 1.2, la entrada al programa (API y pantallas).

## Revisión de cierre de la fase 0 · 30 nov 2026

Quien dirige el proyecto delegó las aprobaciones durante la noche del 30 de noviembre («aprueba todo lo que creas que está bien y revísalo antes de pasar a la siguiente fase»). Esta es la revisión de la fase 0 contra lo que pide el documento.

| Lo que pide la fase 0 | Dónde está | Comprobado |
| --- | --- | --- |
| Inspeccionar el entorno | DECISIONES.md, «Versiones instaladas» | Sí |
| Analizar los requisitos | REQUISITOS.md, con los 26 puntos del primer producto y su fase | Sí |
| Definir la arquitectura | ARQUITECTURA.md y ARQUITECTURA_IA.md | El esqueleto arranca y se prueba; la de IA es diseño |
| Crear la documentación | 15 documentos en `docs/` | Sí |
| Definir la base de datos | BASE_DE_DATOS.md y BASE_DE_DATOS_FASES_1_3.md | 27 pruebas sobre PostgreSQL real |
| Definir la seguridad | SEGURIDAD.md | Separación y entrada probadas en la base de datos |
| Diseñar el sistema | SISTEMA_DE_DISENO.md, la maqueta y la página de muestra del panel | Control de diseño sin fallos |
| Contrato del formato de plantillas (el documento pide no dejarlo para el final) | SISTEMA_DE_PLANTILLAS.md y `packages/template-core` | 17 pruebas |
| Diseño de la API | API.md y el contrato OpenAPI | 8 pruebas |

**Aprobado por delegación:** el diseño de la base de datos, el de la API, el reparto por fases de lo tomado de Amboras y la maqueta 0.6 con el asistente. Si al verlo quieres cambiar algo, se cambia: nada de esto es irreversible.

**Lo que la fase 0 deja sin probar** (y por qué): el arranque con Docker y los servicios OpenSearch, ClickHouse y almacén de archivos (no se puede usar Docker en el entorno de trabajo); un móvil real; un revisor independiente del diseño.

**No hecho a propósito:** el tema oscuro (queda para la fase 8, ver SISTEMA_DE_DISENO.md).

**Fase 0: cerrada.**

## Entrega 0.6 · 30 nov 2026

**Qué queda hecho**

- **Diseño de la base de datos de las fases 1 a 3** (`BASE_DE_DATOS_FASES_1_3.md`): 87 tablas nuevas, 27 listas cerradas y 23 permisos nuevos. No es solo un documento: se aplica a un PostgreSQL real y se comprueba con 27 pruebas.
- **Diseño de la API de las fases 1 a 3** (`API.md`): 280 direcciones, con quién puede usar cada una y en qué fase llega. El contrato es un documento OpenAPI 3.1 válido, comprobado con 8 pruebas.
- **Lo elegido de Amboras** entra en el plan (`REFERENCIAS.md`): asistente de IA en cada pantalla y los cuatro grupos de funciones. El aspecto no cambia.
- **Maqueta 0.6**: el asistente de IA está en todas las pantallas. Sabe en cuál estás, sugiere qué pedirle, enseña la propuesta y espera a que la apruebes o la descartes. Es una simulación: el de verdad llega en la fase 5.

**Pruebas:** 80 de 80 superadas (17 de plantillas, 42 de base de datos, 12 de API, 2 del trabajador y 7 del panel).

**Control de diseño:** maqueta, 300 vistas (60 estados en 360, 390, 768, 1100 y 1440 px) más 120 en 1500 y 1600 px, sin fallos en la última pasada. Panel real, 73 vistas, sin fallos.

**Fallos que encontró la revisión a ojo y que el medidor no veía** (ya corregidos, en la maqueta y en el panel):

- En ordenadores estrechos (1.100 px) las cuatro cifras en fila y la tarjeta «Ideas de la IA» partían el texto letra a letra. Ahora las dos columnas empiezan en 1.300 px.
- El botón flotante del asistente tapaba cifras e interruptores en ordenador. Ahora va en el menú lateral.
- Con el asistente abierto a 1.440 px, las tablas quedaban sin sitio. Ahora el contenido solo se aparta desde 1.500 px; por debajo, el asistente se pone encima.
- Una cabecera de tabla partida («Pedid-os»).
- El aviso breve salía encima del asistente.

Por eso el control mide ahora también en 1.100 px.

**Lo que no se ha podido probar**

- La tabla de sucesos de analítica: no hay ClickHouse en el entorno de trabajo.
- Un móvil real y un revisor independiente (sigue siendo una pasada propia en frío).
- El asistente con el teclado del móvil abierto.

**Límite conocido de la maqueta:** entre 1.000 y 1.499 px de ancho el asistente tapa la parte derecha del contenido mientras está abierto.

**Siguiente:** revisión de cierre de la fase 0 y comienzo de la fase 1.

## Entrega 0.5 · 30 nov 2026

**Qué funciona**

- El panel real ya tiene el aspecto de la maqueta: mismo menú lateral, mismos colores, mismas tarjetas y la barra inferior en móvil. Las reglas de estilo son las de la maqueta, no una copia hecha a ojo.
- Piezas comunes en `apps/admin/componentes`: armazón, cabecera, tarjeta, cifra, píldora, fila, estado vacío, interruptor, pestañas, gráfico de áreas e iconos. Todas juntas en la página `/muestra`.
- La portada enseña el estado real de la API, la base de datos y las colas. Las cifras de ventas salen como «Sin datos todavía»: no se inventa ningún número.
- Las diez secciones del menú abren su pantalla, con un estado vacío que explica qué habrá y en qué fase llega. No hay botones que no hagan nada.
- La base de datos guarda el tipo de producto de cada tienda (migración 2) y rechaza valores que no existan.
- Las tipografías van dentro del panel: no se pide nada a Google.

**Pruebas:** 45 de 45 superadas (17 de plantillas, 15 de base de datos, 4 de API, 2 del trabajador y 7 del panel).

**Control de diseño del panel:** 59 vistas medidas (13 pantallas, la segunda pestaña de la muestra y la hoja «Más», en 360, 390, 768 y 1440 px) más la portada con la API apagada, sin fallos en la última pasada. Encontró un fallo, ya corregido en la pieza y en la maqueta: una pestaña de 43 px de ancho. Capturas miradas a ojo: 9. La maqueta se volvió a medir después del cambio: 164 vistas, sin fallos.

**Diferencias con la maqueta, a propósito:** la barra inferior del móvil tiene cuatro destinos y no lleva el botón central «+», porque crear una tienda todavía no existe; volverá con la fase 1. Tampoco están la campana, el buscador ni el selector de fechas de la cabecera, por lo mismo.

**Lo que no se ha hecho:** revisión por un revisor independiente (solo una pasada propia en frío), prueba en un móvil real y prueba con Docker.

**Siguiente:** entrega 0.6, el diseño completo de la base de datos de las fases 1 a 3 y de la API.

## Entrega 0.4 · 30 nov 2026

**Qué cambia:** la maqueta se rehace como réplica de la imagen de referencia. Los colores se han medido sobre la propia imagen (lateral #18182A, fondo #F6F6FC, violeta #5A48EA a #735BF2, series violeta, azul, verde y rosa) y cada pantalla sigue la disposición de la suya: panel principal, asistente de configuración, creación con IA, tiendas, biblioteca e importador de plantillas, análisis de producto, editor, automatizaciones, analítica, pedidos, marketing, apps, configuración y vista de tienda en móvil. Sin portada de venta.

**Lo que se añade a la referencia:** el tipo de producto de cada tienda (físicos, dropshipping, digitales o los dos) en el paso «Tu negocio» del asistente, las pantallas de Productos y Clientes (están en el menú de la referencia, pero no dibujadas) y la versión para móvil del panel.

**Diferencias con la referencia, a propósito:** el nombre es ZOCO y no «AI Commerce OS»; las cifras van en euros; no se usan las fotos, la foto de perfil ni los logotipos de otras marcas (van dibujos propios e iniciales); los verdes son un punto más oscuros para que el texto se lea bien.

**A decidir:** la referencia enseña importación desde WooCommerce y PrestaShop, que no estaban en el plan (solo Shopify, HTML, React y Next.js). Están dibujadas; falta decidir si entran.

**Control de diseño:** 164 vistas medidas (41 estados en 360, 390, 768 y 1440 px), sin fallos en la última pasada. Comparadas a ojo con la referencia: 14 capturas.

**Lo que no se ha hecho:** revisión por un revisor independiente y prueba en un móvil real.

## Entrega 0.3 · 29 nov 2026

**Qué cambia:** la maqueta se rehace con el aspecto de la imagen de referencia que envió quien dirige el proyecto (menú lateral oscuro, fondo claro, tarjetas blancas y acento violeta), sin la portada de venta. La anterior se conserva en `docs/maqueta/maqueta-0.2-anterior.html`.

**Pantallas (13):** Inicio, Tiendas, Crear tienda, Productos, Pedidos, Clientes, Marketing IA, Automatizaciones, Análisis, Plantillas, Apps, Configuración y Editor de tienda.

**Producto físico y digital:** cada tienda tiene un tipo de producto (físicos, dropshipping, digitales, o físicos y digitales). El asistente de creación pregunta el tipo y adapta la configuración, la plantilla recomendada y los pasos que prepara la IA. Productos, pedidos, automatizaciones, plantillas y análisis distinguen lo que se envía de lo que se descarga.

**Control de diseño:** 140 vistas medidas (35 estados en 360, 390, 768 y 1440 px), sin fallos en la última pasada. Capturas revisadas a ojo: 5. El medidor no sabe calcular el contraste sobre fondos con degradado (el logotipo y la portada del editor): eso se miró a ojo.

**Lo que no se ha hecho:** revisión por un revisor independiente, prueba en un móvil real y prueba con el teclado abierto. La creación de la tienda con IA es una simulación.

**Siguiente:** con el visto bueno, pasar estas piezas al panel real y añadir el tipo de producto al esquema de datos (fase 1).

## Entrega 0.2 · 29 nov 2026

**Qué hay:** maqueta navegable del centro de mando en `docs/maqueta/index.html`, con cuatro pantallas (Centro de mando, Tiendas, Plantillas y Agentes de IA), tema oscuro y claro, y tres colores de acento para elegir. Todos los datos son de ejemplo.

**Qué se puede hacer en ella:** filtrar por tienda, aprobar o rechazar propuestas de los agentes, crear una tienda, publicarla o archivarla, buscar, ver una plantilla, asignarla a una tienda, marcarla como favorita, ver un informe de importación de ejemplo, dar una orden a la IA, cambiar el nivel de autonomía de cada tienda y parar o reanudar todos los agentes.

**Control de diseño:** 56 vistas medidas (14 estados en 360, 390, 768 y 1440 px) con `scripts/control-diseno.py`, sin fallos en la última pasada: desbordes, textos cortados, tamaño de lo que se toca, contraste, barra inferior y menú lateral. Capturas revisadas a ojo: 7.

**Lo que no se ha hecho:** la segunda revisión por un revisor independiente; se ha hecho una revisión propia de las capturas. No se ha probado en un móvil real ni con el teclado abierto.

**Siguiente:** elegir el aspecto y pasar las piezas de la maqueta al panel (entrega 0.3).

## Entrega 0.1 · 29 nov 2026

**Qué funciona**

- El proyecto compila entero y arranca la API, el trabajador y el panel.
- La API informa del estado de la base de datos y de las colas, y avisa con un 503 si algo cae.
- El panel muestra ese estado y no se rompe si la API no responde.
- La base de datos tiene sus diez primeras tablas y la separación entre organizaciones.
- El formato de plantillas está definido y se valida.

**Pruebas:** 39 de 39 superadas (17 de plantillas, 13 de base de datos, 4 de API, 2 del trabajador y 3 del panel), contra PostgreSQL 16 y Redis reales.

**Lo que no se ha podido probar**

- `pnpm arrancar` completo y el archivo `docker-compose.yml`: en el entorno donde se ha construido no se puede ejecutar Docker. El archivo está validado en su forma, y la API, el trabajador y el panel se han probado arrancados contra un PostgreSQL y un Redis instalados directamente. OpenSearch, ClickHouse y el almacén de archivos no se han arrancado.
- La extensión pgvector no estaba disponible en ese entorno; se activará y probará en la fase 5.

**Límites conocidos**

- Todavía no hay acceso con usuario y contraseña (fase 1).
- La tabla de usuarios aún no está limitada por organización (ver BASE_DE_DATOS.md).
- El panel usa la tipografía del sistema.

**Siguiente:** entrega 0.2, la maqueta del centro de mando.
