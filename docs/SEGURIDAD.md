# Seguridad

## Lo que ya está hecho y probado (fase 0)

- **Separación entre organizaciones en la propia base de datos**, con 13 pruebas contra PostgreSQL real: no se puede leer, crear, cambiar, mover ni borrar nada de otra organización.
- **La auditoría no se puede modificar ni borrar** desde la aplicación.
- **Los servicios solo escuchan en el propio ordenador**, no en internet.
- **Las contraseñas van en el archivo `.env`**, que no se sube al repositorio.
- **Las plantillas no pueden llevar código**: el validador rechaza scripts y manejadores de eventos, también escondidos en listas u objetos anidados, y archivos fuera de la carpeta `assets/`.
- **El panel no se deja indexar** por buscadores.

## Lo que ya está en la base de datos real desde la migración 3

Probado sobre PostgreSQL. Falta la parte de la API, que llega con las entregas de la fase 1.

- **La aplicación no puede leer contraseñas, ni el secreto del doble paso, ni las claves de sesión**, ni crear personas por su cuenta. Se entra por cuatro funciones de acceso.
- **Una sesión deja de valer** al caducar, al cerrarla o al desactivar a la persona.
- **Cada persona ve solo a quienes comparten su organización**, y solo puede cambiar su propio nombre.
- **Ninguna referencia puede cruzar** de una organización a otra ni de una tienda a otra.
- **Nunca se guarda una tarjeta**: solo la referencia del proveedor y los cuatro últimos números.
- **Los archivos de cada organización van en su carpeta**; la base de datos rechaza apuntar uno en la carpeta de otra.
- **Facturas, movimientos de existencias y permisos de clientes** solo se pueden añadir.
- **Códigos de tarjetas regalo, claves de la API, enlaces de un solo uso y sesiones**: se guarda su huella, nunca el valor.
- **La API**: solo es pública la tienda, la entrada, el estado y el aviso de pagos (con firma); todo lo que mueve dinero exige una clave que impide repetirlo.

## Entrada al programa (entrega 1.2, construida y probada)

- Contraseñas con cifrado lento (scrypt) y sal propia; mínimo 10 caracteres y se rechazan las más usadas.
- La clave de sesión va en una cookie `HttpOnly` y `SameSite=Lax` (y `Secure` cuando el panel va por https). En la base de datos solo queda su huella.
- Todo cambio exige un sello que una web ajena no puede conocer.
- Límite de intentos por dirección de internet y por correo; si la memoria rápida (Redis) no responde, no se deja entrar.
- Doble paso con códigos de 30 segundos (RFC 6238). El secreto se guarda cifrado (AES-256-GCM) y un código usado no vale otra vez.
- Enlaces de un solo uso: se guarda su huella, valen una hora y pedir otro anula el anterior.
- Al cambiar o restablecer la contraseña se cierran las demás sesiones.
- La instalación inicial exige un código que solo conoce quien arranca ZOCO.
- Ninguna dirección de la API queda abierta por olvido: la que no declara quién puede usarla exige haber entrado.
- Los errores no enseñan nada del interior; llevan un código para localizarlos en el registro.
- Cada entrada fallida, cambio de contraseña y cambio del doble paso queda apuntado como suceso de seguridad.

**Pendiente para internet (fase 8):** un servidor intermedio que fije la dirección de quien llama, cabeceras de seguridad del panel (política de contenido) y https.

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
