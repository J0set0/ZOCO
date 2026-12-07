# Puesta en marcha

## En tu ordenador (desarrollo)

Hace falta tener instalados Node.js 22, pnpm 10 y Docker.

1. Descarga el proyecto: `git clone https://github.com/J0set0/zoco.git` y entra en la carpeta con `cd zoco`.
2. Copia el archivo de ajustes: `cp .env.example .env`. Las contraseñas que trae solo valen para pruebas en tu ordenador.
3. Arranca todo con una orden: `pnpm arrancar`.
4. Al terminar debes ver tres direcciones:
   - Panel: http://localhost:3000
   - API: http://localhost:4000/api/v1/salud
   - Documentación de la API: http://localhost:4000/api/docs
5. La primera vez, abre el panel: te pedirá crear tu cuenta. Escribe el **código de instalación** que te ha enseñado `pnpm arrancar` (también está en el archivo `.env`, en la línea `ZOCO_CODIGO_INSTALACION`), tu nombre, tu correo, una contraseña de al menos 10 caracteres y el nombre de tu empresa o marca.
6. Entra en Configuración y activa el doble paso: es un minuto y protege la cuenta aunque alguien averigüe la contraseña.
7. Para parar: `pnpm parar`.

**Correo:** para que ZOCO pueda enviar el enlace de «he olvidado mi contraseña» hay que poner un servidor de correo en la línea `SMTP_URL` del archivo `.env`. Sin eso, ZOCO lo avisa y no envía nada.

**Aviso:** `pnpm arrancar` no se ha podido probar entero, porque en el entorno donde se construye no se puede usar Docker. La API, el trabajador y el panel sí se han probado arrancados contra un PostgreSQL y un Redis instalados directamente.

## Pruebas

`pnpm probar` pasa todas las pruebas. Necesita PostgreSQL y Redis arrancados (`pnpm servicios`). Ver PRUEBAS.md.

## Servicios

| Servicio | Para qué | Desde qué fase se usa |
| --- | --- | --- |
| PostgreSQL 16 | Todos los datos | 0 |
| Redis 7 | Colas de tareas y límites de peticiones | 0 |
| Almacén de archivos (compatible con S3) | Fotos y descargas | 1 |
| OpenSearch | Buscador de productos | 2 |
| ClickHouse | Sucesos de analítica | 3 |

Todos escuchan solo en el propio ordenador, no en internet.

## En un servidor (para usarlo de verdad)

ZOCO se instala con una sola orden en un servidor con **Ubuntu 24.04** (también vale Debian 12). Queda con https, arrancando solo al encender el servidor y con una copia de seguridad cada noche.

### Lo que tienes que tener antes

1. **Un servidor** con Ubuntu 24.04. Lo mejor, uno solo para ZOCO. Con 4 GB de memoria y 40 GB de disco va holgado; con 2 GB funciona (el instalador le añade memoria de intercambio para poder compilar). Con menos de 2 GB no se instala. También puede ser un servidor que ya tengas con otras webs (más abajo).
2. **Dos direcciones** de un dominio tuyo, apuntando las dos a la IP del servidor con un registro **A** en el DNS del dominio:
   - una para el panel, por ejemplo `panel.tuempresa.es`
   - otra para las tiendas, por ejemplo `tiendas.tuempresa.es`
3. Poder entrar en el servidor por SSH (te lo da el proveedor al crearlo).

### Instalar

Entra en el servidor y copia estas tres órdenes, una a una, cambiando las dos direcciones y el correo por los tuyos:

```bash
sudo apt-get update && sudo apt-get install -y git
sudo git clone https://github.com/J0set0/ZOCO.git /opt/zoco
sudo bash /opt/zoco/infrastructure/servidor/instalar.sh panel.tuempresa.es tiendas.tuempresa.es tu@correo.es
```

La tercera tarda entre 10 y 20 minutos y va diciendo por qué paso va, del 1 al 7. Al terminar debes ver un recuadro que empieza por **«ZOCO está instalado»**, con la dirección del panel y el **código de instalación**.

Si algo falla, lo dice en una línea que empieza por «No se ha podido». Se puede volver a lanzar la misma orden las veces que haga falta: no borra nada de lo que ya hay.

### Lo primero, nada más instalar

1. Abre la dirección del panel. Te pide crear tu cuenta: escribe el código de instalación, tu nombre, tu correo y una contraseña de al menos 10 caracteres.
2. En Configuración, activa el doble paso.
3. Pon el correo saliente. Sin él no salen los correos de los pedidos ni el de «he olvidado mi contraseña» (ZOCO lo avisa y no envía nada):

```bash
sudo bash /opt/zoco/infrastructure/servidor/ajustar.sh SMTP_URL 'smtp://usuario:clave@servidor.de.correo:587'
sudo bash /opt/zoco/infrastructure/servidor/ajustar.sh CORREO_REMITENTE 'Mi Tienda <pedidos@mitienda.es>'
```

4. Crea tu tienda en el panel y, en la tienda › Pagos, conecta tus formas de cobro (más abajo).
5. Opcional: conecta la IA. Con ella hay un asistente en cada pantalla del panel (mira tus datos y deja cambios preparados para que los apruebes) y, si tienes tiendas en varios idiomas, propone las traducciones (tú las revisas antes de que se vean). En Configuración › IA se para, se le pone un tope de gasto al mes y se ve lo que ha hecho. Hace falta una clave de la API de Anthropic, que se crea en console.anthropic.com («API keys») y se paga por uso:

```bash
sudo bash /opt/zoco/infrastructure/servidor/ajustar.sh ZOCO_IA_CLAVE 'sk-ant-…'
```

   Sin clave todo funciona igual: las traducciones se escriben a mano y los botones, avisos y correos de la tienda vienen ya en inglés. Para desconectarla, la misma orden con el valor vacío (`''`). A la IA solo se le mandan los textos que se traducen y el nombre de la tienda; nunca datos de clientes ni de pedidos. El adaptador se ha probado contra un simulador, no contra la API de verdad.

### Las órdenes del día a día

| Para qué | Orden |
| --- | --- |
| Ver cómo está todo (versión, servicios, última copia, disco) | `sudo bash /opt/zoco/infrastructure/servidor/estado.sh` |
| Actualizar a la última versión | Desde el panel: Configuración › Actualizaciones. O con `sudo bash /opt/zoco/infrastructure/servidor/actualizar.sh` |
| Hacer una copia de seguridad ahora | `sudo bash /opt/zoco/infrastructure/servidor/copia.sh` |
| Ver las copias que hay | `sudo bash /opt/zoco/infrastructure/servidor/restaurar.sh` |
| Volver a una copia | `sudo bash /opt/zoco/infrastructure/servidor/restaurar.sh 20261202-033000` |
| Cambiar un ajuste (correo saliente, remitente…) | `sudo bash /opt/zoco/infrastructure/servidor/ajustar.sh NOMBRE 'valor'` |
| Volver a unir ZOCO a Caddy (si deja de verse desde fuera) | `sudo bash /opt/zoco/infrastructure/servidor/caddy.sh` |

- **Actualizar** para ZOCO, hace una copia de seguridad, baja lo nuevo, lo compila y lo vuelve a arrancar (entre 5 y 15 minutos parado). Si la versión nueva no compila o no arranca, vuelve sola a la que había; y si la nueva cambiaba la base de datos, la deja como estaba en la copia de antes de actualizar.
- **Volver a una copia** pide confirmación, guarda antes una copia de cómo está en ese momento y deja la base de datos y los archivos como estaban. Lo hecho después de esa copia se pierde.

### Actualizar desde el panel

No hace falta entrar al servidor para actualizar. En el panel, **Configuración › Actualizaciones**:

1. Al abrir la pantalla, ZOCO mira en tu repositorio de GitHub (el mismo del que se instaló) si hay versión nueva. También con el botón «Buscar actualizaciones».
2. Si la hay, enseña el número de la versión y la lista de lo que trae.
3. «Actualizar ahora» explica lo que va a pasar y te pide la contraseña otra vez. Al confirmarla, el servidor empieza.
4. La pantalla enseña los cinco pasos. El panel y las tiendas están parados entre 5 y 15 minutos: mejor a una hora con pocas ventas. Puedes cerrar la pantalla; la actualización sigue.
5. Al terminar, la pantalla se pone al día sola. Si algo falló, dice qué, ZOCO sigue con la versión anterior, y «Ver el detalle técnico» enseña las últimas líneas para enviárselas a quien te ayude.

Solo ve este apartado **quien administra la instalación**: la persona propietaria de la primera organización, que es quien creó la cuenta al instalar. Si haces propietaria a otra persona en «Personas», pasa a ser ella.

Por dentro: el programa no puede actualizarse a sí mismo (no es administrador del servidor). Deja un aviso vacío en `/var/lib/zoco/solicitudes/actualizar`; el vigilante `zoco-actualizar.path` lo ve y lanza `actualizar.sh`, que apunta cómo va en `/var/lib/zoco-sistema/actualizacion.json` (y lo que sale al compilar, en `actualizacion.log`, en la misma carpeta; si falla, las líneas del fallo quedan aparte en `actualizacion.motivo`). Si el vigilante no respondiera, la pantalla lo dice a los dos minutos y se actualiza con la orden de siempre; un aviso sin recoger se retira solo al cuarto de hora.

Comprobado en el servidor de verdad el 7 de diciembre de 2026: de la versión 0.5.0 a la 0.5.1 desde el móvil, con systemd recogiendo el aviso y GitHub de verdad.

En un servidor instalado antes de que existiera este botón hay que lanzar `actualizar.sh` a mano dos veces: la primera trae la versión que tiene el botón, y la segunda deja puesto el vigilante y reinicia ZOCO un momento para que se entere.

### Copias de seguridad

Cada noche, a las 3:30, se guarda en `/var/backups/zoco` una copia con tres archivos de la misma fecha: la base de datos, las fotos y archivos, y los ajustes. Se guardan 14 días.

**Una copia en el mismo servidor no basta:** si el servidor se pierde, se pierde con él. Llévatelas fuera cada cierto tiempo (o contrata las copias del proveedor del servidor). Trátalas como una llave: el archivo de ajustes lleva el secreto con el que se cifran las claves de pago.

Para pasar ZOCO a otro servidor: se instala allí con la misma orden, se copian a su `/var/backups/zoco` los tres archivos de una copia y se lanza `restaurar.sh` con su fecha. El secreto de la copia pasa solo a los ajustes del servidor nuevo.

### Dónde queda cada cosa

| Qué | Dónde |
| --- | --- |
| El programa | `/opt/zoco` |
| Los ajustes y las claves (solo los lee el administrador y el propio ZOCO) | `/etc/zoco/zoco.env` |
| Las fotos y los archivos de descarga | `/var/lib/zoco/archivos` |
| Las copias de seguridad | `/var/backups/zoco` |
| Cómo va la última actualización y lo que salió al compilar (lo escribe el administrador; ZOCO solo lo lee) | `/var/lib/zoco-sistema` |
| El aviso con el que el panel pide una actualización | `/var/lib/zoco/solicitudes/actualizar` |
| La copia de las órdenes que el servidor lanza por su cuenta (copia de cada noche, Caddy y actualizar); solo la escribe el administrador | `/usr/local/lib/zoco` |
| Los paquetes bajados para compilar (son de `zoco-obra`, el usuario que compila) | `/var/lib/zoco-obra` |
| Los cuatro servicios | `zoco-api`, `zoco-trabajador`, `zoco-panel` y `zoco-tienda` |
| Lo que ha ido diciendo un servicio | `sudo journalctl -u zoco-api -n 50` |

### Cómo queda protegido

- Desde internet solo se llega a Caddy, por los puertos 80 y 443. La API, el panel, las tiendas, PostgreSQL y Redis escuchan solo dentro del servidor (`127.0.0.1`).
- Quien entra sin https es llevado a https, y el navegador recuerda durante un año que solo se entra así.
- Los certificados los pide y los renueva Caddy solo. Para los dominios propios de las tiendas, pide el certificado en la primera visita y solo si ZOCO le confirma que ese dominio es de una tienda publicada.
- ZOCO corre con un usuario propio (`zoco`) que no es administrador. En la base de datos entra con un usuario que no puede saltarse la separación entre organizaciones. No hay guardada ninguna contraseña de administrador de la base de datos: las copias y las migraciones entran por el usuario `postgres` del sistema.
- El panel no se deja meter en un marco por nadie y no carga programas ni estilos de otras webs. La única web que enseña dentro de su pantalla es la de las tiendas (el constructor visual).

### Si el servidor ya tiene otras webs

Se puede instalar en un servidor que ya tenga otras webs. El instalador no toca lo que no es suyo:

- **Antes de empezar** mira la memoria y el disco. Si el servidor tiene menos de 2 GB de memoria o menos de 6 GB libres, lo dice y no toca nada: hay que ampliarlo y volver a lanzar la orden.
- **Caddy.** Si el servidor ya tenía un `Caddyfile` con otras webs, las conserva tal cual y les añade lo de ZOCO: una línea al final que trae sus sitios (están aparte, en `zoco.caddy`) y el permiso para los dominios propios. Antes guarda una copia al lado (`Caddyfile.antes-de-zoco-…`) y comprueba que el conjunto es válido. Si no lo es, no cambia nada, lo avisa y dice por qué; las otras webs siguen igual. Y si más adelante el instalador de otra web vuelve a escribir el `Caddyfile` y se lleva lo de ZOCO, un vigilante lo vuelve a unir solo en cuanto el archivo cambia (también se puede lanzar a mano: `caddy.sh`). `estado.sh` dice si ZOCO está o no en Caddy.
- **Puertos.** Si el 3000, el 3100 o el 4000 están ocupados por otro programa, coge los siguientes que estén libres.
- **Node.js.** ZOCO necesita la versión 22. Si el servidor tiene una anterior, la actualiza (y lo dice): lo que ya use Node.js sigue funcionando con la nueva.
- **Base de datos.** Si ya había una llamada `zoco`, la conserva y le aplica las novedades.

### Si pones el repositorio en privado

Hoy el repositorio de GitHub es público y por eso se baja sin más. Si lo pasas a privado, el servidor necesita permiso para bajarlo: una «deploy key» de solo lectura (GitHub › el repositorio › Settings › Deploy keys). Pídemelo y te dejo los pasos exactos.

### Qué se ha probado y qué no

**Probado**, con `scripts/ensayo-servidor.sh` (ver PRUEBAS.md): sobre una copia limpia bajada del repositorio, el instalador crea los ajustes, la base de datos y los servicios; los cuatro servicios arrancan leyendo sus archivos de systemd; se instala en un servidor que ya tiene otra web en Caddy, que se conserva y se sigue viendo; con Caddy delante y https (con certificados hechos por el propio Caddy), un navegador crea la primera cuenta con el código de instalación, crea y publica una tienda, abre el constructor visual (el panel en un dominio y la tienda en otro) y compra; un dominio que no es de nadie no recibe certificado; la copia, la restauración, cambiar un ajuste y actualizar hacen lo que dicen: desde el servidor, desde el panel (entrando, viendo la versión nueva y pidiéndola con la contraseña), con una versión que no compila y con una que no arranca y cambia la base de datos (en las dos vuelve sola a la anterior, con sus datos).

**Sin probar en real:** la instalación de los paquetes del sistema en un servidor recién creado (PostgreSQL, Redis, Caddy y Node.js desde sus repositorios), systemd arrancando los servicios, la copia de cada noche y la actualización cuando el panel deja su aviso, y los certificados de verdad de Let's Encrypt. Es lo que se verá la primera vez que lo instales: si algo falla ahí, el instalador lo dice y se corrige.

## Dominios propios de las tiendas

Cada tienda puede verse en su propio dominio (mitienda.es). El instalador ya deja el servidor preparado (`ZOCO_TIENDAS_IP`, `ZOCO_TIENDAS_DESTINO` y Caddy pidiendo los certificados cuando hacen falta). Solo queda, por cada dominio:

1. En el panel, en la tienda, apartado «Dominios»: se añade el dominio y salen los dos registros que hay que poner en su DNS (el TXT que demuestra que es tuyo y el A o CNAME que lo trae al servidor).
2. Se ponen esos dos registros en el DNS del dominio y se pulsa «Comprobar». Los cambios del DNS pueden tardar unas horas en verse.

Caddy pregunta a ZOCO (`…/storefront/domains/tls-allowed?domain=mitienda.es`) y solo pide el certificado si es un dominio comprobado de una tienda publicada.

Lo que no se ha podido probar todavía: el DNS de verdad y Caddy pidiendo un certificado real para un dominio propio. Las pruebas usan un DNS de pruebas y piden la tienda con la cabecera del dominio; el ensayo de la instalación comprueba que un dominio desconocido no recibe certificado.

## Pago con tarjeta y desde el banco

Cada tienda conecta su propia cuenta en el panel (tienda › Pagos): en el servidor no hay que poner ninguna clave de Stripe, Redsys ni GoCardless.

1. `ZOCO_URL_TIENDA` tiene que ser la dirección pública de las tiendas con https. Con ella se hacen las direcciones de vuelta y la de los avisos: `https://<tiendas>/api/v1/payments/webhooks/<proveedor>?store=<tienda>`. La tienda pública los pasa a la API, así que la API no necesita estar abierta a internet.
2. **Stripe:** en el panel de Stripe, Desarrolladores › Webhooks, se da de alta la dirección que enseña ZOCO al conectar, con los avisos `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` y `checkout.session.expired`. Su secreto (`whsec_…`) va en ZOCO junto a la clave secreta.
3. **Redsys:** no hay que dar de alta ninguna dirección: ZOCO se la dice a Redsys en cada cobro. Se pone el número de comercio, el terminal, la clave SHA-256 y el entorno (pruebas o real). El paso a real lo da el banco.
4. **GoCardless:** en Desarrolladores › Webhooks se da de alta la dirección que enseña ZOCO y un secreto, que va en ZOCO junto al token de acceso.
5. Los pedidos pagados en línea que no se pagan en 2 horas se cancelan solos. Se cambia con `ZOCO_MINUTOS_PARA_PAGAR` (mínimo 30).

Las variables `ZOCO_STRIPE_API`, `ZOCO_REDSYS_PRUEBAS`, `ZOCO_REDSYS_REAL`, `ZOCO_GOCARDLESS_PRUEBAS` y `ZOCO_GOCARDLESS_REAL` solo sirven para las pruebas (apuntan a un simulador). En un servidor de verdad no se ponen.

Lo que no se ha podido probar todavía: un cobro real con Stripe, Redsys o GoCardless. Hay que hacer una compra con las claves de pruebas de cada proveedor antes de usarlo con clientes.
