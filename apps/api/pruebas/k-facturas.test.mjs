// Facturas: datos fiscales, factura que sale sola al cobrar, rectificativas al devolver dinero, numeración y permisos. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario, entrarComo, rolDeSistema } from "./_ayuda.mjs";

let e, a, b;
const d = {};
const CLAVE = "una frase larga para entrar";
const ANIO = String(new Date().getFullYear());
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const CASA = { name: "Lucía Ortega", line1: "Calle Ancha, 12", city: "Valdepeñas", postalCode: "13300", country: "ES" };
const FISCALES = { legalName: "Mis Tiendas Online, S. L.", taxId: "b-1234567.4", line1: "Calle Real, 1", postalCode: "13240", city: "La Solana", region: "Ciudad Real", country: "ES" };
/** Un pedido de la tienda cobrado con el pago de prueba. */
const pedidoCobrado = async (cuerpo = {}) => {
  const p = await crear(a.nav, d.T + "/orders", { customerId: d.lucia, items: [{ variantId: d.M, quantity: 2 }], shippingAddress: CASA, ...cuerpo });
  await crear(a.nav, `${d.T}/orders/${p.id}/payments`, { paymentMethodId: d.prueba });
  return (await a.nav.get(`${d.T}/orders/${p.id}`)).datos;
};

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
  d.tienda = (await crear(a.nav, "/stores", { name: "Bici Sur Recambios", kind: "physical" })).id;
  d.T = "/stores/" + d.tienda;
  d.principal = (await a.nav.get(d.T + "/inventory")).datos.warehouses[0].id;
  d.M = (await crear(a.nav, d.T + "/products", { title: "Maillot Sierra Nevada", variant: { title: "M", sku: "MAI-M", price: { amount: "59.90" } } })).variants[0].id;
  d.guantes = (await crear(a.nav, d.T + "/products", { title: "Guantes de invierno", variant: { sku: "GUA-1", price: { amount: "19.95" } } })).variants[0].id;
  for (const v of [d.M, d.guantes]) await a.nav.post(d.T + "/inventory/adjustments", { variantId: v, warehouseId: d.principal, onHand: 50 });
  d.lucia = (await crear(a.nav, d.T + "/customers", { email: "lucia@ejemplo.es", firstName: "Lucía", lastName: "Ortega" })).id;
  d.prueba = (await a.nav.get(d.T + "/payment-methods")).datos.data.find((f) => f.provider === "prueba").id;
  d.envio = (await crear(a.nav, d.T + "/shipping-methods", { zoneId: (await crear(a.nav, d.T + "/shipping-zones", { name: "España", countries: ["ES"] })).id, name: "Envío estándar", price: "4.95" })).id;
});
after(() => e.cerrar());

test("sin datos fiscales el pedido se cobra igual, pero no sale factura; se dice qué falta y se emite a mano después", async () => {
  const p = await pedidoCobrado();
  d.primero = p.id;
  assert.deepEqual([p.paymentStatus, p.invoices, p.invoicing.ready, p.invoicing.missing], ["paid", [], false, ["la razón social", "el NIF", "la dirección", "el código postal", "la localidad", "el país"]]);
  let r = await a.nav.post(`${d.T}/orders/${p.id}/invoices`);
  assert.deepEqual([r.status, r.datos.title], [409, "Faltan los datos fiscales"]);
  assert.match(r.datos.detail, /razón social, el NIF/);
  for (const [malo, campo] of [[{ ...FISCALES, taxId: "B12345675" }, "taxId"], [{ ...FISCALES, postalCode: "1324" }, "postalCode"], [{ ...FISCALES, legalName: "" }, "legalName"], [{ ...FISCALES, country: "ZZ" }, "country"]]) {
    r = await a.nav.patch("/organizations/current", { billing: malo });
    assert.equal(r.status, 422, JSON.stringify(malo));
    assert.equal(r.datos.errors[0].field, "billing." + campo, JSON.stringify(r.datos.errors));
  }
  assert.equal((await a.nav.patch("/organizations/current", { billing: { ...FISCALES, taxId: "X1234567L", country: "PT", postalCode: "1000-001" } })).status, 200, "fuera de España el NIF y el código postal no se comprueban");
  r = await a.nav.patch("/organizations/current", { billing: FISCALES });
  assert.equal(r.status, 200, r.texto);
  assert.equal(r.datos.billing.taxId, "B12345674", "el NIF se guarda limpio y en mayúsculas");
  assert.equal((await a.nav.get("/organizations/current")).datos.billing.legalName, "Mis Tiendas Online, S. L.");
  assert.equal((await a.nav.get(`${d.T}/orders/${p.id}`)).datos.invoicing.ready, true);
  r = await a.nav.post(`${d.T}/orders/${p.id}/invoices`, undefined, { cabeceras: { "idempotency-key": "factura-del-1001" } });
  assert.equal(r.status, 201, r.texto);
  const f = r.datos;
  assert.deepEqual([f.kind, f.name, f.series, f.number, f.orderName, f.currency, f.subtotal, f.taxTotal, f.total, f.rectifiesName], ["invoice", `BSR-${ANIO}-0001`, `BSR-${ANIO}`, 1, "#1001", "EUR", "99.01", "20.79", "119.80", null]);
  assert.deepEqual([f.seller.legalName, f.seller.taxId, f.seller.storeName, f.seller.countryName], ["Mis Tiendas Online, S. L.", "B12345674", "Bici Sur Recambios", "España"]);
  assert.deepEqual([f.buyer.name, f.buyer.line1, f.buyer.postalCode, f.buyer.countryName, f.buyer.email], ["Lucía Ortega", "Calle Ancha, 12", "13300", "España", "lucia@ejemplo.es"]);
  assert.deepEqual(f.lines.map((l) => [l.description, l.sku, l.quantity, l.unitPrice, l.taxRate, l.base, l.tax, l.total]), [["Maillot Sierra Nevada · M", "MAI-M", 2, "59.90", "0.2100", "99.01", "20.79", "119.80"]]);
  assert.deepEqual(f.taxes, [{ rate: "0.2100", base: "99.01", tax: "20.79" }]);
  assert.equal((await a.nav.post(`${d.T}/orders/${p.id}/invoices`, undefined, { cabeceras: { "idempotency-key": "factura-del-1001" } })).datos.id, f.id, "repetir la petición devuelve la misma factura");
  r = await a.nav.post(`${d.T}/orders/${p.id}/invoices`);
  assert.deepEqual([r.status, r.datos.title], [409, "Ese pedido ya tiene factura"]);
  const sinCobrar = await crear(a.nav, d.T + "/orders", { email: "x@ejemplo.es", items: [{ variantId: d.guantes, quantity: 1 }] });
  assert.deepEqual([(await a.nav.post(`${d.T}/orders/${sinCobrar.id}/invoices`)).datos.title], ["Ese pedido no está cobrado"]);
  await a.nav.post(`${d.T}/orders/${sinCobrar.id}/cancel`, {});
  assert.equal((await a.nav.get(d.T + "/settings")).datos.billing.prefix, "BSR", "el prefijo sale de las iniciales de la tienda y se queda guardado");
});

test("con los datos fiscales puestos, la factura sale sola al cobrar, con el envío desglosado y los números seguidos", async () => {
  const p = await pedidoCobrado({ items: [{ variantId: d.M, quantity: 1, unitPrice: "50" }], shippingMethodId: d.envio });
  d.conEnvio = p.id;
  assert.deepEqual(p.invoices.map((x) => [x.kind, x.name, x.total]), [["invoice", `BSR-${ANIO}-0002`, "54.95"]]);
  const f = (await a.nav.get(`${d.T}/orders/${p.id}/invoices`)).datos.data[0];
  assert.deepEqual(f.lines.map((l) => [l.description, l.quantity, l.base, l.tax, l.total]), [["Maillot Sierra Nevada · M", 1, "41.32", "8.68", "50.00"], ["Gastos de envío: Envío estándar", 1, "4.09", "0.86", "4.95"]]);
  assert.deepEqual([f.subtotal, f.taxTotal, f.total], ["45.41", "9.54", p.total], "la factura suma lo mismo que el pedido");
  // Con productos de dos tipos de impuesto, el envío se reparte entre los dos.
  const reducido = (await a.nav.get(d.T + "/tax-classes")).datos.data.find((c) => c.name.includes("reducido")).id;
  const libro = (await crear(a.nav, d.T + "/products", { title: "Guía de rutas", taxClassId: reducido, variant: { price: { amount: "20" } } })).variants[0].id;
  await a.nav.post(d.T + "/inventory/adjustments", { variantId: libro, warehouseId: d.principal, onHand: 5 });
  const mixto = await pedidoCobrado({ items: [{ variantId: d.M, quantity: 1, unitPrice: "40" }, { variantId: libro, quantity: 1 }], shippingMethodId: d.envio });
  const g = (await a.nav.get(`${d.T}/orders/${mixto.id}/invoices`)).datos.data[0];
  assert.equal(g.name, `BSR-${ANIO}-0003`);
  assert.deepEqual(g.taxes.map((t) => t.rate), ["0.2100", "0.1000"]);
  assert.equal(g.lines.filter((l) => l.description.startsWith("Gastos de envío")).length, 2, "una línea de envío por cada tipo");
  assert.deepEqual([g.total, g.taxTotal], [mixto.total, mixto.taxTotal]);
  assert.equal(g.lines.reduce((n, l) => n + Math.round(Number(l.total) * 100), 0), Math.round(Number(mixto.total) * 100));
});

test("devolver el dinero emite una rectificativa: entera si se anula la venta, o de lo devuelto si vuelve género", async () => {
  // Antes de salir: se devuelve todo.
  const p = await pedidoCobrado();
  const pago = p.payments[0].id;
  assert.equal((await a.nav.post(`${d.T}/payments/${pago}/refunds`, { reason: "Lo ha pedido el cliente" })).status, 201);
  let facturas = (await a.nav.get(`${d.T}/orders/${p.id}/invoices`)).datos.data;
  assert.deepEqual(facturas.map((x) => [x.kind, x.name, x.total, x.rectifiesName, x.reason]), [["invoice", `BSR-${ANIO}-0004`, "119.80", null, null], ["credit_note", `R-BSR-${ANIO}-0001`, "-119.80", `BSR-${ANIO}-0004`, "Anulación de la venta: Lo ha pedido el cliente"]]);
  assert.deepEqual(facturas[1].lines.map((l) => [l.quantity, l.base, l.tax, l.total]), [[-2, "-99.01", "-20.79", "-119.80"]]);
  assert.deepEqual(facturas[1].taxes, [{ rate: "0.2100", base: "-99.01", tax: "-20.79" }]);
  // Después de salir: vuelve una unidad y se devuelve su importe, sin el envío.
  await a.nav.post(`${d.T}/orders/${d.conEnvio}/shipments`, {});
  const linea = (await a.nav.get(`${d.T}/orders/${d.conEnvio}`)).datos.items[0].id;
  assert.equal((await a.nav.post(`${d.T}/orders/${d.conEnvio}/returns`, { items: [{ orderItemId: linea, quantity: 1 }], reason: "Talla equivocada", refund: true })).status, 201);
  facturas = (await a.nav.get(`${d.T}/orders/${d.conEnvio}/invoices`)).datos.data;
  assert.deepEqual(facturas.map((x) => [x.kind, x.name, x.total, x.reason]), [["invoice", `BSR-${ANIO}-0002`, "54.95", null], ["credit_note", `R-BSR-${ANIO}-0002`, "-50.00", "Devolución de productos: Talla equivocada"]]);
  assert.deepEqual(facturas[1].lines.map((l) => [l.description, l.quantity, l.base, l.tax, l.total]), [["Maillot Sierra Nevada · M", -1, "-41.32", "-8.68", "-50.00"]]);
  // Devolver género sin devolver dinero no emite rectificativa.
  await a.nav.post(`${d.T}/orders/${d.primero}/shipments`, {});
  const otra = (await a.nav.get(`${d.T}/orders/${d.primero}`)).datos.items[0].id;
  await a.nav.post(`${d.T}/orders/${d.primero}/returns`, { items: [{ orderItemId: otra, quantity: 1 }], refund: false });
  assert.equal((await a.nav.get(`${d.T}/orders/${d.primero}/invoices`)).datos.data.length, 1);
  const lista = (await a.nav.get(d.T + "/invoices")).datos.data;
  assert.deepEqual(lista.map((x) => x.name), [`R-BSR-${ANIO}-0002`, `R-BSR-${ANIO}-0001`, `BSR-${ANIO}-0004`, `BSR-${ANIO}-0003`, `BSR-${ANIO}-0002`, `BSR-${ANIO}-0001`]);
  assert.deepEqual((await a.nav.get(d.T + "/invoices?kind=credit_note")).datos.data.map((x) => x.name), [`R-BSR-${ANIO}-0002`, `R-BSR-${ANIO}-0001`]);
  assert.equal((await a.nav.get(`${d.T}/invoices/${lista[0].id}`)).datos.name, `R-BSR-${ANIO}-0002`);
  assert.equal((await a.nav.get(`${d.T}/invoices/00000000-0000-4000-8000-000000000000`)).status, 404);
});

test("cada tienda lleva su prefijo, puede facturar con sus propios datos y las facturas ya emitidas no cambian", async () => {
  const otra = (await crear(a.nav, "/stores", { name: "Bici Sur Outlet", kind: "physical" })).id, O = "/stores/" + otra;
  let r = await a.nav.patch(O + "/settings", { billing: { prefix: "bsr" } });
  assert.deepEqual([r.status, r.datos.errors?.[0]?.message], [422, "Otra tienda ya usa el prefijo BSR"]);
  assert.equal((await a.nav.patch(O + "/settings", { billing: { prefix: "B S" } })).status, 422);
  r = await a.nav.patch(O + "/settings", { billing: { prefix: "out", own: { ...FISCALES, legalName: "Outlet del Pedal, S. L.", taxId: "12345678Z" } } });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.billing.prefix, r.datos.billing.own.taxId], ["OUT", "12345678Z"]);
  const v = (await crear(a.nav, O + "/products", { title: "Bidón", variant: { price: { amount: "9.90" } } })).variants[0].id;
  await a.nav.post(O + "/inventory/adjustments", { variantId: v, warehouseId: (await a.nav.get(O + "/inventory")).datos.warehouses[0].id, onHand: 5 });
  const p = await crear(a.nav, O + "/orders", { email: "x@ejemplo.es", items: [{ variantId: v, quantity: 1 }] });
  await crear(a.nav, `${O}/orders/${p.id}/payments`, { paymentMethodId: (await a.nav.get(O + "/payment-methods")).datos.data.find((f) => f.provider === "prueba").id });
  const f = (await a.nav.get(`${O}/orders/${p.id}/invoices`)).datos.data[0];
  assert.deepEqual([f.name, f.seller.legalName, f.seller.taxId, f.buyer.name, f.buyer.email], [`OUT-${ANIO}-0001`, "Outlet del Pedal, S. L.", "12345678Z", null, "x@ejemplo.es"], "cada tienda numera aparte, y sin dirección el comprador queda con su correo");
  assert.deepEqual([(await a.nav.patch(O + "/settings", { billing: { prefix: "OTRO" } })).datos.title], ["Esta tienda ya ha emitido facturas"]);
  assert.equal((await a.nav.patch(O + "/settings", { billing: { own: null } })).status, 200, "quitar sus datos propios sí se puede: las siguientes facturas saldrán con los de la organización");
  await a.nav.patch("/organizations/current", { billing: { ...FISCALES, legalName: "Nombre nuevo, S. L." } });
  assert.equal((await a.nav.get(`${O}/invoices/${f.id}`)).datos.seller.legalName, "Outlet del Pedal, S. L.", "una factura emitida conserva los datos con los que se emitió");
  assert.equal((await a.nav.get(`${d.T}/orders/${d.primero}/invoices`)).datos.data[0].seller.legalName, "Mis Tiendas Online, S. L.");
});

test("las facturas son de su organización; quien solo lee las ve pero no emite; nadie puede cambiarlas ni borrarlas", async () => {
  for (const ruta of [d.T + "/invoices", `${d.T}/orders/${d.primero}/invoices`]) assert.equal((await b.nav.get(ruta)).status, 404, ruta);
  assert.deepEqual((await b.nav.get("/organizations/current")).datos.billing, {}, "otra organización no ve los datos fiscales de esta");
  const i = await a.nav.post("/invitations", { email: "marta-facturas@ejemplo.es", roleId: await rolDeSistema(e, "lector") });
  await e.olvidarTopes();
  await new Navegador(e.base).post(`/auth/invitations/${i.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Marta Ruiz", password: CLAVE });
  const marta = await entrarComo(e, "marta-facturas@ejemplo.es", CLAVE);
  assert.equal((await marta.get(d.T + "/invoices")).status, 200);
  assert.equal((await marta.post(`${d.T}/orders/${d.primero}/invoices`)).status, 403);
  assert.equal((await marta.patch("/organizations/current", { billing: FISCALES })).status, 403);
  // La base de datos no deja tocar una factura emitida, aunque alguien lo intentara desde dentro.
  const factura = (await a.nav.get(d.T + "/invoices")).datos.data.at(-1).id;
  const app = new (await import("pg")).default.Client({ connectionString: e.urlApp });
  await app.connect();
  try {
    for (const orden of [`UPDATE invoices SET total = 0 WHERE id = '${factura}'`, `DELETE FROM invoices WHERE id = '${factura}'`]) {
      await app.query("BEGIN"); await app.query("SELECT set_config('app.organization_id', $1, true)", [a.org]);
      await assert.rejects(app.query(orden), /permission denied/, orden);
      await app.query("ROLLBACK");
    }
  } finally { await app.end(); }
  const registro = (await a.nav.get("/audit-logs?limit=50&action=factura.")).datos.data.map((x) => x.action);
  assert.deepEqual([registro.includes("factura.emitir"), registro.includes("factura.rectificar")], [true, true]);
});
