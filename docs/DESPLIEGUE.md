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

## En un servidor (producción)

No está preparado todavía: es la fase 8. Lo que ya se sabe que hará falta:

- Un servidor o servicio en la nube con Docker, y un dominio para el panel.
- PostgreSQL con dos usuarios: el dueño, que aplica las migraciones, y `zoco_app`, que usa la aplicación y no puede saltarse la separación entre organizaciones. Desde la fase 1, un tercero, `zoco_acceso`, para la entrada al programa, y un cuarto, `zoco_descargas`, para las descargas de productos digitales sin entrar. Los dos últimos no inician sesión: solo son dueños de sus operaciones.
- Certificados https automáticos y copias de seguridad cifradas fuera del servidor, con la restauración probada. Las copias tienen que incluir también el almacén de archivos (fotos y descargas), no solo la base de datos.
- Para las fotos y los archivos: un almacén compatible con S3 (`S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, y `S3_REGION` si el proveedor lo pide), o, en un servidor pequeño, una carpeta propia (`ZOCO_ALMACEN=local` y `ZOCO_CARPETA_DE_ARCHIVOS`) fuera de cualquier carpeta pública. El almacén S3 se ha probado contra un servidor S3 de pruebas, no contra MinIO ni un proveedor real.
- Las claves de los proveedores (pagos, correo, IA) guardadas como secretos del servidor, nunca en el repositorio.
- Las tiendas necesitan además `ZOCO_URL_PANEL` (la dirección pública del panel): con ella dejan que el constructor visual del panel —y nadie más— las enseñe dentro de su pantalla. El panel necesita `ZOCO_URL_TIENDA` para el enlace «Ver la tienda». El constructor se ha probado con el panel y las tiendas en el mismo servidor (puertos distintos); falta probarlo con los dos en sus direcciones de verdad con https.
- Las tiendas (`apps/tienda`, puerto 3100) necesitan `API_URL` (la dirección interna de la API) y la API necesita `ZOCO_URL_TIENDA` (su dirección pública, para los enlaces de los correos de los pedidos). Delante de las tiendas tiene que haber un proxy con https que pase la dirección de quien compra en `X-Forwarded-For`: la tienda se la pasa a la API, y la API solo se la cree a quien la llama desde el mismo servidor (`trust proxy: loopback`). Si la tienda y la API van en máquinas distintas, hay que decirle a la API en qué dirección confiar, o todos los que compran contarán como una sola persona en los límites de peticiones.

## Dominios propios de las tiendas

Cada tienda puede verse en su propio dominio (mitienda.es). Para eso, en el servidor:

1. Di adónde deben apuntar los dominios, en las variables de la API:
   - `ZOCO_TIENDAS_IP`: la dirección IPv4 del servidor (para los dominios sin «www», con un registro A).
   - `ZOCO_TIENDAS_DESTINO`: un nombre que ya apunte al servidor, por ejemplo `tiendas.tuempresa.es` (para los demás, con un registro CNAME).
2. Pon delante de la tienda pública un servidor web que pida los certificados solo cuando haga falta y pregunte antes a ZOCO. Con Caddy:

```
{
  on_demand_tls {
    ask http://127.0.0.1:4000/api/v1/storefront/domains/tls-allowed
  }
}

https:// {
  tls {
    on_demand
  }
  reverse_proxy 127.0.0.1:3100
}
```

Caddy pregunta `…/storefront/domains/tls-allowed?domain=mitienda.es` y solo pide el certificado si ZOCO responde que es un dominio comprobado de una tienda publicada.

3. En el panel, en la tienda, apartado «Dominios»: se añade el dominio, se ponen en su DNS los dos registros que salen (el TXT que demuestra que es tuyo y el A o CNAME que lo trae aquí) y se pulsa «Comprobar». Los cambios del DNS pueden tardar unas horas en verse.

Lo que no se ha podido probar todavía: el DNS de verdad y Caddy pidiendo un certificado real. Las pruebas usan un DNS de pruebas y piden la tienda con la cabecera del dominio.

## Pago con tarjeta y desde el banco

Cada tienda conecta su propia cuenta en el panel (tienda › Pagos): en el servidor no hay que poner ninguna clave de Stripe, Redsys ni GoCardless.

1. `ZOCO_URL_TIENDA` tiene que ser la dirección pública de las tiendas con https. Con ella se hacen las direcciones de vuelta y la de los avisos: `https://<tiendas>/api/v1/payments/webhooks/<proveedor>?store=<tienda>`. La tienda pública los pasa a la API, así que la API no necesita estar abierta a internet.
2. **Stripe:** en el panel de Stripe, Desarrolladores › Webhooks, se da de alta la dirección que enseña ZOCO al conectar, con los avisos `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` y `checkout.session.expired`. Su secreto (`whsec_…`) va en ZOCO junto a la clave secreta.
3. **Redsys:** no hay que dar de alta ninguna dirección: ZOCO se la dice a Redsys en cada cobro. Se pone el número de comercio, el terminal, la clave SHA-256 y el entorno (pruebas o real). El paso a real lo da el banco.
4. **GoCardless:** en Desarrolladores › Webhooks se da de alta la dirección que enseña ZOCO y un secreto, que va en ZOCO junto al token de acceso.
5. Los pedidos pagados en línea que no se pagan en 2 horas se cancelan solos. Se cambia con `ZOCO_MINUTOS_PARA_PAGAR` (mínimo 30).

Las variables `ZOCO_STRIPE_API`, `ZOCO_REDSYS_PRUEBAS`, `ZOCO_REDSYS_REAL`, `ZOCO_GOCARDLESS_PRUEBAS` y `ZOCO_GOCARDLESS_REAL` solo sirven para las pruebas (apuntan a un simulador). En un servidor de verdad no se ponen.

Lo que no se ha podido probar todavía: un cobro real con Stripe, Redsys o GoCardless. Hay que hacer una compra con las claves de pruebas de cada proveedor antes de usarlo con clientes.
