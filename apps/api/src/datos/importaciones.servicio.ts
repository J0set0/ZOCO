// ZOCO · Importar productos o clientes desde un CSV: el que exporta ZOCO (para Excel o estándar) o los que exportan Shopify,
// WooCommerce y PrestaShop. Con los productos se pueden traer también sus fotos, de las direcciones que dice el archivo.
// Primero se puede «comprobar» el archivo (no guarda nada y dice qué se creará y qué se cambiará); después se importa.
// La importación sigue sola en segundo plano: cada producto o cliente se guarda por separado, con las mismas reglas que en el
// panel, y lo que no se puede traer queda apuntado con su fila y el motivo. Repetir la importación no duplica nada: los
// productos se reconocen por su identificador y sus variantes por la referencia; los clientes, por el correo.
import { Inject, Injectable, Logger } from "@nestjs/common";
import { Readable } from "node:stream";
import { ALMACEN, type Almacen } from "../archivos/almacen.js";
import { ArchivosServicio } from "../archivos/archivos.servicio.js";
import { aTrozoDeDireccion } from "../acceso/acceso.servicio.js";
import { CatalogoServicio } from "../catalogo/catalogo.servicio.js";
import { ClientesServicio } from "../clientes/clientes.servicio.js";
import { ExistenciasServicio } from "../existencias/existencias.servicio.js";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, anunciar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido, Problema } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio } from "../tiendas/tiendas.servicio.js";
import { leerCsv } from "./csv.js";
import { FotoNoTraida, traerFoto } from "./fotos-de-fuera.js";
import { columnas, faltan, filaDeCliente, filaDeProducto, type FilaDeCliente, type FilaDeProducto, type Origen, type Que } from "./importar.js";
import { deOtraTienda } from "./otras-tiendas.js";

const TOPE_DE_FILAS = 20_000;
/** Fotos que se traen de fuera: como mucho estas por producto y estas por importación. */
const FOTOS_POR_PRODUCTO = 8, FOTOS_POR_IMPORTACION = 4000;
const ARCHIVO_DE_ORIGEN: Record<Origen, string> = { zoco: "csv", shopify: "shopify_csv", woocommerce: "woocommerce_csv", prestashop: "prestashop_csv" };
const CORTADA_TRAS_MS = 10 * 60_000;
const IMPORTACION = { id: true, entity: true, source: true, status: true, options: true, totalRows: true, processedRows: true, createdRows: true, updatedRows: true, failedRows: true,
  error: true, startedAt: true, finishedAt: true, createdAt: true, updatedAt: true } as const;
type Fila = { id: string; entity: string; source: string; status: string; options: unknown; totalRows: number; processedRows: number; createdRows: number; updatedRows: number; failedRows: number;
  error: string | null; startedAt: Date | null; finishedAt: Date | null; createdAt: Date; updatedAt: Date };
type Leida = { que: Que; origen: Origen; nombre: string; sobran: string[]; buenas: (FilaDeProducto | FilaDeCliente)[]; malas: { numero: number; mensaje: string }[]; total: number };

/** El motivo de un error, en una frase: el del campo si lo hay, o el título y qué hacer. */
function motivo(error: unknown): string {
  if (error instanceof Problema) {
    const campo = error.errors?.[0]?.message;
    return campo ?? (error.detail ? `${error.title}. ${error.detail}` : error.title);
  }
  return "No se ha podido guardar";
}
const euros = (n: number | null) => (n === null ? null : n.toFixed(2));

@Injectable()
export class ImportacionesServicio {
  private readonly registro = new Logger("Importaciones");
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio, private readonly catalogo: CatalogoServicio, private readonly clientes: ClientesServicio,
    private readonly existencias: ExistenciasServicio, private readonly archivos: ArchivosServicio, @Inject(ALMACEN) private readonly almacen: Almacen) {}

  private ver(j: Fila) {
    const o = j.options as { archivo?: string; sobran?: string[]; fotos?: boolean; fotosTraidas?: number };
    // Si una importación «en marcha» lleva mucho sin avanzar, es que ZOCO se reinició a medias.
    const cortada = (j.status === "running" || j.status === "queued") && Date.now() - j.updatedAt.getTime() > CORTADA_TRAS_MS;
    return { id: j.id, entity: j.entity, source: j.source, status: cortada ? "failed" : j.status, fileName: o.archivo ?? null, ignoredColumns: o.sobran ?? [],
      totalRows: j.totalRows, processedRows: j.processedRows, createdRows: j.createdRows, updatedRows: j.updatedRows, failedRows: j.failedRows,
      /** Si se pidió traer las fotos y cuántas se han traído. */
      withPhotos: o.fotos === true, photosImported: o.fotosTraidas ?? 0,
      error: cortada ? "Se cortó a medias (ZOCO se reinició). Vuelve a importar el mismo archivo: lo que ya se trajo no se duplica." : j.error,
      startedAt: j.startedAt, finishedAt: j.finishedAt, createdAt: j.createdAt };
  }

  // ───────────── Leer y comprobar el archivo ─────────────
  private async leer(quien: Quien, tiendaId: string, assetId: string, que: Que): Promise<Leida> {
    const { a, conIva } = await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const tienda = await tx.store.findUniqueOrThrow({ where: { id: tiendaId }, select: { pricesIncludeTax: true } });
      return { a: await tx.asset.findFirst({ where: { id: assetId, storeId: tiendaId, deletedAt: null }, select: { kind: true, uploadedAt: true, storageKey: true, originalName: true } }), conIva: tienda.pricesIncludeTax };
    });
    if (!a) throw noValido([{ field: "assetId", message: "Ese archivo no existe en esta tienda" }]);
    if (a.kind !== "document" || !a.uploadedAt) throw noValido([{ field: "assetId", message: "Ese archivo no es un CSV subido para importar" }]);
    const trozos: Buffer[] = [];
    for await (const t of await this.almacen.leer(a.storageKey)) trozos.push(t as Buffer);
    const { filas } = leerCsv(Buffer.concat(trozos));
    if (filas.length < 2) throw noValido([{ field: "assetId", message: "El archivo no tiene filas: la primera debe ser la de los títulos de las columnas y después, una fila por cada dato" }], "El archivo está vacío");
    if (filas.length - 1 > TOPE_DE_FILAS) throw noValido([{ field: "assetId", message: `Como mucho ${TOPE_DE_FILAS.toLocaleString("es-ES")} filas por archivo: pártelo en varios` }], "El archivo es demasiado grande");
    const [cabeceraDelArchivo, ...datosDelArchivo] = filas;
    // Los archivos de productos de WooCommerce y PrestaShop se pasan primero a la forma del de ZOCO; cada fila recuerda su número en el archivo.
    const otra = que === "products" ? deOtraTienda(cabeceraDelArchivo!, datosDelArchivo, conIva) : null;
    const cabecera = otra?.cabecera ?? cabeceraDelArchivo!, datos = otra?.filas ?? datosDelArchivo;
    const leidas = columnas(que, cabecera), donde = leidas.donde, origen = otra?.origen ?? leidas.origen, sobran = otra?.sobran ?? leidas.sobran;
    const falta = faltan(que, donde);
    if (falta.length) throw noValido([{ field: "assetId", message: `Al archivo le falta la columna con ${falta.join(" y ")}. ¿Es un archivo de ${que === "products" ? "productos" : "clientes"}?` }], "No se reconocen las columnas");
    const buenas: Leida["buenas"] = [], malas: Leida["malas"] = [...(otra?.malas ?? [])];
    const fotosSueltas: { handle: string; direcciones: string[] }[] = [];
    datos.forEach((f, i) => {
      const numero = otra?.numeros[i] ?? i + 2;
      const r = que === "products" ? filaDeProducto(f, numero, donde) : filaDeCliente(f, numero, donde);
      if ("error" in r) malas.push({ numero, mensaje: r.error });
      else if ("foto" in r) fotosSueltas.push(r.foto);
      else if (!("salta" in r)) buenas.push(r);
    });
    // Las fotos que Shopify pone en filas aparte se apuntan al producto del que son.
    for (const s of fotosSueltas) { const suyo = (buenas as FilaDeProducto[]).find((b) => b.handle === s.handle); if (suyo) suyo.photos = [...new Set([...suyo.photos, ...s.direcciones])]; }
    malas.sort((x, y) => x.numero - y.numero);
    return { que, origen, nombre: a.originalName, sobran, buenas, malas, total: datosDelArchivo.filter((f) => f.some((x) => x.trim() !== "")).length };
  }

  /** Agrupa las filas de productos por producto (su identificador, o su nombre si no lo trae). */
  private productosDe(filas: FilaDeProducto[]): Map<string, FilaDeProducto[]> {
    const grupos = new Map<string, FilaDeProducto[]>();
    for (const f of filas) {
      // El identificador se usa como dirección del producto en la tienda: se deja en minúsculas, sin tildes y con guiones.
      const clave = aTrozoDeDireccion(f.handle || f.title).replace(/-+$/, "") || "producto";
      grupos.set(clave, [...(grupos.get(clave) ?? []), f]);
    }
    return grupos;
  }

  /** Lo que haría la importación, sin guardar nada. */
  private async resumen(quien: Quien, tiendaId: string, leida: Leida) {
    let crear = 0, cambiar = 0;
    await this.bd.con(contextoDe(quien), async (tx) => {
      if (leida.que === "products") {
        const grupos = this.productosDe(leida.buenas as FilaDeProducto[]);
        const hay = new Set((await tx.product.findMany({ where: { storeId: tiendaId, deletedAt: null, slug: { in: [...grupos.keys()] } }, select: { slug: true } })).map((p) => p.slug));
        for (const clave of grupos.keys()) if (hay.has(clave)) cambiar++; else crear++;
      } else {
        const correos = [...new Set((leida.buenas as FilaDeCliente[]).map((c) => c.email))];
        const hay = new Set((await tx.customer.findMany({ where: { storeId: tiendaId, deletedAt: null, email: { in: correos } }, select: { email: true } })).map((c) => c.email.toLowerCase()));
        for (const c of correos) if (hay.has(c)) cambiar++; else crear++;
      }
    });
    // Cuántas fotos dice el archivo que tienen sus productos (las que se traerían, si se pide).
    const fotos = leida.que === "products" ? [...this.productosDe(leida.buenas as FilaDeProducto[]).values()].reduce((n, g) => n + Math.min(FOTOS_POR_PRODUCTO, new Set(g.flatMap((f) => f.photos)).size), 0) : 0;
    return { entity: leida.que, source: leida.origen, fileName: leida.nombre, totalRows: leida.total, toCreate: crear, toUpdate: cambiar, photos: fotos,
      ignoredColumns: leida.sobran, errors: leida.malas.slice(0, 50).map((m) => ({ rowNumber: m.numero, message: m.mensaje })), errorCount: leida.malas.length };
  }

  // ───────────── Empezar, ver, parar ─────────────
  async crear(quien: Quien, tiendaId: string, datos: { assetId: string; entity: Que; dryRun?: boolean; photos?: boolean }) {
    const leida = await this.leer(quien, tiendaId, datos.assetId, datos.entity);
    if (datos.dryRun) return { check: await this.resumen(quien, tiendaId, leida) };
    const j = await this.bd.con(contextoDe(quien), async (tx) => {
      const enMarcha = await tx.importJob.findFirst({ where: { storeId: tiendaId, status: { in: ["queued", "running"] }, updatedAt: { gt: new Date(Date.now() - CORTADA_TRAS_MS) } }, select: { id: true } });
      if (enMarcha) throw choca("Ya hay una importación en marcha en esta tienda", "Espera a que termine o párala.");
      const nueva = await tx.importJob.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, assetId: datos.assetId, createdById: quien.usuarioId, source: ARCHIVO_DE_ORIGEN[leida.origen],
        entity: datos.entity, status: "running", startedAt: new Date(), totalRows: leida.total, failedRows: leida.malas.length,
        options: { archivo: leida.nombre, sobran: leida.sobran, ...(datos.entity === "products" && datos.photos ? { fotos: true } : {}) } }, select: IMPORTACION });
      if (leida.malas.length) await tx.importJobError.createMany({ data: leida.malas.map((m) => ({ organizationId: quien.organizacionId!, storeId: tiendaId, importJobId: nueva.id, rowNumber: m.numero, message: m.mensaje })) });
      await anotar(tx, quien, "datos.importar", "importacion", nueva.id, { entity: datos.entity, rows: leida.total, source: leida.origen, fotos: datos.entity === "products" && datos.photos === true }, tiendaId);
      return nueva;
    });
    // Sigue sola en segundo plano: quien la pidió puede cerrar la pantalla.
    setImmediate(() => void this.procesar(quien, tiendaId, j.id, leida, datos.entity === "products" && datos.photos === true).catch((e: unknown) => this.registro.error(`Importación ${j.id}: ${String(e)}`)));
    return this.ver(j);
  }

  async lista(quien: Quien, tiendaId: string, pagina: Pagina) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const filas = await tx.importJob.findMany({ where: { storeId: tiendaId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...trozo(pagina), select: IMPORTACION });
      return enPagina(filas.map((j) => this.ver(j)), pagina);
    });
  }
  private async una(tx: Parameters<Parameters<Bd["con"]>[1]>[0], tiendaId: string, id: string) {
    const j = await tx.importJob.findFirst({ where: { id, storeId: tiendaId }, select: IMPORTACION });
    if (!j) throw noEncontrado("Esa importación");
    return j;
  }
  async ver1(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => { await this.tiendas.abrir(tx, quien, tiendaId); return this.ver(await this.una(tx, tiendaId, id)); });
  }
  async errores(quien: Quien, tiendaId: string, id: string, pagina: Pagina) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      await this.una(tx, tiendaId, id);
      const filas = await tx.importJobError.findMany({ where: { importJobId: id }, orderBy: [{ rowNumber: "asc" }, { id: "asc" }], ...trozo(pagina), select: { id: true, rowNumber: true, message: true } });
      return enPagina(filas, pagina);
    });
  }
  async cancelar(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const j = await this.una(tx, tiendaId, id);
      if (j.status !== "running" && j.status !== "queued") throw choca("Esa importación ya ha terminado");
      const parada = await tx.importJob.update({ where: { id }, data: { status: "cancelled", finishedAt: new Date(), updatedAt: new Date() }, select: IMPORTACION });
      await anotar(tx, quien, "datos.importar.parar", "importacion", id, {}, tiendaId);
      return this.ver(parada);
    });
  }

  // ───────────── Importar de verdad ─────────────
  private async procesar(quien: Quien, tiendaId: string, id: string, leida: Leida, conFotos = false): Promise<void> {
    const cuenta = { procesadas: leida.malas.length, creadas: 0, cambiadas: 0, fallidas: leida.malas.length, fotos: 0, fotosPedidas: 0 };
    const fallos: { numero: number; mensaje: string }[] = [];
    let ultimo = Date.now();
    const apuntar = async (final: boolean): Promise<boolean> => {
      const sigue = await this.bd.con(contextoDe(quien), async (tx) => {
        const ahora = await tx.importJob.findUniqueOrThrow({ where: { id }, select: { status: true } });
        if (fallos.length) await tx.importJobError.createMany({ data: fallos.splice(0).map((m) => ({ organizationId: quien.organizacionId!, storeId: tiendaId, importJobId: id, rowNumber: m.numero, message: m.mensaje })) });
        if (ahora.status === "cancelled") return false;
        await tx.importJob.update({ where: { id }, data: { processedRows: cuenta.procesadas, createdRows: cuenta.creadas, updatedRows: cuenta.cambiadas, failedRows: cuenta.fallidas, updatedAt: new Date(),
          ...(conFotos ? { options: { archivo: leida.nombre, sobran: leida.sobran, fotos: true, fotosTraidas: cuenta.fotos } } : {}),
          ...(final ? { status: "done", finishedAt: new Date() } : {}) } });
        if (final) await anunciar(tx, quien, "import.completed", "importacion", id, { entity: leida.que, created: cuenta.creadas, updated: cuenta.cambiadas, failed: cuenta.fallidas }, tiendaId);
        return true;
      });
      ultimo = Date.now();
      return sigue;
    };
    try {
      if (leida.que === "products") {
        const cache = await this.preparar(quien, tiendaId);
        for (const [clave, grupo] of this.productosDe(leida.buenas as FilaDeProducto[])) {
          try {
            const r = await this.producto(quien, tiendaId, clave, grupo, cache, leida.nombre);
            if (r.resultado === "creado") cuenta.creadas++; else cuenta.cambiadas++;
            // Las fotos, después: si alguna no se puede traer, el producto se queda igualmente y se dice cuál ha faltado.
            if (conFotos) await this.fotos(quien, tiendaId, r.id, grupo, cuenta, fallos, async () => { if (Date.now() - ultimo > 1500) await apuntar(false); });
          } catch (error) {
            cuenta.fallidas += grupo.length;
            fallos.push({ numero: grupo[0]!.numero, mensaje: (grupo.length > 1 ? `Producto de las filas ${grupo[0]!.numero} a ${grupo.at(-1)!.numero}: ` : "") + motivo(error) });
          }
          cuenta.procesadas += grupo.length;
          if (Date.now() - ultimo > 1500 && !(await apuntar(false))) return;
        }
      } else {
        for (const c of leida.buenas as FilaDeCliente[]) {
          try {
            if ((await this.cliente(quien, tiendaId, c)) === "creado") cuenta.creadas++; else cuenta.cambiadas++;
          } catch (error) {
            cuenta.fallidas++;
            fallos.push({ numero: c.numero, mensaje: motivo(error) });
          }
          cuenta.procesadas++;
          if (Date.now() - ultimo > 1500 && !(await apuntar(false))) return;
        }
      }
      await apuntar(true);
    } catch (error) {
      await this.bd.con(contextoDe(quien), (tx) => tx.importJob.update({ where: { id }, data: { status: "failed", error: motivo(error), finishedAt: new Date(), updatedAt: new Date() } })).catch(() => undefined);
      throw error;
    }
  }

  // ───────────── Un producto ─────────────
  private async preparar(quien: Quien, tiendaId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const categorias = new Map((await tx.productCategory.findMany({ where: { storeId: tiendaId }, select: { id: true, name: true } })).map((c) => [c.name.toLowerCase(), c.id]));
      const caracteristicas = new Map((await tx.productAttribute.findMany({ where: { storeId: tiendaId }, select: { id: true, name: true, productAttributeValues: { select: { id: true, value: true } } } }))
        .map((a) => [a.name.toLowerCase(), { id: a.id, valores: new Map(a.productAttributeValues.map((v) => [v.value.toLowerCase(), v.id])), lista: a.productAttributeValues.map((v) => v.value) }]));
      const almacen = (await tx.storeWarehouse.findFirst({ where: { storeId: tiendaId, warehouse: { deletedAt: null } }, orderBy: { priority: "asc" }, select: { warehouseId: true } }))?.warehouseId ?? null;
      return { categorias, caracteristicas, almacen };
    });
  }

  private async categorias(quien: Quien, tiendaId: string, nombres: string[], cache: Awaited<ReturnType<ImportacionesServicio["preparar"]>>): Promise<string[]> {
    const ids: string[] = [];
    for (const nombre of nombres) {
      let id = cache.categorias.get(nombre.toLowerCase());
      if (!id) { id = (await this.catalogo.crearCategoria(quien, tiendaId, { name: nombre.slice(0, 120) })).id; cache.categorias.set(nombre.toLowerCase(), id); }
      ids.push(id);
    }
    return ids;
  }

  /** Los valores de opciones de una variante (talla M, color rojo…), creando las características o valores que falten. */
  private async opciones(quien: Quien, tiendaId: string, opciones: { nombre: string; valor: string }[], cache: Awaited<ReturnType<ImportacionesServicio["preparar"]>>): Promise<string[]> {
    const ids: string[] = [];
    for (const o of opciones) {
      const nombre = o.nombre.slice(0, 60), valor = o.valor.slice(0, 60);
      let c = cache.caracteristicas.get(nombre.toLowerCase());
      if (!c) {
        const nueva = await this.catalogo.crearCaracteristica(quien, tiendaId, { name: nombre, values: [valor] });
        c = { id: nueva.id, valores: new Map(nueva.values.map((v: { id: string; value: string }) => [v.value.toLowerCase(), v.id])), lista: nueva.values.map((v: { value: string }) => v.value) };
        cache.caracteristicas.set(nombre.toLowerCase(), c);
      } else if (!c.valores.has(valor.toLowerCase())) {
        const cambiada = await this.catalogo.cambiarCaracteristica(quien, tiendaId, c.id, { values: [...c.lista, valor] });
        c.valores = new Map(cambiada.values.map((v: { id: string; value: string }) => [v.value.toLowerCase(), v.id]));
        c.lista = cambiada.values.map((v: { value: string }) => v.value);
      }
      ids.push(c.valores.get(valor.toLowerCase())!);
    }
    return ids;
  }

  /**
   * Trae las fotos de un producto de las direcciones que dice el archivo. Solo si el producto todavía no tiene ninguna: volver a
   * importar el mismo archivo no las duplica ni pisa las que se hayan puesto a mano. Cada foto pasa la misma comprobación que
   * una subida desde el panel.
   */
  private async fotos(quien: Quien, tiendaId: string, productoId: string, grupo: FilaDeProducto[], cuenta: { fotos: number; fotosPedidas: number }, fallos: { numero: number; mensaje: string }[], respira: () => Promise<void>): Promise<void> {
    const direcciones = [...new Set(grupo.flatMap((f) => f.photos))].slice(0, FOTOS_POR_PRODUCTO);
    if (direcciones.length === 0) return;
    const yaTiene = await this.bd.con(contextoDe(quien), (tx) => tx.productImage.count({ where: { productId: productoId } }));
    if (yaTiene > 0) return;
    const titulo = grupo.find((f) => f.title)?.title ?? grupo[0]!.handle, numero = grupo[0]!.numero;
    for (const direccion of direcciones) {
      if (cuenta.fotosPedidas >= FOTOS_POR_IMPORTACION) {
        if (cuenta.fotosPedidas === FOTOS_POR_IMPORTACION) { fallos.push({ numero, mensaje: `Se han traído las primeras ${FOTOS_POR_IMPORTACION.toLocaleString("es-ES")} fotos. Para las demás, vuelve a importar el mismo archivo: los productos que ya tienen fotos no se tocan` }); cuenta.fotosPedidas++; }
        return;
      }
      cuenta.fotosPedidas++;
      const corta = direccion.length > 80 ? direccion.slice(0, 77) + "…" : direccion;
      let apuntada: string | null = null;
      try {
        const { bytes, nombre } = await traerFoto(direccion);
        apuntada = (await this.archivos.apuntar(quien, tiendaId, { name: nombre, kind: "image", byteSize: bytes.length })).id;
        await this.archivos.subir(quien, tiendaId, apuntada, Readable.from([bytes]));
        await this.archivos.anadirFoto(quien, tiendaId, productoId, { assetId: apuntada });
        cuenta.fotos++;
      } catch (error) {
        if (apuntada) await this.archivos.borrar(quien, tiendaId, apuntada).catch(() => undefined);
        fallos.push({ numero, mensaje: `No se ha traído una foto de «${titulo}» (${corta}): ${error instanceof FotoNoTraida ? error.message : motivo(error).replace(/\.$/, "").toLowerCase()}` });
      }
      await respira();
    }
  }

  private async producto(quien: Quien, tiendaId: string, clave: string, grupo: FilaDeProducto[], cache: Awaited<ReturnType<ImportacionesServicio["preparar"]>>, archivo: string): Promise<{ resultado: "creado" | "cambiado"; id: string }> {
    const datos = grupo.find((f) => f.title) ?? grupo[0]!;
    // Shopify solo pone el nombre de cada opción en la primera fila del producto: el resto lo hereda.
    const nombres = (grupo.find((f) => f.options.some((o) => o.nombre))?.options ?? []).map((o) => o.nombre);
    for (const f of grupo) f.options = f.options.map((o, i) => ({ nombre: o.nombre || nombres[i] || `Opción ${i + 1}`, valor: o.valor }));
    const existente = await this.bd.con(contextoDe(quien), (tx) => tx.product.findFirst({ where: { storeId: tiendaId, slug: clave, deletedAt: null }, select: { id: true } }));
    const categorias = datos.categories.length ? await this.categorias(quien, tiendaId, datos.categories, cache) : undefined;
    const variante = async (f: FilaDeProducto, envia: boolean) => ({ title: f.variant || (grupo.length === 1 ? "Única" : f.sku ?? `Variante ${f.numero}`), sku: f.sku ?? undefined, barcode: f.barcode ?? undefined,
      ...(envia && f.weight !== null ? { weightGrams: f.weight } : {}), attributeValueIds: await this.opciones(quien, tiendaId, f.options, cache) });
    const precio = (f: FilaDeProducto) => (f.price === null ? undefined : { amount: euros(f.price)!, compareAtAmount: f.compareAt !== null && f.compareAt > f.price ? euros(f.compareAt) : null, costAmount: euros(f.cost) });
    let producto: { id: string; delivery: string; status: string; isBundle: boolean; variants: { id: string; sku: string | null; title: string; options: { valueId: string }[]; prices: { currency: string; amount: string; compareAtAmount: string | null; costAmount: string | null }[] }[] };
    let resultado: "creado" | "cambiado";
    if (!existente) {
      const [primera, ...resto] = grupo;
      producto = await this.catalogo.crear(quien, tiendaId, { title: datos.title || clave, description: datos.description, vendor: datos.vendor, ...(datos.delivery ? { delivery: datos.delivery } : {}),
        categoryIds: categorias, variant: { ...(await variante(primera!, datos.delivery !== "download")), price: precio(primera!) } }) as typeof producto;
      // Se le da su identificador como dirección, para reconocerlo si se vuelve a importar.
      if ((producto as unknown as { slug: string }).slug !== clave) await this.catalogo.cambiar(quien, tiendaId, producto.id, { slug: clave });
      for (const f of resto) await this.catalogo.crearVariante(quien, tiendaId, producto.id, { ...(await variante(f, producto.delivery === "shipped")), price: precio(f) });
      resultado = "creado";
    } else {
      const cambios = { ...(datos.title ? { title: datos.title } : {}), ...(datos.description !== null ? { description: datos.description } : {}), ...(datos.vendor !== null ? { vendor: datos.vendor } : {}) };
      if (Object.keys(cambios).length) await this.catalogo.cambiar(quien, tiendaId, existente.id, cambios);
      if (categorias) await this.catalogo.ponerCategorias(quien, tiendaId, existente.id, categorias);
      producto = await this.catalogo.ver(quien, tiendaId, existente.id) as typeof producto;
      for (const f of grupo) {
        const valores = await this.opciones(quien, tiendaId, f.options, cache);
        const igual = producto.variants.find((v) => (f.sku && v.sku === f.sku) || (!f.sku && valores.length > 0 && v.options.length === valores.length && v.options.every((o) => valores.includes(o.valueId)))
          || (!f.sku && !valores.length && v.title === (f.variant || "Única")));
        if (!igual) { await this.catalogo.crearVariante(quien, tiendaId, producto.id, { ...(await variante(f, producto.delivery === "shipped")), price: precio(f) }); continue; }
        const v = await variante(f, producto.delivery === "shipped");
        await this.catalogo.cambiarVariante(quien, tiendaId, producto.id, igual.id, { title: v.title, ...(f.barcode ? { barcode: f.barcode } : {}), ...("weightGrams" in v ? { weightGrams: v.weightGrams } : {}) });
        const p = precio(f), ahora = igual.prices.find((x) => x.currency === "EUR") ?? igual.prices[0];
        if (p && (!ahora || ahora.amount !== p.amount || (ahora.compareAtAmount ?? null) !== (p.compareAtAmount ?? null) || (p.costAmount !== null && ahora.costAmount !== p.costAmount)))
          await this.catalogo.fijarPrecio(quien, tiendaId, producto.id, igual.id, { amount: p.amount, compareAtAmount: p.compareAtAmount, costAmount: p.costAmount ?? ahora?.costAmount ?? null });
      }
      producto = await this.catalogo.ver(quien, tiendaId, existente.id) as typeof producto;
      resultado = "cambiado";
    }
    // Estado y unidades, al final: poner a la venta exige que tenga precio.
    if (datos.status === "active" && producto.status !== "active") await this.catalogo.cambiar(quien, tiendaId, producto.id, { status: "active" });
    if (datos.status === "draft" && producto.status === "active") await this.catalogo.cambiar(quien, tiendaId, producto.id, { status: "draft" });
    if (datos.status === "archived" && producto.status !== "archived") await this.catalogo.archivar(quien, tiendaId, producto.id);
    // Un pack no tiene existencias propias (salen de lo que lleva): sus unidades del archivo no se usan.
    if (producto.delivery === "shipped" && !producto.isBundle && cache.almacen) {
      const final = (await this.catalogo.ver(quien, tiendaId, producto.id)) as typeof producto;
      for (const f of grupo) {
        if (f.stock === null) continue;
        const v = final.variants.find((x) => (f.sku && x.sku === f.sku) || x.title === (f.variant || "Única"));
        if (!v) continue;
        const hay = await this.bd.con(contextoDe(quien), (tx) => tx.stockItem.findFirst({ where: { variantId: v.id, warehouseId: cache.almacen! }, select: { onHand: true } }));
        if ((hay?.onHand ?? 0) !== f.stock) await this.existencias.ajustar(quien, tiendaId, { variantId: v.id, warehouseId: cache.almacen, onHand: f.stock, note: `Importado de «${archivo}»` });
      }
    }
    return { resultado, id: producto.id };
  }

  // ───────────── Un cliente ─────────────
  private async cliente(quien: Quien, tiendaId: string, c: FilaDeCliente): Promise<"creado" | "cambiado"> {
    const existente = await this.bd.con(contextoDe(quien), (tx) => tx.customer.findFirst({ where: { storeId: tiendaId, email: c.email, deletedAt: null }, select: { id: true,
      customerAddresses: { select: { line1: true, postalCode: true } } } }));
    const nombre = [c.firstName, c.lastName].filter(Boolean).join(" ") || c.email;
    if (!existente) {
      const nuevo = await this.clientes.crear(quien, tiendaId, { email: c.email, firstName: c.firstName, lastName: c.lastName, phone: c.phone });
      // El permiso para mandarle correos queda apuntado diciendo que viene de una importación.
      if (c.marketing) await this.clientes.apuntarPermiso(quien, tiendaId, nuevo.id, { purpose: "marketing_email", granted: true, source: "importacion" });
      if (c.address) await this.clientes.crearDireccion(quien, tiendaId, nuevo.id, { name: nombre, ...c.address, isDefaultShipping: true, isDefaultBilling: true });
      return "creado";
    }
    const cambios = { ...(c.firstName ? { firstName: c.firstName } : {}), ...(c.lastName ? { lastName: c.lastName } : {}), ...(c.phone ? { phone: c.phone } : {}) };
    if (Object.keys(cambios).length) await this.clientes.cambiar(quien, tiendaId, existente.id, cambios);
    if (c.address && !existente.customerAddresses.some((d) => d.line1.toLowerCase() === c.address!.line1.toLowerCase() && d.postalCode === c.address!.postalCode))
      await this.clientes.crearDireccion(quien, tiendaId, existente.id, { name: nombre, ...c.address });
    return "cambiado";
  }
}
