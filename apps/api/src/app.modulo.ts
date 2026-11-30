import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { AccesoControlador } from "./acceso/acceso.controlador.js";
import { AccesoServicio } from "./acceso/acceso.servicio.js";
import { CONFIGURACION, leerConfiguracion } from "./configuracion.js";
import { Guardian } from "./nucleo/acceso.js";
import { FiltroDeErrores } from "./nucleo/errores.js";
import { Bd, Correo, Limites, Memoria } from "./nucleo/servicios.js";
import { SaludControlador } from "./salud/salud.controlador.js";
import { SaludServicio } from "./salud/salud.servicio.js";

@Module({
  controllers: [SaludControlador, AccesoControlador],
  providers: [
    { provide: CONFIGURACION, useFactory: () => leerConfiguracion() },
    Bd, Memoria, Limites, Correo, SaludServicio, AccesoServicio,
    { provide: APP_GUARD, useClass: Guardian },
    { provide: APP_FILTER, useClass: FiltroDeErrores },
  ],
})
export class AppModulo {}
