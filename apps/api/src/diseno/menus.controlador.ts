import { Body, Controller, Delete, Get, Param, Put } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador } from "../nucleo/comun.js";
import { noEncontrado } from "../nucleo/errores.js";
import { leer, z } from "../nucleo/validar.js";
import { MENUS, MenusServicio, type ClaveDeMenu } from "./menus.servicio.js";

const id = (valor: string) => leer(Identificador, valor);
const clave = (valor: string): ClaveDeMenu => { if (!(valor in MENUS)) throw noEncontrado("Ese menú"); return valor as ClaveDeMenu; };
const uuid = z.string().uuid("Elige a dónde lleva el enlace");
const Enlace = z.object({
  label: z.string({ error: "Escribe el texto del enlace" }).trim().min(1, "Escribe el texto del enlace").max(40, "Como mucho 40 caracteres"),
  kind: z.enum(["page", "product", "category", "url"], { error: "Ese tipo de enlace no existe" }),
  pageId: uuid.optional(), productId: uuid.optional(), categoryId: uuid.optional(),
  url: z.string().trim().max(300, "Como mucho 300 caracteres").optional(),
}).strict().superRefine((e, ctx) => {
  const falta = (campo: string, mensaje: string) => ctx.addIssue({ code: "custom", path: [campo], message: mensaje });
  if (e.kind === "page" && !e.pageId) falta("pageId", "Elige la página");
  if (e.kind === "product" && !e.productId) falta("productId", "Elige el producto");
  if (e.kind === "category" && !e.categoryId) falta("categoryId", "Elige la categoría");
  if (e.kind === "url") {
    // Una dirección de la propia tienda («/coleccion») o una segura de fuera («https://…»). Nada de «javascript:» ni de «//otra-web».
    if (!e.url) falta("url", "Escribe la dirección, por ejemplo https://instagram.com/tutienda");
    else if (!/^https:\/\/[^\s<>"]+$/.test(e.url) && !/^\/([A-Za-z0-9_?=&.%-][A-Za-z0-9/_?=&.%-]*)?$/.test(e.url)) falta("url", "Tiene que empezar por https:// o ser una dirección de la tienda que empiece por /");
  }
}).transform((e) => ({ label: e.label, kind: e.kind, ...(e.kind === "page" ? { pageId: e.pageId } : e.kind === "product" ? { productId: e.productId } : e.kind === "category" ? { categoryId: e.categoryId } : { url: e.url }) }));
const Cambiar = z.object({ items: z.array(Enlace, { error: "Añade los enlaces del menú" }).max(20, "Demasiados enlaces") }).strict();
const M = "stores/:storeId/menus";

@ApiTags("Diseño")
@Controller()
export class MenusControlador {
  constructor(private readonly menus: MenusServicio) {}

  @Get(M) @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Los dos menús de la tienda (el de arriba y el del pie)" })
  lista(@Llama() q: Quien, @Param("storeId") t: string) { return this.menus.lista(q, id(t)); }

  @Get(M + "/:menu") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Ver un menú («principal» o «pie»)" })
  uno(@Llama() q: Quien, @Param("storeId") t: string, @Param("menu") m: string) { return this.menus.uno(q, id(t), clave(m)); }

  @Put(M + "/:menu") @Permiso("diseno.editar")
  @ApiOperation({ summary: "Guardar un menú entero, con sus enlaces en orden" })
  cambiar(@Llama() q: Quien, @Param("storeId") t: string, @Param("menu") m: string, @Body() cuerpo: unknown) { return this.menus.cambiar(q, id(t), clave(m), leer(Cambiar, cuerpo).items); }

  @Delete(M + "/:menu") @Permiso("diseno.editar")
  @ApiOperation({ summary: "Quitar el menú propio: la tienda vuelve al de siempre" })
  quitar(@Llama() q: Quien, @Param("storeId") t: string, @Param("menu") m: string) { return this.menus.quitar(q, id(t), clave(m)); }
}
