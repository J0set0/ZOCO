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

Las ocho plantillas de la maqueta tienen motor desde la entrega 2.4 (`apps/tienda/plantillas/*.json`): Lujo sereno, Vende rápido, Gran catálogo, Moda editorial, Imagen y movimiento, Belleza, Tecnología y Alegre y de barrio. Todas comparten las piezas de `app/base.css`; cada una cambia su carácter con:

- sus colores y sus letras (`designTokens`), que el motor convierte en variables de CSS;
- sus esquinas (`designTokens.radius`: tarjeta, botón, control y foto);
- unos pocos ajustes de estilo en `theme.estilo` (mayúsculas y peso de los botones y de la marca, por ejemplo), de una lista cerrada y con valores comprobados;
- su propio archivo de estilo en `app/plantillas/<plantilla>.css`, donde cada regla va dentro de su clase (`.p-belleza …`). Una prueba lo comprueba.

Cada tienda elige su plantilla en el apartado «Aspecto» del panel (se guarda como su tema activo). Ajustar colores y textos de cada tienda llega con la entrega 2.5.

## Lo que viene

| Fase | Qué se añade |
| --- | --- |
| 2 | El motor que pinta una plantilla, el catálogo de tipos de sección y componente, y el constructor visual |
| 4 | Biblioteca, importadores (ZIP, HTML, React, Next.js, tema de Shopify, Liquid), conversión, versiones y asignación a tiendas |
| 4 | Agente de plantillas: analiza, adapta y mejora, con vista de antes y después |
