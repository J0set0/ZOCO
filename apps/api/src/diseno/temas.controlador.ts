import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { ConSesion, Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador } from "../nucleo/comun.js";
import { leer, textoCorto, z } from "../nucleo/validar.js";
import { TemasServicio } from "./temas.servicio.js";

const id = (valor: string) => leer(Identificador, valor);
const Crear = z.object({ templateKey: z.string({ error: "Elige una plantilla" }).trim().max(64), name: textoCorto("el nombre del tema", 80).optional() });
const color = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Escribe el color como #RRGGBB, por ejemplo #8A5A3B");
const texto = (max: number) => z.string().trim().max(max, `Como mucho ${max} caracteres`).nullable().optional();
const foto = z.uuid("Esa foto no existe").nullable().optional();
const Ajustes = z.object({
  acento: color.nullable().optional(), logo: foto, intro: texto(300), anuncio: z.boolean({ error: "Di si se enseña el aviso de envíos" }).optional(),
  portada: z.object({ titular: texto(80), boton: texto(30), foto }).strict().optional(),
}).strict();
const Cambiar = z.object({ name: textoCorto("el nombre del tema", 80).optional(), designTokens: Ajustes.optional() }).refine((d) => d.name !== undefined || d.designTokens !== undefined, "No hay nada que cambiar");
const T = "stores/:storeId/themes";

@ApiTags("Diseño")
@Controller()
export class TemasControlador {
  constructor(private readonly temas: TemasServicio) {}

  @Get("templates") @ConSesion()
  @ApiOperation({ summary: "Plantillas que se pueden elegir para una tienda" })
  plantillas() { return this.temas.plantillas(); }

  @Get(T) @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Lista de temas" })
  lista(@Llama() q: Quien, @Param("storeId") t: string) { return this.temas.lista(q, id(t)); }

  @Post(T) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Crear un tema" })
  crear(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown) { return this.temas.crear(q, id(t), leer(Crear, cuerpo)); }

  @Get(T + "/:temaId") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Ver un tema" })
  uno(@Llama() q: Quien, @Param("storeId") t: string, @Param("temaId") x: string) { return this.temas.uno(q, id(t), id(x)); }

  @Patch(T + "/:temaId") @Permiso("diseno.editar")
  @ApiOperation({ summary: "Cambiar un tema" })
  cambiar(@Llama() q: Quien, @Param("storeId") t: string, @Param("temaId") x: string, @Body() cuerpo: unknown) { return this.temas.cambiar(q, id(t), id(x), leer(Cambiar, cuerpo)); }

  @Delete(T + "/:temaId") @HttpCode(204) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Borrar un tema" })
  async borrar(@Llama() q: Quien, @Param("storeId") t: string, @Param("temaId") x: string) { await this.temas.borrar(q, id(t), id(x)); }

  @Post(T + "/:temaId/activate") @HttpCode(200) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Activar un tema" })
  activar(@Llama() q: Quien, @Param("storeId") t: string, @Param("temaId") x: string) { return this.temas.activar(q, id(t), id(x)); }
}
