import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { ConSesion, Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador } from "../nucleo/comun.js";
import { leer, textoCorto, z } from "../nucleo/validar.js";
import { ANIMACIONES, ESPACIADOS, ESTILOS_DE_BOTON, FORMAS_DE_BOTON } from "./ajustes.js";
import { LETRAS, TemasServicio, type AjustesDeTema } from "./temas.servicio.js";

const id = (valor: string) => leer(Identificador, valor);
const Crear = z.object({ templateKey: z.string({ error: "Elige una plantilla" }).trim().max(64), name: textoCorto("el nombre del tema", 80).optional() });
const color = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Escribe el color como #RRGGBB, por ejemplo #8A5A3B");
const texto = (max: number) => z.string().trim().max(max, `Como mucho ${max} caracteres`).nullable().optional();
const foto = z.uuid("Esa foto no existe").nullable().optional();
const obligatorio = (que: string, max: number) => z.string({ error: `Escribe ${que}` }).trim().min(1, `Escribe ${que}`).max(max, `Como mucho ${max} caracteres`);
const lado = z.enum(["izquierda", "derecha"], { error: "Elige izquierda o derecha" }).optional();
// Adónde lleva un botón: una dirección de la tienda (empieza por /) o una de fuera con https.
const enlace = z.string().trim().max(500).refine((u) => /^https:\/\/[^\s<>"]+$/.test(u) || /^\/([A-Za-z0-9_?=&.%-][A-Za-z0-9/_?=&.%-]*)?$/.test(u), "Tiene que empezar por https:// o ser una dirección de la tienda que empiece por /").nullable().optional();
const cantidad = (min: number, max: number) => z.number({ error: "Escribe un número" }).int("Escribe un número entero").min(min, `Como poco ${min}`).max(max, `Como mucho ${max}`).optional();
/** Un botón necesita su texto y adónde lleva, los dos. */
const conBoton = <T extends { boton?: string | null; enlace?: string | null }>(p: T) => !p.boton === !p.enlace;
const errorDeBoton = { message: "El botón necesita su texto y adónde lleva", path: ["enlace"] };
const Seccion = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("heroe"), props: z.object({ titular: texto(80), boton: texto(30), foto, lado }).strict() }),
  z.object({ tipo: z.literal("intro"), props: z.object({ texto: texto(300) }).strict() }),
  z.object({ tipo: z.literal("categorias"), props: z.object({ cantidad: cantidad(2, 6) }).strict() }),
  z.object({ tipo: z.literal("rejilla-productos"), props: z.object({ titulo: texto(60), cantidad: cantidad(2, 12), categoria: z.string().trim().regex(/^[a-z0-9-]{1,120}$/, "Esa categoría no existe").nullable().optional(),
    // Cuál se marca como recomendado (el primero, el segundo…) y con qué palabra.
    recomendado: z.number({ error: "Escribe un número" }).int("Escribe un número entero").min(1, "Como poco 1").max(12, "Como mucho 12").nullable().optional(), etiqueta: texto(24) }).strict() }),
  z.object({ tipo: z.literal("promesa"), props: z.object({}).strict() }),
  z.object({ tipo: z.literal("texto-y-foto"), props: z.object({ titulo: obligatorio("el título", 80), texto: obligatorio("el texto", 1500), foto, lado, boton: texto(30), enlace }).strict().refine(conBoton, errorDeBoton) }),
  z.object({ tipo: z.literal("banner"), props: z.object({ titulo: obligatorio("el título", 80), texto: texto(200), foto: z.uuid({ error: "Elige la foto" }), boton: texto(30), enlace }).strict().refine(conBoton, errorDeBoton) }),
  z.object({ tipo: z.literal("preguntas"), props: z.object({ titulo: texto(80),
    lista: z.array(z.object({ pregunta: obligatorio("la pregunta", 160), respuesta: obligatorio("la respuesta", 1000) }).strict(), { error: "Escribe al menos una pregunta" }).min(1, "Escribe al menos una pregunta").max(20, "Como mucho 20 preguntas") }).strict() }),
  // Comparar de dos a cuatro opciones fila a fila: cada fila dice, con un sí o un no, qué opciones la tienen.
  z.object({ tipo: z.literal("comparador"), props: z.object({ titulo: texto(80),
    columnas: z.array(obligatorio("el nombre de la opción", 24), { error: "Escribe las opciones que se comparan" }).min(2, "Como poco dos opciones").max(4, "Como mucho cuatro opciones"),
    destacada: z.number({ error: "Escribe un número" }).int("Escribe un número entero").min(1, "Como poco 1").max(4, "Como mucho 4").nullable().optional(), etiqueta: texto(24),
    filas: z.array(z.object({ nombre: obligatorio("qué se compara", 80), valores: z.array(z.boolean({ error: "Di sí o no" })).min(2).max(4) }).strict(), { error: "Escribe al menos una fila" }).min(1, "Escribe al menos una fila").max(16, "Como mucho 16 filas"),
    boton: texto(30), enlace }).strict().refine(conBoton, errorDeBoton)
    .refine((p) => p.filas.every((f) => f.valores.length === p.columnas.length), { message: "Cada fila tiene que decir sí o no para todas las opciones", path: ["filas"] })
    .refine((p) => !p.destacada || p.destacada <= p.columnas.length, { message: "Esa opción no existe", path: ["destacada"] }) }),
  // Ver el producto por pestañas: al tocar una, cambian la foto y su texto.
  z.object({ tipo: z.literal("visor"), props: z.object({ titulo: texto(80),
    pestanas: z.array(z.object({ nombre: obligatorio("el nombre de la pestaña", 24), titulo: texto(80), texto: obligatorio("el texto", 600), foto }).strict(), { error: "Escribe al menos dos pestañas" }).min(2, "Como poco dos pestañas").max(8, "Como mucho ocho pestañas") }).strict() }),
  // Un test: cada respuesta apunta a un resultado y gana el más alto de los elegidos (el que cubre la necesidad mayor).
  z.object({ tipo: z.literal("test"), props: z.object({ titulo: texto(80),
    preguntas: z.array(z.object({ pregunta: obligatorio("la pregunta", 160),
      respuestas: z.array(z.object({ texto: obligatorio("la respuesta", 80), resultado: z.number({ error: "Di a qué resultado lleva" }).int().min(1, "Ese resultado no existe").max(4, "Ese resultado no existe") }).strict()).min(2, "Como poco dos respuestas").max(4, "Como mucho cuatro respuestas") }).strict(),
      { error: "Escribe al menos una pregunta" }).min(1, "Escribe al menos una pregunta").max(5, "Como mucho cinco preguntas"),
    resultados: z.array(z.object({ nombre: obligatorio("el nombre del resultado", 40), texto: obligatorio("el texto del resultado", 300), boton: texto(30), enlace }).strict().refine(conBoton, errorDeBoton),
      { error: "Escribe al menos dos resultados" }).min(2, "Como poco dos resultados").max(4, "Como mucho cuatro resultados") }).strict()
    .refine((p) => p.preguntas.every((q) => q.respuestas.every((r) => r.resultado <= p.resultados.length)), { message: "Una respuesta lleva a un resultado que no existe", path: ["preguntas"] }) }),
  // Cifras: de dos a cuatro números enteros con su rótulo. Son datos de la tienda: lo que diga cada una tiene que ser verdad.
  z.object({ tipo: z.literal("cifras"), props: z.object({ titulo: texto(80),
    lista: z.array(z.object({ numero: z.number({ error: "Escribe un número" }).int("Escribe un número entero").min(0, "Como poco 0").max(9999999, "Como mucho 9.999.999"), texto: obligatorio("qué cuenta la cifra", 60) }).strict(), { error: "Escribe al menos dos cifras" }).min(2, "Como poco dos cifras").max(4, "Como mucho cuatro cifras") }).strict() }),
], { error: "Ese tipo de sección no existe" }).and(z.object({ id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Identificador de sección no válido").max(64), visible: z.boolean().default(true) }));
export const Ajustes = z.object({
  acento: color.nullable().optional(), logo: foto, intro: texto(300), anuncio: z.boolean({ error: "Di si se enseña el aviso de envíos" }).optional(),
  portada: z.object({ titular: texto(80), boton: texto(30), foto }).strict().optional(),
  inicio: z.array(Seccion).max(20, "Como mucho 20 secciones en la portada").refine((l) => new Set(l.map((x) => x.id)).size === l.length, "Hay dos secciones con el mismo identificador").optional(),
  colores: z.object({ fondo: color.nullable().optional(), texto: color.nullable().optional() }).strict().optional(),
  letras: z.object({ titulos: z.enum(LETRAS, { error: "Esa letra no está disponible" }).nullable().optional(), texto: z.enum(LETRAS, { error: "Esa letra no está disponible" }).nullable().optional() }).strict().optional(),
  botones: z.object({
    forma: z.enum(FORMAS_DE_BOTON, { error: "Elige cómo son las esquinas" }).nullable().optional(), estilo: z.enum(ESTILOS_DE_BOTON, { error: "Elige relleno o solo borde" }).nullable().optional(),
    grosor: z.union([z.literal(1), z.literal(2), z.literal(3)], { error: "Elige el grosor del borde: fino, medio o grueso" }).nullable().optional(),
    fondo: color.nullable().optional(), texto: color.nullable().optional(), borde: color.nullable().optional(), mayusculas: z.boolean({ error: "Di si la letra va en mayúsculas" }).nullable().optional(),
  }).strict().optional(),
  animaciones: z.object({
    botones: z.enum(ANIMACIONES.botones, { error: "Esa animación de los botones no existe" }).nullable().optional(), fotos: z.enum(ANIMACIONES.fotos, { error: "Esa animación de las fotos no existe" }).nullable().optional(),
    secciones: z.enum(ANIMACIONES.secciones, { error: "Esa animación de las secciones no existe" }).nullable().optional(), cesta: z.enum(ANIMACIONES.cesta, { error: "Esa animación de la cesta no existe" }).nullable().optional(),
  }).strict().optional(),
  espaciado: z.enum(ESPACIADOS, { error: "Elige el espaciado normal o el amplio" }).nullable().optional(),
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

  @Put(T + "/:temaId/draft") @Permiso("diseno.editar")
  @ApiOperation({ summary: "Guardar el borrador del constructor visual (lo ve la vista previa, no el público)" })
  borrador(@Llama() q: Quien, @Param("storeId") t: string, @Param("temaId") x: string, @Body() cuerpo: unknown) { return this.temas.guardarBorrador(q, id(t), id(x), leer(Ajustes, cuerpo) as AjustesDeTema); }

  @Post(T + "/:temaId/draft/publish") @HttpCode(200) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Publicar el borrador del constructor visual" })
  publicar(@Llama() q: Quien, @Param("storeId") t: string, @Param("temaId") x: string) { return this.temas.publicarBorrador(q, id(t), id(x)); }

  @Delete(T + "/:temaId/draft") @Permiso("diseno.editar")
  @ApiOperation({ summary: "Descartar el borrador del constructor visual" })
  descartar(@Llama() q: Quien, @Param("storeId") t: string, @Param("temaId") x: string) { return this.temas.descartarBorrador(q, id(t), id(x)); }

  @Post(T + "/:temaId/activate") @HttpCode(200) @Permiso("diseno.editar")
  @ApiOperation({ summary: "Activar un tema" })
  activar(@Llama() q: Quien, @Param("storeId") t: string, @Param("temaId") x: string) { return this.temas.activar(q, id(t), id(x)); }
}
