import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { Idempotencia } from "../nucleo/idempotencia.js";
import { leer, z } from "../nucleo/validar.js";
import { importe } from "../tiendas/tiendas.controlador.js";
import { TarjetasServicio } from "./tarjetas.servicio.js";

const id = (valor: string) => leer(Identificador, valor);
const Crear = z.object({
  amount: importe,
  expiresAt: z.coerce.date({ error: "Esa fecha no es válida" }).nullable().optional(),
  customerId: z.uuid("Elige un cliente de la lista").nullable().optional(),
  note: z.string({ error: "Escribe la nota" }).trim().max(200, "Como mucho 200 letras").nullable().optional(),
}).strict();
const G = "stores/:storeId/gift-cards";

@ApiTags("Tarjetas regalo")
@Controller()
export class TarjetasControlador {
  constructor(private readonly tarjetas: TarjetasServicio, private readonly idempotencia: Idempotencia) {}

  @Get(G) @Permiso("pagos.ver")
  @ApiOperation({ summary: "Lista de tarjetas regalo" })
  lista(@Llama() q: Quien, @Param("storeId") t: string, @Query() consulta: unknown) { return this.tarjetas.lista(q, id(t), leer(Pagina, consulta)); }

  @Post(G) @Permiso("descuentos.gestionar")
  @ApiOperation({ summary: "Crear una tarjeta regalo. El código se enseña una sola vez" })
  crear(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const tienda = id(t), datos = leer(Crear, cuerpo);
    // El código no se guarda en ningún sitio, tampoco en la respuesta para no repetir: quien repita la petición recibe la tarjeta sin él.
    return this.idempotencia.unaVez<Awaited<ReturnType<TarjetasServicio["crear"]>> | (Omit<Awaited<ReturnType<TarjetasServicio["crear"]>>, "code"> & { code: null })>(
      q, "tarjeta_regalo.crear:" + tienda, clave, datos, () => this.tarjetas.crear(q, tienda, datos), (t) => ({ ...t, code: null }));
  }

  @Get(G + "/:tarjetaId") @Permiso("pagos.ver")
  @ApiOperation({ summary: "Ver una tarjeta regalo y sus movimientos" })
  uno(@Llama() q: Quien, @Param("storeId") t: string, @Param("tarjetaId") g: string) { return this.tarjetas.uno(q, id(t), id(g)); }

  @Post(G + "/:tarjetaId/disable") @HttpCode(200) @Permiso("descuentos.gestionar")
  @ApiOperation({ summary: "Anular una tarjeta regalo" })
  anular(@Llama() q: Quien, @Param("storeId") t: string, @Param("tarjetaId") g: string) { return this.tarjetas.anular(q, id(t), id(g)); }
}
