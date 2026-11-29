# ZOCO

Plataforma privada para crear, alojar y llevar varias tiendas online desde un solo panel, con agentes de IA.

**Estado:** fase 0 (cimientos). Versión 0.1.0.

## Qué hay ya

- Esqueleto del proyecto: API, panel, trabajador de tareas en segundo plano, base de datos y formato de plantillas.
- Primer esquema de la base de datos con separación entre organizaciones comprobada.
- Formato propio de plantillas, versión 1, con validador.
- Los cinco servicios definidos para arrancar con una orden.

## Arrancar en tu ordenador

Hace falta tener instalados Docker, Node.js 22 o superior y pnpm.

```bash
pnpm arrancar
```

Al terminar verás tres direcciones: el panel (http://localhost:3000), el estado de la API y su documentación.
Para parar los servicios: `pnpm parar`.

## Pasar las pruebas

Con los servicios arrancados (`pnpm servicios`):

```bash
pnpm probar
```

## Carpetas

| Carpeta | Qué contiene |
| --- | --- |
| `apps/api` | El motor de la plataforma (NestJS) |
| `apps/admin` | El panel (Next.js) |
| `apps/worker` | Las tareas en segundo plano (BullMQ) |
| `packages/database` | Esquema, migraciones y acceso a datos con separación entre organizaciones |
| `packages/template-core` | El formato propio de plantillas y su validador |
| `docs` | La documentación, en español |

## Documentación

Empieza por [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md). El avance de cada entrega está en [docs/REGISTRO_DE_AVANCE.md](docs/REGISTRO_DE_AVANCE.md).
