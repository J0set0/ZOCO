# Sistema de diseño

El aspecto de ZOCO es la réplica de la imagen de referencia que envió quien dirige el proyecto: menú lateral oscuro, fondo claro, tarjetas blancas y acento violeta. La maqueta navegable (`docs/maqueta/index.html`) es el modelo; el panel real (`apps/admin`) usa las mismas reglas de estilo.

## Colores

Medidos sobre la imagen de referencia. Los verdes se oscurecieron un punto para que el texto se lea bien.

| Uso | Color |
| --- | --- |
| Menú lateral | `#18182A` |
| Fondo | `#F6F6FC` |
| Tarjetas | `#FFFFFF` |
| Texto | `#0B0B18`; secundario `#34344E`; apagado `#5A5A78` |
| Acento | `#5A48EA`, con degradado desde `#735BF2` |
| Acento suave | `#EAE4FC` |
| Bien / aviso / error / información | `#0E8345` / `#A8500A` / `#B3261E` / `#1D4ED8`, cada uno con su fondo suave |
| Series de los gráficos | violeta `#7842F6`, azul `#188AF0`, verde `#0CC660`, rosa `#F65ABA` |

## Tipografías

Plus Jakarta Sans para títulos y cifras; Inter para el resto. En el panel real van dentro del propio programa: no se pide nada a Google.

## Medidas

- Espaciado: 4, 8, 12, 16, 24, 32 y 48 px.
- Texto: 12,5, 15 y 17 px; campos de formulario a 16 px en móvil para que el iPhone no amplíe la pantalla.
- Todo lo que se toca mide al menos 44 px.
- Radio de las tarjetas: 18 px; de los controles: 12 px.

## Piezas

Las pantallas se montan solo con estas piezas. Un fallo de una pieza se arregla en la pieza, no en una pantalla. En el panel real están en `apps/admin/componentes` y se ven todas juntas en la dirección `/muestra`.

| Pieza | Qué trae resuelto |
| --- | --- |
| Armazón | Menú lateral de toda la altura en ordenador; barra inferior en móvil que no tapa el final de la página |
| Cabecera | Título, subtítulo y acciones; en móvil lleva la marca |
| Botón | Principal (uno por pantalla), secundario, suave, mini y desactivado; una sola línea |
| Tarjeta | Mismo relleno en todas; el contenido largo parte línea |
| Cifra | El número y su unidad no se separan; la variación va con texto además de color |
| Lista y fila | Título largo con puntos suspensivos; lo de la derecha no se encoge |
| Tabla | Solo en ordenador; en móvil pasa a lista. Las cabeceras no parten línea |
| Píldora de estado | Siempre con texto; nunca solo color. Solo textos cortos y fijos («Se descarga», «Activo»): un nombre que escribe alguien (un archivo, un cliente) nunca va en una píldora, porque no parte línea y se sale en el móvil; va en la línea de detalle, que se corta con puntos suspensivos |
| Campo | Etiqueta siempre visible; el error va debajo |
| Aviso (alerta) | Error, aviso, bien e información, cada uno con su color y su propio icono; dice qué pasa y qué hacer |
| Elección rápida | Para escoger entre dos o tres cosas sin desplegable («Todo el pedido» o «Solo una parte»); la elegida se distingue por su fondo, no solo por el color del texto |
| Pestañas | Se desplazan dentro de su caja sin desbordar la página |
| Interruptor | Con nombre para lectores de pantalla |
| Hoja emergente | Desde abajo en móvil, centrada en ordenador; se cierra tocando fuera o con Escape |
| Aviso breve | Sobre la barra inferior, sin taparla |
| Gráfico de áreas | Con cero datos enseña un estado vacío, no un gráfico roto |
| Estado vacío | Dice qué aparecerá y, si se puede, ofrece crear lo primero |
| Asistente de IA | En ordenador se abre desde el menú lateral; en móvil, desde un botón sobre la barra. Propone y espera el visto bueno. De momento solo en la maqueta |

## Tamaños de pantalla

| Ancho | Qué cambia |
| --- | --- |
| Menos de 1.000 px | Barra inferior, una columna, tablas como listas |
| De 1.000 a 1.299 px | Menú lateral; contenido en una columna; cifras de dos en dos |
| 1.300 px o más | Dos columnas y cuatro cifras en fila |
| 1.500 px o más | Al abrir el asistente, el contenido se aparta en lugar de quedar tapado |

## Control de diseño

Antes de dar por buena una pantalla se mide con un navegador en 360, 390, 768, 1.100 y 1.440 px (`scripts/control-diseno.py`) y se miran las capturas una a una: el medidor no ve, por ejemplo, un texto que parte letra a letra. Los fallos que se escapan se apuntan en el registro de avance y, si hace falta, se añade la comprobación.

## Tema oscuro

El documento maestro pide tema claro y oscuro. La imagen de referencia es clara y es lo que se ha construido. El tema oscuro no está hecho: queda para la fase 8, cuando el panel esté completo, para no mantener dos aspectos mientras las pantallas cambian.
