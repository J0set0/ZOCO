# Cambios

## 0.3.0 · 30 nov 2026

- Diseño de la base de datos de las fases 1 a 3: 87 tablas nuevas, probado sobre PostgreSQL.
- Diseño de la API de las fases 1 a 3: 280 direcciones en formato OpenAPI 3.1.
- Lo tomado de Amboras entra en el plan: asistente de IA en cada pantalla, traer datos de otra tienda, cupones, packs, tarjetas regalo, traducciones, reseñas, fidelización, blog, suscripciones y venta a empresas.
- Maqueta 0.6: asistente de IA en todas las pantallas.
- Panel: las dos columnas y las cuatro cifras en fila pasan a pantallas de 1.300 px o más.
- El control de diseño mide también en 1.100 px.

## 0.2.0 · 30 nov 2026

- Panel con el aspecto aprobado en la maqueta: menú lateral oscuro, barra inferior en móvil, tarjetas, cifras, píldoras, listas, pestañas, interruptores, gráfico de áreas y estados vacíos.
- Diez secciones en el menú, cada una con su pantalla; página de muestra con todas las piezas (`/muestra`) y página de «no encontrado».
- Tipografías servidas desde el propio panel.
- Migración 2: tipo de producto de cada tienda (físicos, dropshipping, digitales, o físicos y digitales).
- El control de diseño también mide el panel real.

## 0.1.0 · 29 nov 2026

- Primer esqueleto del proyecto.
- Migración 1: organizaciones, usuarios, roles, permisos, pertenencias, tiendas, dominios, ajustes y auditoría, con separación entre organizaciones.
- Formato propio de plantillas 1.0 con validador y esquema JSON.
- API con comprobación de estado y documentación automática.
- Trabajador de tareas en segundo plano con reintentos.
- Panel inicial con el estado de los servicios.
