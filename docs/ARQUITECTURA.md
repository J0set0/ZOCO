# Arquitectura de ZOCO

ZOCO es un único programa ordenado por módulos (un «monolito modular»). Cada módulo tiene su carpeta y sus pruebas, y se puede separar en un servicio propio más adelante si hace falta.

## Las cuatro capas

| Capa | Qué es | Dónde vive |
| --- | --- | --- |
| Presentación | Lo que se ve: el panel y las tiendas públicas | `apps/admin` y `apps/tienda` |
| Aplicación | Las reglas del negocio: tiendas, productos, pedidos, pagos | `apps/api` |
| Inteligencia | Los agentes de IA y sus herramientas | `packages/ai-core` y `packages/ai-agents`, desde la fase 5 |
| Infraestructura | Bases de datos, colas, archivos, buscador | `docker-compose.yml` |

## Piezas que ya existen (fase 0)

- **API** (`apps/api`): NestJS. Todas las direcciones empiezan por `/api/v1`. La documentación se genera sola en `/api/docs`. De momento tiene una dirección, `/api/v1/salud`, que dice si la base de datos y las colas responden (devuelve 503 si algo falla).
- **API** (`apps/api`): cada dirección declara quién puede usarla; la que no lo declara exige haber entrado. Un guardián común reconoce la sesión, comprueba el sello contra peticiones falsas, el doble paso y los permisos, y cuenta los intentos. Los errores salen todos con la misma forma.
- **Panel** (`apps/admin`): Next.js con Tailwind. Lleva el sistema de diseño (menú lateral en ordenador, barra inferior en móvil y las piezas comunes de `componentes/`, visibles en `/muestra`). La portada muestra el estado real de los servicios; las diez secciones del menú existen con su estado vacío hasta que se conecte cada una. Si la API se cae, el panel sigue abriendo y lo dice. El asistente de IA (un panel lateral presente en todas las pantallas, que propone cambios para aprobar) está en la maqueta y llegará al panel con la fase 5.
- **Tiendas** (`apps/tienda`, desde la entrega 2.3): Next.js. Pinta cada tienda publicada con su plantilla (la primera, «Lujo sereno») y sus datos reales: portada, colección con buscador y orden, categorías, ficha de producto, cesta, hacer el pedido, el pedido con su enlace y los textos legales. Cada tienda vive en `/<número de la tienda>` hasta que lleguen los dominios propios (entrega 2.7). Solo habla con la API pública (`/storefront`), siempre desde su servidor: el navegador de quien compra no ve nunca la clave de su cesta, que va en una cookie que solo lee el servidor. La plantilla es un archivo en el formato propio de ZOCO que dice qué secciones van en cada página y con qué textos; cómo se pinta cada tipo de sección lo sabe la aplicación (`componentes/secciones`), así que una plantilla nunca lleva código. Si la plantilla no pasa el validador, la aplicación no arranca.
- **Trabajador** (`apps/worker`): BullMQ sobre Redis. Reintenta lo que falla (tres veces, con espera creciente) y guarda lo que falla del todo para revisarlo.
- **Datos** (`packages/database`): esquema Prisma, migraciones numeradas y la función `conOrganizacion`, por la que pasa toda consulta de la aplicación.
- **Plantillas** (`packages/template-core`): el formato propio y su validador.

## Servicios

| Servicio | Para qué | Puerto local |
| --- | --- | --- |
| PostgreSQL con pgvector | Datos principales y memoria de la IA | 5432 |
| Redis | Colas de tareas y memoria rápida | 6379 |
| OpenSearch | Buscador de catálogos | 9200 |
| ClickHouse | Analítica | 8123 |
| Almacén de archivos (compatible con S3) | Fotos, plantillas y copias | 9000 |

Todos escuchan solo en `127.0.0.1`. En la fase 0, la plataforma usa PostgreSQL y Redis; los otros tres están definidos y arrancan, y se empiezan a usar en las fases 2 (archivos), 3 (analítica) y 7 (buscador).

## Cómo viaja una petición

1. El panel o la tienda llama a la API.
2. La API comprueba quién es la persona y a qué organización pertenece.
3. Abre una transacción y fija en ella la organización y la persona (`conOrganizacion`).
4. La base de datos solo devuelve las filas de esa organización. Aunque el código se equivoque, no puede leer lo ajeno.
5. Lo que tarda (importar, enviar correos, ejecutar agentes) se encola y lo hace el trabajador.
