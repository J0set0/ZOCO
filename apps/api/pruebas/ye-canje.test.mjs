// Tarjetas regalo en la tienda: canjearlas al pagar (enteras o en parte), que el saldo vuelva al cancelar o devolver, y venderlas
// como producto (sin impuestos ni descuentos), con su código para quien las compra. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario } from "./_ayuda.mjs";

let e, a, anonimo;
const d = {};
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const FISCALES = { legalName: "Bici Sur, S. L.", taxId: "B12345674", line1: "Calle Ancha, 12", postalCode: "13300", city: "Valdepeñas", region: "Ciudad Real", country: "ES" };
const CASA = { name: "Lucía Martín Ortega", line1: "Calle Mayor, 3", city: "La Solana", postalCode: "13240", region: "Ciudad Real", country: "ES", phone: "600 000 000" };
const C = (token) => `${d.E}/carts/${token}`;
const tarjeta = (importe, mas = {}) => crear(a.nav, d.T + "/gift-cards", { amount: importe, ...mas });
const ficha = async (id) => (await a.nav.get(`${d.T}/gift-cards/${id}`)).datos;
/** Un carrito con una camiseta (20 €; con el envío, 24,95 €) y, si se da, una tarjeta regalo puesta. */
async function carrito(codigo, lineas = [{ variantId: d.cam, quantity: 1 }]) {
  const token = (await crear(anonimo, d.E + "/carts")).token;
  for (const l of lineas) await ok(anonimo.post(C(token) + "/items", l));
  if (codigo) await ok(anonimo.post(C(token) + "/gift-card", { code: codigo }));
  return token;
}
const compra = (mas = {}) => ({ email: "lucia@ejemplo.es", shippingAddress: CASA, shippingMethodId: d.envio, paymentMethodId: d.transferencia, ...mas });
/** El pedido en el panel, por su número. */
const enPanel = async (numero) => { const p = (await a.nav.get(d.T + "/orders")).datos.data.find((x) => x.number === numero); return (await a.nav.get(`${d.T}/orders/${p.id}`)).datos; };

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  anonimo = new Navegador(e.base);
  d.tienda = (await crear(a.nav, "/stores", { name: "Bici Sur", kind: "physical", shipping: { price: "4,95", minDays: 2, maxDays: 4 } })).id;
  d.T = "/stores/" + d.tienda; d.E = "/storefront/" + d.tienda;
  d.camiseta = await crear(a.nav, d.T + "/products", { title: "Camiseta técnica", variant: { sku: "CAM-1", weightGrams: 200, price: { amount: "20", costAmount: "8" } } });
  d.cam = d.camiseta.variants[0].id;
  const almacen = (await a.nav.get("/warehouses")).datos.data[0].id;
  await ok(a.nav.post(d.T + "/inventory/adjustments", { variantId: d.cam, warehouseId: almacen, onHand: 50 }));
  await ok(a.nav.patch(`${d.T}/products/${d.camiseta.id}`, { status: "active" }));
  const formas = (await a.nav.get(d.T + "/payment-methods")).datos.data;
  d.transferencia = formas.find((f) => f.provider === "transferencia").id;
  d.reembolso = formas.find((f) => f.provider === "contra_reembolso").id;
  await ok(a.nav.patch(`${d.T}/payment-methods/${d.transferencia}`, { isEnabled: true, config: { instructions: "Transfiere a ES00 0000 0000 0000 0000 0000." } }));
  await ok(a.nav.patch(`${d.T}/payment-methods/${d.reembolso}`, { isEnabled: true, config: { surcharge: "2" } }));
  d.envio = (await a.nav.get(d.T + "/shipping-methods")).datos.data[0].id;
  await ok(a.nav.patch("/organizations/current", { billing: FISCALES }));
  await ok(a.nav.patch(d.T + "/settings", { branding: { supportEmail: "hola@bicisur.es" } }));
  await ok(a.nav.post(d.T + "/publish"));
  await e.olvidarTopes();
});
after(() => e.cerrar());

test("poner una tarjeta regalo en el carrito: un código que no existe o una tarjeta que ya no vale se rechazan diciendo por qué", async () => {
  await e.olvidarTopes();
  const token = await carrito();
  let r = await anonimo.post(C(token) + "/gift-card", { code: "AAAA-BBBB-CCCC-DDDD" });
  assert.deepEqual([r.status, r.datos.errors], [422, [{ field: "code", message: "Ese código no es de ninguna tarjeta regalo de esta tienda" }]]);
  assert.equal((await anonimo.post(C(token) + "/gift-card", {})).status, 422);
  const anulada = await tarjeta("30");
  await ok(a.nav.post(`${d.T}/gift-cards/${anulada.id}/disable`));
  r = await anonimo.post(C(token) + "/gift-card", { code: anulada.code });
  assert.deepEqual(r.datos.errors, [{ field: "code", message: "Esa tarjeta regalo está anulada" }]);
  const caducada = await tarjeta("30", { expiresAt: new Date(Date.now() + 3600_000).toISOString() });
  await e.raiz.query("UPDATE gift_cards SET expires_at = now() - interval '1 minute' WHERE id=$1", [caducada.id]);
  assert.equal((await anonimo.post(C(token) + "/gift-card", { code: caducada.code })).datos.errors[0].message, "Esa tarjeta regalo ha caducado");

  // Una que vale: se escribe como se quiera (minúsculas, sin guiones, con espacios) y el carrito dice cuánto paga y cuánto queda.
  const buena = await tarjeta("15");
  r = await ok(anonimo.post(C(token) + "/gift-card", { code: ` ${buena.code.toLowerCase().replaceAll("-", " ")} ` }));
  assert.deepEqual(r.giftCard, { last4: buena.last4, balance: "15.00", applied: "15.00", notCovered: "0.00", problem: null });
  assert.deepEqual([r.total, r.amountDue], ["20.00", "5.00"]);
  assert.ok(!JSON.stringify(r).includes(buena.code.replaceAll("-", "")), "el carrito no devuelve el código");
  // Si después se anula, el carrito lo dice y no se puede pagar así.
  await ok(a.nav.post(`${d.T}/gift-cards/${buena.id}/disable`));
  r = (await anonimo.get(C(token))).datos;
  assert.deepEqual([r.giftCard.problem, r.giftCard.applied, r.amountDue], ["Esa tarjeta regalo está anulada", "0.00", "20.00"]);
  r = await anonimo.post(C(token) + "/checkout", compra());
  assert.deepEqual([r.status, r.datos.errors], [422, [{ field: "giftCard", message: "Esa tarjeta regalo está anulada" }]]);
  // Quitarla deja el carrito como estaba.
  r = await ok(anonimo.borrar(C(token) + "/gift-card"));
  assert.deepEqual([r.giftCard, r.amountDue], [null, "20.00"]);
  // La tarjeta de otra tienda no vale aquí.
  const otra = (await crear(a.nav, "/stores", { name: "Otra", kind: "physical" })).id;
  const ajena = await crear(a.nav, `/stores/${otra}/gift-cards`, { amount: "30" });
  assert.equal((await anonimo.post(C(token) + "/gift-card", { code: ajena.code })).datos.errors[0].message, "Ese código no es de ninguna tarjeta regalo de esta tienda");
});

test("la tarjeta paga una parte: se cobra por transferencia solo lo que falta, y el saldo baja al hacer el pedido", async () => {
  await e.olvidarTopes();
  const t = await tarjeta("15"), token = await carrito(t.code);
  // Lo que se ha visto en pantalla tiene que seguir siendo verdad.
  let r = await anonimo.post(C(token) + "/checkout", compra({ expectedDue: "5,00" }));
  assert.deepEqual([r.status, r.datos.code, r.datos.errors], [409, "compra.total_cambiado", [{ field: "expectedDue", message: "9.95" }]]);
  assert.equal((await ficha(t.id)).balance, "15.00", "el intento fallido no gasta nada");
  r = await anonimo.post(C(token) + "/checkout", compra({ expectedTotal: "24.95", expectedDue: "9.95" }));
  assert.equal(r.status, 201, r.texto);
  d.parcial = r.datos;
  const o = r.datos.order;
  assert.deepEqual([o.total, o.giftCard, o.amountDue, o.paymentStatus], ["24.95", { last4: t.last4, amount: "15.00" }, "9.95", "unpaid"]);
  assert.deepEqual([o.payment.provider, o.payment.status], ["transferencia", "pending"]);
  // La tarjeta se ha quedado sin saldo, con su movimiento.
  const f = await ficha(t.id);
  assert.deepEqual([f.balance, f.status], ["0.00", "used_up"]);
  assert.deepEqual(f.transactions.map((m) => [m.amount, m.note, m.order?.number ?? null]), [["-15.00", `Pedido #${o.number}`, o.number], ["15.00", "Saldo inicial", null]]);
  // En el panel: el cobro a la espera es de lo que falta, y el pedido dice lo que pagó la tarjeta.
  let p = await enPanel(o.number);
  assert.deepEqual([p.total, p.amountDue, p.giftCard, p.payments.map((g) => [g.provider, g.amount, g.status])], ["24.95", "9.95", { id: t.id, last4: t.last4, amount: "15.00", returned: "0.00" }, [["transferencia", "9.95", "pending"]]]);
  // El correo del pedido lo cuenta.
  const aviso = e.correos.find((m) => m.asunto === `Tu pedido ${o.name} en Bici Sur`);
  assert.match(aviso.texto, new RegExp(`Pagado con tu tarjeta regalo \\(termina en ${t.last4}\\): −15,00 €\\nQueda por pagar: 9,95 €`));
  // Llega la transferencia: el pedido queda cobrado, con su factura por el total (los impuestos van en lo comprado, no en la tarjeta).
  await ok(a.nav.post(`${d.T}/payments/${p.payments[0].id}/capture`));
  p = await enPanel(o.number);
  assert.deepEqual([p.paymentStatus, p.invoices.length, p.invoices[0].total], ["paid", 1, "24.95"]);
  d.parcialId = p.id; d.parcialTarjeta = t.id; d.parcialPago = p.payments[0].id;
});

test("devolver el dinero de un pedido pagado en parte con tarjeta: el cobro se devuelve y lo de la tarjeta vuelve a la tarjeta", async () => {
  await e.olvidarTopes();
  const r = await a.nav.post(`${d.T}/payments/${d.parcialPago}/refunds`, { reason: "No lo quiere" });
  assert.equal(r.status, 201, r.texto);
  const p = (await a.nav.get(`${d.T}/orders/${d.parcialId}`)).datos;
  assert.deepEqual([p.paymentStatus, p.giftCard.returned, p.payments[0].refunds.map((x) => x.amount)], ["refunded", "15.00", ["9.95"]]);
  const f = await ficha(d.parcialTarjeta);
  assert.deepEqual([f.balance, f.status, f.transactions[0].amount, f.transactions[0].note], ["15.00", "active", "15.00", `Dinero devuelto del pedido ${p.name}`]);
});

test("cancelar un pedido sin cobrar devuelve a la tarjeta lo que había pagado", async () => {
  await e.olvidarTopes();
  const t = await tarjeta("10"), token = await carrito(t.code);
  const { order } = await ok(anonimo.post(C(token) + "/checkout", compra()));
  assert.deepEqual([order.giftCard.amount, order.amountDue, (await ficha(t.id)).balance], ["10.00", "14.95", "0.00"]);
  const p = await enPanel(order.number);
  assert.equal((await a.nav.post(`${d.T}/orders/${p.id}/cancel`, { reason: "Se ha arrepentido" })).status, 200);
  const f = await ficha(t.id);
  assert.deepEqual([f.balance, f.status], ["10.00", "active"]);
  assert.deepEqual(f.transactions.map((m) => [m.amount, m.note]), [["10.00", `Pedido ${order.name} cancelado`], ["-10.00", `Pedido ${order.name}`], ["10.00", "Saldo inicial"]]);
  assert.equal((await enPanel(order.number)).giftCard.returned, "10.00");
});

test("la tarjeta lo paga todo: no hace falta forma de pago y el pedido queda cobrado al momento", async () => {
  await e.olvidarTopes();
  const t = await tarjeta("30");
  // Sin tarjeta puesta, la forma de pago sigue haciendo falta.
  let r = await anonimo.post(C(await carrito()) + "/checkout", compra({ paymentMethodId: undefined }));
  assert.deepEqual([r.status, r.datos.errors], [422, [{ field: "paymentMethodId", message: "Elige cómo quieres pagar" }]]);
  // Y con una tarjeta que no llega, también: se dice cuánto falta.
  const corta = await tarjeta("5");
  r = await anonimo.post(C(await carrito(corta.code)) + "/checkout", compra({ paymentMethodId: undefined }));
  assert.deepEqual([r.status, r.datos.errors], [422, [{ field: "paymentMethodId", message: "La tarjeta regalo no llega para todo: elige cómo pagar los 19,95 EUR que faltan" }]]);
  assert.equal((await ficha(corta.id)).balance, "5.00");

  const token = await carrito(t.code);
  r = await anonimo.post(C(token) + "/checkout", compra({ paymentMethodId: undefined, expectedDue: "0" }));
  assert.equal(r.status, 201, r.texto);
  const o = r.datos.order;
  assert.deepEqual([o.total, o.giftCard.amount, o.amountDue, o.paymentStatus, o.status, o.payment], ["24.95", "24.95", "0.00", "paid", "confirmed", null]);
  assert.equal((await ficha(t.id)).balance, "5.05");
  const p = await enPanel(o.number);
  assert.deepEqual([p.paymentStatus, p.payments, p.invoices.length, p.amountDue], ["paid", [], 1, "0.00"]);
  assert.match(e.correos.find((m) => m.asunto === `Tu pedido ${o.name} en Bici Sur`).texto, /No queda nada por pagar\./);
  // El mismo pedido visto por quien compra, con su enlace.
  const visto = (await anonimo.get(`${d.E}/orders/${r.datos.orderToken}`)).datos;
  assert.deepEqual([visto.giftCard, visto.amountDue, visto.payment], [{ last4: t.last4, amount: "24.95" }, "0.00", null]);
  // El panel no puede «cobrar» otra vez un pedido ya pagado por la tarjeta.
  assert.equal((await a.nav.post(`${d.T}/orders/${p.id}/payments`, { paymentMethodId: d.transferencia })).status, 409);

  // Devolverlo: como no hay otro cobro, todo vuelve a la tarjeta. Hacerlo dos veces no cambia nada.
  r = await a.nav.post(`${d.T}/orders/${p.id}/gift-card/refund`, { reason: "No lo quiere" });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.paymentStatus, r.datos.giftCard.returned, r.datos.invoices.length], ["refunded", "24.95", 2]);
  assert.equal((await a.nav.post(`${d.T}/orders/${p.id}/gift-card/refund`)).status, 200);
  const f = await ficha(t.id);
  assert.deepEqual([f.balance, f.transactions.length], ["30.00", 3]);
  // No vale para un pedido sin tarjeta, ni para uno con otro cobro.
  assert.equal((await a.nav.post(`${d.T}/orders/${d.parcialId}/gift-card/refund`)).status, 200, "el de antes ya estaba devuelto: no cambia nada");
  const sin = await ok(anonimo.post(C(await carrito()) + "/checkout", compra()));
  r = await a.nav.post(`${d.T}/orders/${(await enPanel(sin.order.number)).id}/gift-card/refund`);
  assert.deepEqual([r.status, r.datos.title], [409, "Ese pedido no se pagó con una tarjeta regalo"]);
});

test("dos compras a la vez con la misma tarjeta no gastan el mismo saldo", async () => {
  await e.olvidarTopes();
  const t = await tarjeta("30"), [x, y] = [await carrito(t.code), await carrito(t.code)];
  const [r1, r2] = await Promise.all([anonimo.post(C(x) + "/checkout", compra()), anonimo.post(C(y) + "/checkout", compra({ email: "paco@ejemplo.es" }))]);
  assert.deepEqual([r1.status, r2.status], [201, 201], r1.texto + r2.texto);
  const pagado = [r1, r2].map((r) => Number(r.datos.order.giftCard?.amount ?? 0)).sort((m, n) => m - n);
  assert.deepEqual(pagado, [5.05, 24.95], "una se lleva el pedido entero y la otra lo que quedaba");
  assert.equal((await ficha(t.id)).balance, "0.00");
});

test("devolución de género ya entregado: el dinero vuelve primero a la tarjeta y el resto al cobro", async () => {
  await e.olvidarTopes();
  const t = await tarjeta("10"), token = await carrito(t.code, [{ variantId: d.cam, quantity: 2 }]);
  const { order } = await ok(anonimo.post(C(token) + "/checkout", compra()));
  assert.deepEqual([order.total, order.giftCard.amount, order.amountDue], ["44.95", "10.00", "34.95"]);
  let p = await enPanel(order.number);
  await ok(a.nav.post(`${d.T}/payments/${p.payments[0].id}/capture`));
  await ok(a.nav.post(`${d.T}/orders/${p.id}/shipments`, { carrier: "Correos" }));
  // Vuelve una camiseta (20 €): 10 a la tarjeta y 10 al cobro.
  let r = await a.nav.post(`${d.T}/orders/${p.id}/returns`, { items: [{ orderItemId: p.items[0].id, quantity: 1 }], refund: true, reason: "Talla" });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.paymentStatus, r.datos.returns[0].refunded, r.datos.giftCard.returned, r.datos.payments[0].refunds.map((x) => x.amount)], ["partially_refunded", "20.00", "10.00", ["10.00"]]);
  assert.deepEqual([(await ficha(t.id)).balance, (await ficha(t.id)).transactions[0].note], ["10.00", `Devolución del pedido ${order.name}`]);
  // Vuelve la otra: ya no queda nada en la tarjeta, todo va al cobro. Los gastos de envío no se devuelven.
  r = await a.nav.post(`${d.T}/orders/${p.id}/returns`, { items: [{ orderItemId: p.items[0].id, quantity: 1 }], refund: true });
  assert.deepEqual([r.datos.returns[1].refunded, r.datos.payments[0].refunds.map((x) => x.amount), r.datos.paymentStatus], ["20.00", ["10.00", "20.00"], "partially_refunded"]);
  assert.equal((await ficha(t.id)).balance, "10.00");
});

test("un producto «tarjeta regalo»: ni se envía ni lleva impuestos al venderse, y eso no se puede cambiar", async () => {
  await e.olvidarTopes();
  let r = await a.nav.post(d.T + "/products", { title: "Tarjeta regalo", isGiftCard: true, delivery: "shipped" });
  assert.deepEqual([r.status, r.datos.errors[0].field], [422, "delivery"]);
  const impuesto = d.camiseta.taxClassId;
  assert.ok(impuesto, "la camiseta lleva el IVA general");
  r = await a.nav.post(d.T + "/products", { title: "Tarjeta regalo", isGiftCard: true, taxClassId: impuesto });
  assert.deepEqual([r.status, r.datos.errors[0].field], [422, "taxClassId"]);
  // Vale aunque la tienda sea solo de productos que se envían.
  const p = await crear(a.nav, d.T + "/products", { title: "Tarjeta regalo", isGiftCard: true, description: "Para regalar lo que quiera.", variant: { title: "25 €", price: { amount: "25" } } });
  assert.deepEqual([p.isGiftCard, p.delivery, p.taxClassId, p.variants[0].trackInventory], [true, "download", null, false]);
  d.regalo = p.id; d.regalo25 = p.variants[0].id;
  d.regalo50 = (await crear(a.nav, `${d.T}/products/${p.id}/variants`, { title: "50 €", price: { amount: "50" } })).id;
  for (const cambio of [{ taxClassId: impuesto }, { delivery: "shipped" }]) assert.equal((await a.nav.patch(`${d.T}/products/${p.id}`, cambio)).status, 422);
  await ok(a.nav.patch(`${d.T}/products/${p.id}`, { status: "active" }));
  // No puede ir dentro de un pack.
  const pack = await crear(a.nav, d.T + "/products", { title: "Pack regalo", variant: { price: { amount: "40" } } });
  r = await a.nav.put(`${d.T}/products/${pack.id}/bundle`, { items: [{ variantId: d.regalo25, quantity: 1 }, { variantId: d.cam, quantity: 1 }] });
  assert.equal(r.status, 422, r.texto);
  // En la tienda se ve como tarjeta regalo, a su precio tal cual.
  const visto = (await anonimo.get(`${d.E}/products/${p.slug}`)).datos;
  assert.deepEqual([visto.giftCard, visto.taxRate, visto.variants.map((v) => v.price)], [true, "0.0000", ["25.00", "50.00"]]);
  // Copiarla da otra tarjeta regalo.
  assert.equal((await crear(a.nav, `${d.T}/products/${p.id}/duplicate`, {})).isGiftCard, true);
});

test("comprar una tarjeta regalo: ni descuentos ni otra tarjeta la pagan, y al cobrarse el pedido llega su código", async () => {
  await e.olvidarTopes();
  await crear(a.nav, d.T + "/discounts", { name: "Rebajas", kind: "percentage", percent: "10", automatic: true });
  const paga = await tarjeta("100");
  const token = await carrito(paga.code, [{ variantId: d.cam, quantity: 1 }, { variantId: d.regalo25, quantity: 2 }]);
  let c = (await anonimo.get(C(token))).datos;
  // El 10 % rebaja solo la camiseta; la tarjeta puesta paga solo la camiseta.
  assert.deepEqual([c.subtotal, c.discountTotal, c.total], ["70.00", "2.00", "68.00"]);
  assert.deepEqual([c.giftCard.applied, c.giftCard.notCovered, c.amountDue], ["18.00", "50.00", "50.00"]);
  assert.deepEqual(c.items.map((l) => [l.giftCard, l.discount]), [[false, "2.00"], [true, null]]);
  const antes = e.correos.length;
  const r = await anonimo.post(C(token) + "/checkout", compra({ expectedTotal: "72.95", expectedDue: "50.00" }));
  assert.equal(r.status, 201, r.texto);
  const o = r.datos.order;
  // La tarjeta paga la camiseta y el envío (22,95 €); las dos tarjetas regalo (50 €) se pagan por transferencia.
  assert.deepEqual([o.total, o.giftCard.amount, o.amountDue, o.giftCards], ["72.95", "22.95", "50.00", []]);
  assert.equal((await ficha(paga.id)).balance, "77.05");
  let p = await enPanel(o.number);
  assert.deepEqual(p.items.map((l) => [l.productTitle, l.taxRate, l.discountAmount]), [["Camiseta técnica", "0.2100", "2.00"], ["Tarjeta regalo", "0.0000", "0.00"]]);
  assert.equal((await a.nav.get(d.T + "/gift-cards")).datos.data.filter((x) => x.note?.startsWith("Comprada")).length, 0, "sin cobrar no hay tarjetas");
  // Llega el dinero: salen dos tarjetas de 25 €, a nombre de quien compra, y su código está en el pedido y en el correo.
  await ok(a.nav.post(`${d.T}/payments/${p.payments[0].id}/capture`));
  const visto = (await anonimo.get(`${d.E}/orders/${r.datos.orderToken}`)).datos;
  assert.equal(visto.giftCards.length, 2);
  for (const g of visto.giftCards) { assert.match(g.code, /^[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){3}$/); assert.deepEqual([g.amount, g.balance, g.status, g.last4], ["25.00", "25.00", "active", g.code.slice(-4)]); }
  assert.notEqual(visto.giftCards[0].code, visto.giftCards[1].code);
  const nuevas = (await a.nav.get(d.T + "/gift-cards")).datos.data.filter((x) => x.note === `Comprada en el pedido ${o.name}`);
  assert.deepEqual(nuevas.map((x) => [x.initialAmount, x.customer?.email]), [["25.00", "lucia@ejemplo.es"], ["25.00", "lucia@ejemplo.es"]]);
  // En la base de datos el código no está a la vista: va cifrado.
  const filas = JSON.stringify((await e.raiz.query("SELECT * FROM gift_cards WHERE note = $1", [`Comprada en el pedido ${o.name}`])).rows);
  for (const g of visto.giftCards) assert.ok(!filas.includes(g.code) && !filas.includes(g.code.replaceAll("-", "")));
  // El correo de «pago recibido» sale en el barrido de cada minuto: aquí se le llama a mano.
  const { CarritoServicio } = await import("../dist/escaparate/carrito.servicio.js");
  await e.api.get(CarritoServicio).avisarCobros();
  const avisos = e.correos.slice(antes).filter((m) => m.asunto.startsWith("Pago recibido")), cobro = avisos.find((m) => m.asunto.includes(o.name));
  // De los pedidos que una tarjeta pagó enteros no se avisa: no ha llegado ningún pago.
  assert.ok(avisos.every((m) => !/: 0,00 €/.test(m.texto)), "ningún aviso de 0 €");
  assert.ok(cobro, "sale el correo del pago");
  for (const g of visto.giftCards) assert.ok(cobro.texto.includes(g.code), "con los códigos");
  assert.ok(!cobro.texto.includes("descargar"), "y sin hablar de descargas");
  assert.match(cobro.texto, /Hemos recibido el pago de tu pedido #\d+ en Bici Sur: 50,00 €/);
  // La factura: la camiseta con su IVA y las tarjetas sin él.
  p = await enPanel(o.number);
  assert.deepEqual([p.invoices.length, p.invoices[0].total], [1, "72.95"]);
  d.venta = { id: p.id, pago: p.payments[0].id, codigos: visto.giftCards.map((g) => g.code), token: r.datos.orderToken, paga: paga.id };
});

test("la tarjeta comprada sirve para pagar; y un pedido que vendió tarjetas ya usadas no se puede devolver entero", async () => {
  await e.olvidarTopes();
  const token = await carrito(d.venta.codigos[0]);
  const { order } = await ok(anonimo.post(C(token) + "/checkout", compra()));
  // 20 − 2 de las rebajas + 4,95 de envío: la tarjeta de 25 € lo paga todo.
  assert.deepEqual([order.giftCard.amount, order.amountDue, order.paymentStatus], ["22.95", "0.00", "paid"]);
  // Devolver el cobro de la venta: una de sus tarjetas ya se ha gastado.
  let r = await a.nav.post(`${d.T}/payments/${d.venta.pago}/refunds`);
  assert.deepEqual([r.status, r.datos.title], [409, "Una tarjeta regalo de este pedido ya se ha usado"]);
  assert.equal((await a.nav.get(`${d.T}/orders/${d.venta.id}`)).datos.paymentStatus, "paid", "no se ha devuelto nada");
});

test("devolver un pedido que vendió tarjetas sin usar: las tarjetas dejan de valer", async () => {
  await e.olvidarTopes();
  const token = await carrito(null, [{ variantId: d.regalo50, quantity: 1 }]);
  // Una tarjeta regalo sola no necesita dirección ni envío.
  const r = await anonimo.post(C(token) + "/checkout", { email: "lucia@ejemplo.es", paymentMethodId: d.transferencia, billingAddress: CASA });
  assert.equal(r.status, 201, r.texto);
  const p = await enPanel(r.datos.order.number);
  await ok(a.nav.post(`${d.T}/payments/${p.payments[0].id}/capture`));
  const [g] = (await anonimo.get(`${d.E}/orders/${r.datos.orderToken}`)).datos.giftCards;
  assert.deepEqual([g.amount, g.status], ["50.00", "active"]);
  assert.equal((await a.nav.post(`${d.T}/payments/${p.payments[0].id}/refunds`, { reason: "Se equivocó" })).status, 201);
  const [despues] = (await anonimo.get(`${d.E}/orders/${r.datos.orderToken}`)).datos.giftCards ?? [];
  // Devuelto el pedido, la página ya no enseña códigos; y el código ya no vale.
  assert.equal(despues, undefined);
  const otro = await carrito();
  assert.equal((await anonimo.post(C(otro) + "/gift-card", { code: g.code })).datos.errors[0].message, "Esa tarjeta regalo está anulada");
});

test("contra reembolso con tarjeta: el recargo solo se cobra si queda algo por pagar al recibirlo", async () => {
  await e.olvidarTopes();
  const t = await tarjeta("10"), token = await carrito(t.code);
  const { order } = await ok(anonimo.post(C(token) + "/checkout", compra({ paymentMethodId: d.reembolso })));
  // 20 − 2 (rebajas) + 4,95 de envío + 2 de recargo = 24,95; la tarjeta paga 10.
  assert.deepEqual([order.total, order.giftCard.amount, order.amountDue, order.payment.provider], ["24.95", "10.00", "14.95", "contra_reembolso"]);
});
