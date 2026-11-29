# Seguridad

## Lo que ya está hecho y probado (fase 0)

- **Separación entre organizaciones en la propia base de datos**, con 13 pruebas contra PostgreSQL real: no se puede leer, crear, cambiar, mover ni borrar nada de otra organización.
- **La auditoría no se puede modificar ni borrar** desde la aplicación.
- **Los servicios solo escuchan en el propio ordenador**, no en internet.
- **Las contraseñas van en el archivo `.env`**, que no se sube al repositorio.
- **Las plantillas no pueden llevar código**: el validador rechaza scripts y manejadores de eventos, también escondidos en listas u objetos anidados, y archivos fuera de la carpeta `assets/`.
- **El panel no se deja indexar** por buscadores.

## Lo que entra en cada fase

| Fase | Medida |
| --- | --- |
| 1 | Contraseñas con cifrado lento, sesión en cookie protegida, límite de intentos, doble paso con código, permisos comprobados en el servidor, protección contra peticiones falsas |
| 1 | Pagos solo con proveedor externo: nunca se guardan tarjetas ni códigos de seguridad |
| 2 | Código a medida de las tiendas ejecutado en un entorno aislado |
| 4 | Importación de plantillas en un entorno aislado: bombas ZIP, rutas tramposas, scripts y dependencias sospechosas |
| 5 | Agentes solo con herramientas autorizadas; el contenido de webs y archivos se trata como datos, nunca como órdenes |
| 6 | Motor de límites: gasto, cambios de precio, frecuencia, aprobaciones, marcha atrás y botón de parada |
| 8 | Auditoría de seguridad completa, copias cifradas fuera del servidor y restauración probada |

## Normativa que se tiene en cuenta

RGPD y LOPDGDD (datos personales), LSSI-CE (comercio electrónico y cookies), normativa de consumo, PCI DSS (pagos, delegando en el proveedor), Reglamento europeo de IA donde aplique y WCAG 2.2 AA como objetivo de accesibilidad. Los textos legales los revisa un asesor antes de vender (fase 8).
