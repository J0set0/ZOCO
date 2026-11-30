import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Put, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { Idempotencia } from "../nucleo/idempotencia.js";
import { leer, textoCorto, z } from "../nucleo/validar.js";
import { textoLibre } from "../tiendas/tiendas.controlador.js";
import { pais } from "../tiendas/tiendas.servicio.js";
import { ExistenciasServicio } from "./existencias.servicio.js";

const codigoDePais = z.string({ error: "Elige un país" }).trim().toUpperCase().refine((c) => pais(c) !== null, "Ese país no existe");
const codigo = z.string({ error: "Escribe el código" }).trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{0,29}$/, "El código solo admite letras, números y guiones, hasta 30 caracteres");
const camposDeAlmacen = { name: textoCorto("el nombre del almacén", 80), code: codigo.optional(), line1: textoLibre(160).optional(), city: textoLibre(80).optional(), region: textoLibre(80).optional(), postalCode: textoLibre(16).optional(),
  country: codigoDePais.optional(), isActive: z.boolean().optional() };
const CrearAlmacen = z.object(camposDeAlmacen);
const CambiarAlmacen = z.object(camposDeAlmacen).partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");
const Almacenes = z.object({ warehouseIds: z.array(z.uuid("Alguno de esos almacenes no existe"), { error: "Elige los almacenes" }).max(50, "Demasiados almacenes").refine((l) => new Set(l).size === l.length, "Hay almacenes repetidos") });

const unidades = (max = 1_000_000) => z.number({ error: "Escribe un número de unidades" }).int("Unidades enteras").min(-max, "Demasiadas unidades").max(max, "Demasiadas unidades");
const nota = textoLibre(300).optional();
const Ajuste = z.object({ variantId: z.uuid("Elige una variante"), warehouseId: z.uuid("Elige un almacén"), quantity: unidades().refine((n) => n !== 0, "El cambio no puede ser cero").optional(),
  onHand: unidades().min(0, "No puede haber menos de cero").optional(), note: nota })
  .refine((d) => (d.quantity === undefined) !== (d.onHand === undefined), { path: ["quantity"], message: "Indica cuántas unidades sumar o restar, o cuántas hay tras contarlas: una de las dos cosas" });
const Traspaso = z.object({ variantId: z.uuid("Elige una variante"), fromWarehouseId: z.uuid("Elige el almacén de salida"), toWarehouseId: z.uuid("Elige el almacén de llegada"), quantity: unidades().min(1, "Hay que mover al menos una unidad"), note: nota })
  .refine((d) => d.fromWarehouseId !== d.toWarehouseId, { path: ["toWarehouseId"], message: "El almacén de llegada tiene que ser distinto del de salida" });
const DeExistencias = Pagina.extend({ q: z.string().trim().max(100).optional(), low: z.enum(["true", "false"], { error: "Ese filtro no existe" }).default("false") });
const DeMovimientos = Pagina.extend({ variantId: z.uuid("Esa variante no existe").optional(), warehouseId: z.uuid("Ese almacén no existe").optional() });
const Aviso = z.object({ lowStockThreshold: z.number({ error: "Escribe un número de unidades" }).int("Unidades enteras").min(0, "No puede ser negativo").max(1_000_000, "Demasiadas unidades").nullable() });
const id = (valor: string) => leer(Identificador, valor);

@ApiTags("Existencias")
@Controller()
export class ExistenciasControlador {
  constructor(private readonly existencias: ExistenciasServicio, private readonly idempotencia: Idempotencia) {}

  @Get("warehouses") @Permiso("existencias.ver")
  @ApiOperation({ summary: "Lista de almacenes" })
  almacenes(@Llama() q: Quien, @Query() consulta: unknown) { return this.existencias.almacenes(q, leer(Pagina, consulta)); }

  @Post("warehouses") @Permiso("existencias.gestionar")
  @ApiOperation({ summary: "Crear un almacén" })
  crearAlmacen(@Llama() q: Quien, @Body() cuerpo: unknown) { return this.existencias.crearAlmacen(q, leer(CrearAlmacen, cuerpo)); }

  @Get("warehouses/:warehouseId") @Permiso("existencias.ver")
  @ApiOperation({ summary: "Ver un almacén" })
  almacen(@Llama() q: Quien, @Param("warehouseId") a: string) { return this.existencias.verAlmacen(q, id(a)); }

  @Patch("warehouses/:warehouseId") @Permiso("existencias.gestionar")
  @ApiOperation({ summary: "Cambiar un almacén" })
  cambiarAlmacen(@Llama() q: Quien, @Param("warehouseId") a: string, @Body() cuerpo: unknown) { return this.existencias.cambiarAlmacen(q, id(a), leer(CambiarAlmacen, cuerpo)); }

  @Delete("warehouses/:warehouseId") @HttpCode(204) @Permiso("existencias.gestionar")
  @ApiOperation({ summary: "Borrar un almacén" })
  async borrarAlmacen(@Llama() q: Quien, @Param("warehouseId") a: string) { await this.existencias.borrarAlmacen(q, id(a)); }

  @Put("stores/:storeId/warehouses") @Permiso("existencias.gestionar")
  @ApiOperation({ summary: "Fijar qué almacenes usa la tienda" })
  fijarAlmacenes(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown) { return this.existencias.fijarAlmacenes(q, id(t), leer(Almacenes, cuerpo).warehouseIds); }

  @Get("stores/:storeId/inventory") @Permiso("existencias.ver")
  @ApiOperation({ summary: "Existencias de la tienda por variante y almacén" })
  lista(@Llama() q: Quien, @Param("storeId") t: string, @Query() consulta: unknown) { const { q: busca, low, ...pagina } = leer(DeExistencias, consulta); return this.existencias.existencias(q, id(t), pagina, { q: busca || undefined, low: low === "true" }); }

  @Post("stores/:storeId/inventory/adjustments") @Permiso("existencias.gestionar")
  @ApiOperation({ summary: "Ajustar existencias a mano, con su motivo" })
  ajustar(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(Ajuste, cuerpo), tienda = id(t);
    return this.idempotencia.unaVez(q, "existencias.ajustar:" + tienda, clave, datos, () => this.existencias.ajustar(q, tienda, datos));
  }

  @Post("stores/:storeId/inventory/transfers") @Permiso("existencias.gestionar")
  @ApiOperation({ summary: "Mover existencias de un almacén a otro" })
  traspasar(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(Traspaso, cuerpo), tienda = id(t);
    return this.idempotencia.unaVez(q, "existencias.traspasar:" + tienda, clave, datos, () => this.existencias.traspasar(q, tienda, datos));
  }

  @Get("stores/:storeId/inventory/movements") @Permiso("existencias.ver")
  @ApiOperation({ summary: "Entradas y salidas de existencias" })
  movimientos(@Llama() q: Quien, @Param("storeId") t: string, @Query() consulta: unknown) { const { variantId, warehouseId, ...pagina } = leer(DeMovimientos, consulta); return this.existencias.movimientos(q, id(t), pagina, { variantId, warehouseId }); }

  @Patch("stores/:storeId/inventory/:variantId/threshold") @Permiso("existencias.gestionar")
  @ApiOperation({ summary: "Fijar a partir de cuántas unidades avisar" })
  aviso(@Llama() q: Quien, @Param("storeId") t: string, @Param("variantId") v: string, @Body() cuerpo: unknown) { return this.existencias.fijarAviso(q, id(t), id(v), leer(Aviso, cuerpo).lowStockThreshold); }
}
