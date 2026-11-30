# Base de datos

PostgreSQL 16. El esquema está en `packages/database/prisma/schema.prisma` y los cambios se aplican con migraciones numeradas en `packages/database/prisma/migrations`.

## Normas

- Identificadores: UUID generados por la base de datos.
- Fechas: siempre con zona horaria, guardadas en UTC.
- Dinero (desde la fase 1): decimal exacto con su moneda, nunca números con coma flotante.
- JSON: solo para ajustes que cambian de forma (marca, SEO, configuración de IA).
- Borrado: las organizaciones y las tiendas se marcan como borradas (`deleted_at`); no se eliminan.
- Toda tabla con datos de una organización lleva `organization_id`.

## Tablas de la migración 1

| Tabla | Qué guarda | Separada por organización |
| --- | --- | --- |
| `organizations` | Las organizaciones | Sí |
| `users` | Las personas con acceso | No: una persona puede estar en varias |
| `roles` | Roles de sistema y roles propios de cada organización | Sí (los de sistema se ven desde todas) |
| `permissions` | El catálogo de permisos | No: es común |
| `role_permissions` | Qué permisos tiene cada rol | A través del rol |
| `memberships` | Quién pertenece a qué organización, con qué rol y, si se quiere, en qué tienda | Sí |
| `stores` | Las tiendas | Sí |
| `store_domains` | Los dominios de cada tienda | Sí |
| `store_settings` | Marca, SEO y configuración de IA de cada tienda | Sí |
| `audit_logs` | Quién hizo qué y cuándo. Solo se puede leer y añadir | Sí |

Roles de partida: Propietario, Administrador y Solo lectura.

## Migración 2 · Tipo de producto de cada tienda

La tabla `stores` gana la columna `kind`, obligatoria, con cuatro valores posibles:

| Valor | Lo que ve la persona | Qué decide |
| --- | --- | --- |
| `physical` | Productos físicos | Envíos y existencias propias |
| `dropshipping` | Dropshipping | Envíos del proveedor, sin existencias propias |
| `digital` | Productos digitales | Entrega por descarga, sin envíos |
| `mixed` | Físicos y digitales | Las dos cosas |

Las tiendas que ya existieran quedan como `physical`. La base de datos rechaza cualquier otro valor.

## Separación entre organizaciones

La aplicación se conecta con el usuario `zoco_app`, que no es administrador ni puede saltarse las reglas de seguridad por filas (RLS). En cada transacción se fijan dos valores:

- `app.organization_id`: la organización con la que se trabaja.
- `app.user_id`: la persona que ha entrado.

Sin organización fijada, las tablas protegidas no devuelven nada. Las migraciones las aplica otro usuario, el dueño de la base de datos.

Además, un dominio o unos ajustes no pueden apuntar a una tienda de otra organización: lo impide una clave compuesta (`store_id`, `organization_id`).

## Pendiente conocido

- La tabla `users` es común y la aplicación puede leerla entera. En la fase 1 se limita con funciones de acceso (buscar por correo al entrar, y listar solo los miembros de la organización).
- La extensión `pgvector` se activa en la fase 5, con las tablas de memoria de la IA.
- El resto de dominios del documento (catálogo, existencias, clientes, pedidos, plantillas, IA, experimentos, analítica) entran con su fase.
