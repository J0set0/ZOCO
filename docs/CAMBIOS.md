# Cambios

## 0.10.5 · 10 dic 2026

- **El constructor visual, cómodo en el teléfono.** La tienda se ve entera pero más pequeña y centrada, en vez de un recorte ampliado; el panel de cambios ocupa la mitad de la pantalla y no más; y dentro de cada sección hay dos botones, «Anterior» y «Siguiente», para pasar de una a otra sin volver a la lista (lo cómodo para ir poniendo las fotos una tras otra). En el ordenador no cambia nada.
- No trae cambios en la base de datos.

## 0.10.4 · 10 dic 2026

- **Cifras que cuentan**: una sección nueva para la portada, con dos a cuatro números grandes y su rótulo. Al llegar a ella, cada número sube desde cero y su barra se llena. Llega con una plantilla importada (como el comparador, el visor y el test). Lo que diga cada cifra tiene que ser verdad: son datos de la tienda.
- **Las tarjetas de producto entran una tras otra** al llegar a su rejilla, y la recomendada se destaca al final con un pequeño salto. Solo en las tiendas que tienen animadas las secciones.
- **En la ficha de un producto, dos botones siempre a la vista arriba**: «Productos» a la izquierda, para volver a la lista, y «Guardar cambios» a la derecha, para guardar el nombre, la descripción y el resto de datos sin tener que bajar hasta el final de la tarjeta. En el móvil antes no había botón de volver.
- Nada de esto se mueve para quien ha pedido menos movimiento en su aparato, y sin código en el navegador todo se ve ya puesto.
- No trae cambios en la base de datos.

## 0.10.3 · 9 dic 2026

- **La cesta se abre al lado, sin salir de la página.** Al tocar el icono de la cesta se desliza desde la derecha con lo que se lleva, y dentro se cambian las cantidades, se quita un producto y se pasa a pagar. Vale para todas las tiendas; la página de la cesta sigue existiendo (ahí se pone el cupón) y es adonde lleva el icono si el navegador no tiene el código activado.
- **La cesta vacía vuelve a tener aire arriba y abajo.** Con el espaciado «amplio» de la 0.10.0 el título quedaba pegado a la cabecera y el botón al pie: ese espaciado quitaba, por error, los márgenes de arriba y abajo de varias piezas.
- **El menú del móvil es ahora un botón de verdad**, con su propio estado: tres rayas cuando está cerrado y una equis cuando está abierto. El arreglo de la 0.10.2 no bastó en el iPhone. Se cierra al tocar el botón, al tocar fuera, al elegir una opción o con Escape.
- No trae cambios en la base de datos.

## 0.10.2 · 9 dic 2026

- **El menú de la tienda en el móvil se cierra al volver a tocar su botón.** En el iPhone se abría pero no se cerraba. Ahora, además, se cierra al tocar fuera de él o al elegir una opción.
- No trae cambios en la base de datos.

## 0.10.1 · 9 dic 2026

- **«Ver cómo queda» y los enlaces de vista previa ya no llevan a «localhost»** en un servidor de verdad. Al abrir el enlace, la tienda mandaba al navegador a la dirección interna del servidor en vez de dejarlo en la dirección de las tiendas. Venía de antes de la 0.10.0 y las pruebas no lo cazaban porque se hacen en un solo ordenador, donde «localhost» sí existe.
- No trae cambios en la base de datos.

## 0.10.0 · 9 dic 2026

- **Negrita en los textos de la portada**: lo que escribas entre dos asteriscos dobles (`**así**`) sale en negrita en la presentación, en «Texto con foto», en las preguntas frecuentes y en el visor. Sigue siendo solo texto: no admite código.
- **Espaciado amplio**: en el constructor visual, pestaña «Estilo», eliges «Normal» o «Amplio». Con «Amplio» hay más aire entre secciones y entre el texto y los bordes de la pantalla.
- **Tres productos en fila en el móvil**: una rejilla que enseña tres productos justos los pone en una fila también en el móvil (antes, dos y uno). Vale para todas las tiendas.
- **Recomendar un producto**: en cada sección «Productos» puedes marcar cuál recomiendas (el primero, el segundo…). Sale destacado y con una etiqueta, «Recomendado» o la palabra que escribas.
- **Tres secciones que se tocan**, para la portada:
  - **Comparador**: una tabla que compara de dos a cuatro opciones, con una destacada. En el móvil se ve una opción cada vez y se cambia tocando su nombre.
  - **Visor por pestañas**: al tocar una pestaña cambian la foto y su texto.
  - **Test**: unas preguntas con respuestas tocables que acaban recomendando una opción, con su botón.
- Las tres llegan, de momento, **con una plantilla importada**: en el constructor se mueven, se esconden y se quitan, pero su contenido todavía no se cambia desde ahí, y las fotos de las pestañas del visor tampoco se suben aún desde el constructor.
- Quien tiene pedido «menos movimiento» en su aparato ve las secciones nuevas sin animaciones.
- No trae cambios en la base de datos.

## 0.9.1 · 7 dic 2026

- En Configuración › IA, las notas de la memoria se leen enteras: en el móvil salían cortadas con puntos suspensivos.

## 0.9.0 · 7 dic 2026

- **La IA cambia el aspecto de una tienda, si tú lo apruebas**: desde «Aspecto», pídele por ejemplo «cambia los colores a tonos azules». El director se lo encarga a un agente de diseño, que te deja una propuesta con cada color a la vista, las letras y los botones.
- Al aprobarla queda como **plantilla en tu biblioteca** («preparada por la IA») y como tema guardado en la tienda, **sin activar**: la miras con «Ver cómo queda» y la activas cuando quieras.
- Los colores que no se leerían no llegan a proponerse. La IA no toca fotos, logotipo ni secciones.
- **Memoria**: dile cómo quieres que trabaje («trátame de tú», «no hacemos descuentos») y lo recuerda en las siguientes conversaciones. En Configuración › IA ves todo lo que tiene apuntado, escribes notas a mano y las borras.
- En Configuración › IA salen ya los dos agentes, el director y el de diseño; cada uno se apaga o se le baja el nivel por separado.
- No trae cambios en la base de datos.

## 0.8.0 · 7 dic 2026

- **Asistente de IA en todas las pantallas**: en el móvil, el botón redondo de abajo; en el ordenador, «Asistente de IA» en el menú. Sabe en qué pantalla y en qué tienda estás.
- Le preguntas por tus ventas, tus visitas, tus productos, tus pedidos o lo que se agota, y lo mira antes de contestar. Se ve qué ha consultado.
- **Propone y tú apruebas**: desde la ficha de un producto le pides que mejore sus textos y te deja una propuesta con el antes y el después. Hasta que no la apruebas, no cambia nada.
- **Configuración › IA**: parar la IA, el tope de gasto al mes (5 dólares de partida), lo que hay pendiente de aprobar, el agente y todo lo que ha trabajado, con lo que costó.
- La IA ve lo mismo que puede ver quien le pregunta, y nunca datos personales de clientes.
- **Hace falta una clave de Anthropic** en el servidor (de pago por uso). Sin ella, ZOCO funciona igual y el asistente explica cómo conectarla.
- Dos permisos nuevos, para decidir quién puede usar la IA y quién la lleva.
- Trae un cambio en la base de datos (seis tablas nuevas). Al actualizar se hace solo, con su copia de seguridad antes.

## 0.7.0 · 7 dic 2026

- **Plantillas**: la sección «Plantillas» del menú es ya la biblioteca de la organización. Guardas con nombre el aspecto de una tienda (colores, letras, botones, animaciones y portada) y lo pones en las demás.
- Cada vez que guardas queda una **versión**. Se puede volver a cualquiera, duplicar la plantilla y ver en qué tiendas está y con qué versión.
- **Usar en tiendas**: se pone como un tema guardado en las tiendas que elijas. No cambia lo que ve el público hasta que la activas, y al actualizarla cada tienda conserva su logotipo y sus fotos.
- **Ver cómo queda**: abre la tienda con ese tema puesto antes de activarlo. Solo lo ve quien tiene el enlace.
- **Importar**: una plantilla de ZOCO, un tema de Shopify en ZIP, o una web o proyecto (HTML, React, Next.js) en ZIP. Se traen sus colores, sus letras, sus botones y las secciones de la portada que ZOCO tiene. Su código no se ejecuta ni se guarda, y un informe dice qué se ha traído y qué no.
- **Descargar** una plantilla en un archivo, para guardarla o llevarla a otro ZOCO.
- En el apartado «Aspecto» de cada tienda salen aparte los temas que vienen de la biblioteca, con «Guardar como plantilla».
- **Traer de otra tienda**: apartado nuevo en cada tienda con una guía paso a paso para venirte de **Shopify, WooCommerce o PrestaShop**: qué archivo descargar allí, dónde subirlo aquí y qué no se trae.
- La importación de productos y de clientes entiende ya los archivos de **WooCommerce** y de **PrestaShop**, además de los de Shopify y los de ZOCO: productos con sus variantes, categorías, precios, existencias y referencias. Antes de guardar nada enseña qué va a crear.
- **Fotos**: si dejas marcada la casilla, ZOCO trae las fotos de los productos desde la tienda vieja (hasta 8 por producto). La que no se pueda traer se dice, y lo demás sigue.
- No se traen pedidos, cupones, opiniones, páginas ni las contraseñas de los clientes.
- Trae un cambio en la base de datos (dos tablas nuevas). Al actualizar se hace solo, con su copia de seguridad antes.

## 0.6.0 · 7 dic 2026

- **Análisis**: pantalla nueva en el panel con visitantes, pedidos cobrados, conversión, ventas, compra media, margen, unidades y páginas vistas de un periodo (7, 30 o 90 días, o lo que va de mes), cada cifra comparada con los mismos días de antes.
- Gráficos de visitantes y de ventas por día, el camino de entrar a comprar (vieron un producto, añadieron, empezaron a pagar, compraron), de qué webs viene la gente y con qué aparato, el reparto tienda por tienda y los productos más vistos y más vendidos con su margen.
- Avisos de lo que merece atención: visitas que caen, conversión que baja, una tienda donde no entra nadie, un producto muy visto que no se vende, algo vendido por debajo de su coste y ventas que suben.
- La tienda cuenta las visitas sin cookies y sin guardar datos de quien entra. No cuenta robots, vistas previas, tiendas sin publicar ni a quien pide que no se le siga. La página de privacidad de cada tienda lo explica.
- Las visitas se empiezan a contar al instalar esta versión: de antes no hay. Las ventas y el margen sí salen de todos los pedidos.
- Trae un cambio en la base de datos (dos tablas nuevas). Al actualizar se hace solo, con su copia de seguridad antes.
- Inicio: las marcas del eje del gráfico de ventas salen siempre en números limpios (con ventas pequeñas podían salir «5 €, 4 €, 3 €, 1 €»).

## 0.5.3 · 7 dic 2026

- Seguridad del servidor: el programa en marcha ya no puede cambiar su propia carpeta. Hay dos usuarios sin privilegios: `zoco` lo ejecuta y `zoco-obra` es el dueño de la carpeta y lo compila.
- Lo que el servidor lanza por su cuenta como administrador (la copia de cada noche, Caddy y actualizar) sale de una copia de las órdenes que solo escribe el administrador.
- Para mirar si hay versión nueva, la API baja las novedades a una copia aparte del repositorio y lee la versión instalada de lo que apunta el servidor.
- Un servidor instalado antes pasa solo a este reparto la primera vez que se actualiza con esta versión ya puesta (es decir, en la actualización siguiente a esta).
- El ensayo de la instalación se hace con dos usuarios de verdad.

## 0.5.2 · 7 dic 2026

- Actualizaciones: mientras ZOCO está parado, la pantalla marca el primer paso como hecho y los tres siguientes en marcha (antes no marcaba ninguno).
- Actualizaciones: el aviso de «el servidor todavía no ha empezado» ya no puede salir cuando el servidor sí ha empezado y la actualización pasa de dos minutos.

## 0.5.1 · 7 dic 2026

- Primera versión puesta con el botón «Actualizar» del panel en el servidor de verdad. No cambia nada de lo que se ve: solo el número, para probar el botón.
- En un servidor instalado antes de que existiera el botón, la segunda pasada de `actualizar.sh` lo deja activo y reinicia ZOCO para que se entere.

## 0.5.0 · en curso (fase 2)

- Pago en línea: tarjeta con Stripe o con Redsys (el TPV de tu banco) y pago desde el banco con GoCardless. En la tienda › Pagos se añaden, se conectan con las claves de tu cuenta (se guardan cifradas y no vuelven a la pantalla), se comprueban y se activan. Para Stripe y GoCardless se da la dirección de avisos con botón de copiar; Redsys no la necesita.
- En la tienda pública: al elegir tarjeta o banco se explica dónde se paga; el pago desde el banco solo se ofrece con bancos de sus países (y lo dice si no). Hecho el pedido, se va directo a la página de pago; al volver, el pedido dice si está pagado, si se espera al banco o si no se completó, con un botón para volver a intentarlo.
- Los avisos firmados de los proveedores dan el pedido por cobrado (con su factura y sus descargas). Uno sin firma válida se descarta. Si llega un cobro de más, queda a la vista en el pedido para devolverlo con un botón.
- Devolver el dinero de un cobro con tarjeta o banco (entero o el de unas unidades devueltas) lo hace el proveedor en ese momento. En el pedido se ve la tarjeta (marca y cuatro últimos números, si los da el proveedor) y la referencia del cobro.
- Los pedidos con tarjeta o banco que no se pagan en 2 horas se cancelan solos y sueltan el género.
- Migración 17: el barrido de los pedidos sin pagar y las comprobaciones de las claves cifradas.
- En el resumen del pago de la tienda ya no queda un hueco grande bajo el texto legal.
- Constructor visual, por dentro: la portada de cada tienda se puede montar con secciones (portada, presentación, categorías, productos de una categoría, promesas, texto con foto, anuncio con foto y preguntas frecuentes), con colores de fondo y texto y letras propias. Se guarda como borrador, que se ve con el enlace de vista previa (también con la tienda publicada) y no el público, y se publica o se descarta. La pantalla para hacerlo llega cuando elijas una de las tres propuestas.
- Migración 18: el borrador del tema.
- Constructor visual, la pantalla: en la tienda › Aspecto, «Abrir el constructor». A un lado, las secciones de la portada (cambiar textos y fotos, añadir, quitar, ocultar, mover) y los colores, las letras y el logo; al otro, la tienda tal como queda, en ordenador o en móvil. Los cambios se guardan solos como borrador y «Publicar» los pone a la vista del público; «Descartar» vuelve a lo publicado.
- El formulario de ajustes de «Aspecto» desaparece: todo eso se cambia ahora en el constructor.
- Animaciones: en el constructor › «Estilo» › «Animaciones» se elige, zona por zona, lo que se mueve en la tienda: los botones (se elevan, crecen o les cruza un brillo), las fotos de producto, las secciones al bajar (aparecen o suben) y lo que pasa al añadir a la cesta. Al elegir, la tienda de al lado enseña una muestra. Quien tiene pedido «menos movimiento» en su aparato no las ve.
- Cesta que se abre desde un lado: al añadir un producto salta el icono de la cesta, el botón lo confirma con un visto y se abre la cesta desde un lado con lo que se lleva y los botones «Pagar» y «Ver la cesta». Se cierra con su botón, con «Seguir comprando», tocando fuera o con Escape. Cada tienda puede dejar solo el salto, solo la cesta o nada.
- La pestaña «Colores y letras» del constructor se llama ahora «Estilo».
- Constructor visual, editor de botones: en «Estilo», el grupo «Botones» cambia los de toda la tienda: esquinas (rectas, redondas o píldora), relleno o solo borde, grosor y color del borde, color del botón y de su letra, y mayúsculas o letra normal. Se ve al momento en la tienda de al lado (que baja sola hasta un botón si no hay ninguno a la vista) y se publica con lo demás.
- La aplicación de las tiendas necesita saber la dirección del panel (`ZOCO_URL_PANEL`) para dejarse ver dentro del constructor. Sin ella, la tienda funciona igual pero el constructor no puede enseñarla.
- Corregido: anular los enlaces de vista previa dos veces en el mismo segundo dejaba vivo un enlace dado entre las dos.
- Packs de productos: en la ficha de un producto, «Convertir en pack» y elegir lo que lleva (y cuántas de cada cosa). El pack no tiene existencias propias: se vende mientras quede de lo que lleva, y al venderlo se aparta y sale lo que lleva. La tienda enseña «Lo que lleva» en su ficha y en el pedido; el panel, en el pedido y en la lista de productos.
- Correo «Pago recibido»: cuando un pedido de la tienda queda cobrado, quien compró recibe un correo con lo que ha pagado y lo que viene ahora. Sale una sola vez.
- Migración 20: cuándo se avisó del pago de cada pedido.
- Correo «Tu pedido ha salido»: por cada paquete de un pedido de la tienda, con lo que lleva, el transportista y el seguimiento; si el pedido va en varios paquetes, lo dice.
- Migración 21: cuándo se avisó de cada paquete.
- Migración 19: los packs, lo que llevaba cada pack vendido y el cupón del carrito atado a su tienda.
- Instalación en un servidor con una orden (`infrastructure/servidor/instalar.sh`): deja ZOCO con https, arrancando solo y con copia de seguridad cada noche. Y las órdenes del día a día: `estado.sh`, `actualizar.sh`, `copia.sh`, `restaurar.sh` y `ajustar.sh`. Los pasos están en DESPLIEGUE.md.
- Inicio con cifras de verdad: ventas de hoy y del mes (comparadas con el mes pasado a estas alturas), pedidos del mes y compra media; «Por hacer» (pedidos por preparar, transferencias por confirmar y productos con pocas unidades, cada uno con su botón); los últimos pedidos; las ventas de los últimos 30 días; las ventas del mes por tienda si hay varias; y si falta el correo saliente.
- En Pedidos, dos vistas nuevas: «Por preparar» y «Por cobrar».
- El instalador sirve también para un servidor que ya tiene otras webs: las conserva y les añade ZOCO en Caddy él solo, mira la memoria y el disco antes de empezar, y avisa si actualiza Node.js. Si otro instalador pisa después la configuración de Caddy, ZOCO se vuelve a unir solo (`caddy.sh`).
- El panel lleva cabeceras de seguridad en todas sus pantallas (nadie lo enmarca, nada se carga de otras webs).
- La API puede escuchar solo dentro del servidor (`ZOCO_ESCUCHA`).
- Corregido: el código de importar y exportar CSV no se estaba guardando en GitHub (lo dejaba fuera una regla pensada para la carpeta de archivos). Una copia bajada de GitHub no compilaba. Lo encontró el ensayo de la instalación.
- Tarjetas regalo, en el panel: en Productos › «Tarjetas regalo» se da una tarjeta con su saldo, una nota y, si se quiere, fecha de caducidad. Su código se enseña una sola vez. La lista dice el saldo que le queda a cada una; su ficha, todos sus movimientos con el pedido de cada uno; y se puede anular.
- Tarjetas regalo, en la tienda: en la cesta, «¿Tienes una tarjeta regalo?». La cesta, el pago, el pedido y los correos dicen lo que paga la tarjeta y lo que queda. Si lo paga todo no se pregunta cómo pagar y el pedido queda pagado al momento.
- Vender tarjetas regalo: «Venderlas en la tienda» crea el producto (un importe por opción: 25 €, 50 €…). Se venden sin IVA, sin envío y sin descuentos. Al cobrarse el pedido, quien la compró ve el código en la página de su pedido y lo recibe por correo.
- En el pedido del panel: lo que pagó la tarjeta regalo, lo que queda por cobrar y «Devolver el saldo a la tarjeta». Las devoluciones devuelven primero a la tarjeta y después al pago; cancelar un pedido devuelve su saldo.
- Migración 22: las tarjetas regalo, sus movimientos y lo que cada pedido pagó con una.
- Corregido en la tienda: en la página de un pedido, la etiqueta «Pago» se partía en dos líneas en el móvil cuando el texto de al lado era largo.
- En «Mi cuenta» de la tienda, un pedido con tarjeta o banco que se quedó sin pagar se puede pagar ahí mismo con «Pagar ahora», y al volver de pagar se vuelve al pedido en la cuenta.

- «Mi cuenta» en la tienda: entrar con un código por correo (y así darse de alta) o con contraseña; ver los pedidos y su detalle, descargar lo comprado, cambiar el nombre y el teléfono, poner o cambiar la contraseña y salir. Icono de la cuenta en la cabecera. Al pagar, los datos salen ya escritos.
- Probar cupones y entrar en la cuenta tienen su propio tope de intentos, aparte del de pagar.
- Migración 16: sesiones y códigos de los clientes.
- Al crear una página o un descuento, o al borrarlos, el aviso se ve también en la pantalla a la que se pasa.
- Dominios propios: nuevo apartado «Dominios» en cada tienda para añadirlos, ver qué poner en el DNS (con botón de copiar), comprobarlos y elegir el principal. La tienda pública se ve en ellos con direcciones limpias y lleva al principal desde los demás. El servidor web puede preguntar a qué dominios pedir certificado.
- Migración 15: los dominios.
- La ficha del pedido en el panel dice qué descuento usó, con qué cupón y cuánto se rebajó en cada línea.
- Los campos que van en fila ya no se estiran cuando el de al lado lleva una ayuda más larga.
- Descuentos y cupones: nuevo apartado «Descuentos» en el catálogo para crear un porcentaje, un importe, un «lleva X y paga Y» o el envío gratis, con código de cupón o automático, a todo o a unas categorías o productos, con pedido mínimo, fechas y límites de uso; pausar, activar y borrar.
- En la tienda: campo para el código en la cesta, el descuento en la cesta, en el pago, en la página del pedido y en el correo.
- Los pedidos guardan lo rebajado en cada línea con su impuesto recalculado, y la factura enseña la base ya rebajada.
- Migración 14: descuentos, cupones y lo que ahorra cada pedido.
- Vista previa: en la tarjeta «Publicación» de una tienda sin publicar se saca un enlace privado (vale 7 días) para verla como la verá el público, con un aviso arriba y sin poder comprar. Se pueden anular todos los enlaces dados.
- Con la tienda publicada, la tarjeta «Publicación» enlaza a la tienda.
- Migración 13: anular los enlaces de vista previa.
- Menús de cada tienda: nuevo apartado «Menús» en el panel para hacer el de arriba y el del pie con enlaces a categorías, productos, páginas o direcciones, ordenarlos y volver al de siempre. La tienda pública los pinta y avisa el panel de los enlaces que el público no puede ver.
- La actividad cuenta en español lo que se hace con facturas, fotos, archivos, descargas, importaciones, temas, páginas y menús, y se puede filtrar por facturas, aspecto, páginas y menús.
- Migración 12: los menús.
- Páginas propias de cada tienda: nuevo apartado «Páginas» en el panel para crearlas en blanco o desde un modelo (Sobre nosotros, Envíos y devoluciones, Preguntas frecuentes), escribirlas por bloques, guardarlas, publicarlas, ver sus versiones, recuperar una anterior y borrarlas. Las publicadas salen en el pie de la tienda.
- La dirección de una página se limpia sola al escribirla.
- Migración 11: las páginas y sus versiones.
- Las ocho plantillas en la tienda pública: Lujo sereno, Vende rápido, Gran catálogo, Moda editorial, Imagen y movimiento, Belleza, Tecnología y Alegre y de barrio, cada una con sus letras, colores y estilo.
- Ajustes del aspecto de cada tienda: logo, foto, titular y botón de la portada, presentación, color de acento y aviso de envíos.
- Nuevo apartado «Aspecto» en cada tienda del panel para elegir la plantilla, con su miniatura y confirmación. Nueva pieza «Elección» en la página de muestra.
- Temas de cada tienda (por la API): elegir entre las ocho plantillas, guardar varios temas, activar uno y borrar los que no se usan. La tienda pública dice qué plantilla usa.
- Migración 10: los temas.
- La tienda pública (`apps/tienda`) con la plantilla «Lujo sereno»: portada, colección con buscador, orden y páginas, categorías, ficha con fotos y opciones, cesta, hacer el pedido, la página del pedido y los textos legales. Se arranca con `pnpm arrancar` en el puerto 3100.
- A quien compra le llega un correo con su pedido, cómo pagarlo y el enlace para seguirlo; si responde, la respuesta va al correo de atención de la tienda.
- La API pública dice desde cuánto es gratis el envío, en cuántos días llega y el recargo de cada forma de pago.
- Carrito y compra en la tienda pública (por la API; la tienda que lo enseña llega en la entrega 2.3): carrito sin entrar, añadir, cambiar y quitar, formas de envío con su precio para un país, pagar por transferencia o contra reembolso, y el enlace con el que quien compra ve su pedido.
- Los pedidos de la tienda online llegan al panel como cualquier otro, dicen que vienen de ahí, crean o juntan la ficha del cliente y apartan el género.
- El recargo del contra reembolso se cobra: se suma a los gastos de envío.
- Migración 9: el enlace del pedido y el tope de unidades del carrito.
- Publicar la tienda: tarjeta «Publicación» en el apartado General con lo que le falta para abrirla al público, botón para publicarla y enlace para retirarla. La cabecera dice si está publicada.
- Lo que ve el público, sin entrar: datos de la tienda (marca, contacto, aviso legal, formas de pago y a dónde envía), categorías en árbol, productos a la venta con precio con IVA, búsqueda, orden y páginas, ficha de cada producto con sus variantes y fotos.
- Nueva pieza «Comprobación» para listas de requisitos, en la página de muestra.
- Migración 8: la puerta de lo público.
- Traducciones: cada tienda puede estar en varios idiomas. En la tienda › Traducciones se ve, idioma a idioma y grupo a grupo, qué está traducido, por revisar, sin traducir o por actualizar; la IA propone (texto a texto o todo lo que falta de un grupo) y tú revisas, corriges o escribes a mano. En la tienda solo se ve lo revisado, y si el original cambia se ve el original hasta que se revise.
- La tienda pública en cada idioma tiene su dirección (…/en/…), un cambio de idioma en el pie y le dice a los buscadores dónde está cada página en cada idioma. Los botones, avisos, textos legales, precios, fechas, avisos de error y correos salen en el idioma de quien compra; el inglés viene de serie.
- Los correos del pedido, del pago, del paquete y del código de entrada van en el idioma en el que se compró.
- La IA se conecta con una clave de Anthropic en el servidor (`ajustar.sh ZOCO_IA_CLAVE`); sin ella, las traducciones se escriben a mano.
- Migración 23: las traducciones y el idioma de cada pedido.
- El logotipo de ZOCO: en la entrada, en el menú y en la cabecera del móvil; icono en la pestaña del navegador y en la pantalla de inicio del móvil. El saludo del inicio va sin emoticono.
- Móviles: el desplegable «Ordenar» de la tienda y el de grupos de «Clientes» del panel ya no hacen que el iPhone amplíe la pantalla al tocarlos, y el botón «Pedido con obligación de pago» ya no se corta en los móviles más estrechos. El control de diseño lo comprueba desde ahora en todas las pantallas.

- Actualizar desde el panel: en Configuración › Actualizaciones se ve la versión instalada, se mira en GitHub si hay una nueva y qué trae, y se pone con «Actualizar ahora» (pide la contraseña otra vez). La pantalla enseña los pasos mientras el servidor actualiza y se pone al día sola al terminar. Solo lo ve quien administra la instalación.
- La actualización es más segura: primero para ZOCO y después hace la copia; si la versión nueva no compila o no arranca vuelve sola a la anterior, y si cambiaba la base de datos la deja como estaba. Pase lo que pase, ZOCO no se queda parado.
- Migración 24: quién administra la instalación.
- Todos los paquetes pasan a la versión 0.5.0.

## 0.4.0 · en curso (fase 1)

- Envíos por partes: un pedido puede salir en varios paquetes, cada uno con lo que lleva, su seguimiento y su estado (en camino, entregado o sin entregar). El pedido dice qué falta por salir, y solo se devuelve lo que ya ha salido.
- Los avisos informativos tienen su propio icono, y «Importar» lleva la flecha de subir para no confundirse con «Exportar».
- Importar desde CSV: botón «Importar» en Productos y Clientes. Entiende el CSV de ZOCO (también tocado en Excel) y el de Shopify; se comprueba antes sin guardar nada, sigue solo en segundo plano, se puede parar y dice qué filas no se trajeron y por qué. Repetirlo no duplica nada.
- Exportar a CSV: botón «Exportar» en Productos, Clientes y Pedidos, con formato para Excel en español o estándar. Las fórmulas escritas en un nombre no se ejecutan al abrir el archivo.
- Fotos de producto: subir varias a la vez (o soltarlas encima), ver el progreso, ordenarlas, describirlas, elegir la variante que enseñan y quitarlas. La primera es la portada y sale en la lista de productos.
- Productos digitales: el archivo que se descarga al comprar, con su nombre, sus descargas por compra y los días que vale el enlace.
- Pedidos digitales: enlace de descarga al cobrar, que se descarga sin entrar; contar descargas, sacar un enlace nuevo, dar más descargas o más días, y anularlo al cancelar o devolver el dinero.
- Almacén de archivos: compatible con S3 o en una carpeta del servidor. Cada archivo se comprueba mirando su contenido.
- Migración 7: archivos pendientes de subir, un archivo por variante digital y la descarga sin entrar.
- El aviso breve ya no se queda al cambiar de pantalla.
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
