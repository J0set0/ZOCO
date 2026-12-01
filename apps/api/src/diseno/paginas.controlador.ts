import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador } from "../nucleo/comun.js";
import { leer, textoCorto, z } from "../nucleo/validar.js";
import { limpiarDireccion, PaginasServicio } from "./paginas.servicio.js";

const id = (valor: string) => leer(Identificador, valor);
const direccion = z.string().max(200, "Como mucho 60 caracteres").transform(limpiarDireccion).refine((v) => v.length > 0, "Escribe la dirección con letras o números, por ejemplo envios-y-devoluciones");
const textoOpcional = (max: number) => z.string().trim().max(max, `Como mucho ${max} caracteres`).nullable().optional().transform((v) => (v ? v : null));
let serie = 0;
const Bloque = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/).optional(), type: z.literal("texto", { error: "Ese tipo de bloque no existe" }),
  props: z.object({ titulo: z.string().trim().max(120, "El título de un bloque tiene como mucho 120 caracteres").optional(), texto: z.string({ error: "Escribe el texto del bloque" }).trim().max(10000, "Un bloque tiene como mucho 10.000 caracteres") }).strict(),
}).strict().transform((b) => ({ id: b.id ?? `bloque-${Date.now().toString(36)}-${++serie}`, type: b.type, props: { ...(b.props.titulo ? { titulo: b.props.titulo } : {}), texto: b.props.texto } }));
const Contenido = z.object({ sections: z.array(Bloque, { error: "Añade los bloques de la página" }).max(30, "Como mucho 30 bloques") }).strict();
const Crear = z.object({ title: textoCorto("el título de la página", 120), slug: direccion.optional(), content: Contenido.optional() });
const Cambiar = z.object({ title: textoCorto("el título de la página", 120).optional(), slug: direccion.optional(), seoTitle: textoOpcional(70), seoDescription: textoOpcional(160),
  status: z.enum(["draft", "published"], { error: "Ese estado no existe" }).optional() }).refine((d) => Object.values(d).some((v) => v !== undefined), "No hay nada que cambiar");
const Guardar = z.object({ content: Contenido, note: textoOpcional(200) });
const A = "stores/:storeId/pages";

@ApiTags("Diseño")
@Controller()
export class PaginasControlador {
  constructor(private readonly paginas: PaginasServicio) {}

  @Get(A) @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Lista de páginas" })
  lista(@Llama() q: Quien, @Param("storeId") t: string) { return this.paginas.lista(q, id(t)); }

  @Post(A) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Crear una página" })
  crear(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown) { return this.paginas.crear(q, id(t), leer(Crear, cuerpo)); }

  @Get(A + "/:paginaId") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Ver una página" })
  uno(@Llama() q: Quien, @Param("storeId") t: string, @Param("paginaId") p: string) { return this.paginas.uno(q, id(t), id(p)); }

  @Patch(A + "/:paginaId") @Permiso("diseno.editar")
  @ApiOperation({ summary: "Cambiar una página" })
  cambiar(@Llama() q: Quien, @Param("storeId") t: string, @Param("paginaId") p: string, @Body() cuerpo: unknown) { return this.paginas.cambiar(q, id(t), id(p), leer(Cambiar, cuerpo)); }

  @Delete(A + "/:paginaId") @HttpCode(204) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Borrar una página" })
  async borrar(@Llama() q: Quien, @Param("storeId") t: string, @Param("paginaId") p: string) { await this.paginas.borrar(q, id(t), id(p)); }

  @Get(A + "/:paginaId/versions") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Versiones guardadas de una página" })
  versiones(@Llama() q: Quien, @Param("storeId") t: string, @Param("paginaId") p: string) { return this.paginas.versiones(q, id(t), id(p)); }

  @Post(A + "/:paginaId/versions") @Permiso("diseno.editar")
  @ApiOperation({ summary: "Guardar una versión nueva de una página (se valida el formato)" })
  guardar(@Llama() q: Quien, @Param("storeId") t: string, @Param("paginaId") p: string, @Body() cuerpo: unknown) { return this.paginas.guardar(q, id(t), id(p), leer(Guardar, cuerpo)); }

  @Get(A + "/:paginaId/versions/:versionId") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Ver una versión de una página" })
  version(@Llama() q: Quien, @Param("storeId") t: string, @Param("paginaId") p: string, @Param("versionId") v: string) { return this.paginas.version(q, id(t), id(p), id(v)); }

  @Post(A + "/:paginaId/versions/:versionId/restore") @HttpCode(200) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Recuperar una versión anterior como borrador" })
  recuperar(@Llama() q: Quien, @Param("storeId") t: string, @Param("paginaId") p: string, @Param("versionId") v: string) { return this.paginas.recuperar(q, id(t), id(p), id(v)); }
}
