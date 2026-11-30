import { Controller, Get, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { Publico } from "../nucleo/acceso.js";
import { SaludServicio } from "./salud.servicio.js";

@ApiTags("Sistema")
@Controller("salud")
export class SaludControlador {
  constructor(private readonly salud: SaludServicio) {}

  @Get() @Publico()
  @ApiOperation({ summary: "Estado de la plataforma y de los servicios de los que depende" })
  async ver(@Res({ passthrough: true }) respuesta: Response) {
    const informe = await this.salud.informe();
    // 503 si algo está caído, para que la vigilancia lo detecte sin leer el cuerpo.
    respuesta.status(informe.estado === "bien" ? 200 : 503);
    return informe;
  }
}
