// ZOCO · El catálogo de cada tienda: categorías, características (talla, color, formato), productos, variantes y precios.
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { aTrozoDeDireccion } from "../acceso/acceso.servicio.js";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, anunciar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { ArchivosServicio } from "../archivos/archivos.servicio.js";
import { envia, TiendasServicio } from "../tiendas/tiendas.servicio.js";
import { nombreDeVariante } from "./packs.js";

type Decimal = { toFixed(n: number): string };
/** El orden de las opciones de una variante: el de sus características (posición y, a igualdad, la que se creó antes). */
export const ordenDeOpciones = (): { attributeValue: { attribute: { position?: "asc"; createdAt?: "asc" } } }[] => [{ attributeValue: { attribute: { position: "asc" } } }, { attributeValue: { attribute: { createdAt: "asc" } } }];
const importe = (d: Decimal | null): string | null => (d === null ? null : d.toFixed(2));
export type Entrega = "shipped" | "download";
export interface DatosDePrecio { currency?: string; amount: string; compareAtAmount?: string | null; costAmount?: string | null }
export interface DatosDeVariante { title?: string; sku?: string | null; barcode?: string | null; weightGrams?: number | null; trackInventory?: boolean; position?: number; isDefault?: boolean; attributeValueIds?: string[] }
export interface DatosDeProducto { title: string; description?: string | null; delivery?: Entrega; vendor?: string | null; taxClassId?: string | null; seoTitle?: string | null; seoDescription?: string | null;
  /** Una tarjeta regalo: al cobrarse el pedido se crea una tarjeta con su precio como saldo. Se decide al crear el producto. */
  isGiftCard?: boolean; categoryIds?: string[]; variant?: DatosDeVariante & { price?: DatosDePrecio } }
export interface DatosDeCategoria { name?: string; slug?: string; parentId?: string | null; description?: string | null; position?: number; seoTitle?: string | null; seoDescription?: string | null }

const CATEGORIA = { id: true, parentId: true, name: true, slug: true, description: true, position: true, seoTitle: true, seoDescription: true, createdAt: true, _count: { select: { productCategoryLinks: true, productCategoriesAsParent: true } } } as const;
const PRODUCTO = { id: true, title: true, slug: true, description: true, status: true, delivery: true, isBundle: true, isGiftCard: true, vendor: true, taxClassId: true, seoTitle: true, seoDescription: true, publishedAt: true, createdAt: true, updatedAt: true } as const;
const VARIANTE = { id: true, productId: true, title: true, sku: true, barcode: true, position: true, isDefault: true, weightGrams: true, trackInventory: true, createdAt: true,
  // Las opciones salen siempre en el orden de sus características (primero la que se creó antes: talla, luego color…).
  variantAttributeValues: { orderBy: ordenDeOpciones(),
    select: { attributeValue: { select: { id: true, value: true, attribute: { select: { id: true, name: true } } } } } } } as const;
const PRECIO = { id: true, variantId: true, currency: true, amount: true, compareAtAmount: true, costAmount: true, validFrom: true } as const;
type FilaDePrecio = { id: string; variantId: string; currency: string; amount: Decimal; compareAtAmount: Decimal | null; costAmount: Decimal | null; validFrom: Date };
const verCaracteristica = <A extends { productAttributeValues: unknown[] }>({ productAttributeValues, ...a }: A) => ({ ...a, values: productAttributeValues as A["productAttributeValues"] });
const verPrecio = (p: FilaDePrecio) => ({ currency: p.currency, amount: p.amount.toFixed(2), compareAtAmount: importe(p.compareAtAmount), costAmount: importe(p.costAmount), validFrom: p.validFrom });

@Injectable()
export class CatalogoServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio, private readonly archivos: ArchivosServicio) {}

  // ───────────── Ayudas ─────────────
  private base(quien: Quien, tiendaId: string) { return { organizationId: quien.organizacionId!, storeId: tiendaId }; }

  /** Una dirección libre dentro de la tienda, a partir de un nombre: «camiseta», «camiseta-2», «camiseta-3»… */
  private async direccionLibre(tx: Tx, tabla: "product" | "productCategory", tiendaId: string, nombre: string, salvo?: string): Promise<string> {
    const raiz = aTrozoDeDireccion(nombre) || (tabla === "product" ? "producto" : "categoria");
    for (let n = 1; n <= 200; n++) {
      const slug = n === 1 ? raiz : `${raiz.slice(0, 55)}-${n}`;
      const donde = { storeId: tiendaId, slug, ...(salvo ? { id: { not: salvo } } : {}) };
      const cogida = tabla === "product" ? await tx.product.findFirst({ where: donde, select: { id: true } }) : await tx.productCategory.findFirst({ where: donde, select: { id: true } });
      if (!cogida) return slug;
    }
    throw choca("No se ha podido dar una dirección", "Prueba con otro nombre.");
  }

  /** El precio vigente de cada variante en cada moneda: el último que ya ha empezado a valer. */
  private async preciosVigentes(tx: Tx, variantes: string[]): Promise<Map<string, ReturnType<typeof verPrecio>[]>> {
    const mapa = new Map<string, ReturnType<typeof verPrecio>[]>();
    if (variantes.length === 0) return mapa;
    const filas = await tx.productPrice.findMany({ where: { variantId: { in: variantes }, validFrom: { lte: new Date() } }, orderBy: [{ validFrom: "desc" }, { createdAt: "desc" }], select: PRECIO });
    const vistos = new Set<string>();
    for (const f of filas) {
      const clave = f.variantId + f.currency;
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      mapa.set(f.variantId, [...(mapa.get(f.variantId) ?? []), verPrecio(f)]);
    }
    return mapa;
  }

  private verVariante<V extends { variantAttributeValues: { attributeValue: { id: string; value: string; attribute: { id: string; name: string } } }[] }>({ variantAttributeValues, ...v }: V, precios: ReturnType<typeof verPrecio>[] = []) {
    return { ...v, options: variantAttributeValues.map((x) => ({ attributeId: x.attributeValue.attribute.id, attribute: x.attributeValue.attribute.name, valueId: x.attributeValue.id, value: x.attributeValue.value })), prices: precios };
  }

  private async producto(tx: Tx, tiendaId: string, id: string) {
    const p = await tx.product.findFirst({ where: { id, storeId: tiendaId, deletedAt: null }, select: PRODUCTO });
    if (!p) throw noEncontrado("Ese producto");
    return p;
  }
  private async variante(tx: Tx, tiendaId: string, productoId: string, id: string) {
    const v = await tx.productVariant.findFirst({ where: { id, productId: productoId, storeId: tiendaId, deletedAt: null }, select: VARIANTE });
    if (!v) throw noEncontrado("Esa variante");
    return v;
  }

  // ───────────── Categorías ─────────────
  private verCategoria<C extends { _count: { productCategoryLinks: number; productCategoriesAsParent: number } }>({ _count, ...c }: C) { return { ...c, products: _count.productCategoryLinks, children: _count.productCategoriesAsParent }; }

  async categorias(quien: Quien, tiendaId: string, pagina: Pagina) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const filas = await tx.productCategory.findMany({ where: { storeId: tiendaId }, orderBy: [{ position: "asc" }, { name: "asc" }, { id: "asc" }], ...trozo(pagina), select: CATEGORIA });
      return enPagina(filas.map((c) => this.verCategoria(c)), pagina);
    });
  }

  async categoria(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const c = await tx.productCategory.findFirst({ where: { id, storeId: tiendaId }, select: CATEGORIA });
      if (!c) throw noEncontrado("Esa categoría");
      return this.verCategoria(c);
    });
  }

  /** La categoría madre tiene que ser de la tienda y no puede colgar de la propia categoría: no se permiten círculos. */
  private async exigirMadre(tx: Tx, tiendaId: string, madreId: string, hijaId?: string): Promise<void> {
    let actual: string | null = madreId;
    for (let saltos = 0; actual && saltos < 50; saltos++) {
      if (actual === hijaId) throw noValido([{ field: "parentId", message: "Una categoría no puede colgar de sí misma ni de una de sus hijas" }]);
      const c: { parentId: string | null } | null = await tx.productCategory.findFirst({ where: { id: actual, storeId: tiendaId }, select: { parentId: true } });
      if (!c) throw noValido([{ field: "parentId", message: "Esa categoría madre no existe" }]);
      actual = c.parentId;
    }
  }

  async crearCategoria(quien: Quien, tiendaId: string, datos: DatosDeCategoria & { name: string }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      if (datos.parentId) await this.exigirMadre(tx, tiendaId, datos.parentId);
      const slug = await this.direccionLibre(tx, "productCategory", tiendaId, datos.slug ?? datos.name);
      const c = await tx.productCategory.create({ data: { ...this.base(quien, tiendaId), ...datos, slug }, select: CATEGORIA });
      await anotar(tx, quien, "categoria.crear", "categoria", c.id, { nombre: c.name }, tiendaId);
      return this.verCategoria(c);
    });
  }

  async cambiarCategoria(quien: Quien, tiendaId: string, id: string, datos: DatosDeCategoria) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      if (!(await tx.productCategory.findFirst({ where: { id, storeId: tiendaId }, select: { id: true } }))) throw noEncontrado("Esa categoría");
      if (datos.parentId) await this.exigirMadre(tx, tiendaId, datos.parentId, id);
      if (datos.slug !== undefined && (await tx.productCategory.findFirst({ where: { storeId: tiendaId, slug: datos.slug, id: { not: id } }, select: { id: true } })))
        throw noValido([{ field: "slug", message: "Esa dirección ya la usa otra categoría" }]);
      const c = await tx.productCategory.update({ where: { id }, data: { ...datos, updatedAt: new Date() }, select: CATEGORIA });
      await anotar(tx, quien, "categoria.cambiar", "categoria", id, { nombre: c.name }, tiendaId);
      return this.verCategoria(c);
    });
  }

  async borrarCategoria(quien: Quien, tiendaId: string, id: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const c = await tx.productCategory.findFirst({ where: { id, storeId: tiendaId }, select: { name: true, _count: { select: { productCategoriesAsParent: true, navigationItems: true } } } });
      if (!c) throw noEncontrado("Esa categoría");
      if (c._count.productCategoriesAsParent > 0) throw choca("Esa categoría tiene otras dentro", "Mueve o borra antes sus categorías hijas.");
      if (c._count.navigationItems > 0) throw choca("Esa categoría está en un menú de la tienda", "Quítala antes del menú, en el apartado «Menús» de la tienda.");
      await tx.productCategory.delete({ where: { id } }); // los productos no se borran: solo dejan de estar en ella
      await anotar(tx, quien, "categoria.borrar", "categoria", id, { nombre: c.name }, tiendaId);
    });
  }

  // ───────────── Características (talla, color, formato) ─────────────
  private readonly CARACTERISTICA = { id: true, key: true, name: true, position: true, productAttributeValues: { orderBy: { position: "asc" }, select: { id: true, value: true, position: true } } } as const;

  async caracteristicas(quien: Quien, tiendaId: string, pagina: Pagina) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const filas = await tx.productAttribute.findMany({ where: { storeId: tiendaId }, orderBy: [{ position: "asc" }, { name: "asc" }, { id: "asc" }], ...trozo(pagina), select: this.CARACTERISTICA });
      return enPagina(filas.map(verCaracteristica), pagina);
    });
  }

  async crearCaracteristica(quien: Quien, tiendaId: string, datos: { name: string; values: string[] }) {
    try {
      return await this.bd.con(contextoDe(quien), async (tx) => {
        await this.tiendas.abrir(tx, quien, tiendaId, true);
        const base = this.base(quien, tiendaId);
        const a = await tx.productAttribute.create({ data: { ...base, key: aTrozoDeDireccion(datos.name).replace(/-/g, "_") || "caracteristica", name: datos.name }, select: { id: true } });
        await tx.productAttributeValue.createMany({ data: datos.values.map((value, position) => ({ ...base, attributeId: a.id, value, position })) });
        await anotar(tx, quien, "caracteristica.crear", "caracteristica", a.id, { nombre: datos.name }, tiendaId);
        return verCaracteristica(await tx.productAttribute.findUniqueOrThrow({ where: { id: a.id }, select: this.CARACTERISTICA }));
      });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") throw noValido([{ field: "name", message: "Ya hay una característica con ese nombre" }]);
      throw error;
    }
  }

  /** Cambia el nombre o la lista de valores. Los valores que desaparecen de la lista se borran, salvo que alguna variante los use. */
  async cambiarCaracteristica(quien: Quien, tiendaId: string, id: string, datos: { name?: string; values?: string[] }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const a = await tx.productAttribute.findFirst({ where: { id, storeId: tiendaId }, select: { id: true, productAttributeValues: { select: { id: true, value: true, _count: { select: { variantAttributeValues: true } } } } } });
      if (!a) throw noEncontrado("Esa característica");
      const valores = a.productAttributeValues;
      if (datos.name !== undefined) await tx.productAttribute.update({ where: { id }, data: { name: datos.name, updatedAt: new Date() } });
      if (datos.values) {
        const sobran = valores.filter((v) => !datos.values!.includes(v.value));
        const enUso = sobran.find((v) => v._count.variantAttributeValues > 0);
        if (enUso) throw choca(`«${enUso.value}» está en uso`, "Hay variantes con ese valor. Cámbialas antes de quitarlo.");
        if (sobran.length) await tx.productAttributeValue.deleteMany({ where: { id: { in: sobran.map((v) => v.id) } } });
        for (const [position, value] of datos.values.entries()) {
          const ya = valores.find((v) => v.value === value);
          if (ya) await tx.productAttributeValue.update({ where: { id: ya.id }, data: { position, updatedAt: new Date() } });
          else await tx.productAttributeValue.create({ data: { ...this.base(quien, tiendaId), attributeId: id, value, position } });
        }
      }
      await anotar(tx, quien, "caracteristica.cambiar", "caracteristica", id, { nombre: datos.name }, tiendaId);
      return verCaracteristica(await tx.productAttribute.findUniqueOrThrow({ where: { id }, select: this.CARACTERISTICA }));
    });
  }

  async borrarCaracteristica(quien: Quien, tiendaId: string, id: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const a = await tx.productAttribute.findFirst({ where: { id, storeId: tiendaId }, select: { name: true, productAttributeValues: { select: { _count: { select: { variantAttributeValues: true } } } } } });
      if (!a) throw noEncontrado("Esa característica");
      const usos = a.productAttributeValues.reduce((n, v) => n + v._count.variantAttributeValues, 0);
      if (usos > 0) throw choca("Esa característica está en uso", "Hay variantes que la tienen. Quítasela antes.");
      await tx.productAttribute.delete({ where: { id } });
      await anotar(tx, quien, "caracteristica.borrar", "caracteristica", id, { nombre: a.name }, tiendaId);
    });
  }

  // ───────────── Productos ─────────────
  async productos(quien: Quien, tiendaId: string, pagina: Pagina, filtros: { status: "draft" | "active" | "archived" | "live" | "all"; q?: string; categoryId?: string }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const tienda = await this.tiendas.abrir(tx, quien, tiendaId);
      const filas = await tx.product.findMany({
        where: {
          storeId: tiendaId, deletedAt: null,
          ...(filtros.status === "live" ? { status: { not: "archived" as const } } : filtros.status === "all" ? {} : { status: filtros.status }),
          ...(filtros.q ? { OR: [{ title: { contains: filtros.q, mode: "insensitive" as const } }, { productVariants: { some: { deletedAt: null, sku: { contains: filtros.q, mode: "insensitive" as const } } } }] } : {}),
          ...(filtros.categoryId ? { productCategoryLinks: { some: { categoryId: filtros.categoryId } } } : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...trozo(pagina),
        select: { ...PRODUCTO, productVariants: { where: { deletedAt: null }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, sku: true, isDefault: true } } },
      });
      const precios = await this.preciosVigentes(tx, filas.flatMap((p) => p.productVariants.map((v) => v.id)));
      const portadas = await this.archivos.portadas(tx, tiendaId, filas.map((p) => p.id));
      return enPagina(filas.map(({ productVariants: variants, description: _descripcion, ...p }) => {
        const importes = variants.flatMap((v) => (precios.get(v.id) ?? []).filter((x) => x.currency === tienda.defaultCurrency).map((x) => Number(x.amount)));
        return { ...p, image: portadas.get(p.id) ?? null, variants: variants.length, sku: variants.find((v) => v.isDefault)?.sku ?? variants[0]?.sku ?? null, currency: tienda.defaultCurrency,
          priceFrom: importes.length ? Math.min(...importes).toFixed(2) : null, priceTo: importes.length ? Math.max(...importes).toFixed(2) : null };
      }), pagina);
    });
  }

  private async entero(tx: Tx, tiendaId: string, id: string) {
    const p = await this.producto(tx, tiendaId, id);
    const variantes = await tx.productVariant.findMany({ where: { productId: id, deletedAt: null }, orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }], select: VARIANTE });
    const precios = await this.preciosVigentes(tx, variantes.map((v) => v.id));
    const categorias = await tx.productCategoryLink.findMany({ where: { productId: id }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { categoryId: true } });
    const descargas = p.delivery === "download" ? await this.archivos.descargasDe(tx, tiendaId, variantes.map((v) => v.id)) : new Map();
    return { ...p, categoryIds: categorias.map((c) => c.categoryId), images: await this.archivos.fotos(tx, tiendaId, id),
      variants: variantes.map((v) => ({ ...this.verVariante(v, precios.get(v.id)), ...(p.delivery === "download" ? { digitalFile: descargas.get(v.id) ?? null } : {}) })),
      bundle: p.isBundle && variantes[0] ? await this.verPack(tx, variantes[0].id) : null };
  }
  /** Lo que lleva un pack, como lo ve el panel: cada cosa con su producto, su referencia y si se puede vender. */
  private async verPack(tx: Tx, varianteId: string) {
    const filas = await tx.bundleItem.findMany({ where: { bundleVariantId: varianteId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      select: { quantity: true, component: { select: { id: true, title: true, sku: true, deletedAt: true, product: { select: { id: true, title: true, status: true, deletedAt: true } } } } } });
    return { items: filas.map((f) => ({ variantId: f.component.id, quantity: f.quantity, productId: f.component.product.id, title: nombreDeVariante(f.component.product.title, f.component.title),
      sku: f.component.sku, available: !f.component.deletedAt && !f.component.product.deletedAt && f.component.product.status !== "archived" })) };
  }

  /** Lo que puede llevar este pack: variantes de la tienda que se envían, con su mismo tipo de impuesto, sin archivar y que no son pack. */
  async opcionesDePack(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const p = await this.producto(tx, tiendaId, id);
      const filas = await tx.productVariant.findMany({ where: { storeId: tiendaId, deletedAt: null,
        product: { id: { not: id }, deletedAt: null, isBundle: false, delivery: "shipped", status: { not: "archived" }, taxClassId: p.taxClassId } },
        orderBy: [{ product: { title: "asc" } }, { position: "asc" }, { createdAt: "asc" }], take: 500, select: { id: true, title: true, sku: true, product: { select: { title: true } } } });
      return { data: filas.map((v) => ({ variantId: v.id, title: nombreDeVariante(v.product.title, v.title), sku: v.sku })) };
    });
  }

  /**
   * Convierte un producto en pack con lo que lleva, o cambia lo que lleva; sin nada, deja de ser pack. Un pack es de una sola variante,
   * se envía, no tiene existencias propias y lleva el mismo tipo de impuesto que todo lo que lleva (para que la factura sea correcta).
   */
  async ponerPack(quien: Quien, tiendaId: string, id: string, items: { variantId: string; quantity: number }[]) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await tx.$queryRaw`SELECT id FROM products WHERE id = ${id}::uuid AND store_id = ${tiendaId}::uuid FOR UPDATE`;
      const p = await this.producto(tx, tiendaId, id);
      const variantes = await tx.productVariant.findMany({ where: { productId: id, deletedAt: null }, select: { id: true } });
      const base = this.base(quien, tiendaId);
      if (!items.length) {
        if (p.isBundle) {
          await tx.bundleItem.deleteMany({ where: { bundleVariantId: { in: variantes.map((v) => v.id) } } });
          await tx.product.update({ where: { id }, data: { isBundle: false, updatedAt: new Date() } });
          await anotar(tx, quien, "producto.pack", "producto", id, { nombre: p.title, cosas: 0 }, tiendaId);
          await anunciar(tx, quien, "producto.cambiado", "producto", id, {}, tiendaId);
        }
        return this.entero(tx, tiendaId, id);
      }
      if (p.delivery !== "shipped") throw noValido([{ field: "items", message: "Un pack tiene que ser de los que se envían: los productos que se descargan no pueden ser pack" }]);
      if (variantes.length !== 1) throw noValido([{ field: "items", message: "Un pack es de una sola variante: este producto tiene varias. Crea el pack como un producto nuevo" }]);
      const pack = variantes[0]!.id;
      const propias = await tx.stockItem.aggregate({ where: { variantId: pack }, _sum: { onHand: true, reserved: true } });
      if ((propias._sum.onHand ?? 0) > 0 || (propias._sum.reserved ?? 0) > 0)
        throw noValido([{ field: "items", message: "Este producto tiene existencias propias. Un pack no las tiene (salen de lo que lleva): déjalas a 0 antes de convertirlo en pack" }]);
      const cosas = await tx.productVariant.findMany({ where: { storeId: tiendaId, id: { in: items.map((i) => i.variantId) } },
        select: { id: true, title: true, weightGrams: true, trackInventory: true, deletedAt: true, product: { select: { id: true, title: true, status: true, deletedAt: true, delivery: true, isBundle: true, taxClassId: true } } } });
      const errores = items.flatMap((it, i) => {
        const v = cosas.find((c) => c.id === it.variantId);
        const campo = `items.${i}.variantId`;
        if (!v || v.deletedAt || v.product.deletedAt) return [{ field: campo, message: "Ese producto no existe en esta tienda" }];
        const nombre = nombreDeVariante(v.product.title, v.title);
        if (v.product.id === id) return [{ field: campo, message: "Un pack no puede llevarse a sí mismo" }];
        if (v.product.isBundle) return [{ field: campo, message: `«${nombre}» ya es un pack: un pack no puede llevar otro pack` }];
        if (v.product.status === "archived") return [{ field: campo, message: `«${nombre}» está archivado` }];
        if (v.product.delivery !== "shipped") return [{ field: campo, message: `«${nombre}» se descarga: un pack solo lleva productos que se envían` }];
        if (v.product.taxClassId !== p.taxClassId) return [{ field: campo, message: `«${nombre}» lleva otro tipo de IVA que el pack. Todo lo del pack tiene que llevar el mismo, para que la factura sea correcta` }];
        return [];
      });
      if (errores.length) throw noValido(errores);
      if (items.reduce((n, it) => n + it.quantity, 0) < 2) throw noValido([{ field: "items", message: "Un pack lleva al menos dos cosas (o dos unidades de una)" }]);
      await tx.bundleItem.deleteMany({ where: { bundleVariantId: pack } });
      await tx.bundleItem.createMany({ data: items.map((it, i) => ({ ...base, bundleVariantId: pack, componentVariantId: it.variantId, quantity: it.quantity, position: i })) });
      // El peso del pack es el de lo que lleva (si todo tiene peso); y se cuentan existencias si las cuenta alguna de sus cosas.
      const pesos = items.map((it) => { const w = cosas.find((c) => c.id === it.variantId)!.weightGrams; return w === null ? null : w * it.quantity; });
      await tx.productVariant.update({ where: { id: pack }, data: { weightGrams: pesos.includes(null) ? null : pesos.reduce((n: number, w) => n + w!, 0),
        trackInventory: items.some((it) => cosas.find((c) => c.id === it.variantId)!.trackInventory), updatedAt: new Date() } });
      await tx.product.update({ where: { id }, data: { isBundle: true, updatedAt: new Date() } });
      await anotar(tx, quien, "producto.pack", "producto", id, { nombre: p.title, cosas: items.length }, tiendaId);
      await anunciar(tx, quien, "producto.cambiado", "producto", id, {}, tiendaId);
      return this.entero(tx, tiendaId, id);
    });
  }

  async ver(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => { await this.tiendas.abrir(tx, quien, tiendaId); return this.entero(tx, tiendaId, id); });
  }

  /** Lo que se envía y lo que se descarga tienen que cuadrar con lo que vende la tienda. */
  private exigirEntrega(tipo: string, entrega: Entrega): void {
    if (entrega === "shipped" && !envia(tipo as never)) throw noValido([{ field: "delivery", message: "Esta tienda es de productos digitales. Para vender algo que se envía, cambia su tipo a «Físicos y digitales»" }]);
    if (entrega === "download" && (tipo === "physical" || tipo === "dropshipping")) throw noValido([{ field: "delivery", message: "Esta tienda no vende productos digitales. Para vender algo que se descarga, cambia su tipo a «Físicos y digitales»" }]);
  }
  private async exigirImpuesto(tx: Tx, tiendaId: string, id: string): Promise<void> {
    if (!(await tx.taxClass.findFirst({ where: { id, storeId: tiendaId }, select: { id: true } }))) throw noValido([{ field: "taxClassId", message: "Ese tipo de impuesto no existe en esta tienda" }]);
  }
  private async fijarCategorias(tx: Tx, quien: Quien, tiendaId: string, productoId: string, categorias: string[]): Promise<void> {
    const existen = await tx.productCategory.findMany({ where: { storeId: tiendaId, id: { in: categorias } }, select: { id: true } });
    if (existen.length !== categorias.length) throw noValido([{ field: "categoryIds", message: "Alguna de esas categorías no existe en esta tienda" }]);
    await tx.productCategoryLink.deleteMany({ where: { productId: productoId } });
    if (categorias.length) await tx.productCategoryLink.createMany({ data: categorias.map((categoryId, position) => ({ ...this.base(quien, tiendaId), productId: productoId, categoryId, position })) });
  }

  /** Guarda un precio nuevo solo si cambia algo: así el historial no se llena de filas iguales. */
  private async ponerPrecio(tx: Tx, quien: Quien, tienda: { id: string; defaultCurrency: string }, varianteId: string, datos: DatosDePrecio) {
    const currency = datos.currency ?? tienda.defaultCurrency;
    if (!(await tx.storeCurrency.findFirst({ where: { storeId: tienda.id, currency }, select: { id: true } }))) throw noValido([{ field: "currency", message: `La tienda no vende en ${currency}. Añade antes esa moneda en la configuración de la tienda` }]);
    if (datos.compareAtAmount != null && Number(datos.compareAtAmount) <= Number(datos.amount)) throw noValido([{ field: "compareAtAmount", message: "El precio anterior (tachado) tiene que ser mayor que el precio" }]);
    const vigente = (await this.preciosVigentes(tx, [varianteId])).get(varianteId)?.find((p) => p.currency === currency);
    const nuevo = { amount: Number(datos.amount).toFixed(2), compareAtAmount: datos.compareAtAmount == null ? null : Number(datos.compareAtAmount).toFixed(2), costAmount: datos.costAmount == null ? null : Number(datos.costAmount).toFixed(2) };
    if (vigente && vigente.amount === nuevo.amount && vigente.compareAtAmount === nuevo.compareAtAmount && vigente.costAmount === nuevo.costAmount) return vigente;
    // Dos cambios en el mismo instante chocarían en la fecha de inicio: el segundo empieza a valer un milisegundo después.
    const desde = new Date(Math.max(Date.now(), vigente ? vigente.validFrom.getTime() + 1 : 0));
    const p = await tx.productPrice.create({ data: { ...this.base(quien, tienda.id), variantId: varianteId, currency, ...nuevo, validFrom: desde, createdAt: desde }, select: PRECIO });
    return verPrecio(p);
  }

  /** Cada valor tiene que ser de la tienda, uno por característica, y la combinación no puede repetirse en el producto. */
  private async fijarOpciones(tx: Tx, quien: Quien, tiendaId: string, productoId: string, varianteId: string, valores: string[]): Promise<void> {
    const filas = await tx.productAttributeValue.findMany({ where: { storeId: tiendaId, id: { in: valores } }, select: { id: true, attributeId: true } });
    if (filas.length !== new Set(valores).size) throw noValido([{ field: "attributeValueIds", message: "Alguno de esos valores no existe en esta tienda" }]);
    if (new Set(filas.map((f) => f.attributeId)).size !== filas.length) throw noValido([{ field: "attributeValueIds", message: "Una variante solo puede tener un valor de cada característica (una talla, un color…)" }]);
    const huella = [...new Set(valores)].sort().join(",");
    const otras = await tx.productVariant.findMany({ where: { productId: productoId, deletedAt: null, id: { not: varianteId } }, select: { title: true, variantAttributeValues: { select: { attributeValueId: true } } } });
    const igual = huella ? otras.find((o) => o.variantAttributeValues.map((x) => x.attributeValueId).sort().join(",") === huella) : undefined;
    if (igual) throw noValido([{ field: "attributeValueIds", message: `Ya hay una variante con esa misma combinación: «${igual.title}»` }]);
    await tx.variantAttributeValue.deleteMany({ where: { variantId: varianteId } });
    if (filas.length) await tx.variantAttributeValue.createMany({ data: filas.map((f) => ({ ...this.base(quien, tiendaId), variantId: varianteId, attributeValueId: f.id })) });
  }

  private async exigirSkuLibre(tx: Tx, tiendaId: string, sku: string | null | undefined, salvo?: string): Promise<void> {
    if (sku && (await tx.productVariant.findFirst({ where: { storeId: tiendaId, sku, ...(salvo ? { id: { not: salvo } } : {}) }, select: { id: true } })))
      throw noValido([{ field: "sku", message: `La referencia «${sku}» ya la usa otra variante de esta tienda` }]);
  }

  async crear(quien: Quien, tiendaId: string, datos: DatosDeProducto) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const tienda = await this.tiendas.abrir(tx, quien, tiendaId, true);
      // Una tarjeta regalo no se envía ni se descarga (llega su código), y se vende sin impuestos: los lleva lo que se compre con
      // ella. Vale en cualquier tipo de tienda.
      const tarjeta = datos.isGiftCard === true;
      if (tarjeta && (datos.delivery === "shipped" || datos.taxClassId)) throw noValido([{ field: datos.taxClassId ? "taxClassId" : "delivery", message: "Una tarjeta regalo no se envía ni lleva impuestos al venderse: los lleva lo que se compre con ella" }]);
      const entrega: Entrega = tarjeta ? "download" : datos.delivery ?? (tienda.kind === "digital" ? "download" : "shipped");
      if (!tarjeta) this.exigirEntrega(tienda.kind, entrega);
      // Sin tipo de impuesto indicado se usa el general de la tienda (o el primero que tenga).
      let impuesto = datos.taxClassId ?? null;
      if (impuesto) await this.exigirImpuesto(tx, tiendaId, impuesto);
      else if (!tarjeta) impuesto = (await tx.taxClass.findFirst({ where: { storeId: tiendaId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } }))?.id ?? null;
      const { variant, categoryIds, ...resto } = datos;
      await this.exigirSkuLibre(tx, tiendaId, variant?.sku);
      const slug = await this.direccionLibre(tx, "product", tiendaId, datos.title);
      const p = await tx.product.create({ data: { ...this.base(quien, tiendaId), ...resto, slug, delivery: entrega, taxClassId: impuesto }, select: { id: true, title: true } });
      const { price, attributeValueIds, ...datosDeVariante } = variant ?? {};
      const v = await tx.productVariant.create({
        data: { ...this.base(quien, tiendaId), productId: p.id, title: datosDeVariante.title ?? "Única", sku: datosDeVariante.sku ?? null, barcode: datosDeVariante.barcode ?? null,
          weightGrams: entrega === "download" ? null : (datosDeVariante.weightGrams ?? null), trackInventory: datosDeVariante.trackInventory ?? (entrega === "shipped" && tienda.kind !== "dropshipping"), isDefault: true },
        select: { id: true },
      });
      if (attributeValueIds?.length) await this.fijarOpciones(tx, quien, tiendaId, p.id, v.id, attributeValueIds);
      if (price) await this.ponerPrecio(tx, quien, tienda, v.id, price);
      if (categoryIds?.length) await this.fijarCategorias(tx, quien, tiendaId, p.id, categoryIds);
      await anotar(tx, quien, "producto.crear", "producto", p.id, { nombre: p.title }, tiendaId);
      await anunciar(tx, quien, "producto.creado", "producto", p.id, {}, tiendaId);
      return this.entero(tx, tiendaId, p.id);
    });
  }

  async cambiar(quien: Quien, tiendaId: string, id: string, datos: Partial<Omit<DatosDeProducto, "variant" | "categoryIds">> & { slug?: string; status?: "draft" | "active" }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const tienda = await this.tiendas.abrir(tx, quien, tiendaId, true);
      const antes = await this.producto(tx, tiendaId, id);
      if (antes.isGiftCard && ((datos.delivery && datos.delivery !== "download") || datos.taxClassId))
        throw noValido([{ field: datos.taxClassId ? "taxClassId" : "delivery", message: "Una tarjeta regalo no se envía ni lleva impuestos al venderse: los lleva lo que se compre con ella" }]);
      if (datos.delivery && !antes.isGiftCard) this.exigirEntrega(tienda.kind, datos.delivery);
      if (datos.taxClassId) await this.exigirImpuesto(tx, tiendaId, datos.taxClassId);
      if (antes.isBundle && datos.delivery === "download") throw noValido([{ field: "delivery", message: "Un pack tiene que ser de los que se envían" }]);
      if (datos.taxClassId !== undefined && datos.taxClassId !== antes.taxClassId) await this.exigirMismoImpuesto(tx, id, antes.isBundle);
      if (datos.slug !== undefined && (await tx.product.findFirst({ where: { storeId: tiendaId, slug: datos.slug, id: { not: id } }, select: { id: true } })))
        throw noValido([{ field: "slug", message: "Esa dirección ya la usa otro producto de esta tienda" }]);
      if (datos.status === "active" && antes.status !== "active") {
        // Un producto a la venta necesita precio: sin él no se podría cobrar.
        const variantes = await tx.productVariant.findMany({ where: { productId: id, deletedAt: null }, select: { id: true, title: true } });
        const precios = await this.preciosVigentes(tx, variantes.map((v) => v.id));
        const sinPrecio = variantes.find((v) => !(precios.get(v.id) ?? []).some((p) => p.currency === tienda.defaultCurrency));
        if (sinPrecio) throw noValido([{ field: "status", message: `No se puede poner a la venta: la variante «${sinPrecio.title}» no tiene precio en ${tienda.defaultCurrency}` }]);
      }
      await tx.product.update({ where: { id }, data: { ...datos, ...(datos.status === "active" && !antes.publishedAt ? { publishedAt: new Date() } : {}), updatedAt: new Date() } });
      if (datos.delivery === "download" && antes.delivery !== "download") await tx.productVariant.updateMany({ where: { productId: id }, data: { weightGrams: null, trackInventory: false } });
      await anotar(tx, quien, "producto.cambiar", "producto", id, { nombre: datos.title ?? antes.title, cambios: Object.keys(datos) }, tiendaId);
      await anunciar(tx, quien, "producto.cambiado", "producto", id, {}, tiendaId);
      return this.entero(tx, tiendaId, id);
    });
  }

  /** Un pack y lo que lleva van con el mismo tipo de impuesto: no se cambia el de uno sin el del otro. */
  private async exigirMismoImpuesto(tx: Tx, productoId: string, esPack: boolean): Promise<void> {
    if (esPack && (await tx.bundleItem.findFirst({ where: { bundle: { productId: productoId } }, select: { id: true } })))
      throw noValido([{ field: "taxClassId", message: "Un pack lleva el mismo tipo de IVA que todo lo que lleva. Quita antes lo que lleva para cambiarlo" }]);
    const enPack = await tx.bundleItem.findFirst({ where: { component: { productId: productoId }, bundle: { deletedAt: null, product: { deletedAt: null } } }, select: { bundle: { select: { product: { select: { title: true } } } } } });
    if (enPack) throw noValido([{ field: "taxClassId", message: `Está dentro del pack «${enPack.bundle.product.title}», que lleva su mismo tipo de IVA. Quítalo del pack para cambiarlo` }]);
  }

  async archivar(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const antes = await this.producto(tx, tiendaId, id);
      if (antes.status !== "archived") {
        await tx.product.update({ where: { id }, data: { status: "archived", updatedAt: new Date() } });
        await anotar(tx, quien, "producto.archivar", "producto", id, { nombre: antes.title }, tiendaId);
        await anunciar(tx, quien, "producto.cambiado", "producto", id, {}, tiendaId);
      }
      return this.entero(tx, tiendaId, id);
    });
  }

  /** Borrar es retirar: el producto deja de verse, pero sigue ahí para los pedidos que ya lo tengan. Suelta su dirección y sus referencias. */
  async borrar(quien: Quien, tiendaId: string, id: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const antes = await this.producto(tx, tiendaId, id);
      const ahora = new Date();
      await tx.product.update({ where: { id }, data: { deletedAt: ahora, updatedAt: ahora, status: "archived", slug: `${antes.slug.slice(0, 40)}--borrado-${id.slice(0, 8)}` } });
      await tx.productVariant.updateMany({ where: { productId: id, deletedAt: null }, data: { deletedAt: ahora, updatedAt: ahora, sku: null, isDefault: false } });
      await tx.productCategoryLink.deleteMany({ where: { productId: id } });
      await tx.productImage.deleteMany({ where: { productId: id } }); // sus fotos vuelven a quedar libres en la lista de archivos
      await anotar(tx, quien, "producto.borrar", "producto", id, { nombre: antes.title }, tiendaId);
      await anunciar(tx, quien, "producto.borrado", "producto", id, {}, tiendaId);
    });
  }

  /** Una copia en borrador, con sus variantes, precios vigentes, opciones y categorías. Las referencias no se copian: no pueden repetirse. */
  async duplicar(quien: Quien, tiendaId: string, id: string, titulo: string | undefined) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const o = await this.entero(tx, tiendaId, id);
      const title = titulo ?? `Copia de ${o.title}`.slice(0, 200);
      const slug = await this.direccionLibre(tx, "product", tiendaId, title);
      const base = this.base(quien, tiendaId);
      const p = await tx.product.create({ data: { ...base, title, slug, description: o.description, delivery: o.delivery, isBundle: o.isBundle, isGiftCard: o.isGiftCard, vendor: o.vendor, taxClassId: o.taxClassId, seoTitle: o.seoTitle, seoDescription: o.seoDescription }, select: { id: true } });
      let alta = Date.now();
      const nuevas = new Map<string, string>();
      for (const v of o.variants) {
        const nueva = await tx.productVariant.create({ data: { ...base, productId: p.id, title: v.title, barcode: null, position: v.position, isDefault: v.isDefault, weightGrams: v.weightGrams, trackInventory: v.trackInventory, createdAt: new Date(alta++) }, select: { id: true } });
        nuevas.set(v.id, nueva.id);
        if (v.options.length) await tx.variantAttributeValue.createMany({ data: v.options.map((x) => ({ ...base, variantId: nueva.id, attributeValueId: x.valueId })) });
        for (const precio of v.prices) await tx.productPrice.create({ data: { ...base, variantId: nueva.id, currency: precio.currency, amount: precio.amount, compareAtAmount: precio.compareAtAmount, costAmount: precio.costAmount } });
      }
      if (o.categoryIds.length) await this.fijarCategorias(tx, quien, tiendaId, p.id, o.categoryIds);
      // Lo que lleva un pack también se copia.
      const [unica] = [...nuevas.values()];
      if (o.bundle && unica) await tx.bundleItem.createMany({ data: o.bundle.items.map((x, i) => ({ ...base, bundleVariantId: unica, componentVariantId: x.variantId, quantity: x.quantity, position: i })) });
      // Las fotos se comparten (es el mismo archivo); el archivo que se descarga no se copia: se elige en la copia.
      if (o.images.length) await tx.productImage.createMany({ data: o.images.map((f) => ({ ...base, productId: p.id, assetId: f.assetId, alt: f.alt, position: f.position, variantId: f.variantId ? nuevas.get(f.variantId) ?? null : null })) });
      await anotar(tx, quien, "producto.duplicar", "producto", p.id, { nombre: title, copiaDe: o.title }, tiendaId);
      await anunciar(tx, quien, "producto.creado", "producto", p.id, { copiaDe: id }, tiendaId);
      return this.entero(tx, tiendaId, p.id);
    });
  }

  async ponerCategorias(quien: Quien, tiendaId: string, id: string, categorias: string[]) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const p = await this.producto(tx, tiendaId, id);
      await this.fijarCategorias(tx, quien, tiendaId, id, categorias);
      await anotar(tx, quien, "producto.cambiar", "producto", id, { nombre: p.title, cambios: ["categorías"] }, tiendaId);
      return { categoryIds: categorias };
    });
  }

  // ───────────── Variantes ─────────────
  async variantes(quien: Quien, tiendaId: string, productoId: string, pagina: Pagina) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      await this.producto(tx, tiendaId, productoId);
      const filas = await tx.productVariant.findMany({ where: { productId: productoId, deletedAt: null }, orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }], ...trozo(pagina), select: VARIANTE });
      const precios = await this.preciosVigentes(tx, filas.map((v) => v.id));
      return enPagina(filas.map((v) => this.verVariante(v, precios.get(v.id))), pagina);
    });
  }

  async verVarianteDe(quien: Quien, tiendaId: string, productoId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const v = await this.variante(tx, tiendaId, productoId, id);
      return this.verVariante(v, (await this.preciosVigentes(tx, [id])).get(id));
    });
  }

  async crearVariante(quien: Quien, tiendaId: string, productoId: string, datos: DatosDeVariante & { title: string; price?: DatosDePrecio }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const tienda = await this.tiendas.abrir(tx, quien, tiendaId, true);
      const p = await this.producto(tx, tiendaId, productoId);
      if (p.isBundle) throw noValido([{ field: "title", message: "Un pack es de una sola variante. Para otra combinación, crea otro pack" }]);
      await this.exigirSkuLibre(tx, tiendaId, datos.sku);
      const cuantas = await tx.productVariant.count({ where: { productId: productoId, deletedAt: null } });
      const { price, attributeValueIds, isDefault: _principal, ...resto } = datos;
      const v = await tx.productVariant.create({
        data: { ...this.base(quien, tiendaId), productId: productoId, ...resto, position: resto.position ?? cuantas, weightGrams: p.delivery === "download" ? null : (resto.weightGrams ?? null),
          trackInventory: resto.trackInventory ?? (p.delivery === "shipped" && tienda.kind !== "dropshipping"), isDefault: cuantas === 0 },
        select: { id: true },
      });
      if (attributeValueIds?.length) await this.fijarOpciones(tx, quien, tiendaId, productoId, v.id, attributeValueIds);
      if (price) await this.ponerPrecio(tx, quien, tienda, v.id, price);
      await anotar(tx, quien, "variante.crear", "variante", v.id, { nombre: datos.title, producto: p.title }, tiendaId);
      await anunciar(tx, quien, "producto.cambiado", "producto", productoId, {}, tiendaId);
      return this.verVariante(await this.variante(tx, tiendaId, productoId, v.id), (await this.preciosVigentes(tx, [v.id])).get(v.id));
    });
  }

  async cambiarVariante(quien: Quien, tiendaId: string, productoId: string, id: string, datos: DatosDeVariante) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const p = await this.producto(tx, tiendaId, productoId);
      const antes = await this.variante(tx, tiendaId, productoId, id);
      if (datos.sku !== undefined) await this.exigirSkuLibre(tx, tiendaId, datos.sku, id);
      if (p.isBundle && datos.trackInventory !== undefined && datos.trackInventory !== antes.trackInventory)
        throw noValido([{ field: "trackInventory", message: "En un pack, si se cuentan existencias depende de lo que lleva" }]);
      if (datos.isDefault === false && antes.isDefault) throw noValido([{ field: "isDefault", message: "Para cambiar la variante principal, marca otra como principal" }]);
      const { attributeValueIds, isDefault, ...resto } = datos;
      if (isDefault && !antes.isDefault) await tx.productVariant.updateMany({ where: { productId: productoId, isDefault: true }, data: { isDefault: false } }); // primero se suelta la que lo era
      await tx.productVariant.update({ where: { id }, data: { ...resto, ...(p.delivery === "download" ? { weightGrams: null } : {}), ...(isDefault ? { isDefault: true } : {}), updatedAt: new Date() } });
      if (attributeValueIds) await this.fijarOpciones(tx, quien, tiendaId, productoId, id, attributeValueIds);
      await anotar(tx, quien, "variante.cambiar", "variante", id, { nombre: datos.title ?? antes.title, producto: p.title }, tiendaId);
      await anunciar(tx, quien, "producto.cambiado", "producto", productoId, {}, tiendaId);
      return this.verVariante(await this.variante(tx, tiendaId, productoId, id), (await this.preciosVigentes(tx, [id])).get(id));
    });
  }

  async borrarVariante(quien: Quien, tiendaId: string, productoId: string, id: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const p = await this.producto(tx, tiendaId, productoId);
      const v = await this.variante(tx, tiendaId, productoId, id);
      const cuantas = await tx.productVariant.count({ where: { productId: productoId, deletedAt: null } });
      if (cuantas <= 1) throw choca("No se puede borrar la única variante", "Un producto necesita al menos una. Si ya no lo vendes, archiva o borra el producto.");
      if (v.isDefault) throw choca("Es la variante principal", "Marca antes otra como principal y después borra esta.");
      await tx.productVariant.update({ where: { id }, data: { deletedAt: new Date(), updatedAt: new Date(), sku: null } });
      await tx.variantAttributeValue.deleteMany({ where: { variantId: id } });
      await anotar(tx, quien, "variante.borrar", "variante", id, { nombre: v.title, producto: p.title }, tiendaId);
      await anunciar(tx, quien, "producto.cambiado", "producto", productoId, {}, tiendaId);
    });
  }

  // ───────────── Precios ─────────────
  async precios(quien: Quien, tiendaId: string, productoId: string, varianteId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      await this.variante(tx, tiendaId, productoId, varianteId);
      const historial = await tx.productPrice.findMany({ where: { variantId: varianteId }, orderBy: [{ validFrom: "desc" }, { createdAt: "desc" }], take: 100, select: PRECIO });
      return { current: (await this.preciosVigentes(tx, [varianteId])).get(varianteId) ?? [], history: historial.map(verPrecio) };
    });
  }

  async fijarPrecio(quien: Quien, tiendaId: string, productoId: string, varianteId: string, datos: DatosDePrecio) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const tienda = await this.tiendas.abrir(tx, quien, tiendaId, true);
      const v = await this.variante(tx, tiendaId, productoId, varianteId);
      const antes = (await this.preciosVigentes(tx, [varianteId])).get(varianteId)?.find((p) => p.currency === (datos.currency ?? tienda.defaultCurrency));
      const p = await this.ponerPrecio(tx, quien, tienda, varianteId, datos);
      if (!antes || antes.validFrom.getTime() !== p.validFrom.getTime()) {
        await anotar(tx, quien, "precio.cambiar", "variante", varianteId, { variante: v.title, moneda: p.currency, antes: antes?.amount ?? null, ahora: p.amount }, tiendaId);
        await anunciar(tx, quien, "producto.cambiado", "producto", productoId, { precio: true }, tiendaId);
      }
      return p;
    });
  }
}
