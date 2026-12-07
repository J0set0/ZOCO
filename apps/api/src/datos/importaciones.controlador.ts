import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { Idempotencia } from "../nucleo/idempotencia.js";
import { leer, z } from "../nucleo/validar.js";
import { ImportacionesServicio } from "./importaciones.servicio.js";

const Importar = z.object({
  assetId: z.uuid("Sube antes el archivo CSV"),
  entity: z.enum(["products", "customers"], { error: "Di qué quieres importar: productos o clientes" }),
  dryRun: z.boolean().optional(),
  // Con los productos, traer también sus fotos de las direcciones que dice el archivo.
  photos: z.boolean({ error: "Di si se traen también las fotos" }).optional(),
});
const id = (valor: string) => leer(Identificador, valor);

@ApiTags("Datos")
@Controller("stores/:storeId/imports")
export class ImportacionesControlador {
  constructor(private readonly importaciones: ImportacionesServicio, private readonly idempotencia: Idempotencia) {}

  @Post() @Permiso("datos.importar")
  @ApiOperation({ summary: "Comprobar un CSV (sin guardar nada) o empezar a importarlo" })
  async crear(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(Importar, cuerpo), tienda = id(t);
    if (datos.dryRun) return this.importaciones.crear(q, tienda, datos);
    return this.idempotencia.unaVez(q, "importar:" + tienda, clave, datos, () => this.importaciones.crear(q, tienda, datos));
  }

  @Get() @Permiso("datos.importar")
  @ApiOperation({ summary: "Importaciones hechas y en marcha" })
  lista(@Llama() q: Quien, @Param("storeId") t: string, @Query() consulta: unknown) { return this.importaciones.lista(q, id(t), leer(Pagina, consulta)); }

  @Get(":importId") @Permiso("datos.importar")
  @ApiOperation({ summary: "Avance de una importación" })
  ver(@Llama() q: Quien, @Param("storeId") t: string, @Param("importId") i: string) { return this.importaciones.ver1(q, id(t), id(i)); }

  @Get(":importId/errors") @Permiso("datos.importar")
  @ApiOperation({ summary: "Filas que no se han podido traer, con el motivo" })
  errores(@Llama() q: Quien, @Param("storeId") t: string, @Param("importId") i: string, @Query() consulta: unknown) { return this.importaciones.errores(q, id(t), id(i), leer(Pagina, consulta)); }

  @Post(":importId/cancel") @HttpCode(200) @Permiso("datos.importar")
  @ApiOperation({ summary: "Parar una importación" })
  cancelar(@Llama() q: Quien, @Param("storeId") t: string, @Param("importId") i: string) { return this.importaciones.cancelar(q, id(t), id(i)); }
}
