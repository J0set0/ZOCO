// ZOCO · Lo que enseña la pantalla de inicio: lo vendido hoy y este mes en todas las tiendas a las que llega quien mira,
// lo que hay que hacer (pedidos por preparar, transferencias por confirmar, género que se acaba) y los últimos pedidos.
import { Inject, Injectable } from "@nestjs/common";
import { Modelos } from "@zoco/database";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { Bd } from "../nucleo/servicios.js";

const { Prisma } = Modelos;
const ABIERTOS = ["pending", "confirmed", "processing"] as const;
/**
 * Un pedido «por preparar»: sigue en marcha, lleva algo que se envía, no ha salido entero, y ya está cobrado o se cobra al
 * entregarlo (contra reembolso). Lo usan la pantalla de inicio (para contar) y la lista de pedidos (para enseñarlos).
 */
export const POR_PREPARAR = {
  status: { in: [...ABIERTOS] }, fulfillmentStatus: { in: ["unfulfilled", "partially_fulfilled"] }, orderItems: { some: { delivery: "shipped" } },
  OR: [{ paymentStatus: { in: ["paid", "partially_refunded"] } }, { paymentStatus: "unpaid", payments: { some: { provider: "contra_reembolso", status: "pending" } } }],
} satisfies Modelos.Prisma.OrderWhereInput;
/** Un pedido «por cobrar»: sigue en marcha y espera una transferencia que hay que confirmar a mano cuando llegue al banco. */
export const POR_COBRAR = {
  status: { in: [...ABIERTOS] }, paymentStatus: "unpaid", payments: { some: { provider: "transferencia", status: "pending" } },
} satisfies Modelos.Prisma.OrderWhereInput;

const dinero = (n: unknown): string => Number(n ?? 0).toFixed(2);
interface Ventas { store_id: string; currency: string; hoy: unknown; hoy_n: bigint; mes: unknown; mes_n: bigint; antes: unknown }
interface Devuelto { store_id: string; currency: string; hoy: unknown; mes: unknown; antes: unknown }

@Injectable()
export class ResumenServicio {
  constructor(private readonly bd: Bd, @Inject(CONFIGURACION) private readonly cfg: Configuracion) {}

  async general(quien: Quien) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const tiendas = await tx.store.findMany({
        where: { organizationId: quien.organizacionId!, deletedAt: null, status: { not: "archived" }, ...(quien.tiendaUnica ? { id: quien.tiendaUnica } : {}) },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, name: true, status: true, defaultCurrency: true, timezone: true },
      });
      const ids = tiendas.map((t) => t.id), nombre = new Map(tiendas.map((t) => [t.id, t.name]));
      // Los días y los meses se cuentan con el reloj de la primera tienda (en España, el de la península).
      const zona = tiendas[0]?.timezone ?? "Europe/Madrid";
      const [l] = await tx.$queryRaw<{ hoy: Date; mes: Date; antes: Date; antes_hasta: Date; treinta: Date; dia: string }[]>`
        SELECT date_trunc('day', now() AT TIME ZONE ${zona}) AT TIME ZONE ${zona} AS hoy,
               date_trunc('month', now() AT TIME ZONE ${zona}) AT TIME ZONE ${zona} AS mes,
               (date_trunc('month', now() AT TIME ZONE ${zona}) - interval '1 month') AT TIME ZONE ${zona} AS antes,
               ((now() AT TIME ZONE ${zona}) - interval '1 month') AT TIME ZONE ${zona} AS antes_hasta,
               (date_trunc('day', now() AT TIME ZONE ${zona}) - interval '29 days') AT TIME ZONE ${zona} AS treinta,
               to_char(now() AT TIME ZONE ${zona}, 'YYYY-MM-DD') AS dia`;
      const limites = l!;
      if (!ids.length) return { ...this.vacio(zona, limites.dia), stores: [] };
      const desde = limites.antes < limites.treinta ? limites.antes : limites.treinta;
      // Lo vendido es lo cobrado: cada pedido cuenta el día en que se cobra, por lo que se pagó con dinero (lo que pagó una tarjeta
      // regalo ya se contó al venderla, o no fue dinero si se regaló). Los pedidos cancelados no cuentan, ni lo que se les devolvió.
      const [ventas, devuelto, hechos, dias, preparar, cobrar, pocas, ultimos] = await Promise.all([
        tx.$queryRaw<Ventas[]>`
          SELECT store_id, currency,
                 coalesce(sum(total - gift_card_amount) FILTER (WHERE paid_at >= ${limites.hoy}), 0) AS hoy, count(*) FILTER (WHERE paid_at >= ${limites.hoy}) AS hoy_n,
                 coalesce(sum(total - gift_card_amount) FILTER (WHERE paid_at >= ${limites.mes}), 0) AS mes, count(*) FILTER (WHERE paid_at >= ${limites.mes}) AS mes_n,
                 coalesce(sum(total - gift_card_amount) FILTER (WHERE paid_at >= ${limites.antes} AND paid_at < ${limites.antes_hasta}), 0) AS antes
          FROM orders WHERE store_id IN (${Prisma.join(ids.map((i) => Prisma.sql`${i}::uuid`))}) AND paid_at >= ${limites.antes} AND status <> 'cancelled'
          GROUP BY store_id, currency`,
        tx.$queryRaw<Devuelto[]>`
          SELECT r.store_id, r.currency,
                 coalesce(sum(r.amount) FILTER (WHERE r.created_at >= ${limites.hoy}), 0) AS hoy,
                 coalesce(sum(r.amount) FILTER (WHERE r.created_at >= ${limites.mes}), 0) AS mes,
                 coalesce(sum(r.amount) FILTER (WHERE r.created_at >= ${limites.antes} AND r.created_at < ${limites.antes_hasta}), 0) AS antes
          FROM refunds r JOIN orders o ON o.id = r.order_id
          WHERE r.store_id IN (${Prisma.join(ids.map((i) => Prisma.sql`${i}::uuid`))}) AND r.status = 'succeeded' AND r.created_at >= ${limites.antes} AND o.status <> 'cancelled'
          GROUP BY r.store_id, r.currency`,
        tx.$queryRaw<{ hoy: bigint; mes: bigint }[]>`
          SELECT count(*) FILTER (WHERE placed_at >= ${limites.hoy}) AS hoy, count(*) FILTER (WHERE placed_at >= ${limites.mes}) AS mes
          FROM orders WHERE store_id IN (${Prisma.join(ids.map((i) => Prisma.sql`${i}::uuid`))}) AND placed_at >= ${limites.mes} AND status <> 'cancelled'`,
        tx.$queryRaw<{ dia: string; currency: string; total: unknown }[]>`
          SELECT to_char(paid_at AT TIME ZONE ${zona}, 'YYYY-MM-DD') AS dia, currency, sum(total - gift_card_amount) AS total
          FROM orders WHERE store_id IN (${Prisma.join(ids.map((i) => Prisma.sql`${i}::uuid`))}) AND paid_at >= ${limites.treinta} AND status <> 'cancelled'
          GROUP BY 1, 2`,
        tx.order.groupBy({ by: ["storeId"], where: { storeId: { in: ids }, ...POR_PREPARAR }, _count: { _all: true } }),
        tx.order.groupBy({ by: ["storeId"], where: { storeId: { in: ids }, ...POR_COBRAR }, _count: { _all: true } }),
        // «Pocas unidades»: las variantes con aviso puesto que ya están en ese número o por debajo (lo mismo que cuenta Existencias).
        tx.$queryRaw<{ store_id: string; n: bigint }[]>`
          SELECT store_id, count(*) AS n FROM (
            SELECT s.store_id, s.variant_id FROM stock_items s JOIN product_variants v ON v.id = s.variant_id JOIN products p ON p.id = v.product_id
            WHERE s.store_id IN (${Prisma.join(ids.map((i) => Prisma.sql`${i}::uuid`))}) AND v.deleted_at IS NULL AND v.track_inventory AND p.deleted_at IS NULL AND NOT p.is_bundle AND p.status <> 'archived'
            GROUP BY s.store_id, s.variant_id HAVING max(s.low_stock_threshold) IS NOT NULL AND sum(s.on_hand - s.reserved) <= max(s.low_stock_threshold)) pocas
          GROUP BY store_id`,
        tx.order.findMany({ where: { storeId: { in: ids } }, orderBy: [{ placedAt: "desc" }, { id: "desc" }], take: 6,
          select: { id: true, storeId: true, number: true, email: true, total: true, currency: true, status: true, paymentStatus: true, fulfillmentStatus: true, placedAt: true,
            customer: { select: { firstName: true, lastName: true, anonymizedAt: true } }, orderAddresses: { where: { kind: "shipping" }, select: { name: true }, take: 1 } } }),
      ]);
      // Por moneda: lo cobrado menos lo devuelto. La mayoría de las organizaciones venden en una sola moneda.
      const porMoneda = new Map<string, { hoy: number; hoyN: number; mes: number; mesN: number; antes: number }>();
      const porTienda = new Map<string, { amount: number; orders: number; currency: string }>();
      const de = (moneda: string) => { let m = porMoneda.get(moneda); if (!m) porMoneda.set(moneda, m = { hoy: 0, hoyN: 0, mes: 0, mesN: 0, antes: 0 }); return m; };
      for (const v of ventas) {
        const m = de(v.currency); m.hoy += Number(v.hoy); m.hoyN += Number(v.hoy_n); m.mes += Number(v.mes); m.mesN += Number(v.mes_n); m.antes += Number(v.antes);
        const t = porTienda.get(v.store_id + v.currency) ?? { amount: 0, orders: 0, currency: v.currency }; t.amount += Number(v.mes); t.orders += Number(v.mes_n); porTienda.set(v.store_id + v.currency, t);
      }
      for (const r of devuelto) {
        const m = de(r.currency); m.hoy -= Number(r.hoy); m.mes -= Number(r.mes); m.antes -= Number(r.antes);
        const t = porTienda.get(r.store_id + r.currency); if (t) t.amount -= Number(r.mes);
      }
      // La moneda en la que más se ha vendido este mes va la primera; sin ventas, la de la primera tienda.
      const monedas = [...porMoneda.entries()].sort((a, b) => b[1].mes - a[1].mes || a[0].localeCompare(b[0]));
      if (!monedas.length) monedas.push([tiendas[0]!.defaultCurrency, { hoy: 0, hoyN: 0, mes: 0, mesN: 0, antes: 0 }]);
      const principal = monedas[0]![0];
      const cuenta = (filas: { storeId: string; _count: { _all: number } }[]) => new Map(filas.map((f) => [f.storeId, f._count._all]));
      const aPreparar = cuenta(preparar), aCobrar = cuenta(cobrar), conPocas = new Map(pocas.map((p) => [p.store_id, Number(p.n)]));
      const porDia = new Map(dias.filter((x) => x.currency === principal).map((x) => [x.dia, Number(x.total)]));
      const treinta: { day: string; amount: string }[] = [];
      for (let i = 29; i >= 0; i--) { const dia = new Date(Date.parse(limites.dia + "T12:00:00Z") - i * 86_400_000).toISOString().slice(0, 10); treinta.push({ day: dia, amount: dinero(porDia.get(dia)) }); }
      return {
        timezone: zona, today: limites.dia, mailConfigured: this.cfg.smtp !== null,
        sales: monedas.map(([currency, m]) => ({
          currency, today: dinero(m.hoy), todayOrders: m.hoyN, month: dinero(m.mes), monthOrders: m.mesN, previousMonthToDate: dinero(m.antes),
          average: m.mesN > 0 ? dinero(m.mes / m.mesN) : null,
        })),
        ordersPlaced: { today: Number(hechos[0]?.hoy ?? 0), month: Number(hechos[0]?.mes ?? 0) },
        byDay: { currency: principal, days: treinta },
        stores: tiendas.map((t) => {
          const v = porTienda.get(t.id + t.defaultCurrency) ?? [...porTienda.entries()].find(([k]) => k.startsWith(t.id))?.[1];
          return { id: t.id, name: t.name, status: t.status, currency: v?.currency ?? t.defaultCurrency, monthSales: dinero(v?.amount), monthOrders: v?.orders ?? 0,
            toShip: aPreparar.get(t.id) ?? 0, toCollect: aCobrar.get(t.id) ?? 0, lowStock: conPocas.get(t.id) ?? 0 };
        }),
        todo: { toShip: [...aPreparar.values()].reduce((a, b) => a + b, 0), toCollect: [...aCobrar.values()].reduce((a, b) => a + b, 0), lowStock: [...conPocas.values()].reduce((a, b) => a + b, 0) },
        recentOrders: ultimos.map((p) => ({
          id: p.id, storeId: p.storeId, storeName: nombre.get(p.storeId) ?? "", number: Number(p.number), total: p.total.toFixed(2), currency: p.currency,
          status: p.status, paymentStatus: p.paymentStatus, fulfillmentStatus: p.fulfillmentStatus, placedAt: p.placedAt,
          // Quién compró: su nombre si se sabe; si pidió que se borraran sus datos, nada.
          customer: p.customer?.anonymizedAt ? null : ([p.customer?.firstName, p.customer?.lastName].filter(Boolean).join(" ") || p.orderAddresses[0]?.name || p.email),
        })),
      };
    });
  }

  private vacio(zona: string, dia: string) {
    return { timezone: zona, today: dia, mailConfigured: this.cfg.smtp !== null, sales: [], ordersPlaced: { today: 0, month: 0 }, byDay: null, todo: { toShip: 0, toCollect: 0, lowStock: 0 }, recentOrders: [] };
  }
}
