import { Body, Controller, Patch, Get, Headers, HttpCode, Param, Post, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { camposDeDireccion, conCodigoPostal, mensajeDeCodigoPostal } from "../clientes/clientes.controlador.js";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { sinPermiso } from "../nucleo/errores.js";
import { Idempotencia } from "../nucleo/idempotencia.js";
import { correo, leer, z } from "../nucleo/validar.js";
import { importe, textoLibre } from "../tiendas/tiendas.controlador.js";
import { PedidosServicio } from "./pedidos.servicio.js";

const { isDefaultShipping: _envio, isDefaultBilling: _factura, ...deDireccion } = camposDeDireccion;
export const direccion = z.object(deDireccion).refine(conCodigoPostal, mensajeDeCodigoPostal);
const CrearPedido = z.object({
  customerId: z.uuid("Ese cliente no existe").optional(), email: correo.optional(),
  items: z.array(z.object({ variantId: z.uuid("Elige un producto"), quantity: z.number({ error: "Escribe cuántas unidades" }).int("Unidades enteras").min(1, "Al menos una unidad").max(100_000, "Demasiadas unidades"), unitPrice: importe.optional() }), { error: "Añade al menos un producto" })
    .min(1, "Añade al menos un producto").max(200, "Como mucho 200 líneas").refine((l) => new Set(l.map((x) => x.variantId)).size === l.length, "Hay un producto repetido: junta sus unidades en una sola línea"),
  shippingAddress: direccion.optional(), billingAddress: direccion.optional(), customerNote: textoLibre(1000).optional(), shippingMethodId: z.uuid("Esa forma de envío no existe").optional(),
});
const DePedidos = Pagina.extend({ status: z.enum(["open", "to_ship", "to_collect", "pending", "confirmed", "processing", "completed", "cancelled"], { error: "Ese filtro no existe" }).optional(), q: z.string().trim().max(100).optional() });
const Cancelar = z.object({ reason: textoLibre(300).optional() });
const direccionDeSeguimiento = z.string().trim().max(500, "Esa dirección es demasiado larga").refine((u) => /^https?:\/\/[^\s]+\.[^\s]+$/i.test(u), "Escribe una dirección completa, que empiece por https://").nullable().optional();
const Enviar = z.object({ carrier: textoLibre(80).optional(), trackingNumber: textoLibre(80).optional(), trackingUrl: direccionDeSeguimiento,
  items: z.array(z.object({ orderItemId: z.uuid("Esa línea no es de este pedido"), quantity: z.number({ error: "Di cuántas unidades salen" }).int("Sin decimales").min(1, "Como poco 1 unidad").max(100000) }), { error: "Di qué sale en este envío" })
    .min(1, "Di qué sale en este envío").max(500).refine((l) => new Set(l.map((x) => x.orderItemId)).size === l.length, "Hay una línea repetida").optional() });
const CambiarEnvio = z.object({ status: z.enum(["in_transit", "delivered", "failed"], { error: "Ese estado de envío no existe" }).optional(), carrier: textoLibre(80).optional(), trackingNumber: textoLibre(80).optional(), trackingUrl: direccionDeSeguimiento })
  .refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");
const Devolver = z.object({ reason: textoLibre(300).optional(), amount: z.unknown().optional() }).refine((d) => d.amount === undefined || d.amount === null, { path: ["amount"], message: "Por ahora solo se puede devolver el cobro entero: no indiques importe" });
const Devolucion = z.object({
  items: z.array(z.object({ orderItemId: z.uuid("Esa línea no es de este pedido"), quantity: z.number({ error: "Escribe cuántas unidades vuelven" }).int("Unidades enteras").min(1, "Al menos una unidad").max(100_000, "Demasiadas unidades"), restock: z.boolean().optional() }), { error: "Indica qué se devuelve" })
    .min(1, "Indica qué se devuelve").refine((l) => new Set(l.map((x) => x.orderItemId)).size === l.length, "Hay una línea repetida"),
  reason: textoLibre(300).optional(), refund: z.boolean({ error: "Di si se devuelve el dinero" }),
});
const Cobrar = z.object({ paymentMethodId: z.uuid("Elige una forma de pago") });
const id = (valor: string) => leer(Identificador, valor);
/** Los cobros de un pedido solo los ve quien tiene permiso para ver pagos: a los demás no se les mandan. */
const sinCobros = async <P extends { payments: unknown }>(q: Quien, pedido: Promise<P>) => { const p = await pedido; return q.permisos.has("pagos.ver") ? p : { ...p, payments: null }; };

@ApiTags("Pedidos")
@Controller("stores/:storeId")
export class PedidosControlador {
  constructor(private readonly pedidos: PedidosServicio, private readonly idempotencia: Idempotencia) {}

  @Get("orders") @Permiso("pedidos.ver")
  @ApiOperation({ summary: "Lista de pedidos" })
  lista(@Llama() q: Quien, @Param("storeId") t: string, @Query() consulta: unknown) { const { status, q: busca, ...pagina } = leer(DePedidos, consulta); return this.pedidos.lista(q, id(t), pagina, { status, q: busca }); }

  @Post("orders") @Permiso("pedidos.gestionar")
  @ApiOperation({ summary: "Crear un pedido a mano" })
  crear(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(CrearPedido, cuerpo), tienda = id(t);
    return this.idempotencia.unaVez(q, "pedido.crear:" + tienda, clave, datos, () => sinCobros(q, this.pedidos.crear(q, tienda, datos)));
  }

  @Get("orders/:orderId") @Permiso("pedidos.ver")
  @ApiOperation({ summary: "Ver un pedido" })
  ver(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") p: string) { return sinCobros(q, this.pedidos.uno(q, id(t), id(p))); }

  @Post("orders/:orderId/cancel") @HttpCode(200) @Permiso("pedidos.gestionar")
  @ApiOperation({ summary: "Cancelar un pedido" })
  cancelar(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") p: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(Cancelar, cuerpo ?? {}), tienda = id(t), pedido = id(p);
    return this.idempotencia.unaVez(q, "pedido.cancelar:" + pedido, clave, datos, () => sinCobros(q, this.pedidos.cancelar(q, tienda, pedido, datos.reason ?? null)));
  }

  @Post("orders/:orderId/shipments") @Permiso("pedidos.gestionar")
  @ApiOperation({ summary: "Crear un envío" })
  enviar(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") p: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(Enviar, cuerpo ?? {}), tienda = id(t), pedido = id(p);
    return this.idempotencia.unaVez(q, "pedido.enviar:" + pedido, clave, datos, () => sinCobros(q, this.pedidos.enviar(q, tienda, pedido, datos)));
  }

  @Patch("orders/:orderId/shipments/:shipmentId") @Permiso("pedidos.gestionar")
  @ApiOperation({ summary: "Cambiar el estado o el seguimiento de un envío" })
  cambiarEnvio(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") p: string, @Param("shipmentId") e: string, @Body() cuerpo: unknown) {
    return sinCobros(q, this.pedidos.cambiarEnvio(q, id(t), id(p), id(e), leer(CambiarEnvio, cuerpo)));
  }

  @Post("orders/:orderId/returns") @Permiso("pedidos.gestionar")
  @ApiOperation({ summary: "Abrir una devolución" })
  devolucion(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") p: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(Devolucion, cuerpo), tienda = id(t), pedido = id(p);
    if (datos.refund && !q.permisos.has("pagos.reembolsar")) throw sinPermiso("Puedes apuntar que el género ha vuelto, pero no tienes permiso para devolver dinero.");
    return this.idempotencia.unaVez(q, "pedido.devolucion:" + pedido, clave, datos, () => sinCobros(q, this.pedidos.devolverGenero(q, tienda, pedido, datos, clave)));
  }

  @Get("orders/:orderId/history") @Permiso("pedidos.ver")
  @ApiOperation({ summary: "Cambios de estado de un pedido" })
  historial(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") p: string) { return this.pedidos.historial(q, id(t), id(p)); }

  @Get("orders/:orderId/payments") @Permiso("pagos.ver")
  @ApiOperation({ summary: "Cobros y reembolsos de un pedido" })
  cobros(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") p: string) { return this.pedidos.cobros(q, id(t), id(p)); }

  @Post("orders/:orderId/payments") @Permiso("pagos.reembolsar")
  @ApiOperation({ summary: "Empezar un cobro con el proveedor de pagos" })
  cobrar(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") p: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(Cobrar, cuerpo), tienda = id(t), pedido = id(p);
    return this.idempotencia.unaVez(q, "pedido.cobrar:" + pedido, clave, datos, () => this.pedidos.cobrar(q, tienda, pedido, datos.paymentMethodId, clave));
  }

  @Post("payments/:paymentId/capture") @HttpCode(200) @Permiso("pagos.reembolsar")
  @ApiOperation({ summary: "Cobrar un pago que estaba solo autorizado" })
  confirmar(@Llama() q: Quien, @Param("storeId") t: string, @Param("paymentId") g: string, @Headers("idempotency-key") clave?: string) {
    const tienda = id(t), pago = id(g);
    return this.idempotencia.unaVez(q, "pago.confirmar:" + pago, clave, {}, () => this.pedidos.confirmar(q, tienda, pago));
  }

  @Post("payments/:paymentId/refunds") @Permiso("pagos.reembolsar")
  @ApiOperation({ summary: "Reembolsar un cobro, entero o en parte" })
  devolver(@Llama() q: Quien, @Param("storeId") t: string, @Param("paymentId") g: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(Devolver, cuerpo ?? {}), tienda = id(t), pago = id(g);
    return this.idempotencia.unaVez(q, "pago.devolver:" + pago, clave, datos, () => this.pedidos.devolver(q, tienda, pago, datos.reason ?? null, clave));
  }

  @Post("orders/:orderId/gift-card/refund") @HttpCode(200) @Permiso("pagos.reembolsar")
  @ApiOperation({ summary: "Devolver a su tarjeta regalo un pedido que la tarjeta pagó entero" })
  devolverTarjeta(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") p: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(Devolver, cuerpo ?? {}), tienda = id(t), pedido = id(p);
    return this.idempotencia.unaVez(q, "pedido.devolver_tarjeta:" + pedido, clave, datos, () => sinCobros(q, this.pedidos.devolverTarjeta(q, tienda, pedido, datos.reason ?? null)));
  }

  @Get("customers/:customerId/orders") @Permiso("pedidos.ver")
  @ApiOperation({ summary: "Pedidos de un cliente" })
  deCliente(@Llama() q: Quien, @Param("storeId") t: string, @Param("customerId") c: string, @Query() consulta: unknown) { return this.pedidos.lista(q, id(t), leer(Pagina, consulta), { customerId: id(c) }); }
}
