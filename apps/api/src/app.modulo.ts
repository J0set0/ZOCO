import { Module } from "@nestjs/common";
import { CONFIGURACION, leerConfiguracion } from "./configuracion.js";
import { SaludControlador } from "./salud/salud.controlador.js";
import { SaludServicio } from "./salud/salud.servicio.js";

@Module({
  controllers: [SaludControlador],
  providers: [{ provide: CONFIGURACION, useFactory: () => leerConfiguracion() }, SaludServicio],
})
export class AppModulo {}
