<p><img src="apps/admin/public/marca/zoco.png" alt="ZOCO" height="66"></p>

# ZOCO

Plataforma privada para crear, alojar y llevar varias tiendas online desde un solo panel, con agentes de IA.

**Estado:** el comercio básico (fase 1) y la tienda pública (fase 2) están hechos y probados, salvo VeriFactu. Se puede instalar en un servidor y vender. Los agentes de IA y lo demás (fases 3 a 8) están por hacer. El detalle de cada entrega, con lo probado y lo que falta, está en `docs/REGISTRO_DE_AVANCE.md`.

## Qué hay ya

- **Entrada y organización**: instalación inicial, contraseñas, doble paso, sesiones, personas, invitaciones, roles, claves de la API y registro de actividad.
- **Tiendas**: asistente de creación según lo que vende cada una (físico, digital, mixto, dropshipping), idiomas, monedas, impuestos, formas de pago y envíos.
- **Catálogo**: productos, variantes, precios con historial, categorías, características y fotos. Los productos digitales llevan el archivo que se descarga al comprar.
- **Existencias y compras**: almacenes, recuentos, traspasos, movimientos, avisos, proveedores y pedidos de compra que dan entrada al género.
- **Clientes**: fichas, direcciones, grupos, permisos con historial, copia de sus datos y borrado a petición.
- **Pedidos (primera parte)**: apuntarlos a mano, apartar género, cobrar con el pago de prueba o confirmando una transferencia, darles salida, cobrar gastos de envío, apuntar devoluciones y cancelar.
- **Facturas**: datos fiscales, factura que sale sola al cobrar, rectificativas al devolver dinero y documento imprimible. Falta adaptarlas a VeriFactu.
- **Descargas**: al cobrar un pedido digital sale su enlace de descarga, con límite de descargas y caducidad.
- **La tienda pública**: ocho plantillas, constructor visual (secciones, colores, letras, botones y animaciones), páginas y menús propios, dominios propios, carrito, compra, cuentas de cliente y correos de cada pedido.
- **Cobros en la tienda**: transferencia, contra reembolso, tarjeta con Stripe o Redsys y pago desde el banco con GoCardless. Cada tienda conecta sus cuentas. Probado contra simuladores, no con cuentas de verdad.
- **Para vender más**: descuentos y cupones, packs de productos y tarjetas regalo.
- **Varios idiomas**: cada tienda puede verse en español, catalán, gallego, euskera, inglés, francés, portugués, alemán e italiano, cada idioma con su dirección. La IA propone las traducciones y quien lleva la tienda las revisa; los botones, avisos y correos vienen ya en inglés. La IA es opcional y solo se ha probado contra un simulador.
- **Instalación en un servidor**: una orden lo deja con https, arranque automático y copia de cada noche.
- **Exportar e importar**: productos, clientes y pedidos a un CSV que se abre bien en Excel; y traer productos y clientes desde un CSV de ZOCO o de Shopify.

## Qué no hay todavía

- VeriFactu, el centro de mando con analítica, traer una tienda entera desde otra plataforma, los agentes de IA, las pruebas A/B, el marketing y las reseñas. El orden previsto está en `docs/HOJA_DE_RUTA.md`.

## Instalarlo en un servidor

En un servidor con Ubuntu 24.04 y dos direcciones apuntando a él:

```bash
sudo apt-get update && sudo apt-get install -y git
sudo git clone https://github.com/J0set0/ZOCO.git /opt/zoco
sudo bash /opt/zoco/infrastructure/servidor/instalar.sh panel.tuempresa.es tiendas.tuempresa.es tu@correo.es
```

Los pasos, uno a uno, están en [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).

## Arrancar en tu ordenador

Hace falta tener instalados Docker, Node.js 22 o superior y pnpm.

```bash
pnpm arrancar
```

Al terminar verás tres direcciones: el panel (http://localhost:3000), el estado de la API y su documentación.
Para parar los servicios: `pnpm parar`.

## Pasar las pruebas

Con los servicios arrancados (`pnpm servicios`):

```bash
pnpm probar
```

## Carpetas

| Carpeta | Qué contiene |
| --- | --- |
| `apps/api` | El motor de la plataforma (NestJS) |
| `apps/admin` | El panel (Next.js) |
| `apps/tienda` | Las tiendas públicas (Next.js) |
| `apps/worker` | Las tareas en segundo plano (BullMQ) |
| `infrastructure/servidor` | Instalar, actualizar, copiar y restaurar en un servidor |
| `packages/database` | Esquema, migraciones y acceso a datos con separación entre organizaciones |
| `packages/template-core` | El formato propio de plantillas y su validador |
| `docs` | La documentación, en español |

## Documentación

Empieza por [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md). El avance de cada entrega está en [docs/REGISTRO_DE_AVANCE.md](docs/REGISTRO_DE_AVANCE.md).
