import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador } from "../nucleo/comun.js";
import { leer, textoCorto, z } from "../nucleo/validar.js";
import { importe, importeOpcional } from "../tiendas/tiendas.controlador.js";
import { DescuentosServicio } from "./descuentos.servicio.js";

const id = (valor: string) => leer(Identificador, valor);
const fecha = z.coerce.date({ error: "Esa fecha no es válida" }).nullable().optional();
const veces = z.number({ error: "Escribe un número de veces" }).int("Un número entero").min(1, "Al menos 1").max(1_000_000, "Demasiadas").nullable().optional();
const codigo = z.string({ error: "Escribe el código del cupón" }).trim().min(1, "Escribe el código del cupón").regex(/^[A-Za-z0-9_-]{3,40}$/, "De 3 a 40 letras o números, sin espacios, por ejemplo BIENVENIDA10").transform((c) => c.toUpperCase());
const porcentaje = z.union([z.string(), z.number()], { error: "Escribe el porcentaje" }).transform((v) => String(v).trim().replace(",", ".").replace(/\s*%$/, ""))
  .pipe(z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, "Escribe un porcentaje, por ejemplo 10 o 12,5"));
const ids = (que: string) => z.array(z.uuid(`Elige ${que}`)).max(100, "Como mucho 100");
const Campos = {
  name: textoCorto("el nombre del descuento", 120),
  kind: z.enum(["percentage", "fixed_amount", "free_shipping", "buy_x_get_y"], { error: "Elige qué tipo de descuento es" }),
  buyQuantity: z.number({ error: "Escribe cuántas se pagan" }).int("Un número entero").min(1, "Al menos 1").max(100, "Como mucho 100").nullable().optional(),
  getQuantity: z.number({ error: "Escribe cuántas salen gratis" }).int("Un número entero").min(1, "Al menos 1").max(100, "Como mucho 100").nullable().optional(),
  percent: porcentaje.nullable().optional(), amount: importe.nullable().optional(), automatic: z.boolean().optional(), code: codigo.nullable().optional(),
  minOrderAmount: importeOpcional, startsAt: fecha, endsAt: fecha, usageLimit: veces, usageLimitPerCustomer: veces,
  productIds: ids("los productos").optional(), categoryIds: ids("las categorías").optional(), isEnabled: z.boolean().optional(),
};
const Crear = z.object(Campos).strict();
const Cambiar = z.object(Campos).partial().strict().refine((d) => Object.values(d).some((v) => v !== undefined), "No hay nada que cambiar");
const D = "stores/:storeId/discounts";

@ApiTags("Descuentos")
@Controller()
export class DescuentosControlador {
  constructor(private readonly descuentos: DescuentosServicio) {}

  @Get(D) @Permiso("productos.ver")
  @ApiOperation({ summary: "Lista de descuentos" })
  lista(@Llama() q: Quien, @Param("storeId") t: string) { return this.descuentos.lista(q, id(t)); }

  @Post(D) @Permiso("descuentos.gestionar")
  @ApiOperation({ summary: "Crear un descuento" })
  crear(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown) { return this.descuentos.crear(q, id(t), leer(Crear, cuerpo)); }

  @Get(D + "/:descuentoId") @Permiso("productos.ver")
  @ApiOperation({ summary: "Ver un descuento" })
  uno(@Llama() q: Quien, @Param("storeId") t: string, @Param("descuentoId") d: string) { return this.descuentos.uno(q, id(t), id(d)); }

  @Patch(D + "/:descuentoId") @Permiso("descuentos.gestionar")
  @ApiOperation({ summary: "Cambiar un descuento" })
  cambiar(@Llama() q: Quien, @Param("storeId") t: string, @Param("descuentoId") d: string, @Body() cuerpo: unknown) { return this.descuentos.cambiar(q, id(t), id(d), leer(Cambiar, cuerpo)); }

  @Delete(D + "/:descuentoId") @HttpCode(204) @Permiso("descuentos.gestionar")
  @ApiOperation({ summary: "Borrar un descuento" })
  async borrar(@Llama() q: Quien, @Param("storeId") t: string, @Param("descuentoId") d: string) { await this.descuentos.borrar(q, id(t), id(d)); }
}
