import { Body, Controller, Get, HttpCode, Post, Req } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { ConSesion, direccionDe, Yo, type Peticion, type Persona as Quien } from "../nucleo/acceso.js";
import { leer, z } from "../nucleo/validar.js";
import { ActualizacionesServicio } from "./actualizaciones.servicio.js";

const Pedir = z.object({ password: z.string({ error: "Escribe tu contraseña" }).min(1, "Escribe tu contraseña").max(200) });

@ApiTags("Sistema")
@Controller("system/update")
export class SistemaControlador {
  constructor(private readonly actualizaciones: ActualizacionesServicio) {}

  @Get() @ConSesion()
  @ApiOperation({ summary: "Qué versión hay instalada, si hay una nueva y cómo va la actualización (solo quien administra la instalación)" })
  ver(@Yo() quien: Quien) { return this.actualizaciones.ver(quien); }

  @Post("check") @HttpCode(200) @ConSesion()
  @ApiOperation({ summary: "Mirar en GitHub si hay versión nueva" })
  buscar(@Yo() quien: Quien) { return this.actualizaciones.buscar(quien); }

  @Post("apply") @HttpCode(202) @ConSesion()
  @ApiOperation({ summary: "Pedir al servidor que actualice ZOCO (vuelve a pedir la contraseña)" })
  pedir(@Yo() quien: Quien, @Body() cuerpo: unknown, @Req() peticion: Peticion) {
    const navegador = peticion.headers["user-agent"];
    return this.actualizaciones.pedir(quien, leer(Pedir, cuerpo).password, { ip: direccionDe(peticion), navegador: typeof navegador === "string" ? navegador.slice(0, 300) : null });
  }
}
