// ZOCO · Compras: los proveedores y los pedidos de compra, que al recibirse dan entrada al género en un almacén.
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido, sinPermiso } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { ExistenciasServicio } from "../existencias/existencias.servicio.js";
import { pais } from "../tiendas/tiendas.servicio.js";

type Decimal = { toFixed(n: number): string };
export interface DatosDeProveedor { name?: string; email?: string | null; phone?: string | null; country?: string | null; isDropshipper?: boolean; leadTimeDays?: number | null; notes?: string | null }
export interface LineaDeCompra { variantId: string; quantity: number; unitCost: string }
export interface DatosDeCompra { supplierId?: string; warehouseId?: string; currency?: string; expectedAt?: Date | null; items?: LineaDeCompra[] }
const PROVEEDOR = { id: true, name: true, email: true, phone: true, country: true, isDropshipper: true, leadTimeDays: true, notes: true, createdAt: true } as const;
const verProveedor = <P extends { country: string | null }>(p: P) => ({ ...p, countryName: p.country ? (pais(p.country) ?? p.country) : null });
const COMPRA = { id: true, number: true, status: true, currency: true, total: true, orderedAt: true, expectedAt: true, receivedAt: true, createdAt: true, supplierId: true, warehouseId: true,
  supplier: { select: { name: true } }, warehouse: { select: { name: true } } } as const;
/** Céntimos de un importe con dos decimales, para sumar sin errores de redondeo. */
const centimos = (importe: string | Decimal): number => Math.round(Number(typeof importe === "string" ? importe : importe.toFixed(2)) * 100);

@Injectable()
export class ComprasServicio {
  constructor(private readonly bd: Bd, private readonly existencias: ExistenciasServicio) {}

  /** Las compras son de toda la organización: quien solo tiene acceso a una tienda no las lleva. */
  private exigirOrganizacion(quien: Quien): void {
    if (quien.tiendaUnica) throw sinPermiso("Tu acceso es solo para una tienda. Las compras las lleva quien administra la organización.");
  }

  // ───────────── Proveedores ─────────────
  async proveedores(quien: Quien, pagina: Pagina) {
    const filas = await this.bd.con(contextoDe(quien), (tx) => tx.supplier.findMany({ where: { organizationId: quien.organizacionId!, deletedAt: null }, orderBy: [{ name: "asc" }, { id: "asc" }], ...trozo(pagina), select: PROVEEDOR }));
    return enPagina(filas.map(verProveedor), pagina);
  }
  private async proveedor(tx: Tx, quien: Quien, id: string) {
    const p = await tx.supplier.findFirst({ where: { id, organizationId: quien.organizacionId!, deletedAt: null }, select: PROVEEDOR });
    if (!p) throw noEncontrado("Ese proveedor");
    return p;
  }
  async verProveedor(quien: Quien, id: string) { return this.bd.con(contextoDe(quien), async (tx) => verProveedor(await this.proveedor(tx, quien, id))); }
  async crearProveedor(quien: Quien, datos: DatosDeProveedor & { name: string }) {
    this.exigirOrganizacion(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      const p = await tx.supplier.create({ data: { organizationId: quien.organizacionId!, ...datos }, select: PROVEEDOR });
      await anotar(tx, quien, "proveedor.crear", "proveedor", p.id, { nombre: p.name });
      return verProveedor(p);
    });
  }
  async cambiarProveedor(quien: Quien, id: string, datos: DatosDeProveedor) {
    this.exigirOrganizacion(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.proveedor(tx, quien, id);
      const p = await tx.supplier.update({ where: { id }, data: { ...datos, updatedAt: new Date() }, select: PROVEEDOR });
      await anotar(tx, quien, "proveedor.cambiar", "proveedor", id, { nombre: p.name });
      return verProveedor(p);
    });
  }
  /** Un proveedor con pedidos de compra a medias no se borra. Borrado, sus pedidos antiguos lo conservan. */
  async borrarProveedor(quien: Quien, id: string): Promise<void> {
    this.exigirOrganizacion(quien);
    await this.bd.con(contextoDe(quien), async (tx) => {
      const p = await this.proveedor(tx, quien, id);
      const vivos = await tx.purchaseOrder.count({ where: { supplierId: id, status: { in: ["draft", "sent", "partially_received"] } } });
      if (vivos > 0) throw choca("Ese proveedor tiene pedidos de compra sin terminar", vivos === 1 ? "Recíbelo o cancélalo antes." : `Tiene ${vivos}. Recíbelos o cancélalos antes.`);
      await tx.supplierProduct.deleteMany({ where: { supplierId: id } });
      await tx.supplier.update({ where: { id }, data: { deletedAt: new Date(), updatedAt: new Date() } });
      await anotar(tx, quien, "proveedor.borrar", "proveedor", id, { nombre: p.name });
    });
  }

  /** Qué proveedores sirven una variante, a qué coste y con qué referencia suya. Solo uno puede ser el habitual. */
  async fijarProveedoresDe(quien: Quien, tiendaId: string, varianteId: string, lista: { supplierId: string; supplierSku?: string | null; costAmount: string; currency: string; isPrimary?: boolean }[]) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const v = await tx.productVariant.findFirst({ where: { id: varianteId, storeId: tiendaId, deletedAt: null, store: { status: { not: "archived" } } }, select: { id: true } });
      if (!v) throw noEncontrado("Esa variante");
      const existen = await tx.supplier.findMany({ where: { organizationId: quien.organizacionId!, deletedAt: null, id: { in: lista.map((l) => l.supplierId) } }, select: { id: true } });
      if (existen.length !== lista.length) throw noValido([{ field: "suppliers", message: "Alguno de esos proveedores no existe" }]);
      await tx.supplierProduct.deleteMany({ where: { variantId: varianteId } });
      if (lista.length) await tx.supplierProduct.createMany({ data: lista.map((l, i) => ({ organizationId: quien.organizacionId!, storeId: tiendaId, variantId: varianteId, supplierId: l.supplierId, supplierSku: l.supplierSku ?? null, costAmount: l.costAmount, currency: l.currency,
        isPrimary: lista.some((x) => x.isPrimary) ? Boolean(l.isPrimary) : i === 0 })) });
      await anotar(tx, quien, "proveedor.asignar", "variante", varianteId, { proveedores: lista.length }, tiendaId);
      const filas = await tx.supplierProduct.findMany({ where: { variantId: varianteId }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], select: { supplierId: true, supplierSku: true, costAmount: true, currency: true, isPrimary: true, supplier: { select: { name: true } } } });
      return { suppliers: filas.map(({ supplier, costAmount, ...f }) => ({ ...f, costAmount: costAmount.toFixed(2), name: supplier.name })) };
    });
  }

  // ───────────── Pedidos de compra ─────────────
  private verCompra<C extends { total: Decimal; supplier: { name: string }; warehouse: { name: string } }>({ supplier, warehouse, total, ...c }: C) { return { ...c, total: total.toFixed(2), supplierName: supplier.name, warehouseName: warehouse.name }; }

  private async entera(tx: Tx, quien: Quien, id: string) {
    const c = await tx.purchaseOrder.findFirst({ where: { id, organizationId: quien.organizacionId! }, select: COMPRA });
    if (!c) throw noEncontrado("Ese pedido de compra");
    const lineas = await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, variantId: true, quantityOrdered: true, quantityReceived: true, unitCost: true, variant: { select: { title: true, sku: true, storeId: true, product: { select: { title: true } } } } } });
    return { ...this.verCompra(c), items: lineas.map(({ variant, unitCost, ...l }) => ({ ...l, unitCost: unitCost.toFixed(2), lineTotal: ((centimos(unitCost) * l.quantityOrdered) / 100).toFixed(2), pending: l.quantityOrdered - l.quantityReceived,
      productTitle: variant.product.title, variantTitle: variant.title, sku: variant.sku, storeId: variant.storeId })) };
  }

  async compras(quien: Quien, pagina: Pagina, estado?: string) {
    this.exigirOrganizacion(quien);
    const filas = await this.bd.con(contextoDe(quien), (tx) => tx.purchaseOrder.findMany({
      where: { organizationId: quien.organizacionId!, ...(estado === "open" ? { status: { in: ["draft", "sent", "partially_received"] as const } } : estado ? { status: estado as "draft" } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...trozo(pagina), select: { ...COMPRA, _count: { select: { purchaseOrderItems: true } } } }));
    return enPagina(filas.map(({ _count, ...c }) => ({ ...this.verCompra(c), lines: _count.purchaseOrderItems })), pagina);
  }
  async ver(quien: Quien, id: string) { this.exigirOrganizacion(quien); return this.bd.con(contextoDe(quien), (tx) => this.entera(tx, quien, id)); }

  /** Cada línea tiene que ser de una variante que lleve existencias, en una tienda que use el almacén de llegada. */
  private async ponerLineas(tx: Tx, quien: Quien, compraId: string, almacenId: string, lineas: LineaDeCompra[]): Promise<number> {
    const variantes = await tx.productVariant.findMany({ where: { organizationId: quien.organizacionId!, id: { in: lineas.map((l) => l.variantId) }, deletedAt: null, product: { deletedAt: null } },
      select: { id: true, title: true, trackInventory: true, storeId: true, product: { select: { title: true, isBundle: true } }, store: { select: { name: true, storeWarehouses: { where: { warehouseId: almacenId }, select: { id: true } } } } } });
    const errores = lineas.flatMap((l, i) => {
      const v = variantes.find((x) => x.id === l.variantId);
      if (!v) return [{ field: `items.${i}.variantId`, message: "Esa variante no existe" }];
      if (v.product.isBundle) return [{ field: `items.${i}.variantId`, message: `«${v.product.title}» es un pack: se compra lo que lleva, no el pack` }];
      if (!v.trackInventory) return [{ field: `items.${i}.variantId`, message: `«${v.product.title} · ${v.title}» no lleva control de existencias: no se le puede dar entrada` }];
      if (v.store.storeWarehouses.length === 0) return [{ field: `items.${i}.variantId`, message: `La tienda «${v.store.name}» no usa ese almacén` }];
      return [];
    });
    if (errores.length) throw noValido(errores);
    await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: compraId } });
    let alta = Date.now();
    await tx.purchaseOrderItem.createMany({ data: lineas.map((l) => ({ organizationId: quien.organizacionId!, purchaseOrderId: compraId, variantId: l.variantId, quantityOrdered: l.quantity, unitCost: l.unitCost, createdAt: new Date(alta++) })) });
    return lineas.reduce((n, l) => n + centimos(l.unitCost) * l.quantity, 0);
  }
  private async exigirCabecera(tx: Tx, quien: Quien, proveedorId: string, almacenId: string): Promise<void> {
    if (!(await tx.supplier.findFirst({ where: { id: proveedorId, organizationId: quien.organizacionId!, deletedAt: null }, select: { id: true } }))) throw noValido([{ field: "supplierId", message: "Ese proveedor no existe" }]);
    if (!(await tx.warehouse.findFirst({ where: { id: almacenId, organizationId: quien.organizacionId!, deletedAt: null }, select: { id: true } }))) throw noValido([{ field: "warehouseId", message: "Ese almacén no existe" }]);
  }

  async crear(quien: Quien, datos: Required<Pick<DatosDeCompra, "supplierId" | "warehouseId" | "currency" | "items">> & { expectedAt?: Date | null }) {
    this.exigirOrganizacion(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.exigirCabecera(tx, quien, datos.supplierId, datos.warehouseId);
      // Los números van seguidos dentro de la organización: se pide turno para que dos pedidos a la vez no cojan el mismo.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"zoco.compra." + quien.organizacionId!}))`;
      const ultimo = await tx.purchaseOrder.findFirst({ where: { organizationId: quien.organizacionId! }, orderBy: { number: "desc" }, select: { number: true } });
      const number = "OC-" + String((ultimo ? Number(ultimo.number.slice(3)) : 0) + 1).padStart(6, "0");
      const c = await tx.purchaseOrder.create({ data: { organizationId: quien.organizacionId!, supplierId: datos.supplierId, warehouseId: datos.warehouseId, createdById: quien.usuarioId, number, currency: datos.currency, expectedAt: datos.expectedAt ?? null }, select: { id: true } });
      const total = await this.ponerLineas(tx, quien, c.id, datos.warehouseId, datos.items);
      await tx.purchaseOrder.update({ where: { id: c.id }, data: { total: (total / 100).toFixed(2) } });
      await anotar(tx, quien, "compra.crear", "pedido_de_compra", c.id, { numero: number });
      return this.entera(tx, quien, c.id);
    });
  }

  /** Solo se cambia mientras es un borrador: una vez enviado al proveedor, lo pedido es lo pedido. */
  async cambiar(quien: Quien, id: string, datos: DatosDeCompra) {
    this.exigirOrganizacion(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      const antes = await this.entera(tx, quien, id);
      if (antes.status !== "draft") throw choca("Ese pedido de compra ya no es un borrador", "Solo se puede cambiar antes de enviarlo al proveedor.");
      const proveedor = datos.supplierId ?? antes.supplierId, almacen = datos.warehouseId ?? antes.warehouseId;
      await this.exigirCabecera(tx, quien, proveedor, almacen);
      const lineas = datos.items ?? antes.items.map((l) => ({ variantId: l.variantId, quantity: l.quantityOrdered, unitCost: l.unitCost }));
      const total = await this.ponerLineas(tx, quien, id, almacen, lineas); // también si cambia el almacén: las tiendas tienen que usarlo
      await tx.purchaseOrder.update({ where: { id }, data: { supplierId: proveedor, warehouseId: almacen, ...(datos.currency ? { currency: datos.currency } : {}), ...(datos.expectedAt !== undefined ? { expectedAt: datos.expectedAt } : {}), total: (total / 100).toFixed(2), updatedAt: new Date() } });
      await anotar(tx, quien, "compra.cambiar", "pedido_de_compra", id, { numero: antes.number });
      return this.entera(tx, quien, id);
    });
  }

  async enviar(quien: Quien, id: string) {
    this.exigirOrganizacion(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      const antes = await this.entera(tx, quien, id);
      if (antes.status === "draft") {
        await tx.purchaseOrder.update({ where: { id }, data: { status: "sent", orderedAt: new Date(), updatedAt: new Date() } });
        await anotar(tx, quien, "compra.enviar", "pedido_de_compra", id, { numero: antes.number });
      } else if (antes.status === "cancelled") throw choca("Ese pedido de compra está cancelado");
      return this.entera(tx, quien, id);
    });
  }

  /** Apunta lo que ha llegado: entra en el almacén del pedido y queda en los movimientos. Nunca más de lo pedido. */
  async recibir(quien: Quien, id: string, recibido: { itemId: string; quantity: number }[]) {
    this.exigirOrganizacion(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      // Se bloquea el pedido mientras se apunta, para que dos personas a la vez no reciban lo mismo dos veces.
      await tx.$queryRaw`SELECT id FROM purchase_orders WHERE id = ${id}::uuid FOR UPDATE`;
      const antes = await this.entera(tx, quien, id);
      if (antes.status === "draft") throw choca("Ese pedido de compra es todavía un borrador", "Márcalo como enviado al proveedor antes de apuntar lo que llega.");
      if (antes.status === "cancelled" || antes.status === "received") throw choca(antes.status === "received" ? "Ese pedido de compra ya está recibido entero" : "Ese pedido de compra está cancelado");
      const errores = recibido.flatMap((r, i) => {
        const l = antes.items.find((x) => x.id === r.itemId);
        if (!l) return [{ field: `items.${i}.itemId`, message: "Esa línea no es de este pedido" }];
        if (r.quantity > l.pending) return [{ field: `items.${i}.quantity`, message: `De «${l.productTitle} · ${l.variantTitle}» solo faltan por llegar ${l.pending}` }];
        return [];
      });
      if (errores.length) throw noValido(errores);
      for (const r of recibido) {
        const l = antes.items.find((x) => x.id === r.itemId)!;
        await this.existencias.mover(tx, quien, { tiendaId: l.storeId, almacenId: antes.warehouseId, varianteId: l.variantId, cantidad: r.quantity, motivo: "purchase", nota: antes.number, referencia: { tipo: "pedido_de_compra", id } });
        await tx.purchaseOrderItem.update({ where: { id: l.id }, data: { quantityReceived: l.quantityReceived + r.quantity, updatedAt: new Date() } });
      }
      const falta = antes.items.reduce((n, l) => n + l.pending, 0) - recibido.reduce((n, r) => n + r.quantity, 0);
      await tx.purchaseOrder.update({ where: { id }, data: { status: falta === 0 ? "received" : "partially_received", receivedAt: falta === 0 ? new Date() : null, updatedAt: new Date() } });
      await anotar(tx, quien, "compra.recibir", "pedido_de_compra", id, { numero: antes.number, unidades: recibido.reduce((n, r) => n + r.quantity, 0), completo: falta === 0 });
      return this.entera(tx, quien, id);
    });
  }

  /** Un borrador se borra. Uno ya enviado se cancela: lo que haya llegado se queda en el almacén. */
  async borrar(quien: Quien, id: string): Promise<{ deleted: boolean }> {
    this.exigirOrganizacion(quien);
    return this.bd.con(contextoDe(quien), async (tx) => {
      const antes = await this.entera(tx, quien, id);
      if (antes.status === "draft") {
        await tx.purchaseOrder.delete({ where: { id } });
        await anotar(tx, quien, "compra.borrar", "pedido_de_compra", id, { numero: antes.number });
        return { deleted: true };
      }
      if (antes.status === "received") throw choca("Ese pedido de compra ya está recibido entero", "No se puede cancelar: el género ya entró en el almacén.");
      if (antes.status !== "cancelled") {
        await tx.purchaseOrder.update({ where: { id }, data: { status: "cancelled", updatedAt: new Date() } });
        await anotar(tx, quien, "compra.cancelar", "pedido_de_compra", id, { numero: antes.number });
      }
      return { deleted: false };
    });
  }
}
