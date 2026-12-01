// ZOCO · Las direcciones de «Mi cuenta» en la tienda pública. La sesión del cliente llega en la cabecera x-zoco-cliente (la pone el
// servidor de la tienda desde su cookie). Entrar y pedir códigos tienen tope de intentos.
import { Body, Controller, Get, Header, Headers, HttpCode, Param, Patch, Post, Req } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { isIP } from "node:net";
import { direccionDe, Publico, type Peticion } from "../nucleo/acceso.js";
import { Identificador } from "../nucleo/comun.js";
import { noEncontrado, Problema } from "../nucleo/errores.js";
import { TOPES } from "../nucleo/servicios.js";
import { claveNueva, correo, leer, z } from "../nucleo/validar.js";
import { CuentasServicio } from "./cuentas.servicio.js";

const id = (valor: string) => leer(Identificador, valor);
const ip = (peticion: Peticion) => { const d = direccionDe(peticion); return isIP(d) ? d : null; };
const sesion = (valor?: string) => { if (!valor || !/^[A-Za-z0-9_-]{43}$/.test(valor)) throw new Problema(401, "cliente.sin_sesion", "Tienes que entrar en tu cuenta"); return valor; };
const PedirCodigo = z.object({ email: correo }).strict();
const Entrar = z.object({ email: correo, code: z.string().trim().regex(/^\d{6}$/, "El código son 6 cifras").optional(), password: z.string().max(200).optional() }).strict()
  .refine((d) => (d.code === undefined) !== (d.password === undefined), "Escribe el código o la contraseña");
const nombre = z.string().trim().max(80, "Como mucho 80 caracteres").nullable().optional().transform((v) => (v ? v : v === undefined ? undefined : null));
const CambiarYo = z.object({ firstName: nombre, lastName: nombre, phone: z.string().trim().max(30, "Como mucho 30 caracteres").regex(/^[+\d\s().-]*$/, "Escribe solo números, espacios y +").nullable().optional() }).strict();
const PonerClave = z.object({ password: claveNueva, currentPassword: z.string().max(200).optional() }).strict();

@ApiTags("Tienda pública")
@Controller("storefront/:storeId/customers")
export class CuentasControlador {
  constructor(private readonly cuentas: CuentasServicio) {}

  @Post("login-code") @HttpCode(202) @Publico(TOPES.cuenta) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Mandar un código por correo para entrar como cliente" })
  pedirCodigo(@Param("storeId") t: string, @Body() cuerpo: unknown, @Req() peticion: Peticion) { return this.cuentas.pedirCodigo(id(t), leer(PedirCodigo, cuerpo).email, ip(peticion)); }

  @Post("login") @HttpCode(200) @Publico(TOPES.cuenta) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Entrar como cliente (con código o contraseña)" })
  entrar(@Param("storeId") t: string, @Body() cuerpo: unknown, @Req() peticion: Peticion, @Headers("user-agent") agente?: string) {
    return this.cuentas.entrar(id(t), leer(Entrar, cuerpo), ip(peticion), agente ?? null);
  }

  @Post("logout") @HttpCode(204) @Publico(TOPES.carrito) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Salir de la cuenta de cliente" })
  async salir(@Param("storeId") t: string, @Headers("x-zoco-cliente") s?: string) { await this.cuentas.salir(id(t), sesion(s)); }

  @Get("me") @Publico(TOPES.escaparate) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Mis datos de cliente" })
  yo(@Param("storeId") t: string, @Headers("x-zoco-cliente") s?: string) { return this.cuentas.yo(id(t), sesion(s)); }

  @Patch("me") @Publico(TOPES.carrito) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Cambiar mis datos de cliente" })
  cambiarYo(@Param("storeId") t: string, @Body() cuerpo: unknown, @Headers("x-zoco-cliente") s?: string) { return this.cuentas.cambiarYo(id(t), sesion(s), leer(CambiarYo, cuerpo)); }

  @Post("me/password") @HttpCode(200) @Publico(TOPES.cuenta) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Poner o cambiar mi contraseña de cliente" })
  ponerClave(@Param("storeId") t: string, @Body() cuerpo: unknown, @Headers("x-zoco-cliente") s?: string) { return this.cuentas.ponerClave(id(t), sesion(s), leer(PonerClave, cuerpo)); }

  @Get("me/orders") @Publico(TOPES.escaparate) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Mis pedidos" })
  misPedidos(@Param("storeId") t: string, @Headers("x-zoco-cliente") s?: string) { return this.cuentas.misPedidos(id(t), sesion(s)); }

  @Get("me/orders/:number") @Publico(TOPES.escaparate) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Uno de mis pedidos" })
  miPedido(@Param("storeId") t: string, @Param("number") n: string, @Headers("x-zoco-cliente") s?: string) {
    if (!/^\d{1,12}$/.test(n)) throw noEncontrado("Ese pedido");
    return this.cuentas.miPedido(id(t), sesion(s), Number(n));
  }

  @Get("me/downloads") @Publico(TOPES.escaparate) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Mis descargas" })
  misDescargas(@Param("storeId") t: string, @Headers("x-zoco-cliente") s?: string) { return this.cuentas.misDescargas(id(t), sesion(s)); }

  @Post("me/downloads/:downloadId/link") @HttpCode(200) @Publico(TOPES.carrito) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Un enlace para descargar ahora uno de mis productos digitales" })
  enlace(@Param("storeId") t: string, @Param("downloadId") g: string, @Headers("x-zoco-cliente") s?: string) { return this.cuentas.enlaceDeDescarga(id(t), sesion(s), id(g)); }
}
