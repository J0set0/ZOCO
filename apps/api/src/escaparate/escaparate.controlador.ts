import { Controller, Get, Header, HttpCode, Param, Post, Query, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { enviar } from "../archivos/archivos.controlador.js";
import { Llama, Permiso, Publico, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { TOPES } from "../nucleo/servicios.js";
import { noEncontrado } from "../nucleo/errores.js";
import { peticionPublica } from "../nucleo/vista-previa.js";
import { leer, z } from "../nucleo/validar.js";
import { EscaparateServicio, ORDENES } from "./escaparate.servicio.js";
import { PublicarServicio } from "./publicar.servicio.js";

const id = (valor: string) => leer(Identificador, valor);
/** Una dirección que no puede existir responde igual que una que no existe. */
const direccion = (valor: string, que: string) => { if (!/^[a-z0-9-]{1,120}$/.test(valor)) throw noEncontrado(que); return valor; };
const Busqueda = Pagina.extend({
  limit: z.coerce.number({ error: "El límite debe ser un número" }).int().min(1, "El límite mínimo es 1").max(60, "El límite máximo es 60").default(24),
  q: z.string().trim().max(80, "Busca con menos palabras").optional(),
  category: z.string().trim().max(120).optional(),
  sort: z.enum(ORDENES, { error: "Ese orden no existe" }).optional(),
});
// Lo público se puede guardar un momento: así una tienda con muchas visitas no pide lo mismo a cada una.
const CACHE = "public, max-age=30, stale-while-revalidate=120";

@ApiTags("Tienda pública")
@Controller()
export class EscaparateControlador {
  constructor(private readonly escaparate: EscaparateServicio, private readonly publicar: PublicarServicio) {}

  // ───────────── Publicar (desde el panel) ─────────────
  @Get("stores/:storeId/publish") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Qué le falta a la tienda para publicarla" })
  estado(@Llama() q: Quien, @Param("storeId") t: string) { return this.publicar.estado(q, id(t)); }

  @Post("stores/:storeId/publish") @HttpCode(200) @Permiso("tiendas.publicar")
  @ApiOperation({ summary: "Publicar la tienda" })
  publica(@Llama() q: Quien, @Param("storeId") t: string) { return this.publicar.publicar(q, id(t)); }

  @Post("stores/:storeId/unpublish") @HttpCode(200) @Permiso("tiendas.publicar")
  @ApiOperation({ summary: "Retirar la tienda de internet" })
  retira(@Llama() q: Quien, @Param("storeId") t: string) { return this.publicar.retirar(q, id(t)); }

  // ───────────── Lo que ve el público ─────────────
  @Get("storefront/:storeId") @Publico(TOPES.escaparate) @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "Datos públicos de la tienda: nombre, marca, idiomas y monedas" })
  tienda(@Param("storeId") t: string) { return this.escaparate.tienda(id(t)); }

  @Get("storefront/:storeId/pages/:slug") @Publico(TOPES.escaparate) @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "Una página publicada" })
  pagina(@Param("storeId") t: string, @Param("slug") s: string) { return this.escaparate.pagina(id(t), direccion(s, "Esa página")); }

  @Get("storefront/:storeId/menus/:key") @Publico(TOPES.escaparate) @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "Un menú de la tienda" })
  menu(@Param("storeId") t: string, @Param("key") k: string) {
    if (k !== "principal" && k !== "pie") throw noEncontrado("Ese menú");
    return this.escaparate.menu(id(t), k);
  }

  @Get("storefront/:storeId/categories") @Publico(TOPES.escaparate) @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "Categorías de la tienda" })
  categorias(@Param("storeId") t: string) { return this.escaparate.categorias(id(t)); }

  @Get("storefront/:storeId/categories/:slug") @Publico(TOPES.escaparate) @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "Una categoría con sus productos" })
  categoria(@Param("storeId") t: string, @Param("slug") s: string, @Query() consulta: unknown) { return this.escaparate.categoria(id(t), direccion(s, "Esa categoría"), leer(Busqueda, consulta)); }

  @Get("storefront/:storeId/products") @Publico(TOPES.escaparate) @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "Productos a la venta, con filtros" })
  productos(@Param("storeId") t: string, @Query() consulta: unknown) { return this.escaparate.productos(id(t), leer(Busqueda, consulta)); }

  @Get("storefront/:storeId/products/:slug") @Publico(TOPES.escaparate) @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "Un producto a la venta" })
  producto(@Param("storeId") t: string, @Param("slug") s: string) { return this.escaparate.producto(id(t), direccion(s, "Ese producto")); }

  @Get("storefront/:storeId/images/:assetId") @Publico(TOPES.escaparate)
  @ApiOperation({ summary: "Una foto de un producto a la venta" })
  async foto(@Param("storeId") t: string, @Param("assetId") a: string, @Res() res: Response): Promise<void> {
    const f = await this.escaparate.foto(id(t), id(a));
    // El contenido de un archivo no cambia nunca (uno nuevo es otro archivo): se puede guardar mucho tiempo.
    res.setHeader("ETag", `"${f.huella}"`);
    // En vista previa (tienda sin publicar), la foto no se guarda en ningún almacén intermedio.
    await enviar(res, f, true, peticionPublica.getStore()?.usada ? "private, no-store" : "public, max-age=31536000, immutable");
  }
}
