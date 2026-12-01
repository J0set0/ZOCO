// Descuentos y cupones: crearlos en el panel, ponerlos en el carrito, lo que se ahorra en cada línea con su impuesto, los límites
// de uso (también con dos compras a la vez), los automáticos, el envío gratis, y la factura con la base ya rebajada.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario } from "./_ayuda.mjs";

let e, a, b, anonimo;
const d = {};
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const FISCALES = { legalName: "Bici Sur, S. L.", taxId: "B12345674", line1: "Calle Ancha, 12", postalCode: "13300", city: "Valdepeñas", region: "Ciudad Real", country: "ES" };
const CASA = { name: "Lucía Martín Ortega", line1: "Calle Mayor, 3", city: "La Solana", postalCode: "13240", country: "ES" };
const C = (token) => `${d.E}/carts/${token}`;
async function carrito(lineas, cupon) {
  const t = (await ok(anonimo.post(d.E + "/carts"))).token;
  for (const [variantId, quantity] of lineas) await ok(anonimo.post(C(t) + "/items", { variantId, quantity }));
  await e.olvidarTopes(); // poner cupones y pagar tienen tope de intentos: aquí se hacen muchos seguidos a propósito
  if (cupon) await ok(anonimo.post(C(t) + "/coupon", { code: cupon }));
  return t;
}
const pagar = async (t, extra = {}) => { await e.olvidarTopes(); return anonimo.post(C(t) + "/checkout", { email: "lucia@ejemplo.es", shippingAddress: CASA, shippingMethodId: d.envio, paymentMethodId: d.transferencia, ...extra }); };

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Otra");
  anonimo = new Navegador(e.base);
  d.tienda = (await crear(a.nav, "/stores", { name: "Bici Sur", kind: "physical", shipping: { price: "4,95", freeOver: 200, minDays: 2, maxDays: 4 } })).id;
  d.T = "/stores/" + d.tienda; d.E = "/storefront/" + d.tienda;
  d.ropa = (await crear(a.nav, d.T + "/categories", { name: "Ropa" })).id;
  d.maillots = (await crear(a.nav, d.T + "/categories", { name: "Maillots", parentId: d.ropa })).id;
  const producto = async (title, sku, amount, categoryIds = []) => {
    const p = await crear(a.nav, d.T + "/products", { title, categoryIds, variant: { sku, trackInventory: false, price: { amount } } });
    await ok(a.nav.patch(`${d.T}/products/${p.id}`, { status: "active" }));
    return { id: p.id, v: p.variants[0].id };
  };
  d.camiseta = await producto("Camiseta técnica", "CAM-1", "20");
  d.maillot = await producto("Maillot de verano", "MAI-1", "45", [d.maillots]);
  d.guantes = await producto("Guantes cortos", "GUA-1", "15");
  const formas = (await a.nav.get(d.T + "/payment-methods")).datos.data;
  d.transferencia = formas.find((f) => f.provider === "transferencia").id;
  await ok(a.nav.patch(`${d.T}/payment-methods/${d.transferencia}`, { isEnabled: true }));
  d.envio = (await a.nav.get(d.T + "/shipping-methods")).datos.data[0].id;
  await ok(a.nav.patch("/organizations/current", { billing: FISCALES }));
  await ok(a.nav.patch(d.T + "/settings", { branding: { supportEmail: "hola@bicisur.es" } }));
  await ok(a.nav.post(d.T + "/publish"));
});
after(() => e.cerrar());

test("crear descuentos en el panel: lo que falta o no cuadra se dice en su campo", async () => {
  const mal = async (cuerpo, campo, mensaje) => {
    const r = await a.nav.post(d.T + "/discounts", cuerpo);
    assert.equal(r.status, 422, r.texto);
    const err = r.datos.errors.find((x) => x.field === campo);
    assert.ok(err, `${campo}: ${r.texto}`);
    if (mensaje) assert.equal(err.message, mensaje);
  };
  await mal({ name: "Sin código", kind: "percentage", percent: "10" }, "code", "Escribe el código del cupón, o haz que se aplique solo");
  await mal({ name: "Cero", kind: "percentage", percent: "0", code: "CERO" }, "percent", "Entre 1 y 100");
  await mal({ name: "Importe", kind: "fixed_amount", code: "SINIMPORTE" }, "amount");
  await mal({ name: "Código raro", kind: "percentage", percent: "10", code: "con espacios" }, "code");
  await mal({ name: "Fechas", kind: "free_shipping", code: "FECHAS", startsAt: "2027-01-10T00:00:00Z", endsAt: "2027-01-01T00:00:00Z" }, "endsAt", "Tiene que acabar después de empezar");
  await mal({ name: "Lleva 3", kind: "buy_x_get_y", code: "TRESXDOS", getQuantity: 1 }, "buyQuantity", "Escribe cuántas se pagan, por ejemplo 2");
  const ajena = (await crear(b.nav, "/stores", { name: "Ajena", kind: "physical" })).id;
  const suya = await crear(b.nav, `/stores/${ajena}/products`, { title: "Suyo", variant: { sku: "S-1", price: { amount: "1" } } });
  await mal({ name: "Ajeno", kind: "percentage", percent: "10", code: "AJENO", productIds: [suya.id] }, "productIds", "Algún producto no existe en esta tienda");
  const x = await crear(a.nav, d.T + "/discounts", { name: "Bienvenida", kind: "percentage", percent: "10", code: "bienvenida10" });
  assert.deepEqual([x.code, x.coupons.map((c) => c.code), x.percent, x.status, x.automatic], [undefined, ["BIENVENIDA10"], "10", "active", false]);
  await mal({ name: "Repetido", kind: "percentage", percent: "5", code: "Bienvenida10" }, "code", "Ese código ya lo usa otro cupón de esta tienda");
  d.bienvenida = x.id;
  // Pasar a «se aplica solo» apaga el cupón; volver a cupón pide un código.
  let y = await crear(a.nav, d.T + "/discounts", { name: "Cambia", kind: "free_shipping", code: "CAMBIA" });
  y = await ok(a.nav.patch(`${d.T}/discounts/${y.id}`, { automatic: true }));
  assert.deepEqual([y.automatic, y.coupons.map((c) => c.isEnabled)], [true, [false]]);
  assert.equal((await a.nav.patch(`${d.T}/discounts/${y.id}`, { automatic: false })).datos.errors[0].field, "code");
  y = await ok(a.nav.patch(`${d.T}/discounts/${y.id}`, { automatic: false, code: "cambia" }));
  assert.deepEqual([y.automatic, y.coupons.map((c) => [c.code, c.isEnabled])], [false, [["CAMBIA", true]]]);
  assert.equal((await a.nav.borrar(`${d.T}/discounts/${y.id}`)).status, 204);
  // Otra organización no los ve; quien no puede gestionar descuentos no los crea.
  assert.equal((await b.nav.get(d.T + "/discounts")).status, 404);
  assert.deepEqual((await ok(a.nav.get(d.T + "/discounts"))).data.map((x) => x.name), ["Bienvenida"]);
});

test("un cupón del 10 % en el carrito y en el pedido: cada línea rebajada, su impuesto recalculado, y la factura con la base ya rebajada", async () => {
  const t = await carrito([[d.camiseta.v, 2], [d.maillot.v, 1]]);
  let r = await anonimo.post(C(t) + "/coupon", { code: "NOEXISTE" });
  assert.deepEqual([r.status, r.datos.errors[0]], [422, { field: "code", message: "Ese código no existe en esta tienda" }]);
  let c = await ok(anonimo.post(C(t) + "/coupon", { code: "bienvenida10" }));
  assert.deepEqual([c.subtotal, c.discountTotal, c.total, c.discount, c.coupon, c.items.map((l) => l.discount)],
    ["85.00", "8.50", "76.50", { name: "Bienvenida", code: "BIENVENIDA10", amount: "8.50", freeShipping: false }, { code: "BIENVENIDA10", problem: null }, ["4.00", "4.50"]]);
  assert.equal(c.taxIncluded, "13.28", "el impuesto va sobre lo que se paga: 6,25 + 7,03");
  r = await pagar(t, { expectedTotal: "81.45" });
  assert.equal(r.status, 201, r.texto);
  const pedido = r.datos.order;
  assert.deepEqual([pedido.subtotal, pedido.discountTotal, pedido.shippingTotal, pedido.taxTotal, pedido.total, pedido.discount, pedido.items.map((l) => l.total)],
    ["85.00", "8.50", "4.95", "14.14", "81.45", { name: "Bienvenida", code: "BIENVENIDA10" }, ["40.00", "45.00"]]);
  const fila = (await e.raiz.query("SELECT o.discount_total::text AS d, o.total::text AS t, (SELECT array_agg(i.discount_amount::text || '/' || i.total::text || '/' || i.tax_amount::text ORDER BY i.created_at) FROM order_items i WHERE i.order_id = o.id) AS l FROM orders o WHERE o.store_id = $1", [d.tienda])).rows[0];
  assert.deepEqual(fila, { d: "8.50", t: "81.45", l: ["4.00/36.00/6.25", "4.50/40.50/7.03"] });
  const canje = (await e.raiz.query("SELECT amount::text AS a, (SELECT times_used FROM discounts WHERE id = $1) AS d, (SELECT times_used FROM coupons WHERE discount_id = $1) AS c FROM discount_redemptions WHERE discount_id = $1", [d.bienvenida])).rows;
  assert.deepEqual(canje, [{ a: "8.50", d: 1, c: 1 }]);
  const correo = e.correos.at(-1);
  assert.match(correo?.texto ?? "", /Descuento \(BIENVENIDA10\): −8,50 €/);
  // Cobrado, la factura lleva la base ya rebajada y dice cuánto se rebajó.
  const id = (await ok(a.nav.get(d.T + "/orders"))).data[0].id;
  const panel = await ok(a.nav.get(`${d.T}/orders/${id}`));
  assert.deepEqual([panel.discountTotal, panel.discount, panel.items.map((l) => l.discountAmount)], ["8.50", { id: d.bienvenida, name: "Bienvenida", code: "BIENVENIDA10", saved: "8.50" }, ["4.00", "4.50"]]);
  await ok(a.nav.post(`${d.T}/payments/${panel.payments[0].id}/capture`));
  const factura = (await ok(a.nav.get(`${d.T}/orders/${id}/invoices`))).data[0];
  assert.deepEqual(factura.lines.slice(0, 2).map((l) => [l.discount, l.base, l.tax, l.total]), [["4.00", "29.75", "6.25", "36.00"], ["4.50", "33.47", "7.03", "40.50"]]);
  assert.equal(factura.total, "81.45");
});

test("límites de uso: total y por cliente, también con dos compras a la vez; pausado o caducado no vale", async () => {
  await crear(a.nav, d.T + "/discounts", { name: "Solo uno", kind: "fixed_amount", amount: "5", code: "SOLOUNO", usageLimit: 1 });
  const [t1, t2] = [await carrito([[d.guantes.v, 1]], "SOLOUNO"), await carrito([[d.guantes.v, 1]], "SOLOUNO")];
  const [r1, r2] = await Promise.all([pagar(t1, { email: "uno@ejemplo.es" }), pagar(t2, { email: "dos@ejemplo.es" })]);
  assert.deepEqual([r1.status, r2.status].sort(), [201, 409], `${r1.texto} ${r2.texto}`);
  const perdio = r1.status === 409 ? r1 : r2;
  assert.deepEqual([perdio.datos.code, perdio.datos.errors[0].field], ["compra.descuento_no_vale", "coupon"]);
  let r = await anonimo.post(C(await carrito([[d.guantes.v, 1]])) + "/coupon", { code: "SOLOUNO" });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Ese cupón ya se ha usado todas las veces que se podía"]);
  // Una vez por cliente: el segundo pedido con el mismo correo no lo lleva.
  await crear(a.nav, d.T + "/discounts", { name: "Una vez", kind: "percentage", percent: "20", code: "UNAVEZ", usageLimitPerCustomer: 1 });
  assert.equal((await pagar(await carrito([[d.guantes.v, 1]], "UNAVEZ"), { email: "repite@ejemplo.es" })).status, 201);
  r = await pagar(await carrito([[d.guantes.v, 1]], "UNAVEZ"), { email: "Repite@Ejemplo.es" });
  assert.deepEqual([r.status, r.datos.errors[0].message], [409, "Ya has usado este descuento"]);
  // Pausado o fuera de fechas, se rechaza al ponerlo y, si ya estaba puesto, al pagar.
  const t = await carrito([[d.guantes.v, 1]], "BIENVENIDA10");
  await ok(a.nav.patch(`${d.T}/discounts/${d.bienvenida}`, { isEnabled: false }));
  const c = await ok(anonimo.get(C(t)));
  assert.deepEqual([c.discount, c.coupon, c.total], [null, { code: "BIENVENIDA10", problem: "Ese cupón no está activo" }, "15.00"]);
  r = await pagar(t);
  assert.deepEqual([r.status, r.datos.errors[0]], [422, { field: "coupon", message: "Ese cupón no está activo" }]);
  await ok(anonimo.borrar(C(t) + "/coupon"));
  assert.equal((await pagar(t)).status, 201, "quitado el cupón, se compra sin él");
  await ok(a.nav.patch(`${d.T}/discounts/${d.bienvenida}`, { isEnabled: true, endsAt: new Date(Date.now() - 60_000).toISOString(), startsAt: new Date(Date.now() - 3_600_000).toISOString() }));
  r = await anonimo.post(C(await carrito([[d.guantes.v, 1]])) + "/coupon", { code: "BIENVENIDA10" });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Ese cupón ha caducado"]);
});

test("automáticos: el que más ahorra, solo a su categoría (con sus subcategorías), con pedido mínimo; y envío gratis con cupón", async () => {
  await crear(a.nav, d.T + "/discounts", { name: "5 € en ropa", kind: "fixed_amount", amount: "5", automatic: true, categoryIds: [d.ropa], minOrderAmount: "50" });
  await crear(a.nav, d.T + "/discounts", { name: "3 % en todo", kind: "percentage", percent: "3", automatic: true });
  let c = await ok(anonimo.get(C(await carrito([[d.guantes.v, 1]]))));
  assert.deepEqual([c.discount?.name, c.discountTotal], ["3 % en todo", "0.45"], "sin llegar al mínimo de ropa, gana el del 3 %");
  c = await ok(anonimo.get(C(await carrito([[d.maillot.v, 1], [d.camiseta.v, 1]]))));
  assert.deepEqual([c.discount?.name, c.discountTotal, c.items.map((l) => l.discount)], ["5 € en ropa", "5.00", ["5.00", null]], "el maillot está en «Maillots», dentro de «Ropa»");
  // Un cupón de envío gratis: las formas de envío salen gratis y el pedido no cobra envío.
  await crear(a.nav, d.T + "/discounts", { name: "Portes gratis", kind: "free_shipping", code: "PORTESGRATIS" });
  const t = await carrito([[d.guantes.v, 1]], "portesgratis");
  c = await ok(anonimo.get(C(t)));
  assert.deepEqual([c.discount, c.discountTotal], [{ name: "Portes gratis", code: "PORTESGRATIS", amount: "0.00", freeShipping: true }, "0.00"], "el cupón manda sobre los automáticos");
  const formas = await ok(anonimo.get(C(t) + "/shipping-options?country=ES"));
  assert.deepEqual(formas.data.map((f) => [f.price, f.free]), [["0.00", true]]);
  const r = await pagar(t, { expectedTotal: "15.00" });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.order.shippingTotal, r.datos.order.total], ["0.00", "15.00"]);
  const canje = (await e.raiz.query("SELECT r.amount::text AS a FROM discount_redemptions r JOIN discounts d ON d.id = r.discount_id WHERE d.name = 'Portes gratis' AND d.store_id = $1", [d.tienda])).rows;
  assert.deepEqual(canje, [{ a: "4.95" }], "lo ahorrado es el envío");
  // Borrado, deja de aplicarse.
  const todos = (await ok(a.nav.get(d.T + "/discounts"))).data;
  for (const x of todos.filter((x) => x.automatic)) assert.equal((await a.nav.borrar(`${d.T}/discounts/${x.id}`)).status, 204);
  c = await ok(anonimo.get(C(await carrito([[d.guantes.v, 1]]))));
  assert.equal(c.discount, null);
});

test("lleva 3 y paga 2 con cupón: la más barata sale gratis en el carrito y en el pedido", async () => {
  const x = await crear(a.nav, d.T + "/discounts", { name: "3x2", kind: "buy_x_get_y", buyQuantity: 2, getQuantity: 1, code: "TRESXDOS" });
  assert.deepEqual([x.buyQuantity, x.getQuantity], [2, 1]);
  const t = await carrito([[d.camiseta.v, 2], [d.guantes.v, 1]], "tresxdos");
  const c = await ok(anonimo.get(C(t)));
  assert.deepEqual([c.discountTotal, c.total, c.items.map((l) => l.discount)], ["15.00", "40.00", [null, "15.00"]]);
  const r = await pagar(t, { expectedTotal: "44.95" });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.order.discountTotal, r.datos.order.total], ["15.00", "44.95"]);
  const sola = await ok(anonimo.get(C(await carrito([[d.camiseta.v, 2]], "TRESXDOS"))));
  assert.deepEqual([sola.discount, sola.coupon.problem], [null, "Lleva 3 y paga 2: añade 1 más de lo que entra"]);
});
