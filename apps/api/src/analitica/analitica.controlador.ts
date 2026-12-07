import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, Publico, type Quien } from "../nucleo/acceso.js";
import { Identificador } from "../nucleo/comun.js";
import { TOPES } from "../nucleo/servicios.js";
import { leer, z } from "../nucleo/validar.js";
import { AnaliticaServicio } from "./analitica.servicio.js";
import { CLASES_DE_PAGINA, VisitasServicio } from "./visitas.servicio.js";

const Dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "El día va así: 2026-12-31").refine((d) => !Number.isNaN(Date.parse(d + "T12:00:00Z")) && new Date(d + "T12:00:00Z").toISOString().slice(0, 10) === d, "Ese día no existe");
/** El periodo se pide con sus dos días o con «last»: los últimos 7, 30 o 90 días, o lo que va de mes. Sin nada, los últimos 30 días. */
const Periodo = z.object({ from: Dia.optional(), to: Dia.optional(), last: z.enum(["7", "30", "90", "month"], { error: "Ese periodo no existe" }).optional(), storeId: Identificador.optional() })
  .refine((p) => !p.last || (!p.from && !p.to), { path: ["last"], message: "Elige los días o el periodo, no las dos cosas" });
const Pagina = z.object({
  kind: z.enum(CLASES_DE_PAGINA, { error: "Esa clase de página no existe" }),
  productId: Identificador.nullish(),
  // De dónde vino quien visita: solo se guarda el nombre del sitio.
  referrer: z.string().max(2000).nullish(),
});

@ApiTags("Analítica")
@Controller()
export class AnaliticaControlador {
  constructor(private readonly analitica: AnaliticaServicio, private readonly visitas: VisitasServicio) {}

  @Get("analytics") @Permiso("analitica.ver")
  @ApiOperation({ summary: "Visitas, conversión, ventas, margen, comparación con el periodo anterior y entre tiendas, y lo que merece atención" })
  ver(@Llama() quien: Quien, @Query() consulta: unknown) { return this.analitica.ver(quien, leer(Periodo, consulta)); }

  @Post("storefront/:storeId/visits") @HttpCode(204) @Publico(TOPES.escaparate)
  @ApiOperation({ summary: "Apunta una página vista en la tienda. Sin datos personales: no guarda la dirección ni usa cookies" })
  async vista(@Param("storeId") tienda: string, @Body() cuerpo: unknown): Promise<void> {
    await this.visitas.vista(leer(Identificador, tienda), leer(Pagina, cuerpo));
  }
}
