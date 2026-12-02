import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Put, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { Idempotencia } from "../nucleo/idempotencia.js";
import { leer, textoCorto, z } from "../nucleo/validar.js";
import { gramos, importe, importeOpcional, moneda, textoLibre } from "../tiendas/tiendas.controlador.js";
import { CatalogoServicio } from "./catalogo.servicio.js";

// ───────────── Datos que se aceptan ─────────────
const direccion = z.string({ error: "Escribe la dirección" }).trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Solo letras minúsculas, números y guiones, por ejemplo «camiseta-azul»").max(60, "Como mucho 60 caracteres");
const posicion = z.number({ error: "La posición debe ser un número" }).int().min(0).max(100000);
const referencia = z.string().trim().min(1, "Escribe la referencia o déjala sin poner").max(64, "Como mucho 64 caracteres").regex(/^[\w.\-/]+$/, "La referencia solo admite letras, números, puntos, guiones y barras").nullable();
const variosIds = (que: string) => z.array(z.uuid(`Alguna de esas ${que} no existe`), { error: `Elige las ${que}` }).max(50, "Demasiadas").refine((l) => new Set(l).size === l.length, "Hay repetidas");

const Precio = z.object({ currency: moneda.optional(), amount: importe, compareAtAmount: importeOpcional, costAmount: importeOpcional });
const camposDeVariante = { title: textoCorto("el nombre de la variante", 120), sku: referencia.optional(), barcode: textoLibre(64).optional(), weightGrams: gramos, trackInventory: z.boolean().optional(), position: posicion.optional(),
  isDefault: z.boolean().optional(), attributeValueIds: variosIds("opciones").optional() };
const CrearVariante = z.object({ ...camposDeVariante, price: Precio.optional() });
const CambiarVariante = z.object(camposDeVariante).partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");

const camposDeProducto = { title: textoCorto("el nombre del producto", 200), description: textoLibre(20000).optional(), delivery: z.enum(["shipped", "download"], { error: "Di si se envía o se descarga" }).optional(), vendor: textoLibre(120).optional(),
  taxClassId: z.uuid("Ese tipo de impuesto no existe").nullable().optional(), seoTitle: textoLibre(70).optional(), seoDescription: textoLibre(160).optional() };
const CrearProducto = z.object({ ...camposDeProducto, isGiftCard: z.boolean({ error: "Di si es una tarjeta regalo" }).optional(), categoryIds: variosIds("categorías").optional(), variant: z.object({ ...camposDeVariante, title: camposDeVariante.title.optional(), price: Precio.optional() }).optional() });
const CambiarProducto = z.object({ ...camposDeProducto, slug: direccion, status: z.enum(["draft", "active"], { error: "Ese estado no existe. Para archivar usa la acción de archivar" }) }).partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");
const DeProductos = Pagina.extend({ status: z.enum(["draft", "active", "archived", "live", "all"], { error: "Ese filtro no existe" }).default("live"), q: z.string().trim().max(100).optional(), categoryId: z.uuid("Esa categoría no existe").optional() });
const Duplicar = z.object({ title: textoCorto("el nombre de la copia", 200).optional() });
const Categorias = z.object({ categoryIds: variosIds("categorías") });
const Pack = z.object({ items: z.array(z.object({ variantId: z.uuid("Ese producto no existe"), quantity: z.number({ error: "Di cuántas lleva" }).int("Tiene que ser un número entero").min(1, "Al menos 1").max(99, "Como mucho 99") }),
  { error: "Di lo que lleva el pack" }).max(20, "Un pack lleva como mucho 20 cosas distintas").refine((l) => new Set(l.map((x) => x.variantId)).size === l.length, "Hay una cosa repetida: súmale las unidades") });

const camposDeCategoria = { name: textoCorto("el nombre de la categoría", 120), slug: direccion.optional(), parentId: z.uuid("Esa categoría madre no existe").nullable().optional(), description: textoLibre(5000).optional(), position: posicion.optional(),
  seoTitle: textoLibre(70).optional(), seoDescription: textoLibre(160).optional() };
const CrearCategoria = z.object(camposDeCategoria);
const CambiarCategoria = z.object(camposDeCategoria).partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");

const valores = z.array(textoCorto("cada valor", 60), { error: "Escribe los valores" }).min(1, "Escribe al menos un valor, por ejemplo «M»").max(100, "Como mucho 100 valores").refine((l) => new Set(l.map((v) => v.toLowerCase())).size === l.length, "Hay valores repetidos");
const CrearCaracteristica = z.object({ name: textoCorto("el nombre, por ejemplo «Talla»", 60), values: valores });
const CambiarCaracteristica = z.object({ name: textoCorto("el nombre", 60), values: valores }).partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");

const id = (valor: string) => leer(Identificador, valor);
const P = ":storeId/products/:productId", V = P + "/variants/:variantId";

@ApiTags("Catálogo")
@Controller("stores")
export class CatalogoControlador {
  constructor(private readonly catalogo: CatalogoServicio, private readonly idempotencia: Idempotencia) {}

  // ───────────── Productos ─────────────
  @Get(":storeId/products") @Permiso("productos.ver")
  @ApiOperation({ summary: "Lista de productos" })
  lista(@Llama() q: Quien, @Param("storeId") t: string, @Query() consulta: unknown) { const { status, q: busca, categoryId, ...pagina } = leer(DeProductos, consulta); return this.catalogo.productos(q, id(t), pagina, { status, q: busca || undefined, categoryId }); }

  @Post(":storeId/products") @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Crear un producto" })
  crear(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown) { return this.catalogo.crear(q, id(t), leer(CrearProducto, cuerpo)); }

  @Get(P) @Permiso("productos.ver")
  @ApiOperation({ summary: "Ver un producto" })
  ver(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string) { return this.catalogo.ver(q, id(t), id(p)); }

  @Patch(P) @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Cambiar un producto" })
  cambiar(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Body() cuerpo: unknown) { return this.catalogo.cambiar(q, id(t), id(p), leer(CambiarProducto, cuerpo)); }

  @Delete(P) @HttpCode(204) @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Borrar un producto" })
  async borrar(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string) { await this.catalogo.borrar(q, id(t), id(p)); }

  @Post(P + "/archive") @HttpCode(200) @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Archivar un producto" })
  archivar(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string) { return this.catalogo.archivar(q, id(t), id(p)); }

  @Post(P + "/duplicate") @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Duplicar un producto" })
  duplicar(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(Duplicar, cuerpo), tienda = id(t), producto = id(p);
    return this.idempotencia.unaVez(q, "producto.duplicar:" + producto, clave, datos, () => this.catalogo.duplicar(q, tienda, producto, datos.title));
  }

  @Get(P + "/bundle/options") @Permiso("productos.ver")
  @ApiOperation({ summary: "Lo que puede llevar un pack: lo que se envía, con su mismo impuesto, sin archivar y que no es otro pack" })
  opcionesDePack(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string) { return this.catalogo.opcionesDePack(q, id(t), id(p)); }

  @Put(P + "/bundle") @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Convertir un producto en pack con lo que lleva, cambiar lo que lleva o, sin nada, dejar de ser pack" })
  pack(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Body() cuerpo: unknown) { return this.catalogo.ponerPack(q, id(t), id(p), leer(Pack, cuerpo).items); }

  @Put(P + "/categories") @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Fijar las categorías de un producto" })
  categoriasDe(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Body() cuerpo: unknown) { return this.catalogo.ponerCategorias(q, id(t), id(p), leer(Categorias, cuerpo).categoryIds); }

  // ───────────── Variantes y precios ─────────────
  @Get(P + "/variants") @Permiso("productos.ver")
  @ApiOperation({ summary: "Lista de variantes de un producto" })
  variantes(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Query() consulta: unknown) { return this.catalogo.variantes(q, id(t), id(p), leer(Pagina, consulta)); }

  @Post(P + "/variants") @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Crear una variante" })
  crearVariante(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Body() cuerpo: unknown) { return this.catalogo.crearVariante(q, id(t), id(p), leer(CrearVariante, cuerpo)); }

  @Get(V) @Permiso("productos.ver")
  @ApiOperation({ summary: "Ver una variante" })
  variante(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Param("variantId") v: string) { return this.catalogo.verVarianteDe(q, id(t), id(p), id(v)); }

  @Patch(V) @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Cambiar una variante" })
  cambiarVariante(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Param("variantId") v: string, @Body() cuerpo: unknown) { return this.catalogo.cambiarVariante(q, id(t), id(p), id(v), leer(CambiarVariante, cuerpo)); }

  @Delete(V) @HttpCode(204) @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Borrar una variante" })
  async borrarVariante(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Param("variantId") v: string) { await this.catalogo.borrarVariante(q, id(t), id(p), id(v)); }

  @Get(V + "/prices") @Permiso("productos.ver")
  @ApiOperation({ summary: "Precios de una variante y su historial" })
  precios(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Param("variantId") v: string) { return this.catalogo.precios(q, id(t), id(p), id(v)); }

  @Put(V + "/prices") @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Fijar el precio, el precio anterior y el coste de una variante" })
  fijarPrecio(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Param("variantId") v: string, @Body() cuerpo: unknown) { return this.catalogo.fijarPrecio(q, id(t), id(p), id(v), leer(Precio, cuerpo)); }

  // ───────────── Categorías ─────────────
  @Get(":storeId/categories") @Permiso("productos.ver")
  @ApiOperation({ summary: "Lista de categorías" })
  categorias(@Llama() q: Quien, @Param("storeId") t: string, @Query() consulta: unknown) { return this.catalogo.categorias(q, id(t), leer(Pagina, consulta)); }

  @Post(":storeId/categories") @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Crear una categoría" })
  crearCategoria(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown) { return this.catalogo.crearCategoria(q, id(t), leer(CrearCategoria, cuerpo)); }

  @Get(":storeId/categories/:categoryId") @Permiso("productos.ver")
  @ApiOperation({ summary: "Ver una categoría" })
  categoria(@Llama() q: Quien, @Param("storeId") t: string, @Param("categoryId") c: string) { return this.catalogo.categoria(q, id(t), id(c)); }

  @Patch(":storeId/categories/:categoryId") @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Cambiar una categoría" })
  cambiarCategoria(@Llama() q: Quien, @Param("storeId") t: string, @Param("categoryId") c: string, @Body() cuerpo: unknown) { return this.catalogo.cambiarCategoria(q, id(t), id(c), leer(CambiarCategoria, cuerpo)); }

  @Delete(":storeId/categories/:categoryId") @HttpCode(204) @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Borrar una categoría" })
  async borrarCategoria(@Llama() q: Quien, @Param("storeId") t: string, @Param("categoryId") c: string) { await this.catalogo.borrarCategoria(q, id(t), id(c)); }

  // ───────────── Características ─────────────
  @Get(":storeId/attributes") @Permiso("productos.ver")
  @ApiOperation({ summary: "Lista de características (talla, color, formato)" })
  caracteristicas(@Llama() q: Quien, @Param("storeId") t: string, @Query() consulta: unknown) { return this.catalogo.caracteristicas(q, id(t), leer(Pagina, consulta)); }

  @Post(":storeId/attributes") @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Crear una característica" })
  crearCaracteristica(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown) { return this.catalogo.crearCaracteristica(q, id(t), leer(CrearCaracteristica, cuerpo)); }

  @Patch(":storeId/attributes/:attributeId") @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Cambiar una característica" })
  cambiarCaracteristica(@Llama() q: Quien, @Param("storeId") t: string, @Param("attributeId") a: string, @Body() cuerpo: unknown) { return this.catalogo.cambiarCaracteristica(q, id(t), id(a), leer(CambiarCaracteristica, cuerpo)); }

  @Delete(":storeId/attributes/:attributeId") @HttpCode(204) @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Borrar una característica" })
  async borrarCaracteristica(@Llama() q: Quien, @Param("storeId") t: string, @Param("attributeId") a: string) { await this.catalogo.borrarCaracteristica(q, id(t), id(a)); }
}
