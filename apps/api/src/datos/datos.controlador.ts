import { Body, Controller, Get, Headers, Param, Post, Query, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { pipeline } from "node:stream/promises";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { Idempotencia } from "../nucleo/idempotencia.js";
import { leer, z } from "../nucleo/validar.js";
import { ExportacionesServicio } from "./exportaciones.servicio.js";

const PedirExportacion = z.object({
  storeId: z.uuid("Esa tienda no existe"),
  entity: z.enum(["products", "customers", "orders"], { error: "Di qué quieres exportar: productos, clientes o pedidos" }),
  format: z.enum(["excel", "estandar"], { error: "Elige el formato: para Excel o estándar" }).default("excel"),
});
const DeExportaciones = Pagina.extend({ storeId: z.uuid("Esa tienda no existe").optional() });
const id = (valor: string) => leer(Identificador, valor);

@ApiTags("Datos")
@Controller("exports")
export class DatosControlador {
  constructor(private readonly exportaciones: ExportacionesServicio, private readonly idempotencia: Idempotencia) {}

  @Post() @Permiso("clientes.exportar")
  @ApiOperation({ summary: "Exportar productos, clientes o pedidos de una tienda a un archivo CSV" })
  crear(@Llama() q: Quien, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(PedirExportacion, cuerpo);
    return this.idempotencia.unaVez(q, "exportar", clave, datos, () => this.exportaciones.crear(q, datos));
  }

  @Get() @Permiso("clientes.exportar")
  @ApiOperation({ summary: "Exportaciones pedidas" })
  lista(@Llama() q: Quien, @Query() consulta: unknown) { const { storeId, ...pagina } = leer(DeExportaciones, consulta); return this.exportaciones.lista(q, pagina, storeId); }

  @Get(":exportId") @Permiso("clientes.exportar")
  @ApiOperation({ summary: "Estado de una exportación y enlace de descarga" })
  ver(@Llama() q: Quien, @Param("exportId") e: string) { return this.exportaciones.ver1(q, id(e)); }

  @Get(":exportId/download") @Permiso("clientes.exportar")
  @ApiOperation({ summary: "Descargar el archivo de una exportación" })
  async descargar(@Llama() q: Quien, @Param("exportId") e: string, @Res() res: Response): Promise<void> {
    const a = await this.exportaciones.descargar(q, id(e));
    res.status(200);
    res.setHeader("Content-Type", a.mime);
    res.setHeader("Content-Length", String(a.bytes));
    res.setHeader("Content-Disposition", `attachment; filename="${a.nombre.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(a.nombre)}`);
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    await pipeline(a.flujo, res).catch(() => res.destroy());
  }
}
