// La pantalla de inicio: lo vendido hoy y este mes (por lo cobrado, sin lo cancelado ni lo devuelto), comparado con el mes pasado
// a estas alturas; lo que hay que hacer (por preparar, por cobrar, pocas unidades) y los últimos pedidos. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, entrarComo, Navegador, organizacionConPropietario, rolDeSistema } from "./_ayuda.mjs";

let e, a, anonimo;
const d = {};
const CLAVE = "una-clave-larga-de-prueba-2026";
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const CASA = { name: "Lucía Martín Ortega", line1: "Calle Mayor, 3", city: "La Solana", postalCode: "13240", region: "Ciudad Real", country: "ES", phone: "600 000 000" };
const resumen = async (nav = a.nav) => ok(nav.get("/overview"));
/** Compra en la tienda una camiseta (20 € más 4,95 € de envío) y devuelve el pedido tal como lo ve el panel. */
async function comprar(forma, mas = {}) {
  await e.olvidarTopes();
  const token = (await crear(anonimo, d.E + "/carts")).token;
  await ok(anonimo.post(`${d.E}/carts/${token}/items`, { variantId: d.cam, quantity: 1 }));
  if (mas.tarjeta) await ok(anonimo.post(`${d.E}/carts/${token}/gift-card`, { code: mas.tarjeta }));
  const hecho = await ok(anonimo.post(`${d.E}/carts/${token}/checkout`, { email: mas.correo ?? "lucia@ejemplo.es", shippingAddress: CASA, shippingMethodId: d.envio, ...(forma ? { paymentMethodId: forma } : {}) }));
  const p = (await a.nav.get(d.T + "/orders")).datos.data.find((x) => x.number === hecho.order.number);
  return (await a.nav.get(`${d.T}/orders/${p.id}`)).datos;
}
const cobrar = async (pedido) => ok(a.nav.post(`${d.T}/payments/${pedido.payments[0].id}/capture`));
const una = (r) => { assert.equal(r.sales.length, 1, "una sola moneda"); return r.sales[0]; };

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  anonimo = new Navegador(e.base);
});
after(() => e.cerrar());

test("sin entrar no se ve; sin tiendas, todo a cero y sin inventar nada", async () => {
  assert.equal((await anonimo.get("/overview")).status, 401);
  const r = await resumen();
  assert.deepEqual([r.sales, r.stores, r.recentOrders, r.todo, r.ordersPlaced, r.byDay], [[], [], [], { toShip: 0, toCollect: 0, lowStock: 0 }, { today: 0, month: 0 }, null]);
  assert.match(r.today, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(typeof r.mailConfigured, "boolean");
});

test("una tienda recién creada y sin ventas sale con sus cifras a cero, en su moneda", async () => {
  d.tienda = (await crear(a.nav, "/stores", { name: "Bici Sur", kind: "physical", shipping: { price: "4,95", minDays: 2, maxDays: 4 } })).id;
  d.T = "/stores/" + d.tienda; d.E = "/storefront/" + d.tienda;
  d.camiseta = await crear(a.nav, d.T + "/products", { title: "Camiseta técnica", variant: { sku: "CAM-1", weightGrams: 200, price: { amount: "20" } } });
  d.cam = d.camiseta.variants[0].id;
  d.almacen = (await a.nav.get("/warehouses")).datos.data[0].id;
  await ok(a.nav.post(d.T + "/inventory/adjustments", { variantId: d.cam, warehouseId: d.almacen, onHand: 50 }));
  await ok(a.nav.patch(`${d.T}/products/${d.camiseta.id}`, { status: "active" }));
  const formas = (await a.nav.get(d.T + "/payment-methods")).datos.data;
  d.transferencia = formas.find((f) => f.provider === "transferencia").id;
  d.reembolso = formas.find((f) => f.provider === "contra_reembolso").id;
  await ok(a.nav.patch(`${d.T}/payment-methods/${d.transferencia}`, { isEnabled: true, config: { instructions: "Transfiere a ES00 0000 0000 0000 0000 0000." } }));
  await ok(a.nav.patch(`${d.T}/payment-methods/${d.reembolso}`, { isEnabled: true, config: { surcharge: "2" } }));
  d.envio = (await a.nav.get(d.T + "/shipping-methods")).datos.data[0].id;
  await ok(a.nav.patch("/organizations/current", { billing: { legalName: "Bici Sur, S. L.", taxId: "B12345674", line1: "Calle Ancha, 12", postalCode: "13300", city: "Valdepeñas", region: "Ciudad Real", country: "ES" } }));
  await ok(a.nav.patch(d.T + "/settings", { branding: { supportEmail: "hola@bicisur.es" } }));
  await ok(a.nav.post(d.T + "/publish"));
  const r = await resumen();
  assert.deepEqual(una(r), { currency: "EUR", today: "0.00", todayOrders: 0, month: "0.00", monthOrders: 0, previousMonthToDate: "0.00", average: null });
  assert.deepEqual(r.stores, [{ id: d.tienda, name: "Bici Sur", status: "published", currency: "EUR", monthSales: "0.00", monthOrders: 0, toShip: 0, toCollect: 0, lowStock: 0 }]);
  assert.equal(r.byDay.days.length, 30);
  assert.deepEqual([r.byDay.currency, r.byDay.days.at(-1)], ["EUR", { day: r.today, amount: "0.00" }]);
});

test("un pedido por transferencia espera cobro y no es venta; al cobrarlo es venta de hoy y pasa a «por preparar»", async () => {
  const p = await comprar(d.transferencia);
  let r = await resumen();
  assert.deepEqual([una(r).today, una(r).month, r.ordersPlaced, r.todo], ["0.00", "0.00", { today: 1, month: 1 }, { toShip: 0, toCollect: 1, lowStock: 0 }]);
  assert.deepEqual((await a.nav.get(d.T + "/orders?status=to_collect")).datos.data.map((x) => x.id), [p.id]);
  assert.deepEqual((await a.nav.get(d.T + "/orders?status=to_ship")).datos.data, []);
  await cobrar(p);
  r = await resumen();
  assert.deepEqual(una(r), { currency: "EUR", today: "24.95", todayOrders: 1, month: "24.95", monthOrders: 1, previousMonthToDate: "0.00", average: "24.95" });
  assert.deepEqual([r.todo, r.byDay.days.at(-1).amount, r.stores[0].monthSales, r.stores[0].toShip], [{ toShip: 1, toCollect: 0, lowStock: 0 }, "24.95", "24.95", 1]);
  assert.deepEqual((await a.nav.get(d.T + "/orders?status=to_ship")).datos.data.map((x) => x.id), [p.id]);
  assert.deepEqual((await a.nav.get(d.T + "/orders?status=to_collect")).datos.data, []);
  assert.deepEqual(r.recentOrders.map((x) => [x.number, x.storeName, x.customer, x.total, x.paymentStatus]), [[p.number, "Bici Sur", "Lucía Martín Ortega", "24.95", "paid"]]);
  d.primero = p;
});

test("contra reembolso: hay que prepararlo aunque no esté cobrado, y no es venta hasta que se cobra", async () => {
  const p = await comprar(d.reembolso);
  const r = await resumen();
  assert.deepEqual([una(r).month, r.todo.toShip, r.todo.toCollect, r.ordersPlaced.month], ["24.95", 2, 0, 2]);
  d.reembolsado = p;
});

test("lo que sale del almacén deja de estar por preparar; lo cancelado y devuelto no cuenta como venta", async () => {
  // El primero sale entero.
  const lineas = d.primero.items.map((l) => ({ orderItemId: l.id, quantity: l.quantity }));
  await ok(a.nav.post(`${d.T}/orders/${d.primero.id}/shipments`, { items: lineas, carrier: "Correos", trackingNumber: "PQ123" }));
  let r = await resumen();
  assert.equal(r.todo.toShip, 1, "queda el de contra reembolso");
  // Otro se cobra, se devuelve el dinero y se cancela: ni suma ni resta.
  const p = await comprar(d.transferencia, { correo: "arrepentido@ejemplo.es" });
  await cobrar(p);
  assert.equal(una(await resumen()).month, "49.90");
  await ok(a.nav.post(`${d.T}/payments/${p.payments[0].id}/refunds`, {}));
  await ok(a.nav.post(`${d.T}/orders/${p.id}/cancel`, {}));
  r = await resumen();
  assert.deepEqual([una(r).month, una(r).today, una(r).monthOrders, r.ordersPlaced.month, r.todo], ["24.95", "24.95", 1, 2, { toShip: 1, toCollect: 0, lowStock: 0 }]);
});

test("lo que paga una tarjeta regalo dada desde el panel no es dinero cobrado", async () => {
  const tarjeta = await crear(a.nav, d.T + "/gift-cards", { amount: "10" });
  const p = await comprar(d.transferencia, { tarjeta: tarjeta.code, correo: "regalo@ejemplo.es" });
  await cobrar(p);
  const r = await resumen();
  assert.deepEqual([una(r).month, una(r).monthOrders, una(r).average], ["39.90", 2, "19.95"], "24,95 € de antes más los 14,95 € que no pagó la tarjeta");
});

test("el mes pasado a estas alturas: cuenta lo cobrado hasta el mismo día y hora del mes pasado, no lo de después", async () => {
  const limites = `(SELECT (date_trunc('month', now() AT TIME ZONE 'Europe/Madrid') - interval '1 month') AT TIME ZONE 'Europe/Madrid' AS a, ((now() AT TIME ZONE 'Europe/Madrid') - interval '1 month') AT TIME ZONE 'Europe/Madrid' AS h) x`;
  const antes = await comprar(d.transferencia, { correo: "noviembre@ejemplo.es" }); await cobrar(antes);
  const despues = await comprar(d.transferencia, { correo: "tarde@ejemplo.es" }); await cobrar(despues);
  await e.raiz.query(`UPDATE orders SET paid_at = x.a + (x.h - x.a) / 2, placed_at = x.a + (x.h - x.a) / 2 FROM ${limites} WHERE id = $1`, [antes.id]);
  await e.raiz.query(`UPDATE orders SET paid_at = x.h + interval '1 minute', placed_at = x.h + interval '1 minute' FROM ${limites} WHERE id = $1`, [despues.id]);
  const r = await resumen();
  assert.deepEqual([una(r).month, una(r).previousMonthToDate, una(r).monthOrders, r.ordersPlaced.month], ["39.90", "24.95", 2, 3]);
});

test("pocas unidades: cuenta las variantes con aviso que ya están en ese número o por debajo", async () => {
  assert.equal((await resumen()).todo.lowStock, 0);
  await ok(a.nav.patch(`${d.T}/inventory/${d.cam}/threshold`, { lowStockThreshold: 100 }));
  const r = await resumen();
  assert.deepEqual([r.todo.lowStock, r.stores[0].lowStock], [1, 1]);
});

test("cada uno ve lo suyo: quien solo lleva otra tienda no ve estas ventas, y otra organización no ve nada", async () => {
  const otra = (await crear(a.nav, "/stores", { name: "Bici Sur Outlet", kind: "physical" })).id;
  const i = await a.nav.post("/invitations", { email: "solo-outlet@ejemplo.es", roleId: await rolDeSistema(e, "administrador"), storeId: otra });
  await e.olvidarTopes();
  await new Navegador(e.base).post(`/auth/invitations/${i.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Persona del outlet", password: CLAVE });
  const delOutlet = await resumen(await entrarComo(e, "solo-outlet@ejemplo.es", CLAVE));
  assert.deepEqual(delOutlet.stores.map((t) => t.name), ["Bici Sur Outlet"]);
  assert.deepEqual([una(delOutlet).month, delOutlet.recentOrders, delOutlet.todo], ["0.00", [], { toShip: 0, toCollect: 0, lowStock: 0 }]);
  // El dueño ve las dos, cada una con lo suyo.
  const r = await resumen();
  assert.deepEqual(r.stores.map((t) => [t.name, t.monthSales]), [["Bici Sur", "39.90"], ["Bici Sur Outlet", "0.00"]]);
  const b = await organizacionConPropietario(e, "Otra empresa");
  const deOtra = await resumen(b.nav);
  assert.deepEqual([deOtra.sales, deOtra.stores, deOtra.recentOrders], [[], [], []]);
});

test("los últimos pedidos dicen quién compró, y de quien pidió que se borraran sus datos no dicen nada", async () => {
  const marta = await crear(a.nav, d.T + "/customers", { email: "marta.ruiz@ejemplo.es", firstName: "Marta", lastName: "Ruiz Delgado" });
  const p = await crear(a.nav, d.T + "/orders", { customerId: marta.id, items: [{ variantId: d.cam, quantity: 1, unitPrice: "20" }] });
  let suyo = (await resumen()).recentOrders.find((x) => x.id === p.id);
  assert.deepEqual([suyo.customer, suyo.storeName, suyo.number], ["Marta Ruiz Delgado", "Bici Sur", p.number]);
  await ok(a.nav.post(`${d.T}/customers/${marta.id}/anonymize`));
  suyo = (await resumen()).recentOrders.find((x) => x.id === p.id);
  assert.equal(suyo.customer, null);
  assert.ok(!/marta|ruiz/i.test(JSON.stringify(suyo)), JSON.stringify(suyo));
});
