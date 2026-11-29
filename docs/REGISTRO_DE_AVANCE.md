# Registro de avance

## Entrega 0.3 · 29 nov 2026

**Qué cambia:** la maqueta se rehace con el aspecto de la imagen de referencia que envió quien dirige el proyecto (menú lateral oscuro, fondo claro, tarjetas blancas y acento violeta), sin la portada de venta. La anterior se conserva en `docs/maqueta/maqueta-0.2-anterior.html`.

**Pantallas (13):** Inicio, Tiendas, Crear tienda, Productos, Pedidos, Clientes, Marketing IA, Automatizaciones, Análisis, Plantillas, Apps, Configuración y Editor de tienda.

**Producto físico y digital:** cada tienda tiene un tipo de producto (físicos, dropshipping, digitales, o físicos y digitales). El asistente de creación pregunta el tipo y adapta la configuración, la plantilla recomendada y los pasos que prepara la IA. Productos, pedidos, automatizaciones, plantillas y análisis distinguen lo que se envía de lo que se descarga.

**Control de diseño:** 140 vistas medidas (35 estados en 360, 390, 768 y 1440 px), sin fallos en la última pasada. Capturas revisadas a ojo: 5. El medidor no sabe calcular el contraste sobre fondos con degradado (el logotipo y la portada del editor): eso se miró a ojo.

**Lo que no se ha hecho:** revisión por un revisor independiente, prueba en un móvil real y prueba con el teclado abierto. La creación de la tienda con IA es una simulación.

**Siguiente:** con el visto bueno, pasar estas piezas al panel real y añadir el tipo de producto al esquema de datos (fase 1).

## Entrega 0.2 · 29 nov 2026

**Qué hay:** maqueta navegable del centro de mando en `docs/maqueta/index.html`, con cuatro pantallas (Centro de mando, Tiendas, Plantillas y Agentes de IA), tema oscuro y claro, y tres colores de acento para elegir. Todos los datos son de ejemplo.

**Qué se puede hacer en ella:** filtrar por tienda, aprobar o rechazar propuestas de los agentes, crear una tienda, publicarla o archivarla, buscar, ver una plantilla, asignarla a una tienda, marcarla como favorita, ver un informe de importación de ejemplo, dar una orden a la IA, cambiar el nivel de autonomía de cada tienda y parar o reanudar todos los agentes.

**Control de diseño:** 56 vistas medidas (14 estados en 360, 390, 768 y 1440 px) con `scripts/control-diseno.py`, sin fallos en la última pasada: desbordes, textos cortados, tamaño de lo que se toca, contraste, barra inferior y menú lateral. Capturas revisadas a ojo: 7.

**Lo que no se ha hecho:** la segunda revisión por un revisor independiente; se ha hecho una revisión propia de las capturas. No se ha probado en un móvil real ni con el teclado abierto.

**Siguiente:** elegir el aspecto y pasar las piezas de la maqueta al panel (entrega 0.3).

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
