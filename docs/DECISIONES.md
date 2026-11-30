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

## Decisiones pendientes de quien dirige

| Tema | Qué hay que decidir |
| --- | --- |
| Importar desde WooCommerce y PrestaShop | La imagen de referencia los enseña y la maqueta los dibuja, pero el plan aprobado solo incluye Shopify, HTML, React y Next.js. No se han añadido al plan. |

## Versiones instaladas

Node.js 22, pnpm 10, TypeScript 7, NestJS 12, Next.js 16, React 19, Tailwind 4, Prisma 7.10, BullMQ 6, Zod 4, PostgreSQL 16, Redis 7.
