// El carrito de la tienda pública y la compra: llenar un carrito sin entrar, envíos, pagar y ver el pedido con su enlace. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario } from "./_ayuda.mjs";

let e, a, b, anonimo;
const d = {};
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const FISCALES = { legalName: "Bici Sur, S. L.", taxId: "B12345674", line1: "Calle Ancha, 12", postalCode: "13300", city: "Valdepeñas", region: "Ciudad Real", country: "ES" };
const CASA = { name: "Lucía Martín Ortega", line1: "Calle Mayor, 3", city: "La Solana", postalCode: "13240", region: "Ciudad Real", country: "ES", phone: "600 000 000" };
const nuevoCarrito = async () => { const r = await anonimo.post(d.E + "/carts"); assert.equal(r.status, 201, r.texto); return r.datos.token; };
const C = (token) => `${d.E}/carts/${token}`;

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
  anonimo = new Navegador(e.base);
  // Tienda con cosas que se envían y cosas que se descargan. Envío 4,95 €, gratis desde 60 €.
  d.tienda = (await crear(a.nav, "/stores", { name: "Bici Sur", kind: "mixed", shipping: { price: "4,95", freeOver: 60, minDays: 2, maxDays: 4 } })).id;
  d.T = "/stores/" + d.tienda; d.E = "/storefront/" + d.tienda;
  d.camiseta = await crear(a.nav, d.T + "/products", { title: "Camiseta técnica", variant: { sku: "CAM-1", weightGrams: 200, price: { amount: "20", costAmount: "8" } } });
  d.cam = d.camiseta.variants[0].id;
  d.guia = await crear(a.nav, d.T + "/products", { title: "Guía de puertos de montaña", delivery: "download", variant: { sku: "GUIA-1", price: { amount: "9.90" } } });
  d.pdf = d.guia.variants[0].id;
  d.borrador = (await crear(a.nav, d.T + "/products", { title: "Casco de carretera", variant: { sku: "CAS-1", price: { amount: "80" } } })).variants[0].id;
  const almacen = (await a.nav.get("/warehouses")).datos.data[0].id;
  await ok(a.nav.post(d.T + "/inventory/adjustments", { variantId: d.cam, warehouseId: almacen, onHand: 3 }));
  for (const p of [d.camiseta.id, d.guia.id]) await ok(a.nav.patch(`${d.T}/products/${p}`, { status: "active" }));
  const formas = (await a.nav.get(d.T + "/payment-methods")).datos.data;
  d.transferencia = formas.find((f) => f.provider === "transferencia").id;
  d.reembolso = formas.find((f) => f.provider === "contra_reembolso").id;
  d.prueba = formas.find((f) => f.provider === "prueba").id;
  await ok(a.nav.patch(`${d.T}/payment-methods/${d.transferencia}`, { isEnabled: true, config: { instructions: "Transfiere a ES00 0000 0000 0000 0000 0000 con el número de pedido." } }));
  await ok(a.nav.patch(`${d.T}/payment-methods/${d.reembolso}`, { isEnabled: true, config: { surcharge: "2" } }));
  d.envio = (await a.nav.get(d.T + "/shipping-methods")).datos.data[0].id;
  await ok(a.nav.patch("/organizations/current", { billing: FISCALES }));
  await ok(a.nav.patch(d.T + "/settings", { branding: { supportEmail: "hola@bicisur.es" } }));
  await ok(a.nav.post(d.T + "/publish"));
  await e.olvidarTopes();
});
after(() => e.cerrar());

test("la tienda dice desde cuánto es gratis el envío y en cuántos días llega", async () => {
  const r = await anonimo.get(d.E);
  assert.deepEqual(r.datos.shipping, { freeOver: "60.00", minDays: 2, maxDays: 4 });
  assert.deepEqual(r.datos.paymentMethods.map((f) => [f.provider, f.surcharge, Boolean(f.id)]), [["transferencia", null, true], ["contra_reembolso", "2.00", true]]);
});

test("un carrito nuevo se abre con su clave; sin ella, con otra tienda o con una clave inventada no se ve nada", async () => {
  const r = await anonimo.post(d.E + "/carts");
  assert.equal(r.status, 201, r.texto);
  assert.match(r.datos.token, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual([r.datos.items, r.datos.itemCount, r.datos.subtotal, r.datos.currency, r.datos.requiresShipping], [[], 0, "0.00", "EUR", false]);
  assert.equal(r.cabeceras.get("cache-control"), "no-store");
  const guardado = await e.raiz.query("SELECT token_hash FROM carts WHERE store_id = $1", [d.tienda]);
  assert.ok(guardado.rows.every((f) => f.token_hash !== r.datos.token && /^[0-9a-f]{64}$/.test(f.token_hash)), "de la clave solo se guarda la huella");
  assert.equal((await anonimo.get(C(r.datos.token))).status, 200);
  for (const malo of [C("x".repeat(43)), C("corta"), `/storefront/${d.tienda}/carts/${r.datos.token.slice(0, 42)}!`]) assert.equal((await anonimo.get(malo)).status, 404, malo);
  // Con el número de otra tienda (aunque sea de la misma organización) el carrito no existe.
  const otra = (await crear(a.nav, "/stores", { name: "Otra tienda", kind: "digital" })).id;
  assert.equal((await anonimo.get(`/storefront/${otra}/carts/${r.datos.token}`)).status, 404, "otra tienda sin publicar");
  // En una tienda sin publicar no se puede crear un carrito.
  assert.equal((await anonimo.post(`/storefront/${otra}/carts`)).status, 404);
});

test("añadir, juntar, cambiar y quitar: el carrito calcula con los precios de ahora y no deja pasar de lo que queda", async () => {
  const t = await nuevoCarrito();
  let r = await anonimo.post(C(t) + "/items", { variantId: d.cam });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(r.datos.items.map((l) => [l.title, l.variantTitle, l.quantity, l.unitPrice, l.total, l.maxQuantity, l.problem, l.productSlug]),
    [["Camiseta técnica", null, 1, "20.00", "20.00", 3, null, "camiseta-tecnica"]]);
  assert.deepEqual([r.datos.itemCount, r.datos.subtotal, r.datos.taxIncluded, r.datos.requiresShipping], [1, "20.00", "3.47", true]);
  assert.ok(!/costAmount|CAM-1|"cost/.test(r.texto), "ni costes ni referencias internas");
  r = await anonimo.post(C(t) + "/items", { variantId: d.cam, quantity: 2 });
  assert.deepEqual([r.datos.items.length, r.datos.items[0].quantity, r.datos.subtotal], [1, 3, "60.00"], "lo mismo se junta en una línea");
  r = await anonimo.post(C(t) + "/items", { variantId: d.cam });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "De «Camiseta técnica» solo quedan 3"]);
  r = await anonimo.post(C(t) + "/items", { variantId: d.pdf, quantity: 2 });
  assert.deepEqual(r.datos.items.map((l) => [l.title, l.quantity, l.maxQuantity, l.delivery]), [["Camiseta técnica", 3, 3, "shipped"], ["Guía de puertos de montaña", 2, 99, "download"]]);
  assert.equal(r.datos.subtotal, "79.80");
  const [cam, pdf] = r.datos.items.map((l) => l.id);
  r = await anonimo.patch(`${C(t)}/items/${cam}`, { quantity: 1 });
  assert.deepEqual([r.status, r.datos.items[0].quantity, r.datos.subtotal], [200, 1, "39.80"]);
  r = await anonimo.patch(`${C(t)}/items/${cam}`, { quantity: 4 });
  assert.equal(r.status, 422);
  r = await anonimo.borrar(`${C(t)}/items/${pdf}`);
  assert.deepEqual([r.status, r.datos.items.length, r.datos.subtotal], [200, 1, "20.00"]);
  assert.equal((await anonimo.borrar(`${C(t)}/items/${pdf}`)).status, 404, "quitar dos veces: ya no está");
  // Lo que no está a la venta no entra.
  for (const [cuerpo, campo] of [[{ variantId: d.borrador }, "variantId"], [{ variantId: "00000000-0000-4000-8000-000000000000" }, "variantId"], [{ variantId: d.cam, quantity: 0 }, "quantity"], [{ variantId: d.cam, quantity: 100 }, "quantity"]]) {
    r = await anonimo.post(C(t) + "/items", cuerpo);
    assert.deepEqual([r.status, r.datos.errors[0].field], [422, campo], JSON.stringify(cuerpo));
  }
  // Si cambia el precio, el carrito enseña el nuevo; si el producto se archiva, la línea dice que ya no está a la venta y no suma.
  await ok(a.nav.put(`${d.T}/products/${d.camiseta.id}/variants/${d.cam}/prices`, { amount: "18" }));
  assert.equal((await anonimo.get(C(t))).datos.subtotal, "18.00");
  await ok(a.nav.post(`${d.T}/products/${d.camiseta.id}/archive`, {}));
  r = await anonimo.get(C(t));
  assert.deepEqual([r.datos.items[0].problem, r.datos.subtotal, r.datos.itemCount, r.datos.requiresShipping], ["Ya no está a la venta", "0.00", 0, false]);
  await ok(a.nav.patch(`${d.T}/products/${d.camiseta.id}`, { status: "active" }));
  await ok(a.nav.put(`${d.T}/products/${d.camiseta.id}/variants/${d.cam}/prices`, { amount: "20", costAmount: "8" }));
});

test("las formas de envío salen con su precio para el país y lo que lleva el carrito; gratis a partir de 60 €", async () => {
  const t = await nuevoCarrito();
  await ok(anonimo.post(C(t) + "/items", { variantId: d.pdf }));
  let r = await anonimo.get(C(t) + "/shipping-options?country=ES");
  assert.deepEqual([r.status, r.datos.data], [200, []], "lo que se descarga no se envía");
  await ok(anonimo.post(C(t) + "/items", { variantId: d.cam }));
  r = await anonimo.get(C(t) + "/shipping-options?country=es");
  assert.deepEqual(r.datos.data.map((f) => [f.id, f.price, f.free, f.minDays, f.maxDays]), [[d.envio, "4.95", false, 2, 4]]);
  assert.deepEqual((await anonimo.get(C(t) + "/shipping-options?country=FR")).datos.data, [], "a Francia no llega");
  assert.equal((await anonimo.get(C(t) + "/shipping-options?country=España")).status, 422);
  await ok(anonimo.patch(`${C(t)}/items/${(await anonimo.get(C(t))).datos.items[1].id}`, { quantity: 3 }));
  r = await anonimo.get(C(t) + "/shipping-options?country=ES");
  assert.deepEqual(r.datos.data.map((f) => [f.price, f.free]), [["0.00", true]]);
});

test("pagar por transferencia: el carrito pasa a pedido con su número, aparta el género, queda a la espera y da el enlace para verlo", async () => {
  await e.olvidarTopes();
  const t = await nuevoCarrito();
  await ok(anonimo.post(C(t) + "/items", { variantId: d.cam, quantity: 2 }));
  await ok(anonimo.post(C(t) + "/items", { variantId: d.pdf }));
  const compra = { email: "Lucia@Ejemplo.es", shippingAddress: CASA, shippingMethodId: d.envio, paymentMethodId: d.transferencia, acceptsMarketing: true, customerNote: "Dejar en el bar de abajo" };
  // Lo que falta se dice antes de crear nada.
  let r = await anonimo.post(C(t) + "/checkout", { ...compra, shippingAddress: undefined, shippingMethodId: undefined });
  assert.deepEqual([r.status, r.datos.errors.map((x) => x.field)], [422, ["shippingAddress", "shippingMethodId"]]);
  r = await anonimo.post(C(t) + "/checkout", { ...compra, paymentMethodId: d.prueba });
  assert.deepEqual([r.status, r.datos.errors[0]], [422, { field: "paymentMethodId", message: "Esa forma de pago no está disponible en esta tienda" }], "el pago de prueba no se ofrece al público");
  r = await anonimo.post(C(t) + "/checkout", { ...compra, expectedTotal: "40,00" });
  assert.deepEqual([r.status, r.datos.code, r.datos.errors[0].message], [409, "compra.total_cambiado", "54.85"], "si el total no es el que vio, no se crea nada");
  assert.equal((await e.raiz.query("SELECT count(*)::int AS n FROM orders WHERE store_id = $1", [d.tienda])).rows[0].n, 0);

  r = await anonimo.post(C(t) + "/checkout", { ...compra, expectedTotal: "54.85" }, { cabeceras: { "idempotency-key": "compra-lucia-0001" } });
  assert.equal(r.status, 201, r.texto);
  const { orderToken, order: p } = r.datos;
  assert.match(orderToken, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual([p.name, p.email, p.status, p.paymentStatus, p.fulfillmentStatus, p.subtotal, p.shippingTotal, p.total, p.shippingMethodName],
    ["#1001", "lucia@ejemplo.es", "pending", "unpaid", "unfulfilled", "49.90", "4.95", "54.85", "Envío estándar"]);
  assert.deepEqual(p.items.map((l) => [l.title, l.quantity, l.unitPrice, l.total]), [["Camiseta técnica", 2, "20.00", "40.00"], ["Guía de puertos de montaña", 1, "9.90", "9.90"]]);
  assert.deepEqual([p.payment.provider, p.payment.status, p.payment.instructions], ["transferencia", "pending", "Transfiere a ES00 0000 0000 0000 0000 0000 con el número de pedido."]);
  assert.deepEqual([p.shippingAddress.name, p.billingAddress.city], ["Lucía Martín Ortega", "La Solana"]);
  assert.ok(!/costAmount|unitCost|CAM-1|"sku"/.test(r.texto), "nada interno en lo que ve quien compra");
  // Repetir con la misma clave da el mismo pedido; el carrito ya no sirve para comprar otra vez.
  const otra = await anonimo.post(C(t) + "/checkout", { ...compra, expectedTotal: "54.85" }, { cabeceras: { "idempotency-key": "compra-lucia-0001" } });
  assert.deepEqual([otra.status, otra.datos.orderToken, otra.datos.order.number], [201, orderToken, 1001]);
  // Le llega un correo con lo que ha pedido, cómo pagar y el enlace; repetir la compra no lo manda otra vez.
  const avisos = e.correos.filter((m) => m.asunto === "Tu pedido #1001 en Bici Sur");
  assert.equal(avisos.length, 1);
  assert.deepEqual([avisos[0].para, avisos[0].responderA], ["lucia@ejemplo.es", "hola@bicisur.es"]);
  for (const trozo of ["Hola, Lucía:", "2 × Camiseta técnica: 40,00 €", "Envío (Envío estándar): 4,95 €", "Total: 54,85 €", "Transfiere a ES00", `/${d.tienda}/pedido/${orderToken}`])
    assert.ok(avisos[0].texto.includes(trozo), trozo);
  assert.equal((await anonimo.post(C(t) + "/checkout", compra)).status, 409);
  assert.equal((await anonimo.get(C(t))).status, 404, "un carrito ya pagado no se abre");
  assert.equal((await anonimo.post(C(t) + "/items", { variantId: d.pdf })).status, 409);

  // En el panel: pedido de la web, cliente nuevo con su permiso de correos, género apartado y cobro a la espera.
  const pedidos = (await a.nav.get(d.T + "/orders")).datos.data;
  assert.equal(pedidos.length, 1);
  const enPanel = (await a.nav.get(`${d.T}/orders/${pedidos[0].id}`)).datos;
  assert.deepEqual([enPanel.source, enPanel.customerName, enPanel.customerNote, enPanel.items[0].reserved.reduce((n, x) => n + x.quantity, 0), enPanel.payments[0].status],
    ["web", "Lucía Martín Ortega", "Dejar en el bar de abajo", 2, "pending"]);
  const historial = (await a.nav.get(`${d.T}/orders/${pedidos[0].id}/history`)).datos.data;
  assert.equal(historial[0].note, "Pedido hecho en la tienda online");
  const cliente = (await a.nav.get(`${d.T}/customers/${enPanel.customerId}`)).datos;
  assert.deepEqual([cliente.email, cliente.firstName, cliente.lastName, cliente.consents.marketing_email], ["lucia@ejemplo.es", "Lucía", "Martín Ortega", true]);
  const fila = (await e.raiz.query("SELECT source, ip::text, cart_id IS NOT NULL AS con_carrito, access_key_hash FROM orders WHERE id = $1", [pedidos[0].id])).rows[0];
  assert.deepEqual([fila.source, fila.con_carrito, fila.access_key_hash !== orderToken, /^[0-9a-f]{64}$/.test(fila.access_key_hash)], ["web", true, true, true]);
  assert.ok(fila.ip, "se guarda desde qué dirección se compró");
  // Lo que queda libre ha bajado: ahora solo cabe 1 camiseta en otro carrito.
  const t2 = await nuevoCarrito();
  r = await anonimo.post(C(t2) + "/items", { variantId: d.cam, quantity: 2 });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "De «Camiseta técnica» solo queda 1"]);

  // El pedido se ve con su enlace, también después de confirmar el dinero en el panel.
  r = await anonimo.get(`${d.E}/orders/${orderToken}`);
  assert.deepEqual([r.status, r.datos.name, r.datos.total], [200, "#1001", "54.85"]);
  await ok(a.nav.post(`${d.T}/payments/${enPanel.payments[0].id}/capture`));
  r = await anonimo.get(`${d.E}/orders/${orderToken}`);
  assert.deepEqual([r.datos.paymentStatus, r.datos.status, r.datos.payment.status, r.datos.payment.instructions], ["paid", "confirmed", "captured", null]);
  for (const malo of ["x".repeat(43), orderToken.slice(0, 40)]) assert.equal((await anonimo.get(`${d.E}/orders/${malo}`)).status, 404);
  // Con la tienda retirada, quien compró sigue viendo su pedido.
  await ok(a.nav.post(d.T + "/unpublish"));
  assert.equal((await anonimo.get(`${d.E}/orders/${orderToken}`)).status, 200);
  assert.equal((await anonimo.post(d.E + "/carts")).status, 404);
  await ok(a.nav.post(d.T + "/publish"));
});

test("contra reembolso suma su recargo al envío; no vale para lo que solo se descarga; un cliente que ya existía se junta sin cambiar sus datos", async () => {
  await e.olvidarTopes();
  const t = await nuevoCarrito();
  await ok(anonimo.post(C(t) + "/items", { variantId: d.pdf }));
  let r = await anonimo.post(C(t) + "/checkout", { email: "lucia@ejemplo.es", paymentMethodId: d.reembolso });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "«Contra reembolso» solo vale para pedidos que se envían"]);
  // Solo lo que se descarga: sin dirección ni envío, con transferencia.
  r = await anonimo.post(C(t) + "/checkout", { email: "lucia@ejemplo.es", paymentMethodId: d.transferencia, acceptsMarketing: false });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.order.total, r.datos.order.shippingTotal, r.datos.order.shippingAddress, r.datos.order.shippingMethodName], ["9.90", "0.00", null, null]);
  const clientes = await e.raiz.query("SELECT first_name, last_name, (SELECT count(*)::int FROM customer_consents k WHERE k.customer_id = c.id) AS permisos FROM customers c WHERE store_id = $1", [d.tienda]);
  assert.deepEqual(clientes.rows, [{ first_name: "Lucía", last_name: "Martín Ortega", permisos: 1 }], "el mismo cliente, sin datos cambiados ni permisos quitados");

  const t2 = await nuevoCarrito();
  await ok(anonimo.post(C(t2) + "/items", { variantId: d.cam }));
  r = await anonimo.post(C(t2) + "/checkout", { email: "pedro@ejemplo.es", shippingAddress: { ...CASA, name: "Pedro" }, shippingMethodId: d.envio, paymentMethodId: d.reembolso });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.order.subtotal, r.datos.order.shippingTotal, r.datos.order.total, r.datos.order.shippingMethodName, r.datos.order.payment.instructions],
    ["20.00", "6.95", "26.95", "Envío estándar · contra reembolso", "Pagas al recibir el paquete."]);
  const pedro = (await e.raiz.query("SELECT first_name, last_name FROM customers WHERE email = 'pedro@ejemplo.es'")).rows[0];
  assert.deepEqual(pedro, { first_name: "Pedro", last_name: null });
});

test("si alguien se lleva lo último mientras otro paga, el segundo pedido no se crea y se dice qué línea falla", async () => {
  await e.olvidarTopes();
  // Queda 1 camiseta libre (2 apartadas y 1 en el pedido contra reembolso): dos carritos la quieren.
  const almacen = (await a.nav.get("/warehouses")).datos.data[0].id;
  await ok(a.nav.post(d.T + "/inventory/adjustments", { variantId: d.cam, warehouseId: almacen, onHand: 4 }));
  const [t1, t2] = [await nuevoCarrito(), await nuevoCarrito()];
  for (const t of [t1, t2]) await ok(anonimo.post(C(t) + "/items", { variantId: d.cam }));
  const compra = { email: "ana@ejemplo.es", shippingAddress: CASA, shippingMethodId: d.envio, paymentMethodId: d.transferencia };
  const [r1, r2] = await Promise.all([anonimo.post(C(t1) + "/checkout", compra), anonimo.post(C(t2) + "/checkout", compra)]);
  const estados = [r1.status, r2.status].sort();
  assert.deepEqual(estados, [201, 422], r1.texto + " ¦ " + r2.texto);
  const fallo = r1.status === 422 ? r1 : r2, carrito = r1.status === 422 ? t1 : t2;
  const linea = (await anonimo.get(C(carrito))).datos.items[0];
  assert.deepEqual([fallo.datos.errors[0].field, linea.problem], [`items.${linea.id}`, "Ya no queda ninguna"]);
});

test("otra organización no ve los carritos ni los pedidos de esta tienda, ni con su número", async () => {
  const t = await nuevoCarrito();
  await ok(anonimo.post(C(t) + "/items", { variantId: d.pdf }));
  const ajena = (await crear(b.nav, "/stores", { name: "Azahar", kind: "digital" })).id;
  assert.equal((await b.nav.get(`/stores/${d.tienda}/orders`)).status, 404);
  assert.equal((await anonimo.get(`/storefront/${ajena}/carts/${t}`)).status, 404);
  const pedidosDeB = await e.raiz.query("SELECT count(*)::int AS n FROM carts c JOIN stores s ON s.id = c.store_id WHERE s.organization_id <> (SELECT organization_id FROM stores WHERE id = $1)", [d.tienda]);
  assert.equal(pedidosDeB.rows[0].n, 0);
});
