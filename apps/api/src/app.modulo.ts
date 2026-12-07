import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { AccesoControlador } from "./acceso/acceso.controlador.js";
import { AccesoServicio } from "./acceso/acceso.servicio.js";
import { ALMACEN, crearAlmacen } from "./archivos/almacen.js";
import { ArchivosControlador } from "./archivos/archivos.controlador.js";
import { ArchivosServicio } from "./archivos/archivos.servicio.js";
import { CatalogoControlador } from "./catalogo/catalogo.controlador.js";
import { CatalogoServicio } from "./catalogo/catalogo.servicio.js";
import { ClientesControlador } from "./clientes/clientes.controlador.js";
import { ClientesServicio } from "./clientes/clientes.servicio.js";
import { ComprasControlador } from "./compras/compras.controlador.js";
import { ComprasServicio } from "./compras/compras.servicio.js";
import { DatosControlador } from "./datos/datos.controlador.js";
import { ExportacionesServicio } from "./datos/exportaciones.servicio.js";
import { ImportacionesControlador } from "./datos/importaciones.controlador.js";
import { ImportacionesServicio } from "./datos/importaciones.servicio.js";
import { CONFIGURACION, leerConfiguracion, type Configuracion } from "./configuracion.js";
import { FacturasControlador } from "./facturas/facturas.controlador.js";
import { FacturasServicio } from "./facturas/facturas.servicio.js";
import { CarritoControlador } from "./escaparate/carrito.controlador.js";
import { DescuentosControlador } from "./descuentos/descuentos.controlador.js";
import { DescuentosServicio } from "./descuentos/descuentos.servicio.js";
import { MenusControlador } from "./diseno/menus.controlador.js";
import { CuentasControlador } from "./escaparate/cuentas.controlador.js";
import { CuentasServicio } from "./escaparate/cuentas.servicio.js";
import { DominiosControlador } from "./tiendas/dominios.controlador.js";
import { Dns, DominiosServicio } from "./tiendas/dominios.servicio.js";
import { VistaPreviaControlador } from "./diseno/vista-previa.controlador.js";
import { VistaPreviaServicio } from "./diseno/vista-previa.servicio.js";
import { MenusServicio } from "./diseno/menus.servicio.js";
import { PaginasControlador } from "./diseno/paginas.controlador.js";
import { PaginasServicio } from "./diseno/paginas.servicio.js";
import { BibliotecaControlador } from "./diseno/biblioteca.controlador.js";
import { BibliotecaServicio } from "./diseno/biblioteca.servicio.js";
import { TemasControlador } from "./diseno/temas.controlador.js";
import { TemasServicio } from "./diseno/temas.servicio.js";
import { CarritoServicio } from "./escaparate/carrito.servicio.js";
import { EscaparateControlador } from "./escaparate/escaparate.controlador.js";
import { EscaparateServicio } from "./escaparate/escaparate.servicio.js";
import { PublicarServicio } from "./escaparate/publicar.servicio.js";
import { PedidosControlador } from "./pedidos/pedidos.controlador.js";
import { PagosControlador } from "./pagos/pagos.controlador.js";
import { PagosServicio } from "./pagos/pagos.servicio.js";
import { Pasarelas } from "./pagos/pasarelas.servicio.js";
import { PedidosServicio } from "./pedidos/pedidos.servicio.js";
import { ExistenciasControlador } from "./existencias/existencias.controlador.js";
import { ExistenciasServicio } from "./existencias/existencias.servicio.js";
import { Guardian } from "./nucleo/acceso.js";
import { FiltroDeErrores } from "./nucleo/errores.js";
import { Idempotencia } from "./nucleo/idempotencia.js";
import { Bd, Correo, Limites, Memoria } from "./nucleo/servicios.js";
import { OrganizacionControlador } from "./organizacion/organizacion.controlador.js";
import { OrganizacionServicio } from "./organizacion/organizacion.servicio.js";
import { SaludControlador } from "./salud/salud.controlador.js";
import { SaludServicio } from "./salud/salud.servicio.js";
import { TarjetasControlador } from "./tarjetas/tarjetas.controlador.js";
import { TarjetasServicio } from "./tarjetas/tarjetas.servicio.js";
import { ResumenControlador } from "./resumen/resumen.controlador.js";
import { ResumenServicio } from "./resumen/resumen.servicio.js";
import { Ia } from "./traducciones/ia.js";
import { Herramientas } from "./inteligencia/herramientas.js";
import { InteligenciaControlador } from "./inteligencia/inteligencia.controlador.js";
import { InteligenciaServicio } from "./inteligencia/inteligencia.servicio.js";
import { Propuestas } from "./inteligencia/propuestas.js";
import { TraduccionesControlador } from "./traducciones/traducciones.controlador.js";
import { TraduccionesServicio } from "./traducciones/traducciones.servicio.js";
import { ActualizacionesServicio } from "./sistema/actualizaciones.servicio.js";
import { AnaliticaControlador } from "./analitica/analitica.controlador.js";
import { AnaliticaServicio } from "./analitica/analitica.servicio.js";
import { VisitasServicio } from "./analitica/visitas.servicio.js";
import { SistemaControlador } from "./sistema/sistema.controlador.js";
import { TiendasControlador } from "./tiendas/tiendas.controlador.js";
import { TiendasServicio } from "./tiendas/tiendas.servicio.js";

@Module({
  controllers: [SaludControlador, AccesoControlador, OrganizacionControlador, TiendasControlador, CatalogoControlador, ExistenciasControlador, ClientesControlador, ComprasControlador, PedidosControlador, FacturasControlador, ArchivosControlador, DatosControlador, ImportacionesControlador, EscaparateControlador, CarritoControlador, TemasControlador, PaginasControlador, MenusControlador, VistaPreviaControlador, DescuentosControlador, DominiosControlador, CuentasControlador, PagosControlador, TarjetasControlador, ResumenControlador, TraduccionesControlador, SistemaControlador, AnaliticaControlador, BibliotecaControlador, InteligenciaControlador],
  providers: [
    { provide: CONFIGURACION, useFactory: () => leerConfiguracion() },
    { provide: ALMACEN, useFactory: (cfg: Configuracion) => crearAlmacen(cfg.almacen), inject: [CONFIGURACION] },
    Herramientas, Propuestas, InteligenciaServicio,
    Bd, Memoria, Limites, Correo, SaludServicio, AccesoServicio, OrganizacionServicio, Idempotencia, TiendasServicio, CatalogoServicio, ExistenciasServicio, ClientesServicio, ComprasServicio, PedidosServicio, FacturasServicio, ArchivosServicio, ExportacionesServicio, ImportacionesServicio, EscaparateServicio, PublicarServicio, CarritoServicio, TemasServicio, PaginasServicio, MenusServicio, VistaPreviaServicio, DescuentosServicio, Dns, DominiosServicio, CuentasServicio, Pasarelas, PagosServicio, TarjetasServicio, ResumenServicio, Ia, TraduccionesServicio, ActualizacionesServicio, AnaliticaServicio, VisitasServicio, BibliotecaServicio,
    { provide: APP_GUARD, useClass: Guardian },
    { provide: APP_FILTER, useClass: FiltroDeErrores },
  ],
})
export class AppModulo {}
