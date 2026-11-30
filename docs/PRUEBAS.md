# Pruebas

Se pasan todas con `pnpm probar`. Necesitan PostgreSQL y Redis arrancados (`pnpm servicios`).

| Parte | Qué comprueba | Pruebas |
| --- | --- | --- |
| Formato de plantillas | Validación, valores por defecto, enlaces, archivos, código escondido | 17 |
| Base de datos | Separación entre organizaciones, auditoría, roles y tipo de producto de la tienda, contra PostgreSQL real | 15 |
| API | Estado con servicios arrancados y caídos, documentación, direcciones inexistentes | 4 |
| Trabajador | Un trabajo se procesa; uno que falla se reintenta y se guarda | 2 |
| Panel | Lo que ve una persona con todo arrancado y con la API caída, las diez secciones, la página de muestra, la dirección inexistente, las tipografías propias y que ningún enlace del menú esté muerto | 7 |
| **Total** | | **45** |

Para usar otra base de datos u otro Redis en las pruebas:

```bash
ZOCO_PRUEBAS_ADMIN_URL=postgresql://usuario:clave@servidor:5432/postgres \
ZOCO_PRUEBAS_REDIS_URL=redis://servidor:6379 pnpm probar
```

## Control de diseño

No entra en `pnpm probar`: necesita un navegador (Playwright para Python). Mide cada pantalla en 360, 390, 768 y 1440 px y guarda capturas.

```bash
python3 scripts/control-diseno.py docs/maqueta/index.html capturas-maqueta
python3 scripts/control-diseno.py http://localhost:3000 capturas-panel
```

Las pruebas crean y borran una base de datos llamada `zoco_prueba`. Nunca tocan la base de datos real.
