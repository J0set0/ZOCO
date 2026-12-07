// ZOCO · Analítica: cuánta gente entra en las tiendas, cuánta compra, cuánto se gana y qué merece atención.
//
// Todo se calcula al momento, de las visitas contadas (store_visits y product_views) y de los pedidos: no hay resúmenes
// guardados que se puedan quedar atrás. Las ventas se cuentan igual que en la pantalla de inicio: lo cobrado menos lo devuelto,
// el día en que se cobra, sin los pedidos cancelados.
import { Injectable } from "@nestjs/common";
import { Modelos } from "@zoco/database";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { noEncontrado, noValido } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";

const { Prisma } = Modelos;
const dinero = (n: number): string => n.toFixed(2);
/** Un tanto por ciento con un decimal, o null si no hay sobre qué calcularlo. */
const porcentaje = (parte: number, todo: number): number | null => (todo > 0 ? Math.round((parte / todo) * 1000) / 10 : null);
const DIA = 86_400_000;
const sumarDias = (dia: string, n: number): string => new Date(Date.parse(dia + "T12:00:00Z") + n * DIA).toISOString().slice(0, 10);
const diasEntre = (desde: string, hasta: string): number => Math.round((Date.parse(hasta + "T12:00:00Z") - Date.parse(desde + "T12:00:00Z")) / DIA) + 1;
/** Como mucho, algo más de un año de una vez. */
export const MAX_DIAS = 400;

interface Cifras { visitors: number; pageViews: number; orders: number; sales: number; units: number; net: number; conCoste: number; coste: number }
const vacias = (): Cifras => ({ visitors: 0, pageViews: 0, orders: 0, sales: 0, units: 0, net: 0, conCoste: 0, coste: 0 });
export interface Alerta { severity: "info" | "warning" | "error"; title: string; detail: string; storeId: string | null }

/** Las cifras de un periodo, como salen por la API. */
const resumen = (c: Cifras) => ({
  visitors: c.visitors, pageViews: c.pageViews, orders: c.orders, sales: dinero(c.sales), units: c.units,
  /** De cada cien visitantes, cuántos pedidos cobrados. */
  conversion: porcentaje(c.orders, c.visitors),
  averageOrder: c.orders > 0 ? dinero(c.sales / c.orders) : null,
  /** El margen sale de lo vendido sin IVA que tiene coste puesto. «coverage» dice qué parte de lo vendido lo tiene. */
  margin: { revenue: dinero(c.conCoste), cost: dinero(c.coste), amount: dinero(c.conCoste - c.coste), rate: porcentaje(c.conCoste - c.coste, c.conCoste), coverage: porcentaje(c.conCoste, c.net) },
});

@Injectable()
export class AnaliticaServicio {
  constructor(private readonly bd: Bd) {}

  async ver(quien: Quien, filtro: { from?: string; to?: string; last?: "7" | "30" | "90" | "month"; storeId?: string }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const todas = await tx.store.findMany({
        where: { organizationId: quien.organizacionId!, deletedAt: null, status: { not: "archived" }, ...(quien.tiendaUnica ? { id: quien.tiendaUnica } : {}) },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, name: true, status: true, defaultCurrency: true, timezone: true },
      });
      if (filtro.storeId && !todas.some((t) => t.id === filtro.storeId)) throw noEncontrado("Esa tienda");
      const tiendas = filtro.storeId ? todas.filter((t) => t.id === filtro.storeId) : todas;
      // Los días se cuentan con el reloj de la primera tienda (en España, el de la península), como en la pantalla de inicio.
      const zona = todas[0]?.timezone ?? "Europe/Madrid";
      const hoy = (await tx.$queryRaw<{ dia: string }[]>`SELECT to_char(now() AT TIME ZONE ${zona}, 'YYYY-MM-DD') AS dia`)[0]!.dia;
      const hasta = filtro.to ?? hoy;
      const desde = filtro.from ?? (filtro.last === "month" ? hoy.slice(0, 8) + "01" : sumarDias(hasta, -(Number(filtro.last ?? 30) - 1)));
      if (desde > hasta) throw noValido([{ field: "from", message: "El primer día no puede ir después del último" }]);
      if (hasta > hoy) throw noValido([{ field: "to", message: "El último día no puede ser posterior a hoy" }]);
      const dias = diasEntre(desde, hasta);
      if (dias > MAX_DIAS) throw noValido([{ field: "from", message: `Como mucho ${MAX_DIAS} días de una vez` }]);
      // El periodo anterior: los mismos días, justo antes.
      const antesHasta = sumarDias(desde, -1), antesDesde = sumarDias(antesHasta, -(dias - 1));
      const periodo = { from: desde, to: hasta, days: dias }, anterior = { from: antesDesde, to: antesHasta, days: dias };
      const todosLosFiltros = todas.map((t) => ({ id: t.id, name: t.name }));
      if (!tiendas.length)
        return { timezone: zona, today: hoy, period: periodo, previous: anterior, currency: "EUR", otherCurrencies: [], storeId: null, storeOptions: todosLosFiltros,
          totals: resumen(vacias()), previousTotals: resumen(vacias()), days: [], funnel: { visitors: 0, sawProduct: 0, addedToCart: 0, beganCheckout: 0, purchased: 0 },
          stores: [], products: [], sources: [], devices: [], alerts: [] as Alerta[], counting: false };
      const ids = Prisma.join(tiendas.map((t) => Prisma.sql`${t.id}::uuid`));
      const [l] = await tx.$queryRaw<{ desde: Date; hasta: Date; antes: Date }[]>`
        SELECT (${desde}::date)::timestamp AT TIME ZONE ${zona} AS desde, (${hasta}::date + 1)::timestamp AT TIME ZONE ${zona} AS hasta, (${antesDesde}::date)::timestamp AT TIME ZONE ${zona} AS antes`;
      const lim = l!;

      const [visitas, cobros, devuelto, lineas, vistos, vendidos, origenes, aparatos, algunaVez] = await Promise.all([
        tx.$queryRaw<{ store_id: string; dia: string; visitantes: bigint; paginas: bigint; producto: bigint; carrito: bigint; pago: bigint; compra: bigint }[]>`
          SELECT store_id, to_char(date, 'YYYY-MM-DD') AS dia, count(*) AS visitantes, coalesce(sum(page_views), 0) AS paginas, count(*) FILTER (WHERE saw_product) AS producto,
                 count(*) FILTER (WHERE added_to_cart) AS carrito, count(*) FILTER (WHERE began_checkout) AS pago, count(*) FILTER (WHERE purchased) AS compra
          FROM store_visits WHERE store_id IN (${ids}) AND date >= ${antesDesde}::date AND date <= ${hasta}::date GROUP BY store_id, date`,
        tx.$queryRaw<{ store_id: string; currency: string; dia: string; n: bigint; total: unknown }[]>`
          SELECT store_id, currency, to_char(paid_at AT TIME ZONE ${zona}, 'YYYY-MM-DD') AS dia, count(*) AS n, sum(total - gift_card_amount) AS total
          FROM orders WHERE store_id IN (${ids}) AND paid_at >= ${lim.antes} AND paid_at < ${lim.hasta} AND status <> 'cancelled' GROUP BY 1, 2, 3`,
        tx.$queryRaw<{ store_id: string; currency: string; dia: string; total: unknown }[]>`
          SELECT r.store_id, r.currency, to_char(r.created_at AT TIME ZONE ${zona}, 'YYYY-MM-DD') AS dia, sum(r.amount) AS total
          FROM refunds r JOIN orders o ON o.id = r.order_id
          WHERE r.store_id IN (${ids}) AND r.status = 'succeeded' AND r.created_at >= ${lim.antes} AND r.created_at < ${lim.hasta} AND o.status <> 'cancelled' GROUP BY 1, 2, 3`,
        // Lo vendido sin IVA y su coste, por tienda y por tramo (el periodo o el anterior). Las tarjetas regalo no son una venta de género.
        tx.$queryRaw<{ store_id: string; currency: string; ahora: boolean; unidades: bigint; neto: unknown; con_coste: unknown; coste: unknown }[]>`
          SELECT i.store_id, o.currency, (o.paid_at >= ${lim.desde}) AS ahora, coalesce(sum(i.quantity), 0) AS unidades, coalesce(sum(i.total - i.tax_amount), 0) AS neto,
                 coalesce(sum(i.total - i.tax_amount) FILTER (WHERE i.unit_cost IS NOT NULL), 0) AS con_coste, coalesce(sum(i.unit_cost * i.quantity), 0) AS coste
          FROM order_items i JOIN orders o ON o.id = i.order_id
          WHERE i.store_id IN (${ids}) AND o.paid_at >= ${lim.antes} AND o.paid_at < ${lim.hasta} AND o.status <> 'cancelled' AND NOT i.is_gift_card GROUP BY 1, 2, 3`,
        tx.$queryRaw<{ product_id: string; store_id: string; title: string; vistas: bigint; carritos: bigint }[]>`
          SELECT v.product_id, v.store_id, p.title, sum(v.views) AS vistas, sum(v.add_to_carts) AS carritos
          FROM product_views v JOIN products p ON p.id = v.product_id
          WHERE v.store_id IN (${ids}) AND v.date >= ${desde}::date AND v.date <= ${hasta}::date AND p.deleted_at IS NULL GROUP BY v.product_id, v.store_id, p.title`,
        tx.$queryRaw<{ product_id: string; store_id: string; title: string; currency: string; unidades: bigint; neto: unknown; con_coste: unknown; coste: unknown }[]>`
          SELECT pv.product_id, i.store_id, p.title, o.currency, sum(i.quantity) AS unidades, sum(i.total - i.tax_amount) AS neto,
                 coalesce(sum(i.total - i.tax_amount) FILTER (WHERE i.unit_cost IS NOT NULL), 0) AS con_coste, coalesce(sum(i.unit_cost * i.quantity), 0) AS coste
          FROM order_items i JOIN orders o ON o.id = i.order_id JOIN product_variants pv ON pv.id = i.variant_id JOIN products p ON p.id = pv.product_id
          WHERE i.store_id IN (${ids}) AND o.paid_at >= ${lim.desde} AND o.paid_at < ${lim.hasta} AND o.status <> 'cancelled' AND NOT i.is_gift_card GROUP BY 1, 2, 3, 4`,
        tx.$queryRaw<{ origen: string | null; visitantes: bigint; compra: bigint }[]>`
          SELECT source AS origen, count(*) AS visitantes, count(*) FILTER (WHERE purchased) AS compra
          FROM store_visits WHERE store_id IN (${ids}) AND date >= ${desde}::date AND date <= ${hasta}::date GROUP BY source ORDER BY 2 DESC, 1 NULLS FIRST LIMIT 12`,
        tx.$queryRaw<{ aparato: string; visitantes: bigint; compra: bigint }[]>`
          SELECT device AS aparato, count(*) AS visitantes, count(*) FILTER (WHERE purchased) AS compra
          FROM store_visits WHERE store_id IN (${ids}) AND date >= ${desde}::date AND date <= ${hasta}::date GROUP BY device ORDER BY 2 DESC, 1`,
        tx.$queryRaw<{ hay: boolean }[]>`SELECT EXISTS (SELECT 1 FROM store_visits WHERE store_id IN (${ids})) AS hay`,
      ]);

      // La moneda en la que más se ha cobrado en el periodo; sin ventas, la de la primera tienda. Lo de otras monedas no se suma.
      const porMoneda = new Map<string, number>();
      for (const c of cobros) if (c.dia >= desde) porMoneda.set(c.currency, (porMoneda.get(c.currency) ?? 0) + Number(c.total));
      const moneda = [...porMoneda.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? tiendas[0]!.defaultCurrency;
      const otras = [...porMoneda.keys()].filter((m) => m !== moneda).sort();

      const total = vacias(), antes = vacias();
      const porTienda = new Map(tiendas.map((t) => [t.id, { ahora: vacias(), antes: vacias() }]));
      const porDia = new Map<string, { visitors: number; orders: number; sales: number }>();
      for (let i = 0; i < dias; i++) porDia.set(sumarDias(desde, i), { visitors: 0, orders: 0, sales: 0 });
      const embudo = { visitors: 0, sawProduct: 0, addedToCart: 0, beganCheckout: 0, purchased: 0 };
      const donde = (tienda: string, dia: string): Cifras[] => { const t = porTienda.get(tienda)!; return dia >= desde ? [total, t.ahora] : [antes, t.antes]; };
      for (const v of visitas) {
        for (const c of donde(v.store_id, v.dia)) { c.visitors += Number(v.visitantes); c.pageViews += Number(v.paginas); }
        if (v.dia < desde) continue;
        porDia.get(v.dia)!.visitors += Number(v.visitantes);
        embudo.visitors += Number(v.visitantes); embudo.sawProduct += Number(v.producto); embudo.addedToCart += Number(v.carrito);
        embudo.beganCheckout += Number(v.pago); embudo.purchased += Number(v.compra);
      }
      for (const c of cobros) {
        if (c.currency !== moneda) continue;
        for (const x of donde(c.store_id, c.dia)) { x.orders += Number(c.n); x.sales += Number(c.total); }
        if (c.dia >= desde) { const d = porDia.get(c.dia)!; d.orders += Number(c.n); d.sales += Number(c.total); }
      }
      for (const r of devuelto) {
        if (r.currency !== moneda) continue;
        for (const x of donde(r.store_id, r.dia)) x.sales -= Number(r.total);
        if (r.dia >= desde) porDia.get(r.dia)!.sales -= Number(r.total);
      }
      for (const f of lineas) {
        if (f.currency !== moneda) continue;
        const t = porTienda.get(f.store_id)!;
        for (const x of f.ahora ? [total, t.ahora] : [antes, t.antes]) { x.units += Number(f.unidades); x.net += Number(f.neto); x.conCoste += Number(f.con_coste); x.coste += Number(f.coste); }
      }

      // Los productos: lo que se han visto, lo que se han añadido al carrito y lo que se han vendido.
      const productos = new Map<string, { id: string; storeId: string; title: string; views: number; addToCarts: number; units: number; net: number; conCoste: number; coste: number }>();
      const producto = (id: string, tienda: string, titulo: string) => {
        let p = productos.get(id);
        if (!p) productos.set(id, p = { id, storeId: tienda, title: titulo, views: 0, addToCarts: 0, units: 0, net: 0, conCoste: 0, coste: 0 });
        return p;
      };
      for (const v of vistos) { const p = producto(v.product_id, v.store_id, v.title); p.views += Number(v.vistas); p.addToCarts += Number(v.carritos); }
      for (const v of vendidos) {
        if (v.currency !== moneda) continue;
        const p = producto(v.product_id, v.store_id, v.title); p.units += Number(v.unidades); p.net += Number(v.neto); p.conCoste += Number(v.con_coste); p.coste += Number(v.coste);
      }
      const nombre = new Map(todas.map((t) => [t.id, t.name]));
      const lista = [...productos.values()].sort((a, b) => b.net - a.net || b.views - a.views || a.title.localeCompare(b.title, "es"));

      return {
        timezone: zona, today: hoy, period: periodo, previous: anterior, currency: moneda, otherCurrencies: otras, storeId: filtro.storeId ?? null, storeOptions: todosLosFiltros,
        /** Si alguna vez se ha contado una visita en estas tiendas: si no, la pantalla explica que aún no hay datos en vez de enseñar ceros. */
        counting: algunaVez[0]?.hay === true,
        totals: resumen(total), previousTotals: resumen(antes),
        days: [...porDia.entries()].map(([day, d]) => ({ day, visitors: d.visitors, orders: d.orders, sales: dinero(d.sales) })),
        funnel: embudo,
        stores: tiendas.map((t) => ({ id: t.id, name: t.name, status: t.status, ...resumen(porTienda.get(t.id)!.ahora), previousSales: dinero(porTienda.get(t.id)!.antes.sales), previousVisitors: porTienda.get(t.id)!.antes.visitors })),
        products: lista.slice(0, 20).map((p) => ({
          id: p.id, storeId: p.storeId, storeName: nombre.get(p.storeId) ?? "", title: p.title, views: p.views, addToCarts: p.addToCarts, units: p.units, sales: dinero(p.net),
          margin: p.conCoste > 0 ? { amount: dinero(p.conCoste - p.coste), rate: porcentaje(p.conCoste - p.coste, p.conCoste) } : null,
        })),
        sources: origenes.map((o) => ({ source: o.origen, visitors: Number(o.visitantes), purchasers: Number(o.compra) })),
        devices: aparatos.map((a) => ({ device: a.aparato, visitors: Number(a.visitantes), purchasers: Number(a.compra) })),
        alerts: this.alertas(tiendas, porTienda, lista, total, antes, dias, hasta === hoy),
      };
    });
  }

  /**
   * Lo que merece atención, con reglas fijas y prudentes: solo saltan cuando hay datos suficientes para que no sea casualidad.
   * No se guardan ni se mandan por correo: se calculan al mirar.
   */
  private alertas(tiendas: { id: string; name: string; status: string }[], porTienda: Map<string, { ahora: Cifras; antes: Cifras }>,
    productos: { id: string; storeId: string; title: string; views: number; units: number; conCoste: number; coste: number }[], total: Cifras, antes: Cifras, dias: number, hastaHoy: boolean): Alerta[] {
    const a: Alerta[] = [];
    const varias = tiendas.length > 1;
    for (const t of tiendas) {
      const c = porTienda.get(t.id)!, de = varias ? ` en ${t.name}` : "";
      // Menos visitas: hacían falta al menos 50 para que una caída del 40 % diga algo.
      if (c.antes.visitors >= 50 && c.ahora.visitors < c.antes.visitors * 0.6)
        a.push({ severity: "warning", storeId: t.id, title: `Las visitas han bajado un ${Math.round((1 - c.ahora.visitors / c.antes.visitors) * 100)} %${de}`,
          detail: `${c.ahora.visitors} visitantes en estos ${dias} días, frente a ${c.antes.visitors} en los ${dias} anteriores.` });
      // Menos conversión, con visitas parecidas: algo ha cambiado en la tienda (un precio, el pago, un producto agotado).
      const ahora = c.ahora.visitors >= 100 ? c.ahora.orders / c.ahora.visitors : null, previa = c.antes.visitors >= 100 && c.antes.orders >= 5 ? c.antes.orders / c.antes.visitors : null;
      if (ahora !== null && previa !== null && ahora < previa * 0.6)
        a.push({ severity: "warning", storeId: t.id, title: `Compra menos gente de la que entra${de}`,
          detail: `De cada 100 visitantes compran ${(ahora * 100).toFixed(1).replace(".", ",")}; en los ${dias} días anteriores compraban ${(previa * 100).toFixed(1).replace(".", ",")}. Mira si ha cambiado algo: un precio, una forma de pago o un producto agotado.` });
      // Una tienda publicada a la que no entra nadie.
      if (hastaHoy && dias >= 7 && t.status === "published" && c.ahora.visitors === 0 && c.antes.visitors > 0)
        a.push({ severity: "error", storeId: t.id, title: `No ha entrado nadie${de} en ${dias} días`, detail: "Antes sí entraba gente. Comprueba que la tienda se abre desde fuera y que su dirección sigue funcionando." });
    }
    // Productos que se miran mucho y no se venden.
    for (const p of productos.filter((x) => x.views >= 50 && x.units === 0).sort((x, y) => y.views - x.views).slice(0, 3))
      a.push({ severity: "info", storeId: p.storeId, title: `«${p.title}» se mira mucho y no se vende`, detail: `${p.views} visitas en ${dias} días y ninguna venta. Revisa el precio, las fotos, la descripción y si queda género.` });
    // Productos que se venden por menos de lo que cuestan.
    for (const p of productos.filter((x) => x.conCoste > 0 && x.coste > x.conCoste).slice(0, 3))
      a.push({ severity: "error", storeId: p.storeId, title: `«${p.title}» se vende por menos de lo que cuesta`,
        detail: `Vendido por ${dinero(p.conCoste).replace(".", ",")} sin IVA y con un coste de ${dinero(p.coste).replace(".", ",")}. Revisa el precio, el coste que tiene puesto o el descuento.` });
    // Sin coste puesto no hay margen que calcular.
    if (total.net > 0 && total.conCoste < total.net * 0.5)
      a.push(total.conCoste > 0
        ? { severity: "info", storeId: null, title: "Falta el coste de buena parte de lo vendido",
          detail: `Solo el ${Math.round((total.conCoste / total.net) * 100)} % de lo vendido tiene coste puesto, así que el margen que ves es de esa parte. El coste se pone en cada producto, junto al precio.` }
        : { severity: "info", storeId: null, title: "Lo vendido no tiene coste puesto",
          detail: "Sin saber lo que te cuesta cada producto no se puede calcular el margen. El coste se pone en cada producto, junto al precio." });
    // Más ventas: también merece saberse.
    if (antes.sales >= 100 && total.sales > antes.sales * 1.5)
      a.push({ severity: "info", storeId: null, title: `Las ventas han subido un ${Math.round((total.sales / antes.sales - 1) * 100)} %`, detail: `Respecto a los ${dias} días anteriores.` });
    const orden = { error: 0, warning: 1, info: 2 } as const;
    return a.sort((x, y) => orden[x.severity] - orden[y.severity]);
  }
}
