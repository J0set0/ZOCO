# Seguridad

## Lo que ya está hecho y probado (fase 0)

- **Separación entre organizaciones en la propia base de datos**, con 13 pruebas contra PostgreSQL real: no se puede leer, crear, cambiar, mover ni borrar nada de otra organización.
- **La auditoría no se puede modificar ni borrar** desde la aplicación.
- **Los servicios solo escuchan en el propio ordenador**, no en internet.
- **Las contraseñas van en el archivo `.env`**, que no se sube al repositorio.
- **Las plantillas no pueden llevar código**: el validador rechaza scripts y manejadores de eventos, también escondidos en listas u objetos anidados, y archivos fuera de la carpeta `assets/`.
- **El panel no se deja indexar** por buscadores.

## Lo que ya está en la base de datos real desde la migración 3

Probado sobre PostgreSQL. Falta la parte de la API, que llega con las entregas de la fase 1.

- **La aplicación no puede leer contraseñas, ni el secreto del doble paso, ni las claves de sesión**, ni crear personas por su cuenta. Se entra por cuatro funciones de acceso.
- **Una sesión deja de valer** al caducar, al cerrarla o al desactivar a la persona.
- **Cada persona ve solo a quienes comparten su organización**, y solo puede cambiar su propio nombre.
- **Ninguna referencia puede cruzar** de una organización a otra ni de una tienda a otra.
- **Nunca se guarda una tarjeta**: solo la referencia del proveedor y los cuatro últimos números. Quien compra paga siempre en la página del proveedor.
- **Los archivos de cada organización van en su carpeta**; la base de datos rechaza apuntar uno en la carpeta de otra.
- **Facturas, movimientos de existencias y permisos de clientes** solo se pueden añadir.
- **Códigos de tarjetas regalo, claves de la API, enlaces de un solo uso y sesiones**: se guarda su huella, nunca el valor.
- **La API**: solo es pública la tienda, la entrada, el estado y el aviso de pagos (con firma); todo lo que mueve dinero exige una clave que impide repetirlo.

## Pago en línea (entrega 2.2b, construida y probada contra simuladores)

- **Las claves de Stripe, Redsys y GoCardless** se guardan cifradas (AES-256-GCM con una clave sacada del secreto del servidor) y nunca vuelven a la pantalla ni salen en el registro de actividad. La base de datos rechaza guardarlas sin cifrar. De lo que no es secreto (número de comercio, terminal, entorno) sí se enseña lo puesto.
- **Ningún pedido se da por pagado por la vuelta de quien compra**: solo por el aviso firmado del proveedor o preguntándole a él. La firma se comprueba con el secreto de la tienda antes de tocar nada: Stripe (HMAC SHA-256 con la hora, y se descartan los de más de 5 minutos), Redsys (HMAC SHA-256 con la clave diversificada por pedido, y además tiene que ser del mismo comercio y terminal) y GoCardless (HMAC SHA-256 del cuerpo). Un aviso sin firma válida no se guarda.
- **Cada aviso se atiende una vez**, aunque llegue repetido o dos a la vez. De él se guarda lo justo (tipo, referencias y resultado), sin datos de quien compra.
- **Si el importe cobrado no cuadra** con el pedido, no se da por pagado.
- **Pagar dos veces** queda a la vista como «cobrado de más» y se devuelve con un botón; cada intento nuevo cierra el anterior en el proveedor.
- **Las devoluciones** las hace el proveedor con una clave que evita hacerlas dos veces si se repite la petición; si el proveedor no la hace, no se apunta nada.
- **Los avisos entran por la tienda pública**, que los pasa a la API tal cual: la API no tiene que estar abierta a internet.
- **El enlace del pedido no se filtra** a la página de pago: las páginas de ir a pagar y del pedido no mandan la dirección de donde se viene.
- **Lo que no se ha podido probar:** contra Stripe, Redsys y GoCardless de verdad. Se ha probado contra simuladores hechos según su documentación pública; la firma de Redsys, además, contra una calculada aparte con OpenSSL.

## Entrada al programa (entrega 1.2, construida y probada)

- Contraseñas con cifrado lento (scrypt) y sal propia; mínimo 10 caracteres y se rechazan las más usadas.
- La clave de sesión va en una cookie `HttpOnly` y `SameSite=Lax` (y `Secure` cuando el panel va por https). En la base de datos solo queda su huella.
- Todo cambio exige un sello que una web ajena no puede conocer.
- Límite de intentos por dirección de internet y por correo; si la memoria rápida (Redis) no responde, no se deja entrar.
- Doble paso con códigos de 30 segundos (RFC 6238). El secreto se guarda cifrado (AES-256-GCM) y un código usado no vale otra vez.
- Enlaces de un solo uso: se guarda su huella, valen una hora y pedir otro anula el anterior.
- Al cambiar o restablecer la contraseña se cierran las demás sesiones.
- La instalación inicial exige un código que solo conoce quien arranca ZOCO.
- Ninguna dirección de la API queda abierta por olvido: la que no declara quién puede usarla exige haber entrado.
- Los errores no enseñan nada del interior; llevan un código para localizarlos en el registro.
- Cada entrada fallida, cambio de contraseña y cambio del doble paso queda apuntado como suceso de seguridad.

**Para salir a internet (entrega 8.1, hecha):**

- Delante va Caddy, que pone el https, lleva a https a quien entra sin él, dice al navegador que solo se entra así durante un año y fija la dirección de quien llama. La API solo se cree esa dirección si viene del propio servidor.
- La API, el panel, las tiendas, PostgreSQL y Redis escuchan solo en `127.0.0.1`. Con `ZOCO_ESCUCHA=127.0.0.1` la API no acepta nada de fuera aunque no hubiera cortafuegos.
- Todas las pantallas del panel llevan su política de contenido: todo sale del propio panel (`default-src 'self'`), nadie lo enmarca (`frame-ancestors 'none'` y `X-Frame-Options: DENY`), no envía formularios fuera, solo habla con su propia dirección y solo puede enmarcar las tiendas. Además, `nosniff`, `Referrer-Policy` y sin cámara, micrófono ni ubicación.
- Los ajustes con las claves (`/etc/zoco/zoco.env`) solo los leen el administrador y el usuario del programa. Las copias de seguridad, solo el administrador.

**Pendiente (8.2):** quitar del panel los programas en línea (`'unsafe-inline'`, que hoy necesita Next.js) con un sello por petición, y una auditoría de seguridad hecha por alguien de fuera.

## Archivos y descargas (entrega 1.5b, construida y probada)

- Lo que se sube se comprueba mirando su contenido mientras llega, no por su nombre ni por lo que diga el navegador. Nunca se aceptan programas (Windows, Linux, Mac, guiones), ni disfrazados; tampoco SVG ni HTML.
- Tope de tamaño (15 MB por foto, 500 MB por archivo de descarga). Si llega más de lo anunciado o llega a medias, se corta y no se guarda nada.
- La dirección interna de cada archivo la pone ZOCO (organización, tienda y un identificador al azar); la base de datos rechaza cualquier otra. En la carpeta del servidor, los archivos solo los puede leer el programa.
- Cada archivo se sirve con su tipo real, `nosniff` y una política de contenido que no deja ejecutar nada (`sandbox`). Las descargas, siempre como archivo adjunto.
- Cada organización solo ve y usa sus archivos (probado con dos organizaciones).
- Enlaces de descarga: clave al azar de 256 bits, de la que solo se guarda la huella. Valen para su tienda, con límite de descargas y caducidad, y se anulan al cancelar o devolver el dinero. La descarga sin entrar pasa por una operación de la base de datos con su propio usuario (`zoco_descargas`), que solo puede leer los enlaces y sumar descargas.

## Exportar datos (entrega 1.9a, construida y probada)

- Exportar exige el permiso «Exportar datos de clientes», solo da datos de la propia organización y queda apuntado quién exportó qué y cuántas filas.
- Ninguna celda de texto empieza por =, +, -, @ ni tabulador (se le pone un apóstrofo): una fórmula escrita en un nombre no se ejecuta al abrir el archivo en Excel.
- El archivo se puede descargar durante 7 días; después, la API responde que ha caducado.

## Lo que ve el público (entrega 2.1, construida y probada)

- La parte pública de la API no pide entrar y solo lee. Cada petición pasa primero por una operación de la base de datos con su propio usuario (`zoco_escaparate`), que solo puede leer el identificador, la organización, el estado y si está borrada de cada tienda, y responde si está publicada. Solo entonces se leen sus datos, limitados a esa organización.
- Una tienda sin publicar, archivada, borrada o de otra organización responde «no encontrada», igual que una que no existe. Las direcciones mal escritas también.
- Nunca salen costes, referencias internas, existencias exactas, el pago de prueba ni datos de otra tienda (probado buscando esos datos en las respuestas).
- Límite de peticiones propio por dirección de internet (900 por minuto), aparte del de entrar.
- Las fotos públicas solo son las de productos a la venta; una foto de un borrador o de otra tienda no se ve aunque se conozca su dirección.

## Carrito y compra (entrega 2.2, construida y probada)

- El carrito y el enlace del pedido se abren con una clave al azar de 256 bits; de ella solo se guarda la huella. Una clave inventada, mal escrita, de otra tienda o de un carrito ya pagado responde «no encontrado».
- Nada de esto lo guarda ningún intermediario (`no-store`).
- Comprar tiene su propio límite por dirección de internet (10 cada 10 minutos); cambiar el carrito, otro (120 por minuto).
- El precio, los impuestos y el envío se calculan siempre en el servidor con los datos de ahora; lo que mande el navegador como precio no se usa.
- Lo que ve quien compra no lleva costes, referencias internas ni datos de otros pedidos (probado buscando esos datos en las respuestas).
- Dos compras a la vez por lo último que queda: una sale y la otra no; dos compras a la vez con el mismo correo crean un solo cliente (probado).

## La tienda pública (entrega 2.3, construida y probada)

- La tienda solo habla con la API pública y siempre desde su servidor. La clave de la cesta va en una cookie que el navegador no puede leer (`HttpOnly`, `SameSite=Lax`, cifrada si la tienda va por https).
- Los cambios (añadir, cambiar la cesta, hacer el pedido) son acciones del servidor de Next.js, que rechazan las peticiones que llegan desde otra web.
- La página del pedido lleva su clave en la dirección: no se indexa y no se pasa a otras webs al salir de ella (`Referrer-Policy: no-referrer`).
- Cabeceras en todas las páginas: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin` y sin cámara, micrófono ni ubicación.
- Lo que se escribe en la plantilla o en los datos de la tienda se pinta siempre como texto, nunca como código.

## Aspecto, páginas, menús y vista previa (entrega 2.5, construida y probada)

- Las páginas propias solo admiten bloques de título y texto; se pintan siempre como texto, nunca como código. Sus versiones no se pueden cambiar ni borrar ni siquiera desde la base de datos con el usuario de la aplicación.
- Los enlaces de los menús solo llevan a cosas de la propia tienda o a direcciones con https; la API y la base de datos rechazan `javascript:`, `http://` y `//otra-web`. Los de fuera se abren aparte con `noopener noreferrer`.
- La vista previa de una tienda sin publicar va con una clave firmada con el secreto de la instalación (HMAC-SHA256), atada a esa tienda y con caducidad de 7 días. No se guarda en ningún sitio; se anulan todas de golpe apuntando desde cuándo valen. Lo que se sirve con ella sale con `Cache-Control: private, no-store`, la tienda pide a los buscadores que no la guarden, y no se puede comprar.
- La clave viaja en una cookie que solo lee el servidor de la tienda, y solo se tiene en cuenta en lo público de la tienda: el resto de la API la ignora.

## Descuentos y cupones (entrega 2.8, construida y probada)

- Probar códigos tiene tope de intentos por dirección (15 cada diez minutos, aparte del de pagar), y un código que no existe responde igual que uno de otra tienda.
- Al crear el pedido se bloquean el descuento y su cupón mientras se comprueban y se cuentan sus usos: dos compras a la vez no pueden pasarse del límite.
- Lo que ahorra cada pedido queda apuntado y no se puede cambiar ni borrar con el usuario de la aplicación.

## Dominios propios (entrega 2.7, construida y probada sin internet)

- Un dominio solo cuenta cuando su DNS tiene el TXT con la clave que da ZOCO y apunta a este servidor. Sin eso, ni se pinta la tienda en él ni se pide certificado.
- La tienda pública quita la cabecera interna que marca el dominio propio antes de añadir la suya: nadie puede fingirla desde fuera.
- La pregunta del servidor web antes de pedir un certificado (`/api/v1/storefront/domains/tls-allowed`) solo dice sí para dominios comprobados de tiendas publicadas.

## Cuentas de cliente (entrega 2.12, construida y probada)

- Los códigos para entrar son de 6 cifras, caducan a los 10 minutos y valen una vez; con 5 fallos se anulan. De cada código se guarda una huella firmada con el secreto de la instalación (HMAC), así que aunque se leyera la base de datos no se podrían probar todos.
- Como mucho 5 códigos por hora y correo, y un tope de intentos por dirección para pedir códigos y entrar.
- Ni pedir un código ni entrar con contraseña dicen si un correo es cliente. La contraseña se compara siempre (con una falsa si la cuenta no existe) para tardar lo mismo.
- La sesión es de una tienda, dura 30 días, se guarda solo como huella y viaja en una cookie que solo lee el servidor de la tienda; esa cookie solo se pasa a la API en las direcciones de la cuenta. Cambiar la contraseña cierra las demás sesiones.
- Un cliente solo ve sus pedidos y sus descargas; los de otro responden «no existe».

## Traducciones e IA (entrega 2.11, construida y probada contra un simulador)

- La clave de la IA (Anthropic) vive solo en los ajustes del servidor (`/etc/zoco/zoco.env`, que solo lee el usuario de ZOCO). No se guarda en la base de datos ni vuelve nunca a la pantalla: el panel solo sabe si está conectada y con qué modelo.
- A la IA se le mandan los textos que se traducen, numerados, y el nombre de la tienda. No se le mandan identificadores, ni datos de clientes, ni pedidos, ni precios.
- Lo que devuelve la IA es un dato más, no una orden: se guarda como texto, se enseña escapado como cualquier otro texto, y no se ve en la tienda hasta que una persona lo da por bueno. Una respuesta vacía, que no es texto o desmedida para lo que se pidió se descarta.
- Traducir pide el permiso de gestionar la tienda; ver las traducciones, el de verla. Cada organización ve solo las suyas (la base de datos lo impide por su cuenta, como en el resto de tablas).
- El idioma en el que se ve la tienda lo pone la propia aplicación de la tienda a partir de la dirección: una cabecera con ese nombre que llegue de fuera se descarta. Solo vale un idioma que la tienda tenga.
- Los avisos de error traducidos salen de una lista cerrada; lo que va en sus huecos (el nombre de un producto, una cifra) se pone tal cual, como texto.

## Actualizar desde el panel (construido y probado en el ensayo de la instalación)

- **El programa no se actualiza a sí mismo.** No es administrador del servidor. Lo único que hace es dejar un aviso: un archivo vacío, siempre con el mismo nombre, en una carpeta suya. No lleva versión, ni dirección, ni nada escrito por nadie: no hay forma de que algo que venga de la web acabe dentro de una orden.
- **Quien actualiza es el servidor**, con la misma orden que se escribe a mano (`actualizar.sh`), y siempre desde el repositorio del que se instaló ZOCO. Desde el panel no se puede elegir otro origen ni subir un archivo.
- **Solo quien administra la instalación**: la persona propietaria de la primera organización. Lo comprueba la base de datos con una función propia (migración 24), no el panel. Tiene que haber entrado con su cuenta (una clave de la API no sirve, tenga los permisos que tenga), con el doble paso hecho si lo tiene, y volver a escribir su contraseña. Los intentos de contraseña cuentan en el mismo tope que los de entrar.
- **Queda apuntado** quién lo pidió, cuándo y de qué versión a cuál, en la actividad de la organización y en los sucesos de seguridad. Si no se puede apuntar, no se pide.
- **Tope:** 12 búsquedas y 12 peticiones cada diez minutos por persona; si no se puede contar (Redis caído), no se deja.
- **Lo que el programa lee del servidor lo lee con desconfianza:** el apunte de cómo va se valida campo a campo y, si no se entiende, es como si no hubiera. Está en una carpeta que el programa puede leer pero no escribir.
- **El detalle técnico** de una actualización fallida (las últimas 40 líneas de la compilación) solo lo ve quien administra la instalación.
- **Antes de tocar nada se hace una copia**, con ZOCO ya parado. Si la versión nueva falla, se vuelve a la anterior y, si hacía falta, a los datos de esa copia.

## Quién puede tocar qué en el servidor (construido y ensayado con usuarios de verdad)

En el servidor hay dos usuarios de ZOCO, y ninguno es administrador:

- **`zoco` ejecuta el programa** (la API, el trabajador, el panel y las tiendas). Solo puede escribir en sus datos (`/var/lib/zoco`: los archivos subidos, el aviso de actualización y su copia de novedades).
- **`zoco-obra` es el dueño de la carpeta del programa** (`/opt/zoco`). Baja las versiones y las compila, y no ejecuta nada más.

Con eso, aunque alguien llegara a controlar el programa en marcha:

- **No puede cambiar el programa**: ni el código, ni lo compilado, ni los paquetes. La carpeta no es suya.
- **No puede cambiar lo que el servidor hace como administrador.** La copia de cada noche, volver a unir ZOCO a Caddy y actualizar se lanzan desde una copia de las órdenes en `/usr/local/lib/zoco`, que solo escribe el administrador. Esa copia se renueva en cada actualización, y solo si las órdenes de la versión nueva son las guardadas en git, tal cual.
- **No puede cambiar lo que el servidor apunta**: la versión instalada y cómo va cada actualización están en `/var/lib/zoco-sistema`, que el programa lee y no escribe. Ni sus ajustes, que están en `/etc/zoco`.
- **Para mirar si hay versión nueva no toca la carpeta del programa**: baja las novedades a una copia aparte del repositorio, en sus datos. Nadie más usa esa copia; quien actualiza es el servidor, que baja la versión por su cuenta.

Lo comprueba el ensayo de la instalación con dos usuarios de verdad: quien ejecuta no encuentra ni un solo archivo en el que pueda escribir en la carpeta del programa, en las órdenes del administrador, en lo que apunta el servidor ni en los ajustes; y después de usar la tienda y el panel enteros, ningún servicio se ha quejado de no poder escribir.

**Lo que queda, y por qué:** las migraciones de la base de datos se aplican como administrador de PostgreSQL (crean usuarios internos, y eso solo lo puede hacer él) con la herramienta que está en la carpeta del programa. Esa carpeta ya no la puede tocar el programa en marcha, pero sí lo que se ejecuta al compilar: los paquetes de los que depende ZOCO. Es la misma confianza que se le da al repositorio y a su lista cerrada de paquetes (`pnpm-lock.yaml`, con la huella de cada uno).

## Medición de visitas (entrega 3.2, construida y probada)

- **Sin cookies y sin datos personales.** La tienda avisa a la API de cada página vista; la API calcula una huella con el día, la tienda, la dirección de internet y el navegador, mezclados con el secreto de la instalación, y guarda solo la huella. Ni la dirección ni el navegador se guardan, y la huella cambia cada día y en cada tienda: no sirve para seguir a nadie.
- **A quién no se cuenta:** robots y navegadores automáticos, quien tiene puesto en su navegador que no se le siga (DNT o GPC), las vistas previas y las tiendas sin publicar.
- **De dónde viene** quien entra solo queda el nombre del sitio (`google.com`), nunca la dirección completa ni lo que buscó.
- **El aviso responde siempre lo mismo** (204), se haya contado o no, y tiene el tope de peticiones del escaparate.
- **Quién ve las cifras:** quien tiene el permiso «ver la analítica», y solo las de las tiendas a las que llega. Comprobado con sesión y con clave de la API.
- **Límite conocido:** las visitas no son un dato contable. Alguien que se lo proponga puede inflarlas desde su conexión cambiando de navegador, hasta donde le deje el tope de peticiones. Las ventas y el margen no dependen de eso: salen de los pedidos cobrados.
- **Comprobado con un navegador de verdad:** entrar en la tienda no deja ninguna cookie ni guarda nada en el navegador, y en las cifras no aparece ni la dirección ni el navegador de quien entró.

## Importar plantillas (entrega 4.2, construida y probada)

- **Nada de lo importado se ejecuta, se guarda ni se sirve.** De un ZIP solo se leen archivos de datos y de texto concretos (los ajustes y la portada de un tema, hojas de estilo, la primera página). El Liquid, el JavaScript y el HTML no se interpretan: de las páginas se saca texto plano y de las hojas de estilo, colores y nombres de letras.
- **Lo que sale es siempre un aspecto de ZOCO** y pasa por las mismas reglas que el de cualquier tema: una lista cerrada de campos, colores con forma de color, letras de la lista de ZOCO y secciones de los tipos que existen. Un archivo que traiga cualquier otra cosa (una sección de «código», una hoja de estilo propia) se rechaza entero.
- **Los textos se limpian**: sin etiquetas, sin código de plantilla y sin los signos `<` y `>`. Además, el panel y la tienda nunca los pintan como HTML.
- **El ZIP no se abre a ciegas**: como mucho 20 MB, 8.000 entradas y 150 MB una vez abierto; solo se descomprimen los archivos que se van a leer y ninguno de más de 1 MB. Nada se escribe en el disco, así que una ruta maliciosa dentro del ZIP no puede salirse de ningún sitio.
- **El archivo se lee con tope** aunque la petición diga otro tamaño, y la dirección solo admite el archivo tal cual (ni formularios ni JSON).
- **Fotos y enlaces de fuera no se traen**: al importar una plantilla, ZOCO no descarga nada de las direcciones que haya dentro del archivo. (Las fotos de producto de una tienda que se trae sí, con las reglas del apartado siguiente.)
- **Derechos**: no se importa sin marcar que se tiene derecho a usar la plantilla; queda apuntado quién la importó, de qué archivo y con qué licencia. Las plantillas son solo de su organización.
- **El archivo que se descarga** lleva solo el aspecto: ningún identificador, correo ni dato de la organización o de sus tiendas.
- **Ver un tema guardado en la tienda** solo es posible con una clave de vista previa que valga: sin ella, pedir otro tema no tiene efecto, y nunca se enseña un tema de otra tienda.

## Traer fotos de otra tienda (entrega 4.3, construida y probada)

Es el único sitio donde ZOCO descarga algo de una dirección que viene escrita en un archivo. Por eso:

- **Solo si se pide.** La casilla sale en la revisión de la importación y la decide quien importa. Hace falta el permiso de importar y el de la tienda.
- **Solo direcciones públicas de internet**, por http o https. Antes de conectar se mira a qué dirección de verdad lleva el nombre, y se conecta a esa misma (no se vuelve a preguntar). Las direcciones del propio servidor, de redes privadas, de enlace local y las reservadas se rechazan, también las escritas de formas raras.
- **Cada redirección se vuelve a comprobar**, y como mucho son tres.
- **Topes**: 15 MB y 20 segundos por foto, 8 fotos por producto y 4.000 por importación. Solo se traen para productos que no tienen ninguna.
- **No se manda nada nuestro**: ni cookies, ni claves, ni cabeceras con datos de la tienda. Las direcciones con usuario y contraseña dentro se rechazan.
- **Lo que llega se trata como una foto subida a mano**: tiene que ser una imagen de las admitidas, se comprueba por su contenido y no por su nombre, y pasa por el mismo almacén de archivos.
- **Una foto que no se puede traer no para la importación**: se apunta en la fila, con la dirección y el motivo, y el producto queda creado sin ella.
- `ZOCO_FOTOS_DE_PRUEBA` es un interruptor solo para las pruebas (deja pedir fotos a un servidor de la misma máquina). En producción no hace nada aunque esté puesto, y hay una prueba que lo comprueba.

Los archivos de WooCommerce y de PrestaShop se leen como datos y pasan por las mismas validaciones que el CSV de ZOCO: ninguno ejecuta nada ni se guarda tal cual.

## La IA (entrega 5.1, construida y probada con una IA de mentira)

- **La IA no tiene acceso a la base de datos.** Solo puede usar una lista cerrada de herramientas. Cada una llama al mismo servicio que el panel, con la identidad de la persona que pregunta: se aplican sus permisos, sus tiendas y la separación entre organizaciones. Una herramienta que el agente no tiene no se ejecuta aunque la IA la pida.
- **Ninguna herramienta cambia nada.** Las de «proponer» guardan una propuesta. El cambio lo hace una persona al aprobarla, con sus propios permisos, por el servicio de siempre; lo guardado se valida otra vez y, si el dato cambió entretanto, no se aplica.
- **Datos que no salen**: a la IA no le llegan nombres, correos, direcciones ni teléfonos de clientes, ni claves de pago, ni contraseñas. Hay una prueba que hace una compra con datos de una clienta y comprueba que ninguno aparece en lo que se manda.
- **Instrucciones escondidas en los datos**: lo que la IA lee de la tienda va siempre como resultado de una herramienta, nunca en sus instrucciones. Los nombres que sí van en las instrucciones se limpian de saltos de línea. Y si aun así la engañaran, lo más que puede hacer es dejar una propuesta que una persona tiene que aprobar viendo el antes y el después.
- **La pantalla desde la que se pregunta** solo sirve para decirle a la IA dónde está la persona. La tienda y el producto que salen de ella solo se aceptan si son de quien pregunta.
- **Frenos duros**: parada general, tope de gasto al mes, y por pregunta 8 vueltas, 12 herramientas y 150 segundos. Una pregunta a la vez por persona y 30 cada diez minutos. Se comprueban en el programa antes de cada vuelta.
- **La clave de Anthropic** vive en el archivo de ajustes del servidor y nunca vuelve al panel. Si Anthropic la rechaza, se dice sin enseñarla.
- **Lo que contesta la IA nunca se pinta como HTML**: el panel solo entiende párrafos, listas y negritas.
- **Quién**: preguntar y decidir sobre propuestas pide el permiso `ia.usar`; parar la IA, cambiar el tope o los agentes, `ia.gestionar`. Cada persona ve sus preguntas; quien lleva la IA, las de todos. Un programa con una clave de la API no puede preguntar ni aprobar.
- **Memoria** (entrega 5.2): son notas de la organización, visibles y borrables en Configuración › IA. Van con cada pregunta después de las reglas y dichas como notas, en una sola línea cada una. Solo las escribe a mano quien lleva la IA; la IA apunta lo que la persona le dice, y tiene tope (200 notas de 500 letras). Quien lleva una sola tienda no ve las notas de otra.
- **Encargos a especialistas** (entrega 5.2): el especialista trabaja con la identidad de quien preguntó, con sus propias herramientas y ninguna más, sin la conversación y sin poder encargar a otros. Su gasto cuenta en el mismo tope y parar la pregunta lo para.
- **Aspecto por IA** (entrega 5.2): lo propuesto pasa por las mismas comprobaciones que un tema hecho a mano, antes de ser propuesta y otra vez al aprobarla. Aprobar no cambia lo que ve el público: deja un tema sin activar.
- **No probado**: una clave de verdad. Lo comprobado es el comportamiento de ZOCO ante lo que la IA pide y contesta, con un simulador.

## Lo que entra en cada fase

| Fase | Medida |
| --- | --- |
| 1 | Contraseñas con cifrado lento, sesión en cookie protegida, límite de intentos, doble paso con código, permisos comprobados en el servidor, protección contra peticiones falsas |
| 1 | Pagos solo con proveedor externo: nunca se guardan tarjetas ni códigos de seguridad |
| 2 | Código a medida de las tiendas ejecutado en un entorno aislado |
| 4 | Importación de plantillas en un entorno aislado: bombas ZIP, rutas tramposas, scripts y dependencias sospechosas |
| 5 | Agentes solo con herramientas autorizadas; el contenido de webs y archivos se trata como datos, nunca como órdenes |
| 6 | Motor de límites: gasto, cambios de precio, frecuencia, aprobaciones, marcha atrás y botón de parada |
| 8 | Auditoría de seguridad completa, copias cifradas fuera del servidor y restauración probada |

## Normativa que se tiene en cuenta

RGPD y LOPDGDD (datos personales), LSSI-CE (comercio electrónico y cookies), normativa de consumo, PCI DSS (pagos, delegando en el proveedor), Reglamento europeo de IA donde aplique y WCAG 2.2 AA como objetivo de accesibilidad. Los textos legales los revisa un asesor antes de vender (fase 8).
