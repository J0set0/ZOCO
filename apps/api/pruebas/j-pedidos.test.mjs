// Pedidos: se crean a mano, apartan género, se cobran (de prueba o confirmando una transferencia) y se cancelan. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario, entrarComo, rolDeSistema } from "./_ayuda.mjs";

let e, a, b;
const d = {};
const CLAVE = "una frase larga para entrar";
const crear = async (nav, ruta, cuerpo, cabeceras) => { const r = await nav.post(ruta, cuerpo, cabeceras ? { cabeceras } : undefined); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const hay = async (variante) => { const l = (await a.nav.get(`/stores/${d.tienda}/inventory?limit=100`)).datos.data.find((x) => x.id === variante); return [l.onHand, l.reserved, l.available]; };
const CASA = { name: "Lucía Ortega", line1: "Calle Ancha, 12", city: "Valdepeñas", postalCode: "13300", country: "ES", phone: "600 111 222" };

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
  d.tienda = (await crear(a.nav, "/stores", { name: "Bici Sur", kind: "physical" })).id;
  d.T = "/stores/" + d.tienda;
  d.principal = (await a.nav.get("/warehouses")).datos.data[0].id;
  const p = await crear(a.nav, d.T + "/products", { title: "Maillot Sierra Nevada", variant: { title: "M", sku: "MAI-M", price: { amount: "59.90", costAmount: "24.50" } } });
  d.M = p.variants[0].id;
  d.guantes = (await crear(a.nav, d.T + "/products", { title: "Guantes de invierno", variant: { sku: "GUA-1" } })).variants[0].id;
  for (const [variante, unidades] of [[d.M, 5], [d.guantes, 10]]) assert.equal((await a.nav.post(d.T + "/inventory/adjustments", { variantId: variante, warehouseId: d.principal, onHand: unidades })).status, 201);
  d.lucia = (await crear(a.nav, d.T + "/customers", { email: "lucia@ejemplo.es", firstName: "Lucía", lastName: "Ortega" })).id;
  const formas = (await a.nav.get(d.T + "/payment-methods")).datos.data;
  d.prueba = formas.find((f) => f.provider === "prueba").id; d.transferencia = formas.find((f) => f.provider === "transferencia").id; d.reembolso = formas.find((f) => f.provider === "contra_reembolso").id;
  assert.equal((await a.nav.patch(`${d.T}/payment-methods/${d.transferencia}`, { isEnabled: true })).status, 200);
});
after(() => e.cerrar());

test("un pedido a mano toma el precio del catálogo, saca el IVA que lleva dentro, coge su número y aparta el género", async () => {
  const cuerpo = { customerId: d.lucia, items: [{ variantId: d.M, quantity: 2 }], shippingAddress: CASA, customerNote: "Llamar antes de entregar" }, clave = { cabeceras: { "idempotency-key": "pedido-de-lucia-1" } };
  let r = await a.nav.post(d.T + "/orders", cuerpo, clave);
  assert.equal(r.status, 201, r.texto);
  const p = r.datos; d.uno = p.id;
  assert.deepEqual([p.number, p.name, p.email, p.customerName, p.status, p.paymentStatus, p.fulfillmentStatus, p.source, p.currency, p.pricesIncludeTax], [1001, "#1001", "lucia@ejemplo.es", "Lucía Ortega", "pending", "unpaid", "unfulfilled", "manual", "EUR", true]);
  assert.deepEqual([p.subtotal, p.taxTotal, p.shippingTotal, p.discountTotal, p.total], ["119.80", "20.79", "0.00", "0.00", "119.80"]);
  assert.deepEqual(p.items.map((l) => [l.productTitle, l.variantTitle, l.sku, l.delivery, l.quantity, l.unitPrice, l.taxRate, l.taxAmount, l.total, l.reserved]),
    [["Maillot Sierra Nevada", "M", "MAI-M", "shipped", 2, "59.90", "0.2100", "20.79", "119.80", [{ warehouseName: "Almacén principal", quantity: 2 }]]]);
  assert.deepEqual([p.shippingAddress.city, p.shippingAddress.postalCode, p.billingAddress.line1, p.customerNote, p.payments], ["Valdepeñas", "13300", "Calle Ancha, 12", "Llamar antes de entregar", []]);
  assert.equal((await a.nav.post(d.T + "/orders", cuerpo, clave)).datos.id, d.uno, "la misma petición repetida devuelve el mismo pedido");
  assert.deepEqual(await hay(d.M), [5, 2, 3], "dos unidades apartadas: siguen en el almacén, pero ya no se pueden vender");
  r = await a.nav.post(d.T + "/orders", { email: "Mostrador@Ejemplo.es", items: [{ variantId: d.M, quantity: 3, unitPrice: "50" }, { variantId: d.guantes, quantity: 1, unitPrice: "19,95" }] });
  assert.equal(r.status, 201, r.texto);
  d.dos = r.datos.id;
  assert.deepEqual([r.datos.number, r.datos.email, r.datos.customerName, r.datos.total, r.datos.taxTotal, r.datos.shippingAddress, r.datos.items.map((l) => [l.variantTitle, l.unitPrice, l.total])],
    [1002, "mostrador@ejemplo.es", null, "169.95", "29.49", null, [["M", "50.00", "150.00"], [null, "19.95", "19.95"]]]);
  assert.deepEqual(await hay(d.M), [5, 5, 0]);
  const h = (await a.nav.get(`${d.T}/orders/${d.uno}/history`)).datos.data;
  assert.deepEqual(h.map((x) => [x.fromStatus, x.toStatus, x.by, x.note]), [[null, "pending", a.nombre ?? h[0].by, "Pedido creado a mano desde el panel"]]);
});

test("lo que no se puede vender se rechaza diciendo por qué, y no deja nada apartado a medias", async () => {
  const sinPrecio = (await crear(a.nav, d.T + "/products", { title: "Casco sin precio" })).variants[0].id;
  const archivado = await crear(a.nav, d.T + "/products", { title: "Culote viejo", variant: { price: { amount: "30" } } });
  assert.equal((await a.nav.post(`${d.T}/products/${archivado.id}/archive`)).status, 200);
  const deOtra = (await crear(a.nav, "/stores", { name: "Outlet", kind: "physical" })).id;
  const clienteDeOtra = (await crear(a.nav, `/stores/${deOtra}/customers`, { email: "otro@ejemplo.es" })).id;
  for (const [malo, campo, mensaje] of [
    [{ email: "x@ejemplo.es", items: [] }, "items", /al menos un producto/], [{ items: [{ variantId: d.guantes, quantity: 1, unitPrice: "1" }] }, "email", /Elige un cliente o escribe el correo/],
    [{ email: "x@ejemplo.es", items: [{ variantId: d.guantes, quantity: 0, unitPrice: "1" }] }, "items.0.quantity", /Al menos una/],
    [{ email: "x@ejemplo.es", items: [{ variantId: d.guantes, quantity: 1, unitPrice: "1" }, { variantId: d.guantes, quantity: 2, unitPrice: "1" }] }, "items", /repetido/],
    [{ email: "x@ejemplo.es", items: [{ variantId: "00000000-0000-4000-8000-000000000000", quantity: 1 }] }, "items.0.variantId", /no existe en esta tienda/],
    [{ email: "x@ejemplo.es", items: [{ variantId: d.guantes, quantity: 1 }] }, "items.0.unitPrice", /«Guantes de invierno» no tiene precio en EUR/],
    [{ email: "x@ejemplo.es", items: [{ variantId: sinPrecio, quantity: 1, unitPrice: "-3" }] }, "items.0.unitPrice", /./],
    [{ email: "x@ejemplo.es", items: [{ variantId: archivado.variants[0].id, quantity: 1 }] }, "items.0.variantId", /está archivado/],
    [{ email: "x@ejemplo.es", items: [{ variantId: d.guantes, quantity: 2, unitPrice: "19.95" }, { variantId: d.M, quantity: 1 }] }, "items.1.quantity", /De «Maillot Sierra Nevada · M» no queda ninguna disponible/],
    [{ email: "x@ejemplo.es", items: [{ variantId: d.guantes, quantity: 10, unitPrice: "19.95" }] }, "items.0.quantity", /solo quedan 9 disponibles/],
    [{ customerId: clienteDeOtra, items: [{ variantId: d.guantes, quantity: 1, unitPrice: "1" }] }, "customerId", /no existe/],
    [{ email: "x@ejemplo.es", items: [{ variantId: d.guantes, quantity: 1, unitPrice: "1" }], shippingAddress: { ...CASA, postalCode: "99999" } }, "shippingAddress.postalCode", /cinco cifras/],
  ]) {
    const r = await a.nav.post(d.T + "/orders", malo);
    assert.equal(r.status, 422, JSON.stringify(malo) + " " + r.texto);
    assert.equal(r.datos.errors[0].field, campo, JSON.stringify(malo));
    assert.match(r.datos.errors[0].message, mensaje, JSON.stringify(malo));
  }
  assert.deepEqual(await hay(d.guantes), [10, 1, 9], "el pedido rechazado a medias no dejó guantes apartados");
  assert.equal((await a.nav.get(d.T + "/orders")).datos.data.length, 2);
});

test("con precios sin impuestos el IVA se suma; cada tienda lleva su numeración", async () => {
  const t = (await crear(a.nav, "/stores", { name: "Bici Sur Profesional", kind: "physical", pricesIncludeTax: false })).id;
  const v = (await crear(a.nav, `/stores/${t}/products`, { title: "Rodillo", variant: { price: { amount: "100" } } })).variants[0].id;
  const almacen = (await a.nav.get(`/stores/${t}/inventory`)).datos.warehouses[0].id;
  await a.nav.post(`/stores/${t}/inventory/adjustments`, { variantId: v, warehouseId: almacen, onHand: 3 });
  const p = await crear(a.nav, `/stores/${t}/orders`, { email: "taller@ejemplo.es", items: [{ variantId: v, quantity: 2 }] });
  assert.deepEqual([p.number, p.pricesIncludeTax, p.subtotal, p.taxTotal, p.total, p.items[0].taxAmount, p.items[0].total], [1001, false, "200.00", "42.00", "242.00", "42.00", "242.00"]);
  const fuera = await crear(a.nav, `/stores/${t}/orders`, { email: "taller@ejemplo.es", items: [{ variantId: v, quantity: 1 }], shippingAddress: { ...CASA, country: "PT", postalCode: "1000-001", city: "Lisboa" } });
  assert.deepEqual([fuera.taxTotal, fuera.total, fuera.items[0].taxRate], ["0.00", "100.00", "0.0000"], "sin un tipo de impuesto para ese país no se inventa ninguno");
});

test("el pago de prueba cobra al momento; la transferencia espera a que confirmes que ha llegado", async () => {
  let r = await a.nav.post(`${d.T}/orders/${d.uno}/payments`, { paymentMethodId: d.prueba }, { cabeceras: { "idempotency-key": "cobro-del-1001" } });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.status, r.datos.amount, r.datos.methodName, r.datos.provider, r.datos.capturedAt !== null], ["captured", "119.80", "Pago de prueba", "prueba", true]);
  assert.equal((await a.nav.post(`${d.T}/orders/${d.uno}/payments`, { paymentMethodId: d.prueba }, { cabeceras: { "idempotency-key": "cobro-del-1001" } })).datos.id, r.datos.id, "repetir la petición no cobra dos veces");
  let p = (await a.nav.get(`${d.T}/orders/${d.uno}`)).datos;
  assert.deepEqual([p.status, p.paymentStatus, p.paidAt !== null, p.payments.length], ["confirmed", "paid", true, 1]);
  r = await a.nav.post(`${d.T}/orders/${d.uno}/payments`, { paymentMethodId: d.prueba });
  assert.deepEqual([r.status, r.datos.title], [409, "Ese pedido ya está cobrado"]);
  r = await a.nav.post(`${d.T}/orders/${d.uno}/cancel`, {});
  assert.deepEqual([r.status, r.datos.title], [409, "Ese pedido está cobrado"]);
  assert.deepEqual((await a.nav.get(`${d.T}/orders/${d.uno}/history`)).datos.data.map((x) => [x.fromStatus, x.toStatus, x.note]), [[null, "pending", "Pedido creado a mano desde el panel"], ["pending", "confirmed", "Cobrado: Pago de prueba"]]);

  for (const [forma, mensaje] of [[d.reembolso, /está desactivada/], ["00000000-0000-4000-8000-000000000000", /no existe en esta tienda/]]) {
    r = await a.nav.post(`${d.T}/orders/${d.dos}/payments`, { paymentMethodId: forma });
    assert.equal(r.status, 422); assert.match(r.datos.errors[0].message, mensaje);
  }
  r = await a.nav.post(`${d.T}/orders/${d.dos}/payments`, { paymentMethodId: d.transferencia }, { cabeceras: { "idempotency-key": "cobro-del-1001" } });
  assert.deepEqual([r.status, r.datos.status, r.datos.amount, r.datos.methodName, r.datos.capturedAt], [201, "pending", "169.95", "Transferencia bancaria", null], "la misma clave en otro pedido es otro cobro: no choca con el primero");
  const pago = r.datos.id;
  assert.deepEqual([(await a.nav.get(`${d.T}/orders/${d.dos}`)).datos.paymentStatus, (await a.nav.post(`${d.T}/orders/${d.dos}/payments`, { paymentMethodId: d.prueba })).status], ["unpaid", 409], "con un cobro a la espera no se empieza otro");
  r = await a.nav.post(`${d.T}/payments/${pago}/capture`);
  assert.deepEqual([r.status, r.datos.status], [200, "captured"]);
  assert.equal((await a.nav.post(`${d.T}/payments/${pago}/capture`)).datos.status, "captured", "confirmar dos veces no rompe nada");
  p = (await a.nav.get(`${d.T}/orders/${d.dos}`)).datos;
  assert.deepEqual([p.status, p.paymentStatus], ["confirmed", "paid"]);
  assert.deepEqual((await a.nav.get(`${d.T}/orders/${d.dos}/payments`)).datos.data.map((g) => [g.methodName, g.status]), [["Transferencia bancaria", "captured"]]);
  assert.equal((await a.nav.post(`${d.T}/payments/00000000-0000-4000-8000-000000000000/capture`)).status, 404);
});

test("cancelar devuelve a la venta el género apartado y anula el cobro que estaba a la espera", async () => {
  const p = await crear(a.nav, d.T + "/orders", { customerId: d.lucia, items: [{ variantId: d.guantes, quantity: 4, unitPrice: "19.95" }] });
  assert.deepEqual(await hay(d.guantes), [10, 5, 5]);
  const pago = (await crear(a.nav, `${d.T}/orders/${p.id}/payments`, { paymentMethodId: d.transferencia })).id;
  let r = await a.nav.post(`${d.T}/orders/${p.id}/cancel`, { reason: "El cliente se ha arrepentido" }, { cabeceras: { "idempotency-key": "cancelar-el-1003" } });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.status, r.datos.cancelReason, r.datos.cancelledAt !== null, r.datos.items[0].reserved, r.datos.payments.map((g) => g.status)], ["cancelled", "El cliente se ha arrepentido", true, [], ["cancelled"]]);
  assert.deepEqual(await hay(d.guantes), [10, 1, 9], "los cuatro pares vuelven a estar disponibles; no se ha movido nada del almacén");
  assert.equal((await a.nav.post(`${d.T}/orders/${p.id}/cancel`, {})).datos.status, "cancelled", "cancelar dos veces no rompe nada");
  assert.deepEqual(await hay(d.guantes), [10, 1, 9]);
  r = await a.nav.post(`${d.T}/payments/${pago}/capture`);
  assert.deepEqual([r.status, r.datos.title], [409, "Ese cobro ya no está a la espera"]);
  assert.equal((await a.nav.post(`${d.T}/orders/${p.id}/payments`, { paymentMethodId: d.prueba })).status, 409, "un pedido cancelado no se cobra");
  assert.deepEqual((await a.nav.get(`${d.T}/orders/${p.id}/history`)).datos.data.map((x) => [x.fromStatus, x.toStatus, x.note]).at(-1), ["pending", "cancelled", "El cliente se ha arrepentido"]);
});

test("la lista se filtra por estado, número y correo; cada cliente tiene sus pedidos; nadie de fuera ve nada y quien solo lee no cambia nada", async () => {
  let r = await a.nav.get(d.T + "/orders");
  assert.deepEqual(r.datos.data.map((p) => [p.name, p.status, p.paymentStatus, p.total, p.units, p.customerName]), [["#1003", "cancelled", "unpaid", "79.80", 4, "Lucía Ortega"], ["#1002", "confirmed", "paid", "169.95", 4, null], ["#1001", "confirmed", "paid", "119.80", 2, "Lucía Ortega"]]);
  for (const [consulta, esperados] of [["status=open", ["#1002", "#1001"]], ["status=cancelled", ["#1003"]], ["q=%231002", ["#1002"]], ["q=1001", ["#1001"]], ["q=MOSTRADOR", ["#1002"]], ["q=nadie", []], ["limit=1", ["#1003"]]])
    assert.deepEqual((await a.nav.get(`${d.T}/orders?${consulta}`)).datos.data.map((p) => p.name), esperados, consulta);
  assert.equal((await a.nav.get(d.T + "/orders?status=inventado")).status, 422);
  assert.deepEqual((await a.nav.get(`${d.T}/customers/${d.lucia}/orders`)).datos.data.map((p) => p.name), ["#1003", "#1001"]);
  assert.equal((await a.nav.get(`${d.T}/customers/${d.lucia}`)).datos.orders, 2);
  assert.equal((await a.nav.get(`${d.T}/customers/00000000-0000-4000-8000-000000000000/orders`)).status, 404);

  for (const [metodo, ruta, cuerpo] of [["GET", d.T + "/orders"], ["GET", `${d.T}/orders/${d.uno}`], ["POST", d.T + "/orders", { email: "x@ejemplo.es", items: [{ variantId: d.guantes, quantity: 1, unitPrice: "1" }] }], ["POST", `${d.T}/orders/${d.uno}/cancel`, {}], ["GET", `${d.T}/orders/${d.uno}/payments`]])
    assert.equal((await b.nav.pedir(metodo, ruta, cuerpo)).status, 404, metodo + " " + ruta);
  const deB = (await crear(b.nav, "/stores", { name: "Azahar", kind: "physical" })).id;
  assert.equal((await b.nav.get(`/stores/${deB}/orders/${d.uno}`)).status, 404);
  assert.equal((await b.nav.post(`/stores/${deB}/orders`, { email: "x@ejemplo.es", items: [{ variantId: d.guantes, quantity: 1, unitPrice: "1" }] })).status, 422, "una variante de otra organización no vale");

  const i = await a.nav.post("/invitations", { email: "marta-pedidos@ejemplo.es", roleId: await rolDeSistema(e, "lector") });
  await e.olvidarTopes();
  await new Navegador(e.base).post(`/auth/invitations/${i.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Marta Ruiz", password: CLAVE });
  const marta = await entrarComo(e, "marta-pedidos@ejemplo.es", CLAVE);
  for (const ruta of [d.T + "/orders", `${d.T}/orders/${d.uno}`, `${d.T}/orders/${d.uno}/history`, `${d.T}/customers/${d.lucia}/orders`]) assert.equal((await marta.get(ruta)).status, 200, ruta);
  for (const [ruta, cuerpo] of [[d.T + "/orders", { email: "x@ejemplo.es", items: [{ variantId: d.guantes, quantity: 1, unitPrice: "1" }] }], [`${d.T}/orders/${d.dos}/cancel`, {}], [`${d.T}/orders/${d.dos}/payments`, { paymentMethodId: d.prueba }]])
    assert.equal((await marta.post(ruta, cuerpo)).status, 403, ruta);
  assert.ok(Array.isArray((await marta.get(`${d.T}/orders/${d.uno}`)).datos.payments) === ((await marta.get(`${d.T}/orders/${d.uno}/payments`)).status === 200), "los cobros se ven dentro del pedido solo si se pueden ver los pagos");
  const soloPedidos = await a.nav.post("/roles", { name: "Atención al cliente", permissions: ["tiendas.ver", "pedidos.ver"] });
  assert.equal(soloPedidos.status, 201, soloPedidos.texto);
  const j = await a.nav.post("/invitations", { email: "pepe-pedidos@ejemplo.es", roleId: soloPedidos.datos.id });
  await e.olvidarTopes();
  await new Navegador(e.base).post(`/auth/invitations/${j.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Pepe Soto", password: CLAVE });
  const pepe = await entrarComo(e, "pepe-pedidos@ejemplo.es", CLAVE);
  const dePepe = await pepe.get(`${d.T}/orders/${d.uno}`);
  assert.deepEqual([dePepe.status, dePepe.datos.name, dePepe.datos.payments, (await pepe.get(`${d.T}/orders/${d.uno}/payments`)).status], [200, "#1001", null, 403], "sin permiso para ver pagos, el pedido llega sin sus cobros");
  const registro = (await a.nav.get("/audit-logs?limit=20&action=pedido.")).datos.data;
  assert.deepEqual([...new Set(registro.map((x) => x.action))].sort(), ["pedido.cancelar", "pedido.cobrar", "pedido.crear"]);
  assert.doesNotMatch(JSON.stringify(registro), /lucia@|mostrador@|Calle Ancha/, "el registro de actividad no guarda datos personales del cliente");
});

test("dar salida a un pedido saca su género del almacén como venta; cobrado y entregado, queda completado", async () => {
  const clave = { cabeceras: { "idempotency-key": "salida-del-1002" } }, cuerpo = { carrier: "Correos", trackingNumber: "PK123456", trackingUrl: "https://www.correos.es/seguimiento?n=PK123456" };
  let r = await a.nav.post(`${d.T}/orders/${d.dos}/shipments`, cuerpo, clave);
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.status, r.datos.paymentStatus, r.datos.fulfillmentStatus, r.datos.items.map((l) => l.reserved)], ["completed", "paid", "fulfilled", [[], []]]);
  assert.deepEqual(r.datos.shipments.map((x) => [x.carrier, x.trackingNumber, x.trackingUrl, x.status, x.warehouseName, x.shippedAt !== null]), [["Correos", "PK123456", cuerpo.trackingUrl, "shipped", "Almacén principal", true]]);
  assert.equal((await a.nav.post(`${d.T}/orders/${d.dos}/shipments`, cuerpo, clave)).datos.shipments.length, 1, "la misma petición repetida no saca el género dos veces");
  assert.deepEqual([await hay(d.M), await hay(d.guantes)], [[2, 2, 0], [9, 0, 9]], "salen las 3 camisetas y el par de guantes; lo apartado para el otro pedido sigue apartado");
  const salida = (await a.nav.get(`${d.T}/inventory/movements?variantId=${d.M}`)).datos.data[0];
  assert.deepEqual([salida.reason, salida.quantity, salida.note, salida.referenceType, salida.referenceId], ["sale", -3, "Pedido #1002", "pedido", d.dos]);
  for (const [ruta, titulo] of [[`${d.T}/orders/${d.dos}/shipments`, "Ese pedido ya ha salido entero"], [`${d.T}/orders/${d.dos}/cancel`, "Ese pedido ya ha salido"]]) {
    r = await a.nav.post(ruta, {});
    assert.deepEqual([r.status, r.datos.title], [409, titulo], ruta);
  }
  assert.deepEqual((await a.nav.get(`${d.T}/orders/${d.dos}/history`)).datos.data.slice(-2).map((x) => [x.fromStatus, x.toStatus, x.note]), [["confirmed", "fulfilled", "Correos · seguimiento PK123456"], ["fulfilled", "completed", null]]);

  // Contra reembolso al revés: primero sale y después se cobra.
  const p = await crear(a.nav, d.T + "/orders", { email: "reparto@ejemplo.es", items: [{ variantId: d.guantes, quantity: 2, unitPrice: "19.95" }] });
  r = await a.nav.post(`${d.T}/orders/${p.id}/shipments`);
  assert.deepEqual([r.status, r.datos.status, r.datos.paymentStatus, r.datos.fulfillmentStatus, r.datos.shipments[0].carrier], [201, "pending", "unpaid", "fulfilled", null], "sin cobrar, sale pero no queda completado");
  assert.deepEqual(await hay(d.guantes), [7, 0, 7]);
  await crear(a.nav, `${d.T}/orders/${p.id}/payments`, { paymentMethodId: d.prueba });
  assert.deepEqual([(await a.nav.get(`${d.T}/orders/${p.id}`)).datos.status, (await a.nav.get(`${d.T}/orders/${p.id}/history`)).datos.data.at(-1).toStatus], ["completed", "completed"]);

  r = await a.nav.post(`${d.T}/orders/${d.uno}/shipments`, { trackingUrl: "seguimiento del paquete" });
  assert.deepEqual([r.status, r.datos.errors[0].field], [422, "trackingUrl"]);
  const cancelado = (await a.nav.get(d.T + "/orders?status=cancelled")).datos.data[0].id;
  r = await a.nav.post(`${d.T}/orders/${cancelado}/shipments`, {});
  assert.deepEqual([r.status, r.datos.title], [409, "Ese pedido está cancelado"]);
  assert.equal((await b.nav.post(`${d.T}/orders/${d.uno}/shipments`, {})).status, 404);
  assert.deepEqual((await a.nav.get(d.T + "/orders?status=open")).datos.data.map((x) => x.name), ["#1001"], "los completados dejan de estar en marcha");
  assert.deepEqual((await a.nav.get(d.T + "/orders?status=completed")).datos.data.map((x) => x.name), ["#1004", "#1002"]);
  assert.ok((await a.nav.get("/audit-logs?limit=5&action=pedido.enviar")).datos.data.length === 2);
});

test("devolver el dinero de un pedido que aún no ha salido permite cancelarlo; lo ya entregado no se devuelve por aquí", async () => {
  const p = await crear(a.nav, d.T + "/orders", { email: "arrepentido@ejemplo.es", items: [{ variantId: d.guantes, quantity: 2, unitPrice: "19.95" }] });
  const espera = (await crear(a.nav, `${d.T}/orders/${p.id}/payments`, { paymentMethodId: d.transferencia })).id;
  let r = await a.nav.post(`${d.T}/payments/${espera}/refunds`, {});
  assert.deepEqual([r.status, r.datos.title], [409, "Ese cobro no llegó a cobrarse"]);
  await a.nav.post(`${d.T}/payments/${espera}/capture`);
  r = await a.nav.post(`${d.T}/payments/${espera}/refunds`, { amount: "10.00" });
  assert.deepEqual([r.status, r.datos.errors[0].field], [422, "amount"], "las devoluciones parciales aún no existen, y se dice");
  const clave = { cabeceras: { "idempotency-key": "devolver-el-1005" } };
  r = await a.nav.post(`${d.T}/payments/${espera}/refunds`, { reason: "Lo ha pedido el cliente" }, clave);
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.status, r.datos.refunds.map((x) => [x.amount, x.reason])], ["captured", [["39.90", "Lo ha pedido el cliente"]]]);
  assert.equal((await a.nav.post(`${d.T}/payments/${espera}/refunds`, { reason: "Lo ha pedido el cliente" }, clave)).datos.refunds.length, 1);
  assert.equal((await a.nav.post(`${d.T}/payments/${espera}/refunds`, {})).datos.refunds.length, 1, "devolver dos veces no devuelve dos veces");
  let pedido = (await a.nav.get(`${d.T}/orders/${p.id}`)).datos;
  assert.deepEqual([pedido.status, pedido.paymentStatus, pedido.payments[0].refunds.length, pedido.items[0].reserved.length], ["confirmed", "refunded", 1, 1], "con el dinero devuelto, el género sigue apartado hasta que se cancela");
  for (const [ruta, cuerpo, titulo] of [[`${d.T}/orders/${p.id}/shipments`, {}, "A ese pedido se le ha devuelto el dinero"], [`${d.T}/orders/${p.id}/payments`, { paymentMethodId: d.prueba }, "Ese pedido ya está cobrado"]]) {
    r = await a.nav.post(ruta, cuerpo);
    assert.deepEqual([r.status, r.datos.title], [409, titulo], ruta);
  }
  const antes = await hay(d.guantes);
  r = await a.nav.post(`${d.T}/orders/${p.id}/cancel`, { reason: "Lo ha pedido el cliente" });
  assert.deepEqual([r.status, r.datos.status, r.datos.paymentStatus], [200, "cancelled", "refunded"]);
  assert.deepEqual(await hay(d.guantes), [antes[0], antes[1] - 2, antes[2] + 2]);
  assert.deepEqual((await a.nav.get(`${d.T}/orders/${p.id}/history`)).datos.data.map((x) => x.toStatus), ["pending", "confirmed", "refunded", "cancelled"]);
  const entregado = (await a.nav.get(`${d.T}/orders/${d.dos}`)).datos.payments[0].id;
  r = await a.nav.post(`${d.T}/payments/${entregado}/refunds`, {});
  assert.deepEqual([r.status, r.datos.title], [409, "Ese pedido ya ha salido"]);
  assert.equal((await b.nav.post(`${d.T}/payments/${espera}/refunds`, {})).status, 404);
  assert.ok((await a.nav.get("/audit-logs?limit=5&action=pedido.devolver")).datos.data.length === 1);
});

test("los gastos de envío salen de la forma de envío de la tienda, llevan el impuesto del género y se regalan a partir de su importe", async () => {
  const zona = (await crear(a.nav, d.T + "/shipping-zones", { name: "España", countries: ["ES"] })).id;
  const forma = async (datos) => (await crear(a.nav, d.T + "/shipping-methods", { zoneId: zona, ...datos })).id;
  const normal = await forma({ name: "Envío estándar", price: "4.95", freeOver: "60" }), grande = await forma({ name: "Paquete grande", price: "12", minOrderAmount: "100" });
  const apagada = await forma({ name: "Urgente", price: "9.90", isEnabled: false });
  const pedir = (cuerpo) => a.nav.post(d.T + "/orders", { email: "envios@ejemplo.es", items: [{ variantId: d.guantes, quantity: 1, unitPrice: "19.95" }], shippingAddress: CASA, ...cuerpo });
  let r = await pedir({ shippingMethodId: normal });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.subtotal, r.datos.shippingTotal, r.datos.shippingMethodName, r.datos.taxTotal, r.datos.total], ["19.95", "4.95", "Envío estándar", "4.32", "24.90"], "19,95 de guantes y 4,95 de envío, los dos con su 21 % dentro");
  assert.deepEqual((await crear(a.nav, `${d.T}/orders/${r.datos.id}/payments`, { paymentMethodId: d.prueba })).amount, "24.90", "se cobra el total, con el envío");
  r = await pedir({ shippingMethodId: normal, items: [{ variantId: d.guantes, quantity: 4, unitPrice: "19.95" }] });
  assert.deepEqual([r.status, r.datos.shippingTotal, r.datos.shippingMethodName, r.datos.total], [201, "0.00", "Envío estándar", "79.80"], "desde 60 € el envío sale gratis");
  assert.equal((await a.nav.post(`${d.T}/orders/${r.datos.id}/cancel`, {})).status, 200);
  for (const [cuerpo, mensaje] of [[{ shippingMethodId: normal, shippingAddress: undefined }, /hace falta la dirección/], [{ shippingMethodId: normal, shippingAddress: { ...CASA, country: "PT", postalCode: "1000-001" } }, /«Envío estándar» no llega a Portugal/],
    [{ shippingMethodId: apagada }, /«Urgente» está desactivada/], [{ shippingMethodId: grande }, /«Paquete grande» es para pedidos desde 100,00/], [{ shippingMethodId: "00000000-0000-4000-8000-000000000000" }, /no existe en esta tienda/]]) {
    r = await pedir(cuerpo);
    assert.equal(r.status, 422, JSON.stringify(cuerpo) + " " + r.texto);
    assert.deepEqual([r.datos.errors[0].field, mensaje.test(r.datos.errors[0].message)], ["shippingMethodId", true], r.datos.errors[0].message);
  }
  // Con precios sin impuestos, el envío también va sin impuestos y se le suma el suyo.
  const t = "/stores/" + (await crear(a.nav, "/stores", { name: "Bici Sur Mayoristas", kind: "mixed", pricesIncludeTax: false })).id;
  const v = (await crear(a.nav, t + "/products", { title: "Rodillo", variant: { price: { amount: "100" } } })).variants[0].id;
  await a.nav.post(t + "/inventory/adjustments", { variantId: v, warehouseId: (await a.nav.get(t + "/inventory")).datos.warehouses[0].id, onHand: 3 });
  const curso = (await crear(a.nav, t + "/products", { title: "Curso de mecánica", delivery: "download", variant: { price: { amount: "30" } } })).variants[0].id;
  const mensajeria = (await crear(a.nav, t + "/shipping-methods", { zoneId: (await crear(a.nav, t + "/shipping-zones", { name: "España", countries: ["ES"] })).id, name: "Mensajería", price: "10" })).id;
  r = await a.nav.post(t + "/orders", { email: "taller@ejemplo.es", items: [{ variantId: v, quantity: 1 }], shippingAddress: CASA, shippingMethodId: mensajeria });
  assert.deepEqual([r.status, r.datos.subtotal, r.datos.shippingTotal, r.datos.taxTotal, r.datos.total], [201, "100.00", "10.00", "23.10", "133.10"]);
  r = await a.nav.post(t + "/orders", { email: "taller@ejemplo.es", items: [{ variantId: curso, quantity: 1 }], shippingAddress: CASA, shippingMethodId: mensajeria });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Este pedido no lleva nada que se envíe"]);
  assert.equal((await a.nav.post(d.T + "/orders", { email: "x@ejemplo.es", items: [{ variantId: d.guantes, quantity: 1, unitPrice: "1" }], shippingAddress: CASA, shippingMethodId: mensajeria })).status, 422, "la forma de envío de otra tienda no vale");
});

test("devolver género ya entregado lo mete otra vez en el almacén y apunta el dinero devuelto de esas unidades", async () => {
  const [M, G] = (await a.nav.get(`${d.T}/orders/${d.dos}`)).datos.items, R = `${d.T}/orders/${d.dos}/returns`, nada = "00000000-0000-4000-8000-000000000000";
  let r = await a.nav.post(`${d.T}/orders/${d.uno}/returns`, { items: [{ orderItemId: M.id, quantity: 1 }], refund: false });
  assert.deepEqual([r.status, r.datos.title], [409, "Ese pedido todavía no ha salido"]);
  const antesM = await hay(d.M), antesG = await hay(d.guantes), clave = { cabeceras: { "idempotency-key": "devolucion-1-del-1002" } };
  r = await a.nav.post(R, { items: [{ orderItemId: M.id, quantity: 1 }], reason: "Talla equivocada", refund: true }, clave);
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.status, r.datos.paymentStatus, r.datos.fulfillmentStatus, r.datos.items.map((l) => l.returned), r.datos.payments[0].refunds.map((x) => x.amount)], ["completed", "partially_refunded", "fulfilled", [1, 0], ["50.00"]]);
  assert.deepEqual(r.datos.returns.map((x) => [x.status, x.reason, x.refunded, x.items.map((i) => [i.quantity, i.restock])]), [["refunded", "Talla equivocada", "50.00", [[1, true]]]]);
  assert.equal((await a.nav.post(R, { items: [{ orderItemId: M.id, quantity: 1 }], reason: "Talla equivocada", refund: true }, clave)).datos.returns.length, 1, "la misma petición repetida no devuelve dos veces");
  assert.deepEqual(await hay(d.M), [antesM[0] + 1, antesM[1], antesM[2] + 1], "la camiseta devuelta vuelve a estar disponible");
  const entrada = (await a.nav.get(`${d.T}/inventory/movements?variantId=${d.M}`)).datos.data[0];
  assert.deepEqual([entrada.reason, entrada.quantity, entrada.note, entrada.referenceType], ["return", 1, "Devolución del pedido #1002", "devolucion"]);
  for (const [malo, campo, mensaje] of [[{ items: [{ orderItemId: M.id, quantity: 3 }], refund: true }, "items.0.quantity", /solo quedan 2 por devolver/], [{ items: [], refund: true }, "items", /qué se devuelve/],
    [{ items: [{ orderItemId: M.id, quantity: 1 }] }, "refund", /si se devuelve el dinero/], [{ items: [{ orderItemId: nada, quantity: 1 }], refund: false }, "items.0.orderItemId", /no es de este pedido/],
    [{ items: [{ orderItemId: M.id, quantity: 1 }, { orderItemId: M.id, quantity: 1 }], refund: false }, "items", /repetida/]]) {
    r = await a.nav.post(R, malo);
    assert.equal(r.status, 422, JSON.stringify(malo) + " " + r.texto);
    assert.deepEqual([r.datos.errors[0].field, mensaje.test(r.datos.errors[0].message)], [campo, true], r.datos.errors[0].message);
  }
  r = await a.nav.post(R, { items: [{ orderItemId: M.id, quantity: 2 }, { orderItemId: G.id, quantity: 1, restock: false }], reason: "Desiste de la compra", refund: true });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.paymentStatus, r.datos.fulfillmentStatus, r.datos.items.map((l) => l.returned), r.datos.returns.map((x) => x.refunded)], ["refunded", "returned", [3, 1], ["50.00", "119.95"]], "devuelto todo: 169,95 € en dos veces");
  assert.deepEqual([(await hay(d.M))[0], await hay(d.guantes)], [antesM[0] + 3, antesG], "los guantes vuelven estropeados y no entran en el almacén");
  r = await a.nav.post(R, { items: [{ orderItemId: M.id, quantity: 1 }], refund: false });
  assert.deepEqual([r.status, /ya se ha devuelto todo/.test(r.datos.errors[0].message)], [422, true]);

  // Sin devolver dinero, y quien no puede devolver dinero.
  const cuatro = (await a.nav.get(d.T + "/orders?q=reparto")).datos.data[0].id, linea = (await a.nav.get(`${d.T}/orders/${cuatro}`)).datos.items[0].id;
  r = await a.nav.post(`${d.T}/orders/${cuatro}/returns`, { items: [{ orderItemId: linea, quantity: 1 }], refund: false });
  assert.deepEqual([r.status, r.datos.paymentStatus, r.datos.fulfillmentStatus, r.datos.returns[0].status, r.datos.returns[0].refunded], [201, "paid", "fulfilled", "received", null]);
  const rol = await a.nav.post("/roles", { name: "Almacén y pedidos", permissions: ["tiendas.ver", "pedidos.ver", "pedidos.gestionar"] });
  const i = await a.nav.post("/invitations", { email: "ana-pedidos@ejemplo.es", roleId: rol.datos.id });
  await e.olvidarTopes();
  await new Navegador(e.base).post(`/auth/invitations/${i.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Ana Gil", password: CLAVE });
  const ana = await entrarComo(e, "ana-pedidos@ejemplo.es", CLAVE);
  r = await ana.post(`${d.T}/orders/${cuatro}/returns`, { items: [{ orderItemId: linea, quantity: 1 }], refund: true });
  assert.deepEqual([r.status, /no tienes permiso para devolver dinero/.test(r.datos.detail)], [403, true]);
  r = await ana.post(`${d.T}/orders/${cuatro}/returns`, { items: [{ orderItemId: linea, quantity: 1 }], refund: false });
  assert.deepEqual([r.status, r.datos.fulfillmentStatus, r.datos.payments], [201, "returned", null], "puede apuntar que el género ha vuelto, y no ve los cobros");
  assert.equal((await b.nav.post(R, { items: [{ orderItemId: M.id, quantity: 1 }], refund: false })).status, 404);
  assert.equal((await a.nav.get(`${d.T}/orders/${d.dos}/history`)).datos.data.at(-1).toStatus, "returned");
  assert.equal((await a.nav.get("/audit-logs?limit=10&action=pedido.devolucion")).datos.data.length, 4);
});

test("los pedidos de un cliente salen en la copia de sus datos y, si pide que se borren, se quedan sin su correo ni sus señas", async () => {
  let r = await a.nav.get(`${d.T}/customers/${d.lucia}/export`);
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(r.datos.orders.map((p) => [p.number, p.status, p.total, p.items.map((l) => [l.productTitle, l.quantity, l.total]), p.addresses.map((x) => [x.kind, x.line1]).sort()]),
    [[1001, "confirmed", "119.80", [["Maillot Sierra Nevada", 2, "119.80"]], [["billing", "Calle Ancha, 12"], ["shipping", "Calle Ancha, 12"]]], [1003, "cancelled", "79.80", [["Guantes de invierno", 4, "79.80"]], []]]);
  assert.equal((await a.nav.post(`${d.T}/customers/${d.lucia}/anonymize`)).status, 200);
  const p = (await a.nav.get(`${d.T}/orders/${d.uno}`)).datos;
  assert.deepEqual([p.email, p.customerName, p.customerNote, p.total, p.items.length], [`borrado-${d.lucia}@cliente.invalid`, null, null, "119.80", 1], "el pedido sigue con sus importes, sin datos de la persona");
  assert.deepEqual([p.shippingAddress.name, p.shippingAddress.line1, p.shippingAddress.phone, p.shippingAddress.city, p.shippingAddress.postalCode, p.shippingAddress.country], ["Datos borrados", "—", null, "Valdepeñas", "13300", "ES"]);
  assert.doesNotMatch(JSON.stringify((await a.nav.get(d.T + "/orders")).datos) + JSON.stringify(p), /lucia@|Lucía|Calle Ancha|600 111 222|Llamar antes/);
  assert.deepEqual((await a.nav.get(d.T + "/orders?q=lucia")).datos.data, [], "ya no se le encuentra por su correo");
  assert.equal((await a.nav.post(d.T + "/orders", { customerId: d.lucia, items: [{ variantId: d.guantes, quantity: 1, unitPrice: "1" }] })).status, 422, "a un cliente sin datos no se le apuntan pedidos nuevos");
});
