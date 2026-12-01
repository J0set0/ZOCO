import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Put, Query, Req, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { pipeline } from "node:stream/promises";
import { Llama, Permiso, Publico, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { Problema } from "../nucleo/errores.js";
import { leer, textoCorto, z } from "../nucleo/validar.js";
import { textoLibre } from "../tiendas/tiendas.controlador.js";
import { ArchivosServicio } from "./archivos.servicio.js";

// ───────────── Datos que se aceptan ─────────────
const clase = z.enum(["image", "download", "document"], { error: "Di si es una foto, un archivo para descargar o un archivo de datos" });
const Apuntar = z.object({ name: textoCorto("el nombre del archivo", 200), kind: clase, byteSize: z.number({ error: "Di cuánto pesa el archivo" }).int().min(1, "El archivo está vacío").max(Number.MAX_SAFE_INTEGER) });
const DeArchivos = Pagina.extend({ kind: clase.optional() });
const textoAlternativo = textoLibre(300).nullable().optional();
const varianteOpcional = z.uuid("Esa variante no existe").nullable().optional();
const AnadirFoto = z.object({ assetId: z.uuid("Esa foto no existe"), alt: textoAlternativo, variantId: varianteOpcional });
const CambiarFoto = z.object({ alt: textoAlternativo, variantId: varianteOpcional }).refine((d) => d.alt !== undefined || d.variantId !== undefined, "No hay nada que cambiar");
const OrdenarFotos = z.object({ imageIds: z.array(z.uuid("Alguna de esas fotos no existe"), { error: "Pon las fotos en el orden que quieras" }).max(50).refine((l) => new Set(l).size === l.length, "Hay fotos repetidas") });
const limite = (que: string, max: number) => z.number({ error: `Escribe ${que}` }).int(`${que[0]!.toUpperCase() + que.slice(1)} tiene que ser un número entero`).min(1, "Como poco 1").max(max, `Como mucho ${max}`);
const FijarDescarga = z.object({ assetId: z.uuid("Ese archivo no existe").nullable(), name: textoCorto("el nombre con el que se descarga", 200).optional(),
  downloadLimit: limite("el número de descargas", 1000).nullable().optional(), expiresDays: limite("los días que vale el enlace", 3650).nullable().optional() });
const Ampliar = z.object({ extraDownloads: limite("cuántas descargas más", 100).optional(), extraDays: limite("cuántos días más", 365).optional() })
  .refine((d) => d.extraDownloads || d.extraDays, "Di cuántas descargas o cuántos días más");

const id = (valor: string) => leer(Identificador, valor);
const P = ":storeId/products/:productId";

/** Pone el nombre de un archivo en la cabecera de descarga, también con tildes y eñes. */
const disposicion = (tipo: "inline" | "attachment", nombre: string) =>
  `${tipo}; filename="${nombre.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/["\\]/g, "") || "archivo"}"; filename*=UTF-8''${encodeURIComponent(nombre)}`;

/** Envía un archivo: siempre con su tipo real, sin que el navegador lo adivine, y sin poder ejecutar nada. */
export async function enviar(res: Response, archivo: { flujo: NodeJS.ReadableStream; mime: string; nombre: string; bytes: number }, foto: boolean, cache: string): Promise<void> {
  res.status(200);
  res.setHeader("Content-Type", archivo.mime);
  res.setHeader("Content-Length", String(archivo.bytes));
  res.setHeader("Content-Disposition", disposicion(foto ? "inline" : "attachment", archivo.nombre));
  res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  res.setHeader("Cache-Control", cache);
  await pipeline(archivo.flujo, res).catch(() => res.destroy());
}

@ApiTags("Archivos")
@Controller()
export class ArchivosControlador {
  constructor(private readonly archivos: ArchivosServicio) {}

  // ───────────── Archivos de la tienda ─────────────
  @Post("stores/:storeId/assets") @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Apuntar un archivo para subirlo (devuelve dónde subirlo)" })
  apuntar(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown) { return this.archivos.apuntar(q, id(t), leer(Apuntar, cuerpo)); }

  @Put("stores/:storeId/assets/:assetId/content") @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Subir el contenido de un archivo apuntado" })
  subir(@Llama() q: Quien, @Param("storeId") t: string, @Param("assetId") a: string, @Req() peticion: Request, @Headers("content-type") tipo?: string) {
    if (tipo?.toLowerCase().includes("json") || tipo?.toLowerCase().includes("form"))
      throw new Problema(415, "tipo_no_admitido", "El archivo se sube tal cual", "Manda su contenido directamente, sin formulario.");
    return this.archivos.subir(q, id(t), id(a), peticion);
  }

  @Get("stores/:storeId/assets") @Permiso("productos.ver")
  @ApiOperation({ summary: "Lista de archivos" })
  lista(@Llama() q: Quien, @Param("storeId") t: string, @Query() consulta: unknown) { const { kind, ...pagina } = leer(DeArchivos, consulta); return this.archivos.lista(q, id(t), pagina, kind); }

  @Get("stores/:storeId/assets/:assetId/content") @Permiso("productos.ver")
  @ApiOperation({ summary: "Ver o descargar un archivo" })
  async contenido(@Llama() q: Quien, @Param("storeId") t: string, @Param("assetId") a: string, @Res() res: Response, @Headers("if-none-match") etiqueta?: string): Promise<void> {
    const c = await this.archivos.contenido(q, id(t), id(a));
    res.setHeader("ETag", `"${c.huella}"`);
    // El contenido de un archivo no cambia nunca: el navegador lo puede guardar (solo para quien ha entrado).
    if (etiqueta === `"${c.huella}"`) { c.flujo.destroy(); res.status(304).end(); return; }
    await enviar(res, c, c.foto, "private, max-age=31536000, immutable");
  }

  @Delete("stores/:storeId/assets/:assetId") @HttpCode(204) @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Borrar un archivo" })
  async borrar(@Llama() q: Quien, @Param("storeId") t: string, @Param("assetId") a: string) { await this.archivos.borrar(q, id(t), id(a)); }

  // ───────────── Fotos de producto ─────────────
  @Post(`stores/${P}/images`) @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Añadir una foto a un producto" })
  anadirFoto(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Body() cuerpo: unknown) { return this.archivos.anadirFoto(q, id(t), id(p), leer(AnadirFoto, cuerpo)); }

  @Put(`stores/${P}/images/order`) @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Ordenar las fotos de un producto" })
  ordenar(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Body() cuerpo: unknown) { return this.archivos.ordenarFotos(q, id(t), id(p), leer(OrdenarFotos, cuerpo).imageIds); }

  @Patch(`stores/${P}/images/:imageId`) @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Cambiar el texto de una foto o la variante que enseña" })
  cambiarFoto(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Param("imageId") f: string, @Body() cuerpo: unknown) { return this.archivos.cambiarFoto(q, id(t), id(p), id(f), leer(CambiarFoto, cuerpo)); }

  @Delete(`stores/${P}/images/:imageId`) @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Quitar una foto de un producto" })
  quitarFoto(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Param("imageId") f: string) { return this.archivos.quitarFoto(q, id(t), id(p), id(f)); }

  @Put(`stores/${P}/variants/:variantId/digital-file`) @Permiso("productos.gestionar")
  @ApiOperation({ summary: "Fijar el archivo que se descarga al comprar una variante digital" })
  fijarDescarga(@Llama() q: Quien, @Param("storeId") t: string, @Param("productId") p: string, @Param("variantId") v: string, @Body() cuerpo: unknown) {
    return this.archivos.fijarDescarga(q, id(t), id(p), id(v), leer(FijarDescarga, cuerpo));
  }

  // ───────────── Enlaces de descarga de un pedido ─────────────
  @Post("stores/:storeId/orders/:orderId/downloads") @HttpCode(200) @Permiso("pedidos.gestionar")
  @ApiOperation({ summary: "Dar los enlaces de descarga que falten en un pedido cobrado" })
  dar(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") o: string) { return this.archivos.enlacesQueFaltan(q, id(t), id(o)); }

  @Post("stores/:storeId/orders/:orderId/downloads/:downloadId/link") @Permiso("pedidos.gestionar")
  @ApiOperation({ summary: "Hacer un enlace de descarga nuevo para mandárselo al cliente" })
  enlace(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") o: string, @Param("downloadId") g: string) { return this.archivos.enlaceNuevo(q, id(t), id(o), id(g)); }

  @Post("stores/:storeId/orders/:orderId/downloads/:downloadId/extend") @HttpCode(200) @Permiso("pedidos.gestionar")
  @ApiOperation({ summary: "Dar más descargas o más días a un enlace" })
  ampliar(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") o: string, @Param("downloadId") g: string, @Body() cuerpo: unknown) { return this.archivos.ampliar(q, id(t), id(o), id(g), leer(Ampliar, cuerpo)); }

  // ───────────── Descargar con el enlace (sin entrar) ─────────────
  @Get("storefront/:storeId/downloads/:downloadToken") @Publico()
  @ApiOperation({ summary: "Descargar un producto digital comprado" })
  async descargar(@Param("storeId") t: string, @Param("downloadToken") token: string, @Res() res: Response, @Headers("accept") acepta?: string): Promise<void> {
    const r = await this.archivos.descargar(id(t), token);
    if (r.estado === "ok") return enviar(res, r, false, "no-store");
    const MENSAJES = {
      no_existe: [404, "Este enlace no existe", "Revisa que lo has copiado entero, o pide uno nuevo a la tienda."],
      anulado: [410, "Este enlace ya no vale", "La compra se anuló. Si crees que es un error, escribe a la tienda."],
      caducado: [410, "Este enlace ha caducado", "Pide a la tienda que te dé más días."],
      agotado: [410, "Ya has usado todas las descargas de este enlace", "Pide a la tienda que te dé alguna más."],
      sin_archivo: [404, "El archivo no está disponible", "Escribe a la tienda para que lo revise."],
    } as const;
    const [estado, titulo, detalle] = MENSAJES[r.estado];
    // A quien pulsa el enlace se le enseña una página que se entiende; a un programa, el error de siempre.
    if (acepta?.includes("text/html")) {
      res.status(estado).setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
      res.end(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title>` +
        `<body style="font:16px/1.5 system-ui,sans-serif;margin:0;display:grid;place-items:center;min-height:100vh;background:#f6f5fb;color:#1c1b22">` +
        `<main style="max-width:420px;margin:24px;padding:28px;background:#fff;border-radius:14px;border:1px solid #e6e4ef"><h1 style="font-size:22px;margin:0 0 8px">${titulo}</h1><p style="margin:0;color:#55536a">${detalle}</p></main></body></html>`);
      return;
    }
    throw new Problema(estado, "descarga." + r.estado, titulo, detalle);
  }
}
