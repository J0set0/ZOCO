import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Put, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { Idempotencia } from "../nucleo/idempotencia.js";
import { correo, leer, textoCorto, z } from "../nucleo/validar.js";
import { importe, moneda, textoLibre } from "../tiendas/tiendas.controlador.js";
import { pais } from "../tiendas/tiendas.servicio.js";
import { ComprasServicio } from "./compras.servicio.js";

const codigoDePais = z.string().trim().toUpperCase().refine((c) => pais(c) !== null, "Ese país no existe").nullable();
const telefono = z.string().trim().regex(/^\+?[\d\s().-]{6,30}$/, "Escribe un teléfono válido, por ejemplo 926 000 000").nullable();
const camposDeProveedor = { name: textoCorto("el nombre del proveedor", 120), email: correo.nullable().optional(), phone: telefono.optional(), country: codigoDePais.optional(), isDropshipper: z.boolean().optional(),
  leadTimeDays: z.number({ error: "Escribe un número de días" }).int("Días enteros").min(0, "No puede ser negativo").max(365, "Como mucho 365 días").nullable().optional(), notes: textoLibre(2000).optional() };
const CrearProveedor = z.object(camposDeProveedor);
const CambiarProveedor = z.object(camposDeProveedor).partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");
const DeLaVariante = z.object({ suppliers: z.array(z.object({ supplierId: z.uuid("Ese proveedor no existe"), supplierSku: textoLibre(64).optional(), costAmount: importe, currency: moneda.default("EUR"), isPrimary: z.boolean().optional() }), { error: "Indica los proveedores" }).max(20, "Demasiados proveedores")
  .refine((l) => new Set(l.map((x) => x.supplierId)).size === l.length, "Hay proveedores repetidos").refine((l) => l.filter((x) => x.isPrimary).length <= 1, "Solo un proveedor puede ser el habitual") });

const linea = z.object({ variantId: z.uuid("Elige una variante"), quantity: z.number({ error: "Escribe cuántas unidades" }).int("Unidades enteras").min(1, "Al menos una unidad").max(1_000_000, "Demasiadas unidades"), unitCost: importe });
const lineas = z.array(linea, { error: "Añade al menos una línea" }).min(1, "Añade al menos una línea").max(200, "Como mucho 200 líneas").refine((l) => new Set(l.map((x) => x.variantId)).size === l.length, "Hay una variante repetida: junta sus unidades en una sola línea");
const fecha = z.coerce.date({ error: "Esa fecha no es válida" }).nullable();
const CrearCompra = z.object({ supplierId: z.uuid("Elige un proveedor"), warehouseId: z.uuid("Elige el almacén al que llega"), currency: moneda.default("EUR"), expectedAt: fecha.optional(), items: lineas });
const CambiarCompra = z.object({ supplierId: z.uuid("Elige un proveedor"), warehouseId: z.uuid("Elige el almacén al que llega"), currency: moneda, expectedAt: fecha, items: lineas }).partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");
const DeCompras = Pagina.extend({ status: z.enum(["open", "draft", "sent", "partially_received", "received", "cancelled"], { error: "Ese filtro no existe" }).optional() });
const Recibir = z.object({ items: z.array(z.object({ itemId: z.uuid("Esa línea no existe"), quantity: z.number({ error: "Escribe cuántas unidades han llegado" }).int("Unidades enteras").min(1, "Al menos una unidad").max(1_000_000, "Demasiadas unidades") }), { error: "Indica qué ha llegado" })
  .min(1, "Indica qué ha llegado").refine((l) => new Set(l.map((x) => x.itemId)).size === l.length, "Hay una línea repetida") });
const id = (valor: string) => leer(Identificador, valor);

@ApiTags("Compras")
@Controller()
export class ComprasControlador {
  constructor(private readonly compras: ComprasServicio, private readonly idempotencia: Idempotencia) {}

  @Get("suppliers") @Permiso("existencias.ver")
  @ApiOperation({ summary: "Lista de proveedores" })
  proveedores(@Llama() q: Quien, @Query() consulta: unknown) { return this.compras.proveedores(q, leer(Pagina, consulta)); }

  @Post("suppliers") @Permiso("compras.gestionar")
  @ApiOperation({ summary: "Crear un proveedor" })
  crearProveedor(@Llama() q: Quien, @Body() cuerpo: unknown) { return this.compras.crearProveedor(q, leer(CrearProveedor, cuerpo)); }

  @Get("suppliers/:supplierId") @Permiso("existencias.ver")
  @ApiOperation({ summary: "Ver un proveedor" })
  proveedor(@Llama() q: Quien, @Param("supplierId") p: string) { return this.compras.verProveedor(q, id(p)); }

  @Patch("suppliers/:supplierId") @Permiso("compras.gestionar")
  @ApiOperation({ summary: "Cambiar un proveedor" })
  cambiarProveedor(@Llama() q: Quien, @Param("supplierId") p: string, @Body() cuerpo: unknown) { return this.compras.cambiarProveedor(q, id(p), leer(CambiarProveedor, cuerpo)); }

  @Delete("suppliers/:supplierId") @HttpCode(204) @Permiso("compras.gestionar")
  @ApiOperation({ summary: "Borrar un proveedor" })
  async borrarProveedor(@Llama() q: Quien, @Param("supplierId") p: string) { await this.compras.borrarProveedor(q, id(p)); }

  @Put("stores/:storeId/variants/:variantId/suppliers") @Permiso("compras.gestionar")
  @ApiOperation({ summary: "Fijar qué proveedores sirven una variante" })
  deLaVariante(@Llama() q: Quien, @Param("storeId") t: string, @Param("variantId") v: string, @Body() cuerpo: unknown) { return this.compras.fijarProveedoresDe(q, id(t), id(v), leer(DeLaVariante, cuerpo).suppliers); }

  @Get("purchase-orders") @Permiso("existencias.ver")
  @ApiOperation({ summary: "Lista de pedidos de compra" })
  lista(@Llama() q: Quien, @Query() consulta: unknown) { const { status, ...pagina } = leer(DeCompras, consulta); return this.compras.compras(q, pagina, status); }

  @Post("purchase-orders") @Permiso("compras.gestionar")
  @ApiOperation({ summary: "Crear un pedido de compra" })
  crear(@Llama() q: Quien, @Body() cuerpo: unknown) { return this.compras.crear(q, leer(CrearCompra, cuerpo)); }

  @Get("purchase-orders/:purchaseOrderId") @Permiso("existencias.ver")
  @ApiOperation({ summary: "Ver un pedido de compra" })
  ver(@Llama() q: Quien, @Param("purchaseOrderId") c: string) { return this.compras.ver(q, id(c)); }

  @Patch("purchase-orders/:purchaseOrderId") @Permiso("compras.gestionar")
  @ApiOperation({ summary: "Cambiar un pedido de compra" })
  cambiar(@Llama() q: Quien, @Param("purchaseOrderId") c: string, @Body() cuerpo: unknown) { return this.compras.cambiar(q, id(c), leer(CambiarCompra, cuerpo)); }

  @Delete("purchase-orders/:purchaseOrderId") @HttpCode(200) @Permiso("compras.gestionar")
  @ApiOperation({ summary: "Borrar un pedido de compra" })
  borrar(@Llama() q: Quien, @Param("purchaseOrderId") c: string) { return this.compras.borrar(q, id(c)); }

  @Post("purchase-orders/:purchaseOrderId/send") @HttpCode(200) @Permiso("compras.gestionar")
  @ApiOperation({ summary: "Dar por enviado al proveedor un pedido de compra" })
  enviar(@Llama() q: Quien, @Param("purchaseOrderId") c: string) { return this.compras.enviar(q, id(c)); }

  @Post("purchase-orders/:purchaseOrderId/receive") @HttpCode(200) @Permiso("compras.gestionar")
  @ApiOperation({ summary: "Apuntar lo recibido de un pedido de compra" })
  recibir(@Llama() q: Quien, @Param("purchaseOrderId") c: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(Recibir, cuerpo), compra = id(c);
    return this.idempotencia.unaVez(q, "compra.recibir:" + compra, clave, datos, () => this.compras.recibir(q, compra, datos.items));
  }
}
