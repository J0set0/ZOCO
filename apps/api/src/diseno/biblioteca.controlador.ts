import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Query, Req, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador } from "../nucleo/comun.js";
import { noValido, Problema } from "../nucleo/errores.js";
import { Idempotencia } from "../nucleo/idempotencia.js";
import { leer, textoCorto, z } from "../nucleo/validar.js";
import type { AjustesDeTema } from "./ajustes.js";
import { BibliotecaServicio } from "./biblioteca.servicio.js";
import { convertirPlantilla, MAX_BYTES_DE_PLANTILLA, NOMBRE_DE_ORIGEN } from "./importar-plantilla.js";
import { Ajustes } from "./temas.controlador.js";
import { PLANTILLAS, type ClaveDePlantilla } from "./temas.servicio.js";

const id = (valor: string) => leer(Identificador, valor);
const descripcion = z.string().trim().max(300, "Como mucho 300 caracteres").nullable().optional();
const DeUnTema = z.object({ storeId: Identificador, themeId: Identificador }, { error: "Di de qué tienda y de qué tema" }).strict();
const Crear = z.object({ name: textoCorto("el nombre de la plantilla", 80), description: descripcion, baseKey: z.string().trim().max(64).optional(), from: DeUnTema.optional() }).strict()
  .refine((d) => Boolean(d.baseKey) !== Boolean(d.from), { path: ["baseKey"], message: "Elige una plantilla de serie de la que partir o el tema de una tienda, una de las dos cosas" });
const Cambiar = z.object({ name: textoCorto("el nombre de la plantilla", 80).optional(), description: descripcion }).strict().refine((d) => d.name !== undefined || d.description !== undefined, "No hay nada que cambiar");
const Version = z.object({ from: DeUnTema, note: z.string().trim().max(200, "Como mucho 200 caracteres").nullable().optional() }).strict();
const Numero = z.number({ error: "Di qué versión" }).int("Di qué versión").min(1, "Esa versión no existe");
const Restaurar = z.object({ version: Numero }).strict();
const Aplicar = z.object({
  storeIds: z.array(Identificador, { error: "Elige al menos una tienda" }).min(1, "Elige al menos una tienda").max(20, "Como mucho 20 tiendas de una vez"),
  activate: z.boolean({ error: "Di si se activa ya" }).default(false), version: Numero.optional(),
}).strict();
// Lo que acompaña al archivo que se importa: va en la dirección, porque el cuerpo de la petición es el archivo tal cual.
const Importar = z.object({
  file: z.string({ error: "Di cómo se llama el archivo" }).trim().min(1, "Di cómo se llama el archivo").max(200),
  name: z.string().trim().max(80, "Como mucho 80 caracteres").optional(),
  // Nadie más que quien importa sabe si puede usar esa plantilla: tiene que decirlo.
  rights: z.literal("yes", { error: "Marca que tienes derecho a usar esta plantilla en tus tiendas" }),
  license: z.string().trim().max(300, "Como mucho 300 caracteres").optional(),
  baseKey: z.string().trim().max(64).refine((k) => k in PLANTILLAS, "Esa plantilla de serie no existe").optional(),
}).strict();
/** Lee el archivo entero en memoria, cortando en cuanto pasa del tope: no se fía del tamaño que dice la petición. */
async function leerArchivo(peticion: Request): Promise<Uint8Array> {
  const trozos: Buffer[] = [];
  let total = 0;
  for await (const trozo of peticion) {
    total += (trozo as Buffer).length;
    if (total > MAX_BYTES_DE_PLANTILLA) throw noValido([{ field: "file", message: "El archivo pesa demasiado: como mucho 20 MB" }], "Ese archivo no se puede importar");
    trozos.push(trozo as Buffer);
  }
  return new Uint8Array(Buffer.concat(trozos));
}
const B = "library/templates";

@ApiTags("Diseño")
@Controller()
export class BibliotecaControlador {
  constructor(private readonly biblioteca: BibliotecaServicio, private readonly idempotencia: Idempotencia) {}

  @Get(B) @Permiso("tiendas.ver")
  @ApiOperation({ summary: "La biblioteca de plantillas de la organización, con las tiendas donde se usa cada una" })
  lista(@Llama() q: Quien) { return this.biblioteca.lista(q); }

  @Post(B) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Guardar una plantilla nueva: en blanco sobre una de serie o con el aspecto de un tema de una tienda (sin sus fotos ni su logotipo)" })
  crear(@Llama() q: Quien, @Body() cuerpo: unknown) { return this.biblioteca.crear(q, leer(Crear, cuerpo)); }

  @Post(B + "/import") @Permiso("diseno.editar")
  @ApiOperation({ summary: "Importar una plantilla de un archivo: una de ZOCO exportada, un tema de Shopify en ZIP o una web o proyecto en ZIP. Solo se leen datos: nada del archivo se ejecuta" })
  async importar(@Llama() q: Quien, @Query() consulta: unknown, @Req() peticion: Request, @Headers("content-type") tipo?: string) {
    if (tipo?.toLowerCase().includes("json") || tipo?.toLowerCase().includes("form")) throw new Problema(415, "tipo_no_admitido", "El archivo se sube tal cual", "Manda su contenido directamente, sin formulario.");
    const datos = leer(Importar, consulta);
    const c = convertirPlantilla(datos.file, await leerArchivo(peticion), datos.baseKey as ClaveDePlantilla | undefined);
    // El aspecto que sale del archivo pasa por las mismas reglas que el de cualquier tema: lo que no cumple, no entra.
    const comprobado = Ajustes.safeParse(c.diseno);
    if (!comprobado.success) throw noValido([{ field: "file", message: "El aspecto que trae ese archivo no es válido en ZOCO: " + (comprobado.error.issues[0]?.message ?? "no se entiende") }], "Ese archivo no se puede importar");
    const nombre = datos.name || c.nombre || datos.file.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 80) || "Plantilla importada";
    const guardada = await this.biblioteca.guardarImportada(q, { name: nombre, description: c.descripcion, baseKey: c.base, design: comprobado.data as AjustesDeTema, source: NOMBRE_DE_ORIGEN[c.informe.kind], license: datos.license || null, report: c.informe });
    return { ...guardada, report: c.informe };
  }

  @Get(B + "/:templateId/export") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Descargar una plantilla de la biblioteca en un archivo, para guardarla o llevarla a otro ZOCO" })
  async exportar(@Llama() q: Quien, @Param("templateId") p: string, @Res() res: Response) {
    const { nombre, archivo } = await this.biblioteca.exportar(q, id(p));
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${nombre}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(JSON.stringify(archivo, null, 2));
  }

  @Get(B + "/:templateId") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Una plantilla de la biblioteca, con sus versiones y dónde se usa" })
  una(@Llama() q: Quien, @Param("templateId") p: string) { return this.biblioteca.una(q, id(p)); }

  @Patch(B + "/:templateId") @Permiso("diseno.editar")
  @ApiOperation({ summary: "Cambiar el nombre o la descripción de una plantilla" })
  cambiar(@Llama() q: Quien, @Param("templateId") p: string, @Body() cuerpo: unknown) { return this.biblioteca.cambiar(q, id(p), leer(Cambiar, cuerpo)); }

  @Delete(B + "/:templateId") @HttpCode(204) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Borrar una plantilla de la biblioteca. Las tiendas que la usan no cambian" })
  async borrar(@Llama() q: Quien, @Param("templateId") p: string) { await this.biblioteca.borrar(q, id(p)); }

  @Post(B + "/:templateId/versions") @Permiso("diseno.editar")
  @ApiOperation({ summary: "Guardar una versión nueva con el aspecto que tiene ahora un tema de una tienda" })
  version(@Llama() q: Quien, @Param("templateId") p: string, @Body() cuerpo: unknown) { return this.biblioteca.nuevaVersion(q, id(p), leer(Version, cuerpo)); }

  @Post(B + "/:templateId/restore") @HttpCode(200) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Volver a una versión anterior (se guarda como versión nueva)" })
  restaurar(@Llama() q: Quien, @Param("templateId") p: string, @Body() cuerpo: unknown) { return this.biblioteca.restaurar(q, id(p), leer(Restaurar, cuerpo).version); }

  @Post(B + "/:templateId/duplicate") @Permiso("diseno.editar")
  @ApiOperation({ summary: "Duplicar una plantilla" })
  duplicar(@Llama() q: Quien, @Param("templateId") p: string, @Headers("idempotency-key") clave?: string) {
    const plantilla = id(p);
    return this.idempotencia.unaVez(q, "plantilla.duplicar:" + plantilla, clave, null, () => this.biblioteca.duplicar(q, plantilla));
  }

  @Post(B + "/:templateId/apply") @HttpCode(200) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Poner una plantilla en una o varias tiendas, como tema guardado de cada una, y activarla si se pide" })
  aplicar(@Llama() q: Quien, @Param("templateId") p: string, @Body() cuerpo: unknown) { return this.biblioteca.aplicar(q, id(p), leer(Aplicar, cuerpo)); }
}
