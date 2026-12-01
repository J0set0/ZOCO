// ZOCO · Existencias: almacenes, cuánto hay de cada variante en cada uno, ajustes a mano, traspasos y el registro de entradas y salidas.
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { aTrozoDeDireccion } from "../acceso/acceso.servicio.js";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio } from "../tiendas/tiendas.servicio.js";

export interface DatosDeAlmacen { name?: string; code?: string; line1?: string | null; city?: string | null; region?: string | null; postalCode?: string | null; country?: string; isActive?: boolean }
const ALMACEN = { id: true, code: true, name: true, line1: true, city: true, region: true, postalCode: true, country: true, isActive: true, createdAt: true,
  storeWarehouses: { orderBy: { priority: "asc" }, select: { priority: true, store: { select: { id: true, name: true } } } } } as const;
const verAlmacen = <A extends { storeWarehouses: { priority: number; store: { id: string; name: string } }[] }>({ storeWarehouses, ...a }: A) => ({ ...a, stores: storeWarehouses.map((s) => ({ id: s.store.id, name: s.store.name, priority: s.priority })) });
export type Motivo = "purchase" | "sale" | "return" | "adjustment" | "transfer_in" | "transfer_out";

@Injectable()
export class ExistenciasServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio) {}

  // ───────────── Almacenes (son de la organización; cada tienda usa los suyos) ─────────────
  async almacenes(quien: Quien, pagina: Pagina) {
    const filas = await this.bd.con(contextoDe(quien), (tx) =>
      tx.warehouse.findMany({ where: { organizationId: quien.organizacionId!, deletedAt: null, ...(quien.tiendaUnica ? { storeWarehouses: { some: { storeId: quien.tiendaUnica } } } : {}) },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }], ...trozo(pagina), select: ALMACEN }));
    return enPagina(filas.map(verAlmacen), pagina);
  }

  private async almacen(tx: Tx, quien: Quien, id: string) {
    const a = await tx.warehouse.findFirst({ where: { id, organizationId: quien.organizacionId!, deletedAt: null, ...(quien.tiendaUnica ? { storeWarehouses: { some: { storeId: quien.tiendaUnica } } } : {}) }, select: ALMACEN });
    if (!a) throw noEncontrado("Ese almacén");
    return a;
  }
  async verAlmacen(quien: Quien, id: string) { return this.bd.con(contextoDe(quien), async (tx) => verAlmacen(await this.almacen(tx, quien, id))); }

  /** Un código corto y libre para el almacén a partir de su nombre: «PRINCIPAL», «PRINCIPAL-2»… */
  private async codigoLibre(tx: Tx, quien: Quien, nombre: string): Promise<string> {
    const raiz = (aTrozoDeDireccion(nombre).toUpperCase().slice(0, 20) || "ALMACEN");
    for (let n = 1; n <= 100; n++) {
      const code = n === 1 ? raiz : `${raiz}-${n}`;
      if (!(await tx.warehouse.findFirst({ where: { organizationId: quien.organizacionId!, code }, select: { id: true } }))) return code;
    }
    throw choca("No se ha podido dar un código al almacén", "Escribe tú uno.");
  }

  private async crearEn(tx: Tx, quien: Quien, datos: DatosDeAlmacen & { name: string }) {
    const { code, ...resto } = datos;
    if (code && (await tx.warehouse.findFirst({ where: { organizationId: quien.organizacionId!, code }, select: { id: true } }))) throw noValido([{ field: "code", message: "Ese código ya lo usa otro almacén" }]);
    return tx.warehouse.create({ data: { organizationId: quien.organizacionId!, ...resto, code: code ?? (await this.codigoLibre(tx, quien, datos.name)) }, select: { id: true, name: true } });
  }

  async crearAlmacen(quien: Quien, datos: DatosDeAlmacen & { name: string }) {
    if (quien.tiendaUnica) throw choca("Tu acceso es solo para una tienda", "Los almacenes los crea quien administra la organización.");
    return this.bd.con(contextoDe(quien), async (tx) => {
      const a = await this.crearEn(tx, quien, datos);
      await anotar(tx, quien, "almacen.crear", "almacen", a.id, { nombre: a.name });
      return verAlmacen(await this.almacen(tx, quien, a.id));
    });
  }

  async cambiarAlmacen(quien: Quien, id: string, datos: DatosDeAlmacen) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.almacen(tx, quien, id);
      if (datos.code && (await tx.warehouse.findFirst({ where: { organizationId: quien.organizacionId!, code: datos.code, id: { not: id } }, select: { id: true } }))) throw noValido([{ field: "code", message: "Ese código ya lo usa otro almacén" }]);
      await tx.warehouse.update({ where: { id }, data: { ...datos, updatedAt: new Date() } });
      await anotar(tx, quien, "almacen.cambiar", "almacen", id, { nombre: datos.name });
      return verAlmacen(await this.almacen(tx, quien, id));
    });
  }

  /** Un almacén con género dentro no se borra: antes hay que sacarlo o traspasarlo. */
  async borrarAlmacen(quien: Quien, id: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      const a = await this.almacen(tx, quien, id);
      const dentro = await tx.stockItem.aggregate({ where: { warehouseId: id }, _sum: { onHand: true } });
      if ((dentro._sum.onHand ?? 0) > 0) throw choca("Ese almacén tiene existencias", `Quedan ${dentro._sum.onHand} unidades. Traspásalas a otro almacén o ajústalas a cero antes de borrarlo.`);
      await tx.storeWarehouse.deleteMany({ where: { warehouseId: id } });
      await tx.warehouse.update({ where: { id }, data: { deletedAt: new Date(), isActive: false, updatedAt: new Date(), code: `${a.code.slice(0, 20)}--BORRADO-${id.slice(0, 8)}` } });
      await anotar(tx, quien, "almacen.borrar", "almacen", id, { nombre: a.name });
    });
  }

  /** Qué almacenes usa una tienda, por orden de preferencia: de los primeros sale antes el género. */
  async fijarAlmacenes(quien: Quien, tiendaId: string, almacenes: string[]) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const existen = await tx.warehouse.findMany({ where: { organizationId: quien.organizacionId!, deletedAt: null, id: { in: almacenes } }, select: { id: true } });
      if (existen.length !== almacenes.length) throw noValido([{ field: "warehouseIds", message: "Alguno de esos almacenes no existe" }]);
      // No se puede dejar de usar un almacén en el que la tienda todavía tiene género.
      const conGenero = await tx.stockItem.findFirst({ where: { storeId: tiendaId, onHand: { gt: 0 }, warehouseId: { notIn: almacenes } }, select: { warehouse: { select: { name: true } } } });
      if (conGenero) throw choca(`La tienda aún tiene existencias en «${conGenero.warehouse.name}»`, "Traspásalas a otro almacén antes de dejar de usarlo.");
      await tx.storeWarehouse.deleteMany({ where: { storeId: tiendaId } });
      if (almacenes.length) await tx.storeWarehouse.createMany({ data: almacenes.map((warehouseId, priority) => ({ organizationId: quien.organizacionId!, storeId: tiendaId, warehouseId, priority })) });
      await anotar(tx, quien, "tienda.configurar", "tienda", tiendaId, { apartados: ["almacenes"] }, tiendaId);
      return { warehouseIds: almacenes };
    });
  }

  // ───────────── Existencias ─────────────
  private async almacenesDe(tx: Tx, tiendaId: string) {
    return (await tx.storeWarehouse.findMany({ where: { storeId: tiendaId, warehouse: { deletedAt: null } }, orderBy: { priority: "asc" }, select: { warehouse: { select: { id: true, name: true, isActive: true } } } })).map((s) => s.warehouse);
  }
  private async exigirAlmacenDeLaTienda(tx: Tx, tiendaId: string, almacenId: string, campo = "warehouseId") {
    const a = (await this.almacenesDe(tx, tiendaId)).find((x) => x.id === almacenId);
    if (!a) throw noValido([{ field: campo, message: "Esta tienda no usa ese almacén" }]);
    return a;
  }
  /** La variante, si es de la tienda, sigue viva y lleva existencias. */
  private async varianteConExistencias(tx: Tx, tiendaId: string, id: string) {
    const v = await tx.productVariant.findFirst({ where: { id, storeId: tiendaId, deletedAt: null, product: { deletedAt: null } }, select: { id: true, title: true, trackInventory: true, product: { select: { title: true, delivery: true, isBundle: true } } } });
    if (!v) throw noValido([{ field: "variantId", message: "Esa variante no existe en esta tienda" }]);
    if (v.product.isBundle) throw noValido([{ field: "variantId", message: "Un pack no tiene existencias propias: salen de lo que lleva" }]);
    if (!v.trackInventory) throw noValido([{ field: "variantId", message: v.product.delivery === "download" ? "Un producto que se descarga no lleva existencias" : "Esta variante no lleva control de existencias. Actívalo en su ficha" }]);
    return v;
  }

  async existencias(quien: Quien, tiendaId: string, pagina: Pagina, filtros: { q?: string; low: boolean }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const almacenes = await this.almacenesDe(tx, tiendaId);
      // «Pocas existencias»: las variantes con aviso puesto que ya están en ese número o por debajo.
      const pocas = filtros.low
        ? (await tx.$queryRaw<{ variant_id: string }[]>`SELECT variant_id FROM stock_items WHERE store_id = ${tiendaId}::uuid GROUP BY variant_id HAVING max(low_stock_threshold) IS NOT NULL AND sum(on_hand - reserved) <= max(low_stock_threshold)`).map((f) => f.variant_id)
        : null;
      const filas = await tx.productVariant.findMany({
        where: { storeId: tiendaId, deletedAt: null, trackInventory: true, product: { deletedAt: null, isBundle: false, status: { not: "archived" } }, ...(pocas ? { id: { in: pocas } } : {}),
          ...(filtros.q ? { OR: [{ sku: { contains: filtros.q, mode: "insensitive" as const } }, { title: { contains: filtros.q, mode: "insensitive" as const } }, { product: { title: { contains: filtros.q, mode: "insensitive" as const } } }] } : {}) },
        orderBy: [{ product: { title: "asc" } }, { position: "asc" }, { id: "asc" }], ...trozo(pagina),
        select: { id: true, title: true, sku: true, productId: true, product: { select: { title: true } }, stockItems: { select: { warehouseId: true, onHand: true, reserved: true, lowStockThreshold: true } } },
      });
      return { ...enPagina(filas.map(({ stockItems, product, ...v }) => {
        const onHand = stockItems.reduce((n, s) => n + s.onHand, 0), reserved = stockItems.reduce((n, s) => n + s.reserved, 0);
        const umbral = stockItems.reduce<number | null>((m, s) => (s.lowStockThreshold === null ? m : Math.max(m ?? 0, s.lowStockThreshold)), null);
        return { ...v, productTitle: product.title, onHand, reserved, available: onHand - reserved, lowStockThreshold: umbral, low: umbral !== null && onHand - reserved <= umbral,
          warehouses: almacenes.map((a) => { const s = stockItems.find((x) => x.warehouseId === a.id); return { warehouseId: a.id, name: a.name, onHand: s?.onHand ?? 0, reserved: s?.reserved ?? 0 }; }) };
      }), pagina), warehouses: almacenes };
    });
  }

  /** Suma (o resta) unidades de una variante en un almacén y lo apunta. Nunca deja menos de lo que ya está apartado para pedidos. */
  async mover(tx: Tx, quien: Quien, m: { tiendaId: string; almacenId: string; varianteId: string; cantidad: number; motivo: Motivo; nota?: string | null; referencia?: { tipo: string; id: string } }): Promise<number> {
    const base = { organizationId: quien.organizacionId!, storeId: m.tiendaId, warehouseId: m.almacenId, variantId: m.varianteId };
    await tx.stockItem.createMany({ data: [base], skipDuplicates: true });
    const filas = await tx.$queryRaw<{ on_hand: number }[]>`UPDATE stock_items SET on_hand = on_hand + ${m.cantidad}, updated_at = now() WHERE warehouse_id = ${m.almacenId}::uuid AND variant_id = ${m.varianteId}::uuid AND on_hand + ${m.cantidad} >= reserved RETURNING on_hand`;
    if (filas.length === 0) {
      const s = await tx.stockItem.findFirst({ where: { warehouseId: m.almacenId, variantId: m.varianteId }, select: { onHand: true, reserved: true } });
      throw noValido([{ field: "quantity", message: `No hay bastante: en ese almacén hay ${s?.onHand ?? 0}${s?.reserved ? `, y ${s.reserved} están apartadas para pedidos` : ""}` }]);
    }
    await tx.stockMovement.create({ data: { ...base, createdById: quien.usuarioId, quantity: m.cantidad, reason: m.motivo, note: m.nota ?? null, referenceType: m.referencia?.tipo ?? null, referenceId: m.referencia?.id ?? null } });
    return filas[0]!.on_hand;
  }

  /** Ajuste a mano: sumar o restar unidades («quantity») o decir cuántas hay tras contarlas («onHand»). */
  async ajustar(quien: Quien, tiendaId: string, datos: { variantId: string; warehouseId: string; quantity?: number; onHand?: number; note?: string | null }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const v = await this.varianteConExistencias(tx, tiendaId, datos.variantId);
      const a = await this.exigirAlmacenDeLaTienda(tx, tiendaId, datos.warehouseId);
      let cantidad = datos.quantity ?? 0;
      if (datos.onHand !== undefined) {
        // Se bloquea la fila mientras se calcula la diferencia, para que dos recuentos a la vez no se pisen.
        await tx.stockItem.createMany({ data: [{ organizationId: quien.organizacionId!, storeId: tiendaId, warehouseId: datos.warehouseId, variantId: datos.variantId }], skipDuplicates: true });
        const fila = await tx.$queryRaw<{ on_hand: number }[]>`SELECT on_hand FROM stock_items WHERE warehouse_id = ${datos.warehouseId}::uuid AND variant_id = ${datos.variantId}::uuid FOR UPDATE`;
        cantidad = datos.onHand - fila[0]!.on_hand;
      }
      if (cantidad === 0) return { variantId: datos.variantId, warehouseId: datos.warehouseId, onHand: datos.onHand ?? 0, changed: 0 };
      const hay = await this.mover(tx, quien, { tiendaId, almacenId: datos.warehouseId, varianteId: datos.variantId, cantidad, motivo: "adjustment", nota: datos.note });
      await anotar(tx, quien, "existencias.ajustar", "variante", datos.variantId, { producto: v.product.title, variante: v.title, almacen: a.name, cambio: cantidad, quedan: hay }, tiendaId);
      return { variantId: datos.variantId, warehouseId: datos.warehouseId, onHand: hay, changed: cantidad };
    });
  }

  async traspasar(quien: Quien, tiendaId: string, datos: { variantId: string; fromWarehouseId: string; toWarehouseId: string; quantity: number; note?: string | null }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const v = await this.varianteConExistencias(tx, tiendaId, datos.variantId);
      const de = await this.exigirAlmacenDeLaTienda(tx, tiendaId, datos.fromWarehouseId, "fromWarehouseId"), a = await this.exigirAlmacenDeLaTienda(tx, tiendaId, datos.toWarehouseId, "toWarehouseId");
      const comun = { tiendaId, varianteId: datos.variantId, nota: datos.note };
      const quedan = await this.mover(tx, quien, { ...comun, almacenId: datos.fromWarehouseId, cantidad: -datos.quantity, motivo: "transfer_out" });
      const llegan = await this.mover(tx, quien, { ...comun, almacenId: datos.toWarehouseId, cantidad: datos.quantity, motivo: "transfer_in" });
      await anotar(tx, quien, "existencias.traspasar", "variante", datos.variantId, { producto: v.product.title, variante: v.title, de: de.name, a: a.name, unidades: datos.quantity }, tiendaId);
      return { variantId: datos.variantId, from: { warehouseId: datos.fromWarehouseId, onHand: quedan }, to: { warehouseId: datos.toWarehouseId, onHand: llegan } };
    });
  }

  async movimientos(quien: Quien, tiendaId: string, pagina: Pagina, filtros: { variantId?: string; warehouseId?: string }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const filas = await tx.stockMovement.findMany({
        where: { storeId: tiendaId, ...(filtros.variantId ? { variantId: filtros.variantId } : {}), ...(filtros.warehouseId ? { warehouseId: filtros.warehouseId } : {}) },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...trozo(pagina),
        select: { id: true, createdAt: true, quantity: true, reason: true, note: true, referenceType: true, referenceId: true, variantId: true, warehouseId: true,
          variant: { select: { title: true, sku: true, product: { select: { title: true } } } }, warehouse: { select: { name: true } }, createdBy: { select: { name: true } } },
      });
      return enPagina(filas.map(({ variant, warehouse, createdBy, ...m }) => ({ ...m, productTitle: variant.product.title, variantTitle: variant.title, sku: variant.sku, warehouseName: warehouse.name, by: createdBy?.name ?? null })), pagina);
    });
  }

  /** A partir de cuántas unidades disponibles se avisa de que quedan pocas. Vale para la variante en todos los almacenes de la tienda. */
  async fijarAviso(quien: Quien, tiendaId: string, varianteId: string, umbral: number | null) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const v = await this.varianteConExistencias(tx, tiendaId, varianteId);
      const almacenes = await this.almacenesDe(tx, tiendaId);
      if (almacenes.length === 0) throw choca("La tienda no usa ningún almacén", "Elige antes en qué almacén guarda su género.");
      await tx.stockItem.createMany({ data: almacenes.map((a) => ({ organizationId: quien.organizacionId!, storeId: tiendaId, warehouseId: a.id, variantId: varianteId })), skipDuplicates: true });
      await tx.stockItem.updateMany({ where: { storeId: tiendaId, variantId: varianteId }, data: { lowStockThreshold: umbral, updatedAt: new Date() } });
      await anotar(tx, quien, "existencias.aviso", "variante", varianteId, { producto: v.product.title, variante: v.title, avisarCon: umbral }, tiendaId);
      return { variantId: varianteId, lowStockThreshold: umbral };
    });
  }
}
