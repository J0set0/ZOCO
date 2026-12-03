// ZOCO · Exportar los datos de una tienda a un archivo CSV: productos, clientes o pedidos.
// El archivo se hace en el momento, se guarda en el almacén de archivos y se puede descargar durante 7 días.
// Exportar datos de personas queda apuntado en el registro de actividad.
import { Inject, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import type { Tx } from "@zoco/database";
import { ALMACEN, type Almacen } from "../archivos/almacen.js";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { noEncontrado, Problema } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio } from "../tiendas/tiendas.servicio.js";
import { EscritorCsv, type Formato } from "./csv.js";
import { ordenDeOpciones } from "../catalogo/catalogo.servicio.js";

export type Que = "products" | "customers" | "orders";
const NOMBRES: Record<Que, string> = { products: "productos", customers: "clientes", orders: "pedidos" };
const DIAS = 7;
const TANDA = 500;
type Decimal = { toFixed(n: number): string };
const imp = (d: Decimal | null | undefined) => ({ importe: d ? d.toFixed(2) : null });

const ESTADO_PRODUCTO: Record<string, string> = { draft: "Borrador", active: "A la venta", archived: "Archivado" };
const ESTADO_PEDIDO: Record<string, string> = { pending: "Pendiente", confirmed: "Confirmado", processing: "En preparación", completed: "Completado", cancelled: "Cancelado", refunded: "Devuelto" };
const ESTADO_COBRO: Record<string, string> = { unpaid: "Sin cobrar", authorized: "Autorizado", paid: "Cobrado", partially_refunded: "Devuelto en parte", refunded: "Devuelto", failed: "Fallido" };
const ESTADO_ENTREGA: Record<string, string> = { unfulfilled: "Sin entregar", partially_fulfilled: "Entregado en parte", fulfilled: "Entregado", returned: "Devuelto" };

const EXPORTACION = { id: true, storeId: true, entity: true, format: true, status: true, filters: true, error: true, finishedAt: true, expiresAt: true, createdAt: true,
  asset: { select: { originalName: true, byteSize: true } }, store: { select: { name: true } } } as const;
type Fila = { id: string; storeId: string | null; entity: string; format: string; status: string; filters: unknown; error: string | null; finishedAt: Date | null; expiresAt: Date | null; createdAt: Date;
  asset: { originalName: string; byteSize: bigint } | null; store: { name: string } | null };

@Injectable()
export class ExportacionesServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio, @Inject(ALMACEN) private readonly almacen: Almacen) {}

  private ver(e: Fila) {
    const caducada = e.expiresAt !== null && e.expiresAt.getTime() <= Date.now();
    return { id: e.id, storeId: e.storeId, storeName: e.store?.name ?? null, entity: e.entity, format: (e.filters as { csv?: string }).csv ?? e.format, status: caducada && e.status === "done" ? "expired" : e.status,
      rows: (e.filters as { rows?: number }).rows ?? null, fileName: e.asset?.originalName ?? null, byteSize: e.asset ? Number(e.asset.byteSize) : null,
      expiresAt: e.expiresAt, finishedAt: e.finishedAt, createdAt: e.createdAt, url: e.status === "done" && !caducada ? `/api/v1/exports/${e.id}/download` : null };
  }

  // ───────────── Hacer el archivo ─────────────
  private async productos(tx: Tx, tienda: { id: string; defaultCurrency: string }, csv: EscritorCsv): Promise<number> {
    csv.fila(["Identificador", "Nombre", "Descripción", "Marca", "Estado", "Entrega", "Categorías", "Variante", "Referencia", "Código de barras", "Peso (g)",
      "Opción 1", "Valor 1", "Opción 2", "Valor 2", "Opción 3", "Valor 3", "Precio", "Precio anterior", "Coste", "Moneda", "Unidades", "Apartadas"]);
    let filas = 0, cursor: string | undefined;
    for (;;) {
      const productos = await tx.product.findMany({ where: { storeId: tienda.id, deletedAt: null }, orderBy: { id: "asc" }, take: TANDA, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: { id: true, slug: true, title: true, description: true, vendor: true, status: true, delivery: true,
          productCategoryLinks: { select: { category: { select: { name: true } } } },
          productVariants: { where: { deletedAt: null }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, title: true, sku: true, barcode: true, weightGrams: true,
            variantAttributeValues: { orderBy: ordenDeOpciones(),
              select: { attributeValue: { select: { value: true, attribute: { select: { name: true } } } } } } } } } });
      if (!productos.length) break;
      cursor = productos.at(-1)!.id;
      const variantes = productos.flatMap((p) => p.productVariants.map((v) => v.id));
      const [precios, existencias] = await Promise.all([
        tx.productPrice.findMany({ where: { variantId: { in: variantes }, currency: tienda.defaultCurrency, validFrom: { lte: new Date() } }, orderBy: [{ validFrom: "desc" }, { createdAt: "desc" }], select: { variantId: true, amount: true, compareAtAmount: true, costAmount: true } }),
        tx.stockItem.groupBy({ by: ["variantId"], where: { variantId: { in: variantes } }, _sum: { onHand: true, reserved: true } }),
      ]);
      const precio = new Map<string, (typeof precios)[number]>();
      for (const p of precios) if (!precio.has(p.variantId)) precio.set(p.variantId, p);
      const hay = new Map(existencias.map((x) => [x.variantId, x._sum]));
      for (const p of productos) {
        for (const v of p.productVariants) {
          const opciones = v.variantAttributeValues.slice(0, 3).flatMap((o) => [o.attributeValue.attribute.name, o.attributeValue.value]);
          while (opciones.length < 6) opciones.push("");
          const pr = precio.get(v.id), ex = hay.get(v.id);
          csv.fila([p.slug, p.title, p.description, p.vendor, ESTADO_PRODUCTO[p.status] ?? p.status, p.delivery === "download" ? "Se descarga" : "Se envía",
            p.productCategoryLinks.map((c) => c.category.name).join(" | "), v.title, v.sku, v.barcode, v.weightGrams, ...opciones,
            imp(pr?.amount), imp(pr?.compareAtAmount), imp(pr?.costAmount), tienda.defaultCurrency, p.delivery === "download" ? null : ex?.onHand ?? 0, p.delivery === "download" ? null : ex?.reserved ?? 0]);
          filas++;
        }
      }
    }
    return filas;
  }

  private async clientes(tx: Tx, tiendaId: string, csv: EscritorCsv): Promise<number> {
    csv.fila(["Correo", "Nombre", "Apellidos", "Teléfono", "Acepta correos de novedades", "Grupos", "Dirección", "Código postal", "Localidad", "Provincia", "País", "Pedidos", "Alta"]);
    let filas = 0, cursor: string | undefined;
    for (;;) {
      const clientes = await tx.customer.findMany({ where: { storeId: tiendaId, deletedAt: null, anonymizedAt: null }, orderBy: { id: "asc" }, take: TANDA, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: { id: true, email: true, firstName: true, lastName: true, phone: true, createdAt: true, _count: { select: { orders: true } },
          customerSegmentMembers: { select: { segment: { select: { name: true } } } },
          customerAddresses: { orderBy: [{ isDefaultShipping: "desc" }, { createdAt: "asc" }], take: 1, select: { line1: true, line2: true, postalCode: true, city: true, region: true, country: true } } } });
      if (!clientes.length) break;
      cursor = clientes.at(-1)!.id;
      const permisos = await tx.customerConsent.findMany({ where: { customerId: { in: clientes.map((c) => c.id) }, purpose: "marketing_email" }, orderBy: { createdAt: "desc" }, select: { customerId: true, granted: true } });
      const acepta = new Map<string, boolean>();
      for (const p of permisos) if (!acepta.has(p.customerId)) acepta.set(p.customerId, p.granted);
      for (const c of clientes) {
        const d = c.customerAddresses[0];
        csv.fila([c.email, c.firstName, c.lastName, c.phone, acepta.get(c.id) ?? false, c.customerSegmentMembers.map((s) => s.segment.name).join(" | "),
          d ? [d.line1, d.line2].filter(Boolean).join(", ") : null, d?.postalCode, d?.city, d?.region, d?.country, c._count.orders, c.createdAt]);
        filas++;
      }
    }
    return filas;
  }

  private async pedidos(tx: Tx, tiendaId: string, csv: EscritorCsv): Promise<number> {
    csv.fila(["Número", "Fecha", "Estado", "Cobro", "Entrega", "Correo", "Nombre", "Dirección de envío", "Código postal", "Localidad", "País", "Productos", "Unidades",
      "Productos (importe)", "Envío", "Descuento", "Impuestos", "Total", "Moneda", "Forma de envío", "Cobrado el", "Cancelado el"]);
    let filas = 0, cursor: string | undefined;
    for (;;) {
      const pedidos = await tx.order.findMany({ where: { storeId: tiendaId }, orderBy: { id: "asc" }, take: TANDA, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: { id: true, number: true, placedAt: true, status: true, paymentStatus: true, fulfillmentStatus: true, email: true, subtotal: true, shippingTotal: true, discountTotal: true,
          taxTotal: true, total: true, currency: true, shippingMethodName: true, paidAt: true, cancelledAt: true,
          orderItems: { orderBy: { createdAt: "asc" }, select: { productTitle: true, variantTitle: true, quantity: true } },
          orderAddresses: { where: { kind: "shipping" }, select: { name: true, line1: true, line2: true, postalCode: true, city: true, country: true } } } });
      if (!pedidos.length) break;
      cursor = pedidos.at(-1)!.id;
      for (const p of pedidos) {
        const d = p.orderAddresses[0];
        csv.fila(["#" + String(p.number), p.placedAt, ESTADO_PEDIDO[p.status] ?? p.status, ESTADO_COBRO[p.paymentStatus] ?? p.paymentStatus, ESTADO_ENTREGA[p.fulfillmentStatus] ?? p.fulfillmentStatus,
          p.email, d?.name, d ? [d.line1, d.line2].filter(Boolean).join(", ") : null, d?.postalCode, d?.city, d?.country,
          p.orderItems.map((l) => `${l.quantity} × ${l.variantTitle && l.variantTitle !== "Única" ? `${l.productTitle} · ${l.variantTitle}` : l.productTitle}`).join(" | "),
          p.orderItems.reduce((n, l) => n + l.quantity, 0), imp(p.subtotal), imp(p.shippingTotal), imp(p.discountTotal), imp(p.taxTotal), imp(p.total), p.currency, p.shippingMethodName, p.paidAt, p.cancelledAt]);
        filas++;
      }
    }
    return filas;
  }

  /** Hace el archivo, lo guarda y devuelve la exportación lista para descargar. */
  async crear(quien: Quien, datos: { storeId: string; entity: Que; format: Formato }) {
    // El archivo se escribe dentro de la misma transacción que lee los datos: así es una foto fija, aunque alguien esté cambiando algo.
    const hecho = await this.bd.con(contextoDe(quien), async (tx) => {
      const tienda = await this.tiendas.abrir(tx, quien, datos.storeId);
      const csv = new EscritorCsv(datos.format);
      const filas = datos.entity === "products" ? await this.productos(tx, tienda, csv) : datos.entity === "customers" ? await this.clientes(tx, tienda.id, csv) : await this.pedidos(tx, tienda.id, csv);
      return { tienda, filas, contenido: csv.contenido };
    });
    const id = randomUUID(), clave = `org/${quien.organizacionId!}/store/${datos.storeId}/${id}`;
    const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
    const tiendaEnNombre = hecho.tienda.slug ?? "tienda";
    const nombre = `${NOMBRES[datos.entity]}-${tiendaEnNombre}-${hoy}.csv`;
    await this.almacen.guardar(clave, Readable.from([hecho.contenido]), "text/csv", hecho.contenido.length);
    try {
      return await this.bd.con(contextoDe(quien), async (tx) => {
        await tx.asset.create({ data: { id, organizationId: quien.organizacionId!, storeId: datos.storeId, createdById: quien.usuarioId, kind: "document", storageKey: clave, mimeType: "text/csv",
          byteSize: BigInt(hecho.contenido.length), checksumSha256: "", originalName: nombre, uploadedAt: new Date() } });
        const e = await tx.exportJob.create({ data: { organizationId: quien.organizacionId!, storeId: datos.storeId, assetId: id, createdById: quien.usuarioId, entity: datos.entity, format: "csv",
          status: "done", filters: { rows: hecho.filas, csv: datos.format }, finishedAt: new Date(), expiresAt: new Date(Date.now() + DIAS * 86_400_000) }, select: EXPORTACION });
        await anotar(tx, quien, "datos.exportar", "exportacion", e.id, { entity: datos.entity, rows: hecho.filas, format: datos.format }, datos.storeId);
        return this.ver(e);
      });
    } catch (error) {
      await this.almacen.borrar(clave).catch(() => undefined);
      throw error;
    }
  }

  // ───────────── Ver y descargar ─────────────
  async lista(quien: Quien, pagina: Pagina, tiendaId?: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      if (tiendaId) await this.tiendas.abrir(tx, quien, tiendaId);
      const filas = await tx.exportJob.findMany({ where: { organizationId: quien.organizacionId!, ...(tiendaId ? { storeId: tiendaId } : quien.tiendaUnica ? { storeId: quien.tiendaUnica } : {}) },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...trozo(pagina), select: EXPORTACION });
      return enPagina(filas.map((e) => this.ver(e)), pagina);
    });
  }

  private async una(tx: Tx, quien: Quien, id: string) {
    const e = await tx.exportJob.findFirst({ where: { id, organizationId: quien.organizacionId!, ...(quien.tiendaUnica ? { storeId: quien.tiendaUnica } : {}) }, select: { ...EXPORTACION, asset: { select: { originalName: true, byteSize: true, storageKey: true } } } });
    if (!e) throw noEncontrado("Esa exportación");
    return e;
  }
  async ver1(quien: Quien, id: string) { return this.bd.con(contextoDe(quien), async (tx) => this.ver(await this.una(tx, quien, id))); }

  async descargar(quien: Quien, id: string) {
    const e = await this.bd.con(contextoDe(quien), (tx) => this.una(tx, quien, id));
    if (e.status !== "done" || !e.asset) throw noEncontrado("Esa exportación");
    if (e.expiresAt && e.expiresAt.getTime() <= Date.now()) throw new Problema(410, "exportacion.caducada", "Esta exportación ha caducado", `Los archivos se pueden descargar durante ${DIAS} días. Pide otra.`);
    return { flujo: await this.almacen.leer(e.asset.storageKey), mime: "text/csv; charset=utf-8", nombre: e.asset.originalName, bytes: Number(e.asset.byteSize) };
  }
}
