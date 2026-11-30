// Envíos por partes: un pedido sale en varios paquetes, cada uno con lo suyo y su seguimiento. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, organizacionConPropietario } from "./_ayuda.mjs";

let e, a, b;
const d = {};
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const hay = async (variante) => { const l = (await a.nav.get(`${d.T}/inventory?limit=100`)).datos.data.find((x) => x.id === variante); return [l.onHand, l.reserved, l.available]; };
const CASA = { name: "Lucía Ortega", line1: "Calle Ancha, 12", city: "Valdepeñas", postalCode: "13300", country: "ES" };

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
  d.T = "/stores/" + (await crear(a.nav, "/stores", { name: "Bici Sur", kind: "physical" })).id;
  const almacen = (await a.nav.get("/warehouses")).datos.data[0].id;
  d.M = (await crear(a.nav, d.T + "/products", { title: "Maillot Sierra Nevada", variant: { title: "M", sku: "MAI-M", price: { amount: "59.90" } } })).variants[0].id;
  d.guantes = (await crear(a.nav, d.T + "/products", { title: "Guantes de invierno", variant: { sku: "GUA-1", price: { amount: "19.95" } } })).variants[0].id;
  for (const [v, n] of [[d.M, 10], [d.guantes, 10]]) await a.nav.post(d.T + "/inventory/adjustments", { variantId: v, warehouseId: almacen, onHand: n });
  d.prueba = (await a.nav.get(d.T + "/payment-methods")).datos.data.find((f) => f.provider === "prueba").id;
});
after(() => e.cerrar());

test("un pedido sale por partes: cada paquete con lo suyo, las unidades salen del almacén según salen y el pedido sabe lo que falta", async () => {
  const p = await crear(a.nav, d.T + "/orders", { email: "lucia@ejemplo.es", items: [{ variantId: d.M, quantity: 3 }, { variantId: d.guantes, quantity: 2 }], shippingAddress: CASA });
  d.p = p.id; d.O = `${d.T}/orders/${p.id}`;
  const [M, G] = p.items;
  d.lineaM = M.id;
  await crear(a.nav, d.O + "/payments", { paymentMethodId: d.prueba });
  let r = await a.nav.post(d.O + "/shipments", { carrier: "Correos", trackingNumber: "PK1", items: [{ orderItemId: M.id, quantity: 1 }] });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.status, r.datos.fulfillmentStatus, r.datos.items.map((l) => l.shipped)], ["confirmed", "partially_fulfilled", [1, 0]]);
  assert.deepEqual(r.datos.shipments.map((s) => [s.carrier, s.trackingNumber, s.status, s.items.map((i) => [i.orderItemId, i.quantity])]), [["Correos", "PK1", "shipped", [[M.id, 1]]]]);
  assert.deepEqual(await hay(d.M), [9, 2, 7], "sale 1 maillot: deja de estar apartado y sale del almacén; los otros 2 siguen apartados");
  assert.deepEqual(await hay(d.guantes), [10, 2, 8]);
  for (const [malo, campo, mensaje] of [[{ items: [{ orderItemId: M.id, quantity: 3 }] }, "items.0.quantity", "De «Maillot Sierra Nevada · M» solo faltan 2 por salir"],
    [{ items: [{ orderItemId: G.id, quantity: 1 }, { orderItemId: G.id, quantity: 1 }] }, "items", "Hay una línea repetida"], [{ items: [] }, "items", "Di qué sale en este envío"],
    [{ items: [{ orderItemId: "00000000-0000-4000-8000-000000000000", quantity: 1 }] }, "items.0.orderItemId", "Esa línea no es de este pedido"]]) {
    r = await a.nav.post(d.O + "/shipments", malo);
    assert.deepEqual([r.status, r.datos.errors?.[0]?.field, r.datos.errors?.[0]?.message], [422, campo, mensaje], JSON.stringify(malo));
  }
  // Solo se devuelve lo que ya ha salido.
  r = await a.nav.post(d.O + "/returns", { items: [{ orderItemId: M.id, quantity: 2 }], refund: false });
  assert.deepEqual([r.status, r.datos.errors?.[0]?.message], [422, "De «Maillot Sierra Nevada · M» solo ha salido 1 unidad que se pueda devolver"]);
  r = await a.nav.post(d.O + "/returns", { items: [{ orderItemId: G.id, quantity: 1 }], refund: false });
  assert.deepEqual([r.status, r.datos.errors?.[0]?.message], [422, "De «Guantes de invierno» todavía no ha salido nada"]);
  // Cancelar ya no: una parte ha salido.
  assert.equal((await a.nav.post(d.O + "/cancel", {})).status, 409);
  // El resto, sin decir qué: sale todo lo que faltaba y el pedido, cobrado, queda completado.
  r = await a.nav.post(d.O + "/shipments", { carrier: "SEUR", trackingNumber: "S2" });
  assert.deepEqual([r.datos.status, r.datos.fulfillmentStatus, r.datos.items.map((l) => l.shipped)], ["completed", "fulfilled", [3, 2]]);
  assert.deepEqual(r.datos.shipments.map((s) => s.items.map((i) => i.quantity)), [[1], [2, 2]]);
  assert.deepEqual([await hay(d.M), await hay(d.guantes)], [[7, 0, 7], [8, 0, 8]]);
  r = await a.nav.post(d.O + "/shipments", {});
  assert.deepEqual([r.status, r.datos.title], [409, "Ese pedido ya ha salido entero"]);
  const h = (await a.nav.get(d.O + "/history")).datos.data.map((x) => [x.toStatus, x.note]);
  assert.deepEqual(h.slice(-3), [["partially_fulfilled", "1 unidad de 5 · Correos · seguimiento PK1"], ["fulfilled", "SEUR · seguimiento S2"], ["completed", null]]);
  d.envios = r.datos ? (await a.nav.get(d.O)).datos.shipments.map((s) => s.id) : [];
});

test("cada paquete se sigue por su cuenta: en camino, entregado o sin poder entregar, y su seguimiento se puede corregir", async () => {
  const [uno, dos] = d.envios;
  let r = await a.nav.patch(`${d.O}/shipments/${uno}`, { status: "in_transit", trackingUrl: "https://correos.es/seguimiento/PK1" });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.shipments[0].status, r.datos.shipments[0].trackingUrl], ["in_transit", "https://correos.es/seguimiento/PK1"]);
  r = await a.nav.patch(`${d.O}/shipments/${uno}`, { status: "delivered" });
  assert.deepEqual([r.datos.shipments[0].status, Boolean(r.datos.shipments[0].deliveredAt)], ["delivered", true]);
  r = await a.nav.patch(`${d.O}/shipments/${uno}`, { status: "in_transit" });
  assert.deepEqual([r.status, r.datos.title], [409, "Ese envío ya se entregó"]);
  r = await a.nav.patch(`${d.O}/shipments/${dos}`, { trackingUrl: "correos" });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Escribe una dirección completa, que empiece por https://"]);
  r = await a.nav.patch(`${d.O}/shipments/${dos}`, {});
  assert.equal(r.status, 422);
  r = await a.nav.patch(`${d.O}/shipments/${dos}`, { status: "failed" });
  assert.equal(r.datos.shipments[1].status, "failed");
  const pasos = (await a.nav.get(d.O + "/history")).datos.data.map((x) => [x.toStatus, x.note]);
  assert.deepEqual(pasos.slice(-3), [["shipment_in_transit", "Correos · seguimiento PK1"], ["shipment_delivered", "Correos · seguimiento PK1"], ["shipment_failed", "SEUR · seguimiento S2"]]);
  assert.equal((await b.nav.patch(`${d.O}/shipments/${uno}`, { status: "delivered" })).status, 404, "otra organización no toca los envíos");
  // Devolver lo ya salido sigue funcionando como antes.
  r = await a.nav.post(d.O + "/returns", { items: [{ orderItemId: d.lineaM, quantity: 1 }], refund: false });
  assert.equal(r.status, 201, r.texto);
});

test("un pedido de una sola cosa sigue saliendo de una vez, como siempre", async () => {
  const p = await crear(a.nav, d.T + "/orders", { email: "x@ejemplo.es", items: [{ variantId: d.guantes, quantity: 1 }], shippingAddress: CASA });
  const r = await a.nav.post(`${d.T}/orders/${p.id}/shipments`, {});
  assert.deepEqual([r.status, r.datos.fulfillmentStatus, r.datos.status], [201, "fulfilled", "pending"]);
});
