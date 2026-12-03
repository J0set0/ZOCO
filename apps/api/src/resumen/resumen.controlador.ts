import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { ResumenServicio } from "./resumen.servicio.js";

@ApiTags("Inicio")
@Controller()
export class ResumenControlador {
  constructor(private readonly resumen: ResumenServicio) {}

  @Get("overview") @Permiso("pedidos.ver")
  @ApiOperation({ summary: "Lo vendido hoy y este mes, lo que hay que hacer y los últimos pedidos, en todas las tiendas a las que llega quien llama" })
  general(@Llama() q: Quien) { return this.resumen.general(q); }
}
