import { Controller, Delete, HttpCode, Param, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador } from "../nucleo/comun.js";
import { leer } from "../nucleo/validar.js";
import { VistaPreviaServicio } from "./vista-previa.servicio.js";

const id = (valor: string) => leer(Identificador, valor);

@ApiTags("Diseño")
@Controller()
export class VistaPreviaControlador {
  constructor(private readonly vista: VistaPreviaServicio) {}

  @Post("stores/:storeId/preview-links") @HttpCode(201) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Crear un enlace privado para ver la tienda sin publicarla" })
  crear(@Llama() q: Quien, @Param("storeId") t: string) { return this.vista.crear(q, id(t)); }

  @Post("stores/:storeId/preview-links/builder") @HttpCode(200) @Permiso("diseno.editar")
  @ApiOperation({ summary: "La dirección con la que el constructor visual enseña la tienda dentro del panel, con los cambios sin publicar" })
  constructorVisual(@Llama() q: Quien, @Param("storeId") t: string) { return this.vista.paraElConstructor(q, id(t)); }

  @Delete("stores/:storeId/preview-links") @HttpCode(200) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Anular todos los enlaces de vista previa dados hasta ahora" })
  anular(@Llama() q: Quien, @Param("storeId") t: string) { return this.vista.anular(q, id(t)); }
}
