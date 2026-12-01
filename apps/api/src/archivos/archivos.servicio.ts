// ZOCO · Archivos de cada tienda: las fotos de los productos, lo que se vende para descargar y los enlaces de descarga.
// Un archivo se apunta primero (nombre, clase y tamaño), después se sube y se comprueba mirando su contenido de verdad. Hasta
// entonces queda «pendiente» y no se puede usar. Los enlaces de descarga solo guardan su huella: el enlace en sí no se guarda nunca.
import { Inject, Injectable } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { Readable, Transform, type TransformCallback } from "node:stream";
import type { Tx } from "@zoco/database";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { fotosDe, type AjustesDeTema } from "../diseno/ajustes.js";
import { anotar, anunciar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { claveAlAzar, huella } from "../nucleo/criptografia.js";
import { choca, noEncontrado, noValido, Problema } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio } from "../tiendas/tiendas.servicio.js";
import { ALMACEN, type Almacen } from "./almacen.js";
import { detectar, medidas, nombreLimpio, QUE_SE_ACEPTA, TOPE_DE_BYTES, TOPE_LEGIBLE, type Clase, type Tipo } from "./tipos.js";

const ARCHIVO = { id: true, kind: true, mimeType: true, byteSize: true, width: true, height: true, originalName: true, uploadedAt: true, createdAt: true } as const;
type FilaDeArchivo = { id: string; kind: string; mimeType: string; byteSize: bigint; width: number | null; height: number | null; originalName: string; uploadedAt: Date | null; createdAt: Date };
const FOTOS_POR_PRODUCTO = 50;

/** Cómo se enseña un archivo. La dirección de su contenido pasa por el panel, que ya lleva la sesión. */
export const verArchivo = (tiendaId: string, a: FilaDeArchivo) => ({
  id: a.id, kind: a.kind, name: a.originalName, mimeType: a.mimeType, byteSize: Number(a.byteSize), width: a.width, height: a.height,
  status: a.uploadedAt ? "ready" : "pending", uploadedAt: a.uploadedAt, createdAt: a.createdAt, url: `/api/v1/stores/${tiendaId}/assets/${a.id}/content`,
});

/** Va mirando lo que llega: comprueba qué es por sus primeros bytes, cuenta lo que pesa y saca su huella. */
class Comprobador extends Transform {
  private cabeza: Buffer[] = [];
  private enCabeza = 0;
  private decidido = false;
  bytes = 0;
  tipo: Tipo | null = null;
  readonly primeros: Buffer[] = [];
  private guardados = 0;
  private readonly hash = createHash("sha256");
  constructor(private readonly clase: Clase, private readonly nombre: string, private readonly tope: number) { super(); }
  get huella(): string { return this.hash.digest("hex"); }
  private decidir(): Error | null {
    this.decidido = true;
    const junta = Buffer.concat(this.cabeza);
    this.tipo = detectar(this.clase, junta, this.nombre);
    if (!this.tipo) return new Problema(422, "validacion", "Ese archivo no se puede subir", QUE_SE_ACEPTA[this.clase] + ".", [{ field: "file", message: QUE_SE_ACEPTA[this.clase] }]);
    this.pasar(junta);
    this.cabeza = [];
    return null;
  }
  private pasar(trozo: Buffer): void {
    if (this.guardados < 256 * 1024) { this.primeros.push(trozo); this.guardados += trozo.length; }
    this.hash.update(trozo);
    this.push(trozo);
  }
  override _transform(trozo: Buffer, _: BufferEncoding, listo: TransformCallback): void {
    this.bytes += trozo.length;
    if (this.bytes > this.tope) return listo(new Problema(413, "demasiado_grande", "El archivo pesa más de lo que dijiste", "Vuelve a elegirlo y súbelo otra vez."));
    if (this.decidido) { this.pasar(trozo); return listo(); }
    this.cabeza.push(trozo);
    this.enCabeza += trozo.length;
    listo(this.enCabeza >= 4096 ? this.decidir() : undefined);
  }
  override _flush(listo: TransformCallback): void {
    listo(this.decidido ? undefined : this.decidir());
  }
}

export interface Apunte { name: string; kind: Clase; byteSize: number }
export interface DatosDeFoto { assetId?: string; alt?: string | null; variantId?: string | null }
export interface DatosDeDescarga { assetId: string | null; name?: string; downloadLimit?: number | null; expiresDays?: number | null }

@Injectable()
export class ArchivosServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio, @Inject(ALMACEN) private readonly almacen: Almacen, @Inject(CONFIGURACION) private readonly cfg: Configuracion) {}

  private async archivo(tx: Tx, tiendaId: string, id: string) {
    const a = await tx.asset.findFirst({ where: { id, storeId: tiendaId, deletedAt: null }, select: { ...ARCHIVO, storageKey: true, checksumSha256: true } });
    if (!a) throw noEncontrado("Ese archivo");
    return a;
  }

  // ───────────── Subir ─────────────
  /** Apunta un archivo que se va a subir y dice dónde subirlo. */
  async apuntar(quien: Quien, tiendaId: string, datos: Apunte) {
    if (datos.byteSize > TOPE_DE_BYTES[datos.kind])
      throw noValido([{ field: "byteSize", message: `Pesa demasiado: como mucho ${TOPE_LEGIBLE[datos.kind]}` }], "El archivo pesa demasiado");
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const id = randomUUID();
      const a = await tx.asset.create({ data: { id, organizationId: quien.organizacionId!, storeId: tiendaId, createdById: quien.usuarioId, kind: datos.kind,
        storageKey: `org/${quien.organizacionId!}/store/${tiendaId}/${id}`, mimeType: "application/octet-stream", byteSize: BigInt(datos.byteSize), checksumSha256: "", originalName: datos.name.slice(0, 200) }, select: ARCHIVO });
      return { ...verArchivo(tiendaId, a), upload: { method: "PUT", url: `/stores/${tiendaId}/assets/${id}/content`, maxBytes: datos.byteSize } };
    });
  }

  /** Recibe el contenido de un archivo apuntado. Si no es lo que dice ser o no llega entero, no se guarda nada. */
  async subir(quien: Quien, tiendaId: string, id: string, flujo: Readable) {
    const antes = await this.bd.con(contextoDe(quien), async (tx) => { await this.tiendas.abrir(tx, quien, tiendaId); return this.archivo(tx, tiendaId, id); });
    if (antes.uploadedAt) throw choca("Este archivo ya se ha subido", "Para cambiarlo, sube uno nuevo.");
    const esperado = Number(antes.byteSize);
    const comprobador = new Comprobador(antes.kind as Clase, antes.originalName, esperado);
    flujo.on("error", (e) => comprobador.destroy(e));
    // Si el archivo se rechaza antes de que el almacén empiece a leer, el error se recoge abajo y no queda suelto.
    comprobador.on("error", () => undefined);
    try {
      await this.almacen.guardar(antes.storageKey, flujo.pipe(comprobador), "application/octet-stream", esperado);
    } catch (error) {
      await this.almacen.borrar(antes.storageKey).catch(() => undefined);
      if (error instanceof Problema) throw error;
      const propio = (comprobador as unknown as { errored?: unknown }).errored;
      if (propio instanceof Problema) throw propio;
      throw new Problema(422, "subida_cortada", "La subida se ha cortado", "Vuelve a intentarlo.");
    }
    if (comprobador.bytes !== esperado) {
      await this.almacen.borrar(antes.storageKey).catch(() => undefined);
      throw new Problema(422, "subida_incompleta", "El archivo no ha llegado entero", "Vuelve a intentarlo.");
    }
    const tipo = comprobador.tipo!;
    const tam = antes.kind === "image" ? medidas(Buffer.concat(comprobador.primeros), tipo.mime) : null;
    return this.bd.con(contextoDe(quien), async (tx) => {
      const a = await tx.asset.update({ where: { id }, data: { mimeType: tipo.mime, checksumSha256: comprobador.huella, width: tam?.width ?? null, height: tam?.height ?? null,
        originalName: nombreLimpio(antes.originalName, tipo), uploadedAt: new Date(), updatedAt: new Date() }, select: ARCHIVO });
      await anotar(tx, quien, "archivo.subir", "archivo", id, { kind: a.kind, mimeType: a.mimeType, byteSize: Number(a.byteSize) }, tiendaId);
      return verArchivo(tiendaId, a);
    });
  }

  // ───────────── Ver, listar y borrar ─────────────
  async lista(quien: Quien, tiendaId: string, pagina: Pagina, clase?: Clase) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const filas = await tx.asset.findMany({ where: { storeId: tiendaId, deletedAt: null, uploadedAt: { not: null }, ...(clase ? { kind: clase } : {}) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...trozo(pagina),
        select: { ...ARCHIVO, _count: { select: { productImages: true, digitalFiles: true } } } });
      return enPagina(filas.map(({ _count, ...a }) => ({ ...verArchivo(tiendaId, a), uses: _count.productImages + _count.digitalFiles })), pagina);
    });
  }

  /** El contenido de un archivo, para enseñarlo en el panel. */
  async contenido(quien: Quien, tiendaId: string, id: string) {
    const a = await this.bd.con(contextoDe(quien), async (tx) => { await this.tiendas.abrir(tx, quien, tiendaId); return this.archivo(tx, tiendaId, id); });
    if (!a.uploadedAt) throw noEncontrado("Ese archivo");
    return { flujo: await this.almacen.leer(a.storageKey), mime: a.mimeType, nombre: a.originalName, bytes: Number(a.byteSize), foto: a.kind === "image", huella: a.checksumSha256 };
  }

  async borrar(quien: Quien, tiendaId: string, id: string): Promise<void> {
    const clave = await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const a = await this.archivo(tx, tiendaId, id);
      const [fotos, descargas] = await Promise.all([tx.productImage.count({ where: { assetId: id } }), tx.digitalFile.count({ where: { assetId: id } })]);
      if (fotos) throw choca("Esta foto se está usando", `Está en ${fotos === 1 ? "un producto" : fotos + " productos"}. Quítala de ahí antes de borrarla.`);
      if (descargas) throw choca("Este archivo se está usando", "Es lo que se descarga al comprar un producto. Cámbialo por otro antes de borrarlo.");
      // Ni la que usa un tema: logo, portada o una sección del constructor, publicada o en borrador.
      const temas = await tx.theme.findMany({ where: { storeId: tiendaId }, select: { designTokens: true, draftTokens: true } });
      const enTemas = temas.some((t) => [t.designTokens, t.draftTokens].some((k) => k && fotosDe(k as AjustesDeTema).some((f) => f.id === id)));
      if (enTemas) throw choca("Esta foto se está usando", "Sale en el aspecto de la tienda (el logo, la portada o una sección). Cámbiala allí antes de borrarla.");
      await tx.asset.update({ where: { id }, data: { deletedAt: new Date(), updatedAt: new Date() } });
      await anotar(tx, quien, "archivo.borrar", "archivo", id, { name: a.originalName }, tiendaId);
      return a.storageKey;
    });
    await this.almacen.borrar(clave).catch(() => undefined);
  }

  // ───────────── Fotos de producto ─────────────
  private async producto(tx: Tx, tiendaId: string, id: string) {
    const p = await tx.product.findFirst({ where: { id, storeId: tiendaId, deletedAt: null }, select: { id: true, title: true, delivery: true } });
    if (!p) throw noEncontrado("Ese producto");
    return p;
  }
  /** Las fotos de un producto, en su orden. */
  async fotos(tx: Tx, tiendaId: string, productoId: string) {
    const filas = await tx.productImage.findMany({ where: { productId: productoId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      select: { id: true, alt: true, position: true, variantId: true, asset: { select: ARCHIVO } } });
    return filas.map(({ asset, ...f }) => ({ ...f, assetId: asset.id, width: asset.width, height: asset.height, name: asset.originalName, url: verArchivo(tiendaId, asset).url }));
  }
  /** La primera foto de cada producto, para las listas. */
  async portadas(tx: Tx, tiendaId: string, productos: string[]): Promise<Map<string, { url: string; alt: string | null }>> {
    const mapa = new Map<string, { url: string; alt: string | null }>();
    if (!productos.length) return mapa;
    const filas = await tx.productImage.findMany({ where: { productId: { in: productos } }, orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }], select: { productId: true, alt: true, assetId: true } });
    for (const f of filas) if (!mapa.has(f.productId)) mapa.set(f.productId, { url: `/api/v1/stores/${tiendaId}/assets/${f.assetId}/content`, alt: f.alt });
    return mapa;
  }
  private async exigirVariante(tx: Tx, productoId: string, varianteId: string | null | undefined): Promise<void> {
    if (!varianteId) return;
    if (!(await tx.productVariant.findFirst({ where: { id: varianteId, productId: productoId, deletedAt: null }, select: { id: true } })))
      throw noValido([{ field: "variantId", message: "Esa variante no es de este producto" }]);
  }

  async anadirFoto(quien: Quien, tiendaId: string, productoId: string, datos: DatosDeFoto & { assetId: string }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const p = await this.producto(tx, tiendaId, productoId);
      const a = await tx.asset.findFirst({ where: { id: datos.assetId, storeId: tiendaId, deletedAt: null }, select: { kind: true, uploadedAt: true } });
      if (!a) throw noValido([{ field: "assetId", message: "Esa foto no existe en esta tienda" }]);
      if (a.kind !== "image") throw noValido([{ field: "assetId", message: "Ese archivo no es una foto" }]);
      if (!a.uploadedAt) throw noValido([{ field: "assetId", message: "Esa foto todavía no ha terminado de subirse" }]);
      await this.exigirVariante(tx, productoId, datos.variantId);
      if (await tx.productImage.findFirst({ where: { productId: productoId, assetId: datos.assetId }, select: { id: true } })) throw choca("Esa foto ya está en este producto");
      const hay = await tx.productImage.count({ where: { productId: productoId } });
      if (hay >= FOTOS_POR_PRODUCTO) throw choca(`Un producto puede tener como mucho ${FOTOS_POR_PRODUCTO} fotos`, "Quita alguna antes de añadir otra.");
      const ultima = await tx.productImage.findFirst({ where: { productId: productoId }, orderBy: { position: "desc" }, select: { position: true } });
      const f = await tx.productImage.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, productId: productoId, assetId: datos.assetId, alt: datos.alt ?? null,
        variantId: datos.variantId ?? null, position: (ultima?.position ?? -1) + 1 }, select: { id: true } });
      await anotar(tx, quien, "producto.foto.anadir", "producto", productoId, { imageId: f.id, title: p.title }, tiendaId);
      return { images: await this.fotos(tx, tiendaId, productoId) };
    });
  }

  async cambiarFoto(quien: Quien, tiendaId: string, productoId: string, fotoId: string, datos: DatosDeFoto) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      await this.producto(tx, tiendaId, productoId);
      if (!(await tx.productImage.findFirst({ where: { id: fotoId, productId: productoId }, select: { id: true } }))) throw noEncontrado("Esa foto");
      await this.exigirVariante(tx, productoId, datos.variantId);
      await tx.productImage.update({ where: { id: fotoId }, data: { ...(datos.alt !== undefined ? { alt: datos.alt } : {}), ...(datos.variantId !== undefined ? { variantId: datos.variantId } : {}), updatedAt: new Date() } });
      await anotar(tx, quien, "producto.foto.cambiar", "producto", productoId, { imageId: fotoId }, tiendaId);
      return { images: await this.fotos(tx, tiendaId, productoId) };
    });
  }

  async ordenarFotos(quien: Quien, tiendaId: string, productoId: string, orden: string[]) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      await this.producto(tx, tiendaId, productoId);
      const hay = (await tx.productImage.findMany({ where: { productId: productoId }, select: { id: true } })).map((f) => f.id);
      if (hay.length !== orden.length || !hay.every((id) => orden.includes(id)))
        throw noValido([{ field: "imageIds", message: "Pon todas las fotos del producto, cada una una vez" }]);
      for (const [i, id] of orden.entries()) await tx.productImage.update({ where: { id }, data: { position: i, updatedAt: new Date() } });
      await anotar(tx, quien, "producto.foto.ordenar", "producto", productoId, {}, tiendaId);
      return { images: await this.fotos(tx, tiendaId, productoId) };
    });
  }

  async quitarFoto(quien: Quien, tiendaId: string, productoId: string, fotoId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      await this.producto(tx, tiendaId, productoId);
      const borradas = await tx.productImage.deleteMany({ where: { id: fotoId, productId: productoId } });
      if (!borradas.count) throw noEncontrado("Esa foto");
      await anotar(tx, quien, "producto.foto.quitar", "producto", productoId, { imageId: fotoId }, tiendaId);
      return { images: await this.fotos(tx, tiendaId, productoId) };
    });
  }

  // ───────────── Lo que se descarga al comprar ─────────────
  /** El archivo de descarga de cada variante, para la ficha del producto. */
  async descargasDe(tx: Tx, tiendaId: string, variantes: string[]) {
    const mapa = new Map<string, ReturnType<ArchivosServicio["verDescarga"]>>();
    if (!variantes.length) return mapa;
    const filas = await tx.digitalFile.findMany({ where: { variantId: { in: variantes } }, select: { id: true, variantId: true, name: true, downloadLimit: true, expiresDays: true, asset: { select: ARCHIVO }, _count: { select: { downloadGrants: true } } } });
    for (const f of filas) mapa.set(f.variantId, this.verDescarga(tiendaId, f));
    return mapa;
  }
  private verDescarga(tiendaId: string, f: { id: string; name: string; downloadLimit: number | null; expiresDays: number | null; asset: FilaDeArchivo; _count: { downloadGrants: number } }) {
    return { id: f.id, name: f.name, downloadLimit: f.downloadLimit, expiresDays: f.expiresDays, sold: f._count.downloadGrants, asset: verArchivo(tiendaId, f.asset) };
  }

  async fijarDescarga(quien: Quien, tiendaId: string, productoId: string, varianteId: string, datos: DatosDeDescarga) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const p = await this.producto(tx, tiendaId, productoId);
      if (!(await tx.productVariant.findFirst({ where: { id: varianteId, productId: productoId, deletedAt: null }, select: { id: true } }))) throw noEncontrado("Esa variante");
      if (p.delivery !== "download") throw choca("Este producto se envía, no se descarga", "Para vender un archivo, el producto tiene que ser de los que se descargan.");
      const antes = await tx.digitalFile.findUnique({ where: { variantId: varianteId }, select: { id: true, assetId: true, name: true, _count: { select: { downloadGrants: true } } } });
      if (datos.assetId === null) {
        if (!antes) return { digitalFile: null };
        if (antes._count.downloadGrants) throw choca("Ya hay clientes que lo han comprado", "No se puede quitar: cámbialo por otro archivo y les llegará la versión nueva.");
        await tx.digitalFile.delete({ where: { id: antes.id } });
        await anotar(tx, quien, "producto.descarga.quitar", "producto", productoId, { variantId: varianteId }, tiendaId);
        return { digitalFile: null };
      }
      const a = await tx.asset.findFirst({ where: { id: datos.assetId, storeId: tiendaId, deletedAt: null }, select: { kind: true, uploadedAt: true, originalName: true } });
      if (!a) throw noValido([{ field: "assetId", message: "Ese archivo no existe en esta tienda" }]);
      if (a.kind !== "download") throw noValido([{ field: "assetId", message: "Ese archivo es una foto: sube el archivo que se descarga" }]);
      if (!a.uploadedAt) throw noValido([{ field: "assetId", message: "Ese archivo todavía no ha terminado de subirse" }]);
      // El nombre con el que se descarga lleva siempre la extensión real del archivo.
      const extension = /\.[a-z0-9]{1,8}$/i.exec(a.originalName)?.[0] ?? "";
      const conExtension = (n: string) => (extension && !n.toLowerCase().endsWith(extension.toLowerCase()) ? n + extension : n);
      const campos = { assetId: datos.assetId, name: conExtension(datos.name ?? (antes && antes.assetId === datos.assetId ? antes.name : a.originalName)),
        ...(datos.downloadLimit !== undefined ? { downloadLimit: datos.downloadLimit } : {}), ...(datos.expiresDays !== undefined ? { expiresDays: datos.expiresDays } : {}) };
      const f = antes
        ? await tx.digitalFile.update({ where: { id: antes.id }, data: { ...campos, version: antes.assetId === datos.assetId ? undefined : String(Date.now()), updatedAt: new Date() }, select: { id: true } })
        : await tx.digitalFile.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, variantId: varianteId, downloadLimit: 5, expiresDays: 30, ...campos }, select: { id: true } });
      await anotar(tx, quien, "producto.descarga.fijar", "producto", productoId, { variantId: varianteId, assetId: datos.assetId }, tiendaId);
      const mapa = await this.descargasDe(tx, tiendaId, [varianteId]);
      return { digitalFile: mapa.get(varianteId) ?? null, id: f.id };
    });
  }

  // ───────────── Enlaces de descarga ─────────────
  private enlace(tiendaId: string, token: string): string { return `${this.cfg.urlPanel}/api/v1/storefront/${tiendaId}/downloads/${token}`; }

  /** Al cobrar un pedido: un enlace por cada producto digital comprado. Si ya los tenía, no hace nada. */
  async darEnlaces(tx: Tx, quien: Quien, tiendaId: string, pedidoId: string): Promise<number> {
    const pedido = await tx.order.findUniqueOrThrow({ where: { id: pedidoId }, select: { customerId: true, orderItems: { where: { delivery: "download", variantId: { not: null } }, select: { id: true, variantId: true } } } });
    let nuevos = 0;
    for (const linea of pedido.orderItems) {
      const f = await tx.digitalFile.findUnique({ where: { variantId: linea.variantId! }, select: { id: true, downloadLimit: true, expiresDays: true } });
      if (!f) continue;
      if (await tx.downloadGrant.findFirst({ where: { orderItemId: linea.id, digitalFileId: f.id }, select: { id: true } })) continue;
      const g = await tx.downloadGrant.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, orderItemId: linea.id, digitalFileId: f.id, customerId: pedido.customerId,
        tokenHash: huella(claveAlAzar()), downloadLimit: f.downloadLimit, expiresAt: f.expiresDays ? new Date(Date.now() + f.expiresDays * 86_400_000) : null }, select: { id: true } });
      await anunciar(tx, quien, "download.granted", "descarga", g.id, { orderId: pedidoId }, tiendaId);
      nuevos++;
    }
    return nuevos;
  }

  /** Da a mano los enlaces que falten: por ejemplo, si el archivo se subió después de cobrar el pedido. */
  async enlacesQueFaltan(quien: Quien, tiendaId: string, pedidoId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const p = await tx.order.findFirst({ where: { id: pedidoId, storeId: tiendaId }, select: { status: true, paymentStatus: true } });
      if (!p) throw noEncontrado("Ese pedido");
      if (p.status === "cancelled" || !["paid", "partially_refunded"].includes(p.paymentStatus)) throw choca("Ese pedido no está cobrado", "Los enlaces de descarga se dan cuando el pedido queda cobrado.");
      const nuevos = await this.darEnlaces(tx, quien, tiendaId, pedidoId);
      if (nuevos) await anotar(tx, quien, "descarga.dar", "pedido", pedidoId, { nuevos }, tiendaId);
      return { created: nuevos, downloads: await this.enlacesDe(tx, pedidoId) };
    });
  }

  /** Al anular un pedido o devolver todo su dinero, sus enlaces dejan de valer. */
  async anularEnlaces(tx: Tx, pedidoId: string): Promise<void> {
    await tx.downloadGrant.updateMany({ where: { orderItem: { orderId: pedidoId }, revokedAt: null }, data: { revokedAt: new Date(), updatedAt: new Date() } });
  }

  /** Los enlaces de un pedido, para su ficha. */
  async enlacesDe(tx: Tx, pedidoId: string) {
    const filas = await tx.downloadGrant.findMany({ where: { orderItem: { orderId: pedidoId } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, downloadsCount: true, downloadLimit: true, expiresAt: true, revokedAt: true, createdAt: true, digitalFile: { select: { name: true } },
        orderItem: { select: { id: true, productTitle: true, variantTitle: true } } } });
    const ahora = Date.now();
    return filas.map((g) => ({ id: g.id, orderItemId: g.orderItem.id, title: g.orderItem.variantTitle ? `${g.orderItem.productTitle} · ${g.orderItem.variantTitle}` : g.orderItem.productTitle,
      fileName: g.digitalFile.name, downloads: g.downloadsCount, downloadLimit: g.downloadLimit, expiresAt: g.expiresAt, revokedAt: g.revokedAt, createdAt: g.createdAt,
      status: g.revokedAt ? "revoked" : g.expiresAt && g.expiresAt.getTime() <= ahora ? "expired" : g.downloadLimit !== null && g.downloadsCount >= g.downloadLimit ? "used_up" : "active" }));
  }

  private async enlaceDelPedido(tx: Tx, tiendaId: string, pedidoId: string, id: string) {
    const g = await tx.downloadGrant.findFirst({ where: { id, storeId: tiendaId, orderItem: { orderId: pedidoId } }, select: { id: true, revokedAt: true } });
    if (!g) throw noEncontrado("Ese enlace de descarga");
    return g;
  }

  /**
   * Un enlace nuevo para mandárselo al cliente. Del enlace solo se guarda la huella, así que no se puede volver a enseñar:
   * cada vez se hace uno nuevo y el anterior deja de valer. Las descargas ya hechas se siguen contando.
   */
  async enlaceNuevo(quien: Quien, tiendaId: string, pedidoId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const g = await this.enlaceDelPedido(tx, tiendaId, pedidoId, id);
      if (g.revokedAt) throw choca("Este enlace está anulado", "El pedido se anuló o se devolvió su dinero.");
      const token = claveAlAzar(32);
      await tx.downloadGrant.update({ where: { id }, data: { tokenHash: huella(token), updatedAt: new Date() } });
      await anotar(tx, quien, "descarga.enlace", "descarga", id, { orderId: pedidoId }, tiendaId);
      return { url: this.enlace(tiendaId, token), downloads: (await this.enlacesDe(tx, pedidoId)).find((x) => x.id === id) };
    });
  }

  /**
   * Un enlace para el cliente que ha entrado en su cuenta: si el enlace vale (sin anular, sin caducar y con descargas), se hace uno
   * nuevo y el anterior deja de valer. Si no vale, se dice por qué.
   */
  async enlaceParaCliente(tx: Tx, tiendaId: string, id: string): Promise<string> {
    const g = await tx.downloadGrant.findUniqueOrThrow({ where: { id }, select: { revokedAt: true, expiresAt: true, downloadLimit: true, downloadsCount: true } });
    if (g.revokedAt) throw choca("Esta descarga está anulada", "La compra se anuló. Si crees que es un error, escribe a la tienda.");
    if (g.expiresAt && g.expiresAt <= new Date()) throw choca("Esta descarga ha caducado", "Pide a la tienda que te dé más días.");
    if (g.downloadLimit !== null && g.downloadsCount >= g.downloadLimit) throw choca("Ya has usado todas las descargas", "Pide a la tienda que te dé alguna más.");
    const token = claveAlAzar(32);
    await tx.downloadGrant.update({ where: { id }, data: { tokenHash: huella(token), updatedAt: new Date() } });
    return this.enlace(tiendaId, token);
  }

  /** Volver a dar descargas (por ejemplo, si el cliente gastó las suyas) o alargar el plazo. */
  async ampliar(quien: Quien, tiendaId: string, pedidoId: string, id: string, datos: { extraDownloads?: number; extraDays?: number }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const g = await this.enlaceDelPedido(tx, tiendaId, pedidoId, id);
      if (g.revokedAt) throw choca("Este enlace está anulado", "El pedido se anuló o se devolvió su dinero.");
      const actual = await tx.downloadGrant.findUniqueOrThrow({ where: { id }, select: { downloadLimit: true, expiresAt: true } });
      const base = actual.expiresAt && actual.expiresAt.getTime() > Date.now() ? actual.expiresAt.getTime() : Date.now();
      await tx.downloadGrant.update({ where: { id }, data: {
        ...(datos.extraDownloads && actual.downloadLimit !== null ? { downloadLimit: actual.downloadLimit + datos.extraDownloads } : {}),
        ...(datos.extraDays && actual.expiresAt ? { expiresAt: new Date(base + datos.extraDays * 86_400_000) } : {}), updatedAt: new Date() } });
      await anotar(tx, quien, "descarga.ampliar", "descarga", id, { ...datos, orderId: pedidoId }, tiendaId);
      return { downloads: await this.enlacesDe(tx, pedidoId) };
    });
  }

  // ───────────── Descargar (público, sin entrar) ─────────────
  /** Gasta una descarga del enlace y devuelve el archivo, o por qué no vale. */
  async descargar(tiendaId: string, token: string): Promise<{ estado: "ok"; flujo: Readable; mime: string; nombre: string; bytes: number } | { estado: "no_existe" | "anulado" | "caducado" | "agotado" | "sin_archivo" }> {
    if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return { estado: "no_existe" };
    const filas = await this.bd.cliente.$queryRaw<{ estado: string; store_id: string; storage_key: string; file_name: string; mime_type: string; byte_size: bigint }[]>`SELECT * FROM descarga_gastar(${tiendaId}::uuid, ${huella(token)})`;
    const f = filas[0];
    if (!f) return { estado: "no_existe" };
    if (f.estado !== "ok") return { estado: f.estado as "anulado" };
    return { estado: "ok", flujo: await this.almacen.leer(f.storage_key), mime: f.mime_type, nombre: f.file_name, bytes: Number(f.byte_size) };
  }
}
