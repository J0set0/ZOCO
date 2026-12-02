// ZOCO · Las direcciones públicas del carrito, la compra y el pedido que ve quien compra. Nada de esto se guarda en ningún intermediario.
import { Body, Controller, Delete, Get, Header, Headers, HttpCode, Param, Patch, Post, Query, Req } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { isIP } from "node:net";
import { direccionDe, Publico, type Peticion } from "../nucleo/acceso.js";
import { Identificador } from "../nucleo/comun.js";
import { noEncontrado } from "../nucleo/errores.js";
import { TOPES } from "../nucleo/servicios.js";
import { correo, leer, z } from "../nucleo/validar.js";
import { direccion as Direccion } from "../pedidos/pedidos.controlador.js";
import { importe, textoLibre } from "../tiendas/tiendas.controlador.js";
import { CarritoServicio } from "./carrito.servicio.js";

const id = (valor: string) => leer(Identificador, valor);
/** Las claves de carritos y pedidos tienen siempre la misma forma; cualquier otra cosa responde igual que una clave que no existe. */
// Probar códigos a ciegas tiene tope (el de la compra: pocos intentos por minuto y por dirección).
const Tarjeta = z.object({ code: z.string({ error: "Escribe el código de la tarjeta" }).trim().min(1, "Escribe el código de la tarjeta").max(40, "Ese código no es de ninguna tarjeta regalo de esta tienda") }).strict();
const Cupon = z.object({ code: z.string({ error: "Escribe el código" }).trim().min(1, "Escribe el código").max(40, "Ese código no existe en esta tienda") }).strict();
const clave = (valor: string, que: string) => { if (!/^[A-Za-z0-9_-]{43}$/.test(valor)) throw noEncontrado(que); return valor; };
const linea = (valor: string) => { if (!Identificador.safeParse(valor).success) throw noEncontrado("Esa línea del carrito"); return valor; };
const unidades = z.number({ error: "Escribe cuántas unidades" }).int("Unidades enteras").min(1, "Al menos una unidad").max(99, "Como mucho 99 unidades");
const Anadir = z.object({ variantId: z.uuid("Elige un producto"), quantity: unidades.default(1) });
const Cambiar = z.object({ quantity: unidades });
const Envios = z.object({ country: z.string({ error: "Di a qué país va" }).trim().toUpperCase().regex(/^[A-Z]{2}$/, "Ese país no existe") });
const Compra = z.object({
  email: correo, phone: textoLibre(30).optional(), shippingAddress: Direccion.optional(), billingAddress: Direccion.optional(),
  shippingMethodId: z.uuid("Esa forma de envío no existe").optional(), paymentMethodId: z.uuid("Elige cómo quieres pagar").optional(),
  customerNote: textoLibre(1000).optional(), acceptsMarketing: z.boolean().optional(), expectedTotal: importe.transform((v) => Number(v).toFixed(2)).optional(),
  expectedDue: z.string().trim().regex(/^\d{1,9}([.,]\d{1,2})?$/, "Ese importe no es válido").transform((v) => Number(v.replace(",", ".")).toFixed(2)).optional(),
  payerCountry: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Elige el país de tu banco").optional(),
});
const ip = (peticion: Peticion) => { const d = direccionDe(peticion); return isIP(d) ? d : null; };

@ApiTags("Tienda pública")
@Controller("storefront/:storeId")
export class CarritoControlador {
  constructor(private readonly carrito: CarritoServicio) {}

  @Post("carts") @Publico(TOPES.carrito) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Crear un carrito" })
  crear(@Param("storeId") t: string) { return this.carrito.crear(id(t)); }

  @Get("carts/:cartToken") @Publico(TOPES.escaparate) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Ver un carrito con sus importes calculados" })
  uno(@Param("storeId") t: string, @Param("cartToken") c: string) { return this.carrito.uno(id(t), clave(c, "Ese carrito")); }

  @Post("carts/:cartToken/items") @HttpCode(200) @Publico(TOPES.carrito) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Añadir un producto al carrito" })
  anadir(@Param("storeId") t: string, @Param("cartToken") c: string, @Body() cuerpo: unknown) { return this.carrito.anadir(id(t), clave(c, "Ese carrito"), leer(Anadir, cuerpo)); }

  @Patch("carts/:cartToken/items/:lineaId") @Publico(TOPES.carrito) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Cambiar la cantidad de una línea" })
  cambiar(@Param("storeId") t: string, @Param("cartToken") c: string, @Param("lineaId") l: string, @Body() cuerpo: unknown) {
    return this.carrito.cambiar(id(t), clave(c, "Ese carrito"), linea(l), leer(Cambiar, cuerpo).quantity);
  }

  @Delete("carts/:cartToken/items/:lineaId") @Publico(TOPES.carrito) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Quitar una línea del carrito" })
  quitar(@Param("storeId") t: string, @Param("cartToken") c: string, @Param("lineaId") l: string) { return this.carrito.quitar(id(t), clave(c, "Ese carrito"), linea(l)); }

  @Post("carts/:cartToken/coupon") @HttpCode(200) @Publico(TOPES.cupon) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Aplicar un cupón al carrito" })
  ponerCupon(@Param("storeId") t: string, @Param("cartToken") c: string, @Body() cuerpo: unknown) { return this.carrito.ponerCupon(id(t), clave(c, "Ese carrito"), leer(Cupon, cuerpo).code); }

  @Delete("carts/:cartToken/coupon") @Publico(TOPES.carrito) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Quitar el cupón del carrito" })
  quitarCupon(@Param("storeId") t: string, @Param("cartToken") c: string) { return this.carrito.quitarCupon(id(t), clave(c, "Ese carrito")); }

  @Post("carts/:cartToken/gift-card") @HttpCode(200) @Publico(TOPES.cupon) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Usar una tarjeta regalo en el carrito" })
  ponerTarjeta(@Param("storeId") t: string, @Param("cartToken") c: string, @Body() cuerpo: unknown) { return this.carrito.ponerTarjeta(id(t), clave(c, "Ese carrito"), leer(Tarjeta, cuerpo).code); }

  @Delete("carts/:cartToken/gift-card") @Publico(TOPES.carrito) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Quitar la tarjeta regalo del carrito" })
  quitarTarjeta(@Param("storeId") t: string, @Param("cartToken") c: string) { return this.carrito.quitarTarjeta(id(t), clave(c, "Ese carrito")); }

  @Get("carts/:cartToken/shipping-options") @Publico(TOPES.escaparate) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Formas de envío posibles para una dirección" })
  envios(@Param("storeId") t: string, @Param("cartToken") c: string, @Query() consulta: unknown) { return this.carrito.envios(id(t), clave(c, "Ese carrito"), leer(Envios, consulta).country); }

  @Post("carts/:cartToken/checkout") @HttpCode(201) @Publico(TOPES.compra) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Pasar el carrito a pedido y empezar el pago" })
  pagar(@Param("storeId") t: string, @Param("cartToken") c: string, @Body() cuerpo: unknown, @Req() peticion: Peticion, @Headers("idempotency-key") repetir?: string) {
    return this.carrito.pagar(id(t), clave(c, "Ese carrito"), leer(Compra, cuerpo), ip(peticion), repetir);
  }

  @Get("orders/:orderToken") @Publico(TOPES.escaparate) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Ver un pedido con el enlace recibido por correo" })
  pedido(@Param("storeId") t: string, @Param("orderToken") o: string) { return this.carrito.pedido(id(t), clave(o, "Ese pedido")); }
}
