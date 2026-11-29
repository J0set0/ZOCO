# Registro de avance

## Entrega 0.1 · 29 nov 2026

**Qué funciona**

- El proyecto compila entero y arranca la API, el trabajador y el panel.
- La API informa del estado de la base de datos y de las colas, y avisa con un 503 si algo cae.
- El panel muestra ese estado y no se rompe si la API no responde.
- La base de datos tiene sus diez primeras tablas y la separación entre organizaciones.
- El formato de plantillas está definido y se valida.

**Pruebas:** 39 de 39 superadas (17 de plantillas, 13 de base de datos, 4 de API, 2 del trabajador y 3 del panel), contra PostgreSQL 16 y Redis reales.

**Lo que no se ha podido probar**

- `pnpm arrancar` completo y el archivo `docker-compose.yml`: en el entorno donde se ha construido no se puede ejecutar Docker. El archivo está validado en su forma, y la API, el trabajador y el panel se han probado arrancados contra un PostgreSQL y un Redis instalados directamente. OpenSearch, ClickHouse y el almacén de archivos no se han arrancado.
- La extensión pgvector no estaba disponible en ese entorno; se activará y probará en la fase 5.

**Límites conocidos**

- Todavía no hay acceso con usuario y contraseña (fase 1).
- La tabla de usuarios aún no está limitada por organización (ver BASE_DE_DATOS.md).
- El panel usa la tipografía del sistema.

**Siguiente:** entrega 0.2, la maqueta del centro de mando.
