# Sistema de plantillas

ZOCO tiene su propio formato de plantillas. No depende de Shopify ni de ninguna otra plataforma: todo lo que se importe o se genere con IA acaba convertido a este formato.

## Cómo es una plantilla

Un archivo JSON con esta estructura:

```
plantilla
├── metadata        nombre, autor, licencia, versión, origen (propia, importada o IA)
├── compatibility   versión mínima de ZOCO
├── designTokens    colores, tipografías, radios y espaciado
├── theme           ajustes generales
├── assets          lista de archivos (imágenes, vídeos, fuentes), siempre dentro de assets/
├── navigation      menú principal y pie
├── pages           páginas → secciones → componentes
└── seo             ajustes generales para buscadores
```

Cada sección y cada componente tiene un tipo, unas propiedades, y opcionalmente:

- **binding**: de dónde saca los datos (el producto o la colección de la página, o uno fijo).
- **responsive**: propiedades que cambian en móvil o tableta.

El ejemplo completo está en `packages/template-core/ejemplos/plantilla-minima.json` y el esquema formal en `packages/template-core/esquema/plantilla-v1.schema.json`.

## Qué comprueba el validador

- Que la estructura y los tipos son correctos, y que no hay campos desconocidos.
- Que la versión del formato es 1.x.
- Que hay exactamente una página de inicio.
- Que no se repiten identificadores ni rutas.
- Que los enlaces del menú llevan a una página de la plantilla o a una dirección https.
- Que los archivos que se usan están en la lista.
- Que no hay código en ninguna propiedad.
- Que los enlaces de datos tienen sentido (no se puede pedir «el producto de la página» en una página que no es de producto).
- Que están los tres colores obligatorios: fondo, texto y acento.

Los mensajes de error salen en español e indican dónde está el fallo.

## Versiones

- `formatVersion` es la versión del formato (ahora 1.0). Un cambio que rompa plantillas antiguas sube a 2.0 y lleva su conversor.
- `metadata.version` es la versión de cada plantilla (1.0.0, 1.1.0…).

## El motor (entrega 2.3)

La aplicación de las tiendas (`apps/tienda`) pinta una plantilla así:

- Cada página de la tienda busca su página en la plantilla (inicio, colección, categoría, producto, cesta, pago, pedido, aviso legal, privacidad) y pinta sus secciones en el orden que dice la plantilla.
- Cada tipo de sección tiene su pieza en `componentes/secciones/index.tsx`. Una sección de un tipo que la tienda no conoce no se pinta, y una prueba comprueba que todas las de la plantilla tienen la suya.
- Los datos salen siempre de la tienda real (productos, categorías, envíos, formas de pago, datos de quien vende). Si una sección no tiene datos (sin categorías, sin descripción), no se pinta, en lugar de enseñar un texto de ejemplo.
- Los colores de la plantilla se convierten en variables de CSS. El color de la marca de la tienda sustituye al acento solo si se lee bien con letra blanca encima.
- Tipos de sección que entiende: `heroe`, `intro`, `categorias`, `rejilla-productos`, `promesa`, `coleccion`, `ficha-producto` (con `galeria`, `precio`, `opciones`, `boton-compra`, `garantias` y `detalles`), `relacionados`, `cesta`, `pago`, `pedido`, `texto-legal` y `no-encontrada`.

- En la portada que monta cada tienda con el constructor visual hay además, desde la versión 0.10.0, tres secciones que se tocan: `comparador` (tabla de dos a cuatro opciones; en el móvil, una cada vez), `visor` (pestañas con foto y texto) y `test` (preguntas que recomiendan una opción: gana el resultado más alto de los elegidos). El comparador y el visor no llevan código en el navegador: van con botones de radio y CSS.
- Desde la 0.10.4 hay una más de esa familia: `cifras` (de dos a cuatro números enteros con su rótulo, que cuentan desde cero al llegar a ellos).
- En los textos que escribe la tienda, lo que va entre dos asteriscos dobles (`**así**`) sale en negrita. Es lo único que se entiende; el resto se pinta como texto.
- El tema puede pedir `espaciado: "amplio"` (más aire entre secciones y a los lados), y una rejilla de productos puede recomendar uno (`recomendado`, por su posición, y `etiqueta`). Una rejilla de tres productos justos va en una fila también en el móvil.

Las ocho plantillas de la maqueta tienen motor desde la entrega 2.4 (`apps/tienda/plantillas/*.json`): Lujo sereno, Vende rápido, Gran catálogo, Moda editorial, Imagen y movimiento, Belleza, Tecnología y Alegre y de barrio. Todas comparten las piezas de `app/base.css`; cada una cambia su carácter con:

- sus colores y sus letras (`designTokens`), que el motor convierte en variables de CSS;
- sus esquinas (`designTokens.radius`: tarjeta, botón, control y foto);
- unos pocos ajustes de estilo en `theme.estilo` (mayúsculas y peso de los botones y de la marca, por ejemplo), de una lista cerrada y con valores comprobados;
- su propio archivo de estilo en `app/plantillas/<plantilla>.css`, donde cada regla va dentro de su clase (`.p-belleza …`). Una prueba lo comprueba.

Cada tienda elige su plantilla en el apartado «Aspecto» del panel (se guarda como su tema activo). Ajustar colores y textos de cada tienda llega con la entrega 2.5.

## La biblioteca de plantillas (entregas 4.1 y 4.2)

En el panel, «Plantillas» es la biblioteca de la organización.

- **Qué es una plantilla de la biblioteca:** un aspecto guardado con nombre. Es una de las ocho plantillas de serie más lo que se ha cambiado sobre ella con el constructor visual: colores, letras, botones, animaciones y la portada sección a sección.
- **Qué no lleva:** nada que sea de una tienda concreta. Ni el logotipo, ni las fotos, ni las categorías a las que apuntan los productos. Una sección que no existe sin su foto (el banner) no se guarda, y se dice.
- **Cómo se hace una:** desde el apartado «Aspecto» de una tienda («Guardar como plantilla»), desde «Plantillas» («Nueva plantilla») o importando un archivo.
- **Cómo se edita:** se pone en una tienda, se ajusta allí con el constructor visual y se guarda como **versión nueva**. Las versiones no se cambian; se puede volver a cualquiera (se guarda otra igual) y se conservan las últimas 50.
- **Cómo se usa:** «Usar en tiendas» la pone como un tema guardado en cada tienda elegida. No cambia lo que ve el público salvo que se pida activarla. Si la tienda ya la tenía, se actualiza conservando su logotipo y sus fotos. Cada tienda lleva su versión hasta que se le pone la nueva.
- **Cómo se ve antes de activarla:** «Ver cómo queda» abre la tienda con ese tema puesto, con el enlace privado de vista previa. El público sigue viendo el suyo.
- **Quién:** la cambia quien tiene permiso de diseño y llega a todas las tiendas. Quien lleva una sola tienda la ve y la usa en la suya.

### Importar

Se importa un archivo de hasta 20 MB. De él solo se **leen datos**: nada se ejecuta, se guarda ni se sirve.

| Archivo | Qué se lee | Qué sale |
| --- | --- | --- |
| Plantilla de ZOCO (`.json`, o un ZIP con `plantilla.json`) | El aspecto entero | La misma plantilla |
| Tema de Shopify en ZIP | `config/settings_data.json` (colores, letras, botones) y `templates/index.json` (las secciones de la portada y sus textos) | Colores, letras parecidas, botones y las secciones que ZOCO tiene: portada con foto, presentación, productos, categorías, texto con foto, preguntas y garantías |
| Web en HTML, o proyecto React o Next.js, en ZIP | Sus hojas de estilo (y los colores con nombre de Tailwind) y el titular de la primera página | Colores, letras parecidas, forma de los botones y el titular |

- Lo que sale pasa por las mismas reglas que cualquier tema: colores que se lean, letras de la lista de ZOCO, secciones de los tipos que existen. Si un color no se lee, se ajusta lo justo y se dice.
- Lo que no tiene sitio en ZOCO (un boletín, un vídeo, una sección hecha a medida) no se trae, y el informe dice cuáles.
- **No se convierte código:** ni Liquid, ni React, ni JavaScript. ZOCO pinta siempre con sus propias piezas. Lo que se convierte es el aspecto.
- **Derechos:** quien importa tiene que marcar que tiene derecho a usar esa plantilla, y puede apuntar de dónde es. Las plantillas importadas son solo de su organización: ZOCO no las reparte.
- Cada plantilla importada guarda su informe: qué se ha traído y qué se ha quedado fuera.

### Exportar

«Descargar» da la plantilla en un archivo `.plantilla-zoco.json` con su nombre, su plantilla de serie y su aspecto. No lleva fotos ni ningún dato de la organización o de sus tiendas. Sirve para guardarla o para llevarla a otro ZOCO.

## Lo que viene

| Fase | Qué se añade |
| --- | --- |
| 2 | El motor que pinta una plantilla, el catálogo de tipos de sección y componente, y el constructor visual |
| 4 | Hecho: biblioteca, importadores, conversión del aspecto, versiones y asignación a tiendas (ver arriba) |
| 5 | Agente de plantillas: analiza, adapta y mejora, con vista de antes y después |
