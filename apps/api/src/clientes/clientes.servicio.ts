// ZOCO · Los clientes de cada tienda: sus datos, direcciones, grupos, los permisos que han dado y sus derechos (llevarse sus datos y que se borren).
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar, anunciar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { pais, TiendasServicio } from "../tiendas/tiendas.servicio.js";

export type Finalidad = "terms" | "privacy" | "marketing_email" | "marketing_sms" | "analytics";
export interface DatosDeCliente { email?: string; firstName?: string | null; lastName?: string | null; phone?: string | null; locale?: string | null; notes?: string | null; segmentIds?: string[] }
export interface DatosDeDireccion { name?: string; company?: string | null; taxId?: string | null; line1?: string; line2?: string | null; city?: string; region?: string | null; postalCode?: string; country?: string; phone?: string | null;
  isDefaultShipping?: boolean; isDefaultBilling?: boolean }

// La contraseña del cliente nunca se pide a la base de datos desde aquí: solo estas columnas.
const CLIENTE = { id: true, email: true, firstName: true, lastName: true, phone: true, locale: true, notes: true, anonymizedAt: true, createdAt: true, updatedAt: true } as const;
const DIRECCION = { id: true, name: true, company: true, taxId: true, line1: true, line2: true, city: true, region: true, postalCode: true, country: true, phone: true, isDefaultShipping: true, isDefaultBilling: true, createdAt: true } as const;
const PERMISO = { id: true, purpose: true, granted: true, source: true, policyVersion: true, createdAt: true } as const;
const verDireccion = <D extends { country: string }>(d: D) => ({ ...d, countryName: pais(d.country) ?? d.country });
const nombreDe = (c: { firstName: string | null; lastName: string | null; email: string }) => [c.firstName, c.lastName].filter(Boolean).join(" ") || c.email;

@Injectable()
export class ClientesServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio) {}
  private base(quien: Quien, tiendaId: string) { return { organizationId: quien.organizacionId!, storeId: tiendaId }; }

  private async cliente(tx: Tx, tiendaId: string, id: string) {
    const c = await tx.customer.findFirst({ where: { id, storeId: tiendaId, deletedAt: null }, select: CLIENTE });
    if (!c) throw noEncontrado("Ese cliente");
    return c;
  }
  /** Un cliente cuyos datos se han borrado ya no se puede cambiar: solo queda su hueco para los pedidos antiguos. */
  private async clienteVivo(tx: Tx, tiendaId: string, id: string) {
    const c = await this.cliente(tx, tiendaId, id);
    if (c.anonymizedAt) throw choca("Los datos de este cliente se borraron", "Ya no se puede cambiar. Si vuelve a comprar, se dará de alta como cliente nuevo.");
    return c;
  }
  /** El último permiso apuntado de cada finalidad es el que vale. */
  private async permisosVigentes(tx: Tx, clientes: string[]): Promise<Map<string, Partial<Record<Finalidad, boolean>>>> {
    const mapa = new Map<string, Partial<Record<Finalidad, boolean>>>();
    if (clientes.length === 0) return mapa;
    const filas = await tx.customerConsent.findMany({ where: { customerId: { in: clientes } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { customerId: true, purpose: true, granted: true } });
    for (const f of filas) { const suyos = mapa.get(f.customerId) ?? {}; if (!(f.purpose in suyos)) { suyos[f.purpose] = f.granted; mapa.set(f.customerId, suyos); } }
    return mapa;
  }
  /** La fecha de un permiso nuevo: siempre posterior al último apuntado, para que nunca haya duda de cuál vale. */
  private async trasElUltimo(tx: Tx, clienteId: string): Promise<Date> {
    const ultimo = await tx.customerConsent.findFirst({ where: { customerId: clienteId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    return new Date(Math.max(Date.now(), ultimo ? ultimo.createdAt.getTime() + 1 : 0));
  }
  private async fijarGrupos(tx: Tx, quien: Quien, tiendaId: string, clienteId: string, grupos: string[]): Promise<void> {
    const existen = await tx.customerSegment.findMany({ where: { storeId: tiendaId, id: { in: grupos }, isDynamic: false }, select: { id: true } });
    if (existen.length !== grupos.length) throw noValido([{ field: "segmentIds", message: "Alguno de esos grupos no existe en esta tienda" }]);
    await tx.customerSegmentMember.deleteMany({ where: { customerId: clienteId } });
    if (grupos.length) await tx.customerSegmentMember.createMany({ data: grupos.map((segmentId) => ({ ...this.base(quien, tiendaId), segmentId, customerId: clienteId })) });
  }
  private async entero(tx: Tx, tiendaId: string, id: string) {
    const c = await this.cliente(tx, tiendaId, id);
    const [direcciones, grupos, permisos, pedidos] = await Promise.all([
      tx.customerAddress.findMany({ where: { customerId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: DIRECCION }),
      tx.customerSegmentMember.findMany({ where: { customerId: id }, select: { segment: { select: { id: true, name: true } } } }),
      this.permisosVigentes(tx, [id]), tx.order.count({ where: { customerId: id } }),
    ]);
    return { ...c, name: nombreDe(c), addresses: direcciones.map(verDireccion), segments: grupos.map((g) => g.segment).sort((a, b) => a.name.localeCompare(b.name, "es")), consents: permisos.get(id) ?? {}, orders: pedidos };
  }

  // ───────────── Clientes ─────────────
  async lista(quien: Quien, tiendaId: string, pagina: Pagina, filtros: { q?: string; segmentId?: string }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const q = filtros.q;
      const filas = await tx.customer.findMany({
        where: { storeId: tiendaId, deletedAt: null, anonymizedAt: null, ...(filtros.segmentId ? { customerSegmentMembers: { some: { segmentId: filtros.segmentId } } } : {}),
          ...(q ? { OR: [{ email: { contains: q, mode: "insensitive" as const } }, { firstName: { contains: q, mode: "insensitive" as const } }, { lastName: { contains: q, mode: "insensitive" as const } }, { phone: { contains: q } }] } : {}) },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...trozo(pagina), select: { ...CLIENTE, _count: { select: { orders: true } } },
      });
      const permisos = await this.permisosVigentes(tx, filas.map((c) => c.id));
      return enPagina(filas.map(({ _count, notes: _notas, ...c }) => ({ ...c, name: nombreDe(c), orders: _count.orders, marketingEmail: permisos.get(c.id)?.marketing_email ?? false })), pagina);
    });
  }

  async ver(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => { await this.tiendas.abrir(tx, quien, tiendaId); return this.entero(tx, tiendaId, id); });
  }

  async crear(quien: Quien, tiendaId: string, datos: DatosDeCliente & { email: string; marketingEmail?: boolean }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      if (await tx.customer.findFirst({ where: { storeId: tiendaId, email: datos.email }, select: { id: true } })) throw noValido([{ field: "email", message: "Ya hay un cliente con ese correo en esta tienda" }]);
      const { segmentIds, marketingEmail, ...resto } = datos;
      const c = await tx.customer.create({ data: { ...this.base(quien, tiendaId), ...resto }, select: { id: true } });
      if (segmentIds?.length) await this.fijarGrupos(tx, quien, tiendaId, c.id, segmentIds);
      // Si quien lo da de alta dice que el cliente quiere recibir correos, queda apuntado de dónde sale ese permiso.
      if (marketingEmail) await tx.customerConsent.create({ data: { ...this.base(quien, tiendaId), customerId: c.id, purpose: "marketing_email", granted: true, source: "panel" } });
      await anotar(tx, quien, "cliente.crear", "cliente", c.id, {}, tiendaId); // sin datos personales en el registro de actividad
      await anunciar(tx, quien, "cliente.creado", "cliente", c.id, {}, tiendaId);
      return this.entero(tx, tiendaId, c.id);
    });
  }

  async cambiar(quien: Quien, tiendaId: string, id: string, datos: DatosDeCliente) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await this.clienteVivo(tx, tiendaId, id);
      if (datos.email && (await tx.customer.findFirst({ where: { storeId: tiendaId, email: datos.email, id: { not: id } }, select: { id: true } }))) throw noValido([{ field: "email", message: "Ya hay otro cliente con ese correo en esta tienda" }]);
      const { segmentIds, ...resto } = datos;
      if (Object.keys(resto).length) await tx.customer.update({ where: { id }, data: { ...resto, updatedAt: new Date() } });
      if (segmentIds) await this.fijarGrupos(tx, quien, tiendaId, id, segmentIds);
      await anotar(tx, quien, "cliente.cambiar", "cliente", id, { cambios: Object.keys(datos) }, tiendaId);
      return this.entero(tx, tiendaId, id);
    });
  }

  // ───────────── Direcciones ─────────────
  async direcciones(quien: Quien, tiendaId: string, clienteId: string, pagina: Pagina) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      await this.cliente(tx, tiendaId, clienteId);
      const filas = await tx.customerAddress.findMany({ where: { customerId: clienteId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], ...trozo(pagina), select: DIRECCION });
      return enPagina(filas.map(verDireccion), pagina);
    });
  }
  /** Solo puede haber una dirección de envío habitual y una de facturación: al marcar una, se desmarca la que lo era. */
  private async soltarHabituales(tx: Tx, clienteId: string, d: DatosDeDireccion, salvo?: string): Promise<void> {
    const otras = { customerId: clienteId, ...(salvo ? { id: { not: salvo } } : {}) };
    if (d.isDefaultShipping) await tx.customerAddress.updateMany({ where: { ...otras, isDefaultShipping: true }, data: { isDefaultShipping: false } });
    if (d.isDefaultBilling) await tx.customerAddress.updateMany({ where: { ...otras, isDefaultBilling: true }, data: { isDefaultBilling: false } });
  }
  async crearDireccion(quien: Quien, tiendaId: string, clienteId: string, datos: DatosDeDireccion & { name: string; line1: string; city: string; postalCode: string; country: string }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await this.clienteVivo(tx, tiendaId, clienteId);
      const primera = (await tx.customerAddress.count({ where: { customerId: clienteId } })) === 0;
      const conHabituales = { ...datos, isDefaultShipping: datos.isDefaultShipping ?? primera, isDefaultBilling: datos.isDefaultBilling ?? primera }; // la primera es la habitual para todo
      await this.soltarHabituales(tx, clienteId, conHabituales);
      const d = await tx.customerAddress.create({ data: { ...this.base(quien, tiendaId), customerId: clienteId, ...conHabituales }, select: DIRECCION });
      await anotar(tx, quien, "cliente.cambiar", "cliente", clienteId, { cambios: ["direcciones"] }, tiendaId);
      return verDireccion(d);
    });
  }
  async cambiarDireccion(quien: Quien, tiendaId: string, clienteId: string, id: string, datos: DatosDeDireccion) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await this.clienteVivo(tx, tiendaId, clienteId);
      const antes = await tx.customerAddress.findFirst({ where: { id, customerId: clienteId }, select: { country: true, postalCode: true } });
      if (!antes) throw noEncontrado("Esa dirección");
      // El código postal se comprueba con el país que va a quedar guardado, no solo con lo que llega.
      if ((datos.country ?? antes.country) === "ES" && !/^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(datos.postalCode ?? antes.postalCode))
        throw noValido([{ field: "postalCode", message: "En España el código postal tiene cinco cifras, por ejemplo 13300" }]);
      await this.soltarHabituales(tx, clienteId, datos, id);
      const d = await tx.customerAddress.update({ where: { id }, data: { ...datos, updatedAt: new Date() }, select: DIRECCION });
      await anotar(tx, quien, "cliente.cambiar", "cliente", clienteId, { cambios: ["direcciones"] }, tiendaId);
      return verDireccion(d);
    });
  }
  async borrarDireccion(quien: Quien, tiendaId: string, clienteId: string, id: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await this.clienteVivo(tx, tiendaId, clienteId);
      if (!(await tx.customerAddress.findFirst({ where: { id, customerId: clienteId }, select: { id: true } }))) throw noEncontrado("Esa dirección");
      await tx.customerAddress.delete({ where: { id } });
      await anotar(tx, quien, "cliente.cambiar", "cliente", clienteId, { cambios: ["direcciones"] }, tiendaId);
    });
  }

  // ───────────── Permisos que da y retira el cliente ─────────────
  async permisos(quien: Quien, tiendaId: string, clienteId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      await this.cliente(tx, tiendaId, clienteId);
      const historial = await tx.customerConsent.findMany({ where: { customerId: clienteId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200, select: PERMISO });
      return { current: (await this.permisosVigentes(tx, [clienteId])).get(clienteId) ?? {}, history: historial };
    });
  }
  /** Cada permiso dado o retirado se apunta aparte y no se toca más: así se puede demostrar qué había en cada momento. */
  async apuntarPermiso(quien: Quien, tiendaId: string, clienteId: string, datos: { purpose: Finalidad; granted: boolean; source: string; policyVersion?: string | null }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await this.clienteVivo(tx, tiendaId, clienteId);
      const p = await tx.customerConsent.create({ data: { ...this.base(quien, tiendaId), customerId: clienteId, ...datos, createdAt: await this.trasElUltimo(tx, clienteId) }, select: PERMISO });
      await anotar(tx, quien, "cliente.permiso", "cliente", clienteId, { finalidad: datos.purpose, dado: datos.granted }, tiendaId);
      return p;
    });
  }

  // ───────────── Derechos del cliente ─────────────
  /** Todo lo que la tienda guarda de un cliente, para entregárselo si lo pide. */
  async exportar(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const tienda = await this.tiendas.abrir(tx, quien, tiendaId);
      const c = await this.entero(tx, tiendaId, id);
      const historial = await tx.customerConsent.findMany({ where: { customerId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: PERMISO });
      const pedidos = await tx.order.findMany({ where: { customerId: id, storeId: tiendaId }, orderBy: [{ placedAt: "asc" }, { id: "asc" }], select: { number: true, placedAt: true, status: true, paymentStatus: true, total: true, currency: true, customerNote: true,
        orderItems: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { productTitle: true, variantTitle: true, quantity: true, unitPrice: true, total: true } },
        orderAddresses: { select: { kind: true, name: true, company: true, taxId: true, line1: true, line2: true, city: true, region: true, postalCode: true, country: true, phone: true } } } });
      await anotar(tx, quien, "cliente.exportar", "cliente", id, {}, tiendaId);
      return { exportedAt: new Date(), store: { id: tienda.id, name: tienda.name }, customer: { id: c.id, email: c.email, firstName: c.firstName, lastName: c.lastName, phone: c.phone, locale: c.locale, notes: c.notes, createdAt: c.createdAt },
        addresses: c.addresses, segments: c.segments.map((s) => s.name), consents: historial.map(({ id: _id, ...p }) => p),
        orders: pedidos.map(({ number, total, orderItems, orderAddresses, ...p }) => ({ ...p, number: Number(number), total: total.toFixed(2), items: orderItems.map(({ unitPrice, total: suma, ...l }) => ({ ...l, unitPrice: unitPrice.toFixed(2), total: suma.toFixed(2) })), addresses: orderAddresses })) };
    });
  }

  /** Derecho al olvido: se borran sus datos personales y sus direcciones. Queda un cliente sin nombre, para que sus pedidos y facturas sigan cuadrando. */
  async olvidar(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const c = await this.cliente(tx, tiendaId, id);
      if (!c.anonymizedAt) {
        const permisos = (await this.permisosVigentes(tx, [id])).get(id) ?? {};
        // Los permisos que seguían dados se apuntan como retirados: nadie le vuelve a escribir.
        for (const [purpose, dado] of Object.entries(permisos)) if (dado) await tx.customerConsent.create({ data: { ...this.base(quien, tiendaId), customerId: id, purpose: purpose as Finalidad, granted: false, source: "olvido", createdAt: await this.trasElUltimo(tx, id) } });
        await tx.customerAddress.deleteMany({ where: { customerId: id } });
        await tx.customerSegmentMember.deleteMany({ where: { customerId: id } });
        // Sus pedidos se quedan (las cuentas tienen que seguir cuadrando), pero sin su correo, su nota ni las señas de quien recibe.
        // Se conservan la localidad, el código postal y el país, que no identifican a nadie y dicen dónde se vendió. Las facturas, cuando existan, guardan su propia copia de lo que la ley obliga a conservar.
        const suyos = (await tx.order.findMany({ where: { customerId: id, storeId: tiendaId }, select: { id: true } })).map((p) => p.id);
        if (suyos.length) {
          await tx.order.updateMany({ where: { id: { in: suyos } }, data: { email: `borrado-${id}@cliente.invalid`, customerNote: null, ip: null, updatedAt: new Date() } });
          await tx.orderAddress.updateMany({ where: { orderId: { in: suyos } }, data: { name: "Datos borrados", company: null, taxId: null, line1: "—", line2: null, phone: null, updatedAt: new Date() } });
        }
        await tx.customer.update({ where: { id }, data: { email: `borrado-${id}@cliente.invalid`, firstName: null, lastName: null, phone: null, locale: null, notes: null, passwordHash: null, anonymizedAt: new Date(), updatedAt: new Date() } });
        await anotar(tx, quien, "cliente.olvidar", "cliente", id, {}, tiendaId);
        await anunciar(tx, quien, "cliente.olvidado", "cliente", id, {}, tiendaId);
      }
      return this.entero(tx, tiendaId, id);
    });
  }

  // ───────────── Grupos de clientes ─────────────
  private readonly GRUPO = { id: true, name: true, isDynamic: true, createdAt: true, _count: { select: { customerSegmentMembers: true } } } as const;
  private verGrupo<G extends { _count: { customerSegmentMembers: number } }>({ _count, ...g }: G) { return { ...g, customers: _count.customerSegmentMembers }; }

  async grupos(quien: Quien, tiendaId: string, pagina: Pagina) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const filas = await tx.customerSegment.findMany({ where: { storeId: tiendaId }, orderBy: [{ name: "asc" }, { id: "asc" }], ...trozo(pagina), select: this.GRUPO });
      return enPagina(filas.map((g) => this.verGrupo(g)), pagina);
    });
  }
  async grupo(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const g = await tx.customerSegment.findFirst({ where: { id, storeId: tiendaId }, select: this.GRUPO });
      if (!g) throw noEncontrado("Ese grupo");
      return this.verGrupo(g);
    });
  }
  async crearGrupo(quien: Quien, tiendaId: string, nombre: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      if (await tx.customerSegment.findFirst({ where: { storeId: tiendaId, name: { equals: nombre, mode: "insensitive" } }, select: { id: true } })) throw noValido([{ field: "name", message: "Ya hay un grupo con ese nombre" }]);
      const g = await tx.customerSegment.create({ data: { ...this.base(quien, tiendaId), name: nombre }, select: this.GRUPO });
      await anotar(tx, quien, "grupo.crear", "grupo_de_clientes", g.id, { nombre }, tiendaId);
      return this.verGrupo(g);
    });
  }
  async cambiarGrupo(quien: Quien, tiendaId: string, id: string, nombre: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      if (!(await tx.customerSegment.findFirst({ where: { id, storeId: tiendaId }, select: { id: true } }))) throw noEncontrado("Ese grupo");
      if (await tx.customerSegment.findFirst({ where: { storeId: tiendaId, name: { equals: nombre, mode: "insensitive" }, id: { not: id } }, select: { id: true } })) throw noValido([{ field: "name", message: "Ya hay un grupo con ese nombre" }]);
      const g = await tx.customerSegment.update({ where: { id }, data: { name: nombre, updatedAt: new Date() }, select: this.GRUPO });
      await anotar(tx, quien, "grupo.cambiar", "grupo_de_clientes", id, { nombre }, tiendaId);
      return this.verGrupo(g);
    });
  }
  async borrarGrupo(quien: Quien, tiendaId: string, id: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const g = await tx.customerSegment.findFirst({ where: { id, storeId: tiendaId }, select: { name: true } });
      if (!g) throw noEncontrado("Ese grupo");
      await tx.customerSegment.delete({ where: { id } }); // los clientes no se borran: solo dejan de estar en el grupo
      await anotar(tx, quien, "grupo.borrar", "grupo_de_clientes", id, { nombre: g.name }, tiendaId);
    });
  }
}
