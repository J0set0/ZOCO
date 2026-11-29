# Pruebas

Se pasan todas con `pnpm probar`. Necesitan PostgreSQL y Redis arrancados (`pnpm servicios`).

| Parte | Qué comprueba | Pruebas |
| --- | --- | --- |
| Formato de plantillas | Validación, valores por defecto, enlaces, archivos, código escondido | 17 |
| Base de datos | Separación entre organizaciones, auditoría, roles, contra PostgreSQL real | 13 |
| API | Estado con servicios arrancados y caídos, documentación, direcciones inexistentes | 4 |
| Trabajador | Un trabajo se procesa; uno que falla se reintenta y se guarda | 2 |
| Panel | Lo que ve una persona con todo arrancado y con la API caída | 3 |
| **Total** | | **39** |

Para usar otra base de datos u otro Redis en las pruebas:

```bash
ZOCO_PRUEBAS_ADMIN_URL=postgresql://usuario:clave@servidor:5432/postgres \
ZOCO_PRUEBAS_REDIS_URL=redis://servidor:6379 pnpm probar
```

Las pruebas crean y borran una base de datos llamada `zoco_prueba`. Nunca tocan la base de datos real.
