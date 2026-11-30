# Pruebas

Se pasan todas con `pnpm probar`. Necesitan PostgreSQL y Redis arrancados (`pnpm servicios`).

| Parte | Qué comprueba | Pruebas |
| --- | --- | --- |
| Formato de plantillas | Validación, valores por defecto, enlaces, archivos, código escondido | 17 |
| Base de datos | Separación entre organizaciones, auditoría, roles y tipo de producto de la tienda; que la base de datos coincide con el esquema; copia y restauración reales; cliente con tipos. Contra PostgreSQL real | 25 |
| Diseño de la base de datos (lo que falta de las fases 2 y 3, sobre la base de datos real) | Normas de todo el diseño, una compra completa, cupones, packs, tarjetas regalo, importaciones y entrada al programa, contra PostgreSQL real | 27 |
| API | Estado con servicios arrancados y caídos, documentación, direcciones inexistentes | 4 |
| Diseño de la API (fases 1 a 3) | Contrato válido, permisos que existen, qué es público, operaciones que no se repiten, listas por páginas | 8 |
| Trabajador | Un trabajo se procesa; uno que falla se reintenta y se guarda | 2 |
| Panel | Lo que ve una persona con todo arrancado y con la API caída, las diez secciones, la página de muestra, la dirección inexistente, las tipografías propias y que ningún enlace del menú esté muerto | 7 |
| **Total** | | **90** |

Para usar otra base de datos u otro Redis en las pruebas:

```bash
ZOCO_PRUEBAS_ADMIN_URL=postgresql://usuario:clave@servidor:5432/postgres \
ZOCO_PRUEBAS_REDIS_URL=redis://servidor:6379 pnpm probar
```

## Control de diseño

No entra en `pnpm probar`: necesita un navegador (Playwright para Python). Mide cada pantalla en 360, 390, 768, 1100 y 1440 px y guarda capturas. Con `ZOCO_ANCHOS=1600x900` se repasa otro ancho.

```bash
python3 scripts/control-diseno.py docs/maqueta/index.html capturas-maqueta
python3 scripts/control-diseno.py http://localhost:3000 capturas-panel
```

Las pruebas crean y borran una base de datos llamada `zoco_prueba`. Nunca tocan la base de datos real.
