// Compras: proveedores y pedidos de compra que dan entrada al género. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario, entrarComo, rolDeSistema } from "./_ayuda.mjs";

let e, a, b;
const d = {};
const CLAVE = "una frase larga para entrar";
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const hay = async (variante) => (await a.nav.get(`/stores/${d.tienda}/inventory?limit=100`)).datos.data.find((x) => x.id === variante);

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
  d.tienda = (await crear(a.nav, "/stores", { name: "Bici Sur", kind: "physical" })).id;
  d.digital = (await crear(a.nav, "/stores", { name: "Plantillas Cuadra", kind: "digital" })).id;
  d.principal = (await a.nav.get("/warehouses")).datos.data[0].id;
  const p = await crear(a.nav, `/stores/${d.tienda}/products`, { title: "Maillot Sierra Nevada", variant: { title: "M", sku: "MAI-M" } });
  d.M = p.variants[0].id;
  d.L = (await crear(a.nav, `/stores/${d.tienda}/products/${p.id}/variants`, { title: "L", sku: "MAI-L" })).id;
  d.pdf = (await crear(a.nav, `/stores/${d.digital}/products`, { title: "Control de gastos 2027" })).variants[0].id;
});
after(() => e.cerrar());

test("los proveedores se dan de alta, se cambian y se asignan a las variantes que sirven, con su coste", async () => {
  let r = await a.nav.post("/suppliers", { name: "Textiles Manchegos, S. L.", email: "Pedidos@TextilesManchegos.es", phone: "926 111 222", country: "es", leadTimeDays: 10, notes: "Pedido mínimo: 20 unidades." });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.email, r.datos.country, r.datos.countryName, r.datos.isDropshipper, r.datos.leadTimeDays], ["pedidos@textilesmanchegos.es", "ES", "España", false, 10]);
  d.textiles = r.datos.id;
  d.otro = (await crear(a.nav, "/suppliers", { name: "Almacenes Díaz", isDropshipper: true })).id;
  for (const malo of [{ name: "" }, { name: "x", email: "no-es-correo" }, { name: "x", country: "ZZ" }, { name: "x", leadTimeDays: -1 }, { name: "x", phone: "abc" }]) assert.equal((await a.nav.post("/suppliers", malo)).status, 422, JSON.stringify(malo));
  r = await a.nav.patch("/suppliers/" + d.otro, { name: "Almacenes Díaz e Hijos", leadTimeDays: null });
  assert.deepEqual([r.status, r.datos.name], [200, "Almacenes Díaz e Hijos"]);
  assert.deepEqual((await a.nav.get("/suppliers")).datos.data.map((p) => p.name), ["Almacenes Díaz e Hijos", "Textiles Manchegos, S. L."]);
  r = await a.nav.put(`/stores/${d.tienda}/variants/${d.M}/suppliers`, { suppliers: [{ supplierId: d.textiles, supplierSku: "TM-4471", costAmount: "24,5" }, { supplierId: d.otro, costAmount: 26, isPrimary: true }] });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(r.datos.suppliers.map((s) => [s.name, s.costAmount, s.currency, s.isPrimary, s.supplierSku]), [["Almacenes Díaz e Hijos", "26.00", "EUR", true, null], ["Textiles Manchegos, S. L.", "24.50", "EUR", false, "TM-4471"]]);
  for (const malo of [{ suppliers: [{ supplierId: d.textiles, costAmount: "1" }, { supplierId: d.textiles, costAmount: "2" }] }, { suppliers: [{ supplierId: d.textiles, costAmount: "1", isPrimary: true }, { supplierId: d.otro, costAmount: "2", isPrimary: true }] },
    { suppliers: [{ supplierId: "00000000-0000-4000-8000-000000000000", costAmount: "1" }] }, { suppliers: [{ supplierId: d.textiles, costAmount: "-1" }] }])
    assert.equal((await a.nav.put(`/stores/${d.tienda}/variants/${d.M}/suppliers`, malo)).status, 422, JSON.stringify(malo));
  assert.equal((await a.nav.put(`/stores/${d.digital}/variants/${d.M}/suppliers`, { suppliers: [] })).status, 404, "la variante se busca en su tienda");
});

test("un pedido de compra nace en borrador con su número y su total; solo admite género que el almacén puede recibir", async () => {
  let r = await a.nav.post("/purchase-orders", { supplierId: d.textiles, warehouseId: d.principal, expectedAt: "2026-12-15", items: [{ variantId: d.M, quantity: 30, unitCost: "24,50" }, { variantId: d.L, quantity: 20, unitCost: 25.1 }] });
  assert.equal(r.status, 201, r.texto);
  d.compra = r.datos.id; d.lineaM = r.datos.items[0].id; d.lineaL = r.datos.items[1].id;
  assert.deepEqual([r.datos.number, r.datos.status, r.datos.currency, r.datos.total, r.datos.supplierName, r.datos.warehouseName, r.datos.orderedAt], ["OC-000001", "draft", "EUR", "1237.00", "Textiles Manchegos, S. L.", "Almacén principal", null]);
  assert.deepEqual(r.datos.items.map((l) => [l.productTitle, l.variantTitle, l.sku, l.quantityOrdered, l.quantityReceived, l.pending, l.unitCost, l.lineTotal]),
    [["Maillot Sierra Nevada", "M", "MAI-M", 30, 0, 30, "24.50", "735.00"], ["Maillot Sierra Nevada", "L", "MAI-L", 20, 0, 20, "25.10", "502.00"]]);
  assert.equal((await crear(a.nav, "/purchase-orders", { supplierId: d.otro, warehouseId: d.principal, items: [{ variantId: d.M, quantity: 1, unitCost: "0.10" }] })).number, "OC-000002", "los números van seguidos");
  const nave = (await crear(a.nav, "/warehouses", { name: "Nave que no usa nadie" })).id;
  for (const [malo, campo] of [[{ supplierId: d.textiles, warehouseId: d.principal, items: [] }, "items"], [{ supplierId: d.textiles, warehouseId: d.principal, items: [{ variantId: d.M, quantity: 0, unitCost: "1" }] }, "items.0.quantity"],
    [{ supplierId: d.textiles, warehouseId: d.principal, items: [{ variantId: d.M, quantity: 1, unitCost: "1" }, { variantId: d.M, quantity: 2, unitCost: "1" }] }, "items"],
    [{ supplierId: d.textiles, warehouseId: d.principal, items: [{ variantId: d.pdf, quantity: 1, unitCost: "1" }] }, "items.0.variantId"], [{ supplierId: d.textiles, warehouseId: nave, items: [{ variantId: d.M, quantity: 1, unitCost: "1" }] }, "items.0.variantId"],
    [{ supplierId: "00000000-0000-4000-8000-000000000000", warehouseId: d.principal, items: [{ variantId: d.M, quantity: 1, unitCost: "1" }] }, "supplierId"], [{ supplierId: d.textiles, warehouseId: d.principal, expectedAt: "mañana", items: [{ variantId: d.M, quantity: 1, unitCost: "1" }] }, "expectedAt"]]) {
    r = await a.nav.post("/purchase-orders", malo);
    assert.equal(r.status, 422, JSON.stringify(malo));
    assert.equal(r.datos.errors[0].field, campo, JSON.stringify(malo));
  }
  assert.match((await a.nav.post("/purchase-orders", { supplierId: d.textiles, warehouseId: nave, items: [{ variantId: d.M, quantity: 1, unitCost: "1" }] })).datos.errors[0].message, /La tienda «Bici Sur» no usa ese almacén/);
  r = await a.nav.patch("/purchase-orders/" + d.compra, { items: [{ variantId: d.M, quantity: 40, unitCost: "24.50" }, { variantId: d.L, quantity: 20, unitCost: "25.10" }] });
  assert.deepEqual([r.status, r.datos.total, r.datos.items[0].quantityOrdered], [200, "1482.00", 40]);
  d.lineaM = r.datos.items[0].id; d.lineaL = r.datos.items[1].id;
  r = await a.nav.get("/purchase-orders");
  assert.deepEqual(r.datos.data.map((c) => [c.number, c.status, c.total, c.lines]), [["OC-000002", "draft", "0.10", 1], ["OC-000001", "draft", "1482.00", 2]]);
});

test("lo que llega entra en el almacén: por partes, nunca más de lo pedido y sin contarse dos veces", async () => {
  let r = await a.nav.post(`/purchase-orders/${d.compra}/receive`, { items: [{ itemId: d.lineaM, quantity: 1 }] });
  assert.equal(r.status, 409, "un borrador no puede recibir");
  r = await a.nav.post(`/purchase-orders/${d.compra}/send`);
  assert.deepEqual([r.status, r.datos.status, r.datos.orderedAt !== null], [200, "sent", true]);
  assert.equal((await a.nav.post(`/purchase-orders/${d.compra}/send`)).datos.status, "sent", "enviarlo dos veces no rompe nada");
  assert.equal((await a.nav.patch("/purchase-orders/" + d.compra, { expectedAt: null })).status, 409, "enviado ya no se cambia");
  const clave = { cabeceras: { "idempotency-key": "recibir-oc1-primera-entrega" } };
  r = await a.nav.post(`/purchase-orders/${d.compra}/receive`, { items: [{ itemId: d.lineaM, quantity: 25 }, { itemId: d.lineaL, quantity: 20 }] }, clave);
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.status, r.datos.receivedAt, r.datos.items.map((l) => [l.quantityReceived, l.pending])], ["partially_received", null, [[25, 15], [20, 0]]]);
  assert.equal((await a.nav.post(`/purchase-orders/${d.compra}/receive`, { items: [{ itemId: d.lineaM, quantity: 25 }, { itemId: d.lineaL, quantity: 20 }] }, clave)).status, 200);
  assert.deepEqual([(await hay(d.M)).onHand, (await hay(d.L)).onHand], [25, 20], "repetir la petición con la misma clave no da entrada dos veces");
  r = await a.nav.post(`/purchase-orders/${d.compra}/receive`, { items: [{ itemId: d.lineaM, quantity: 16 }] });
  assert.equal(r.status, 422);
  assert.equal(r.datos.errors[0].message, "De «Maillot Sierra Nevada · M» solo faltan por llegar 15");
  for (const malo of [{ items: [] }, { items: [{ itemId: d.lineaM, quantity: 0 }] }, { items: [{ itemId: d.lineaM, quantity: 1 }, { itemId: d.lineaM, quantity: 1 }] }, { items: [{ itemId: "00000000-0000-4000-8000-000000000000", quantity: 1 }] }])
    assert.equal((await a.nav.post(`/purchase-orders/${d.compra}/receive`, malo)).status, 422, JSON.stringify(malo));
  const movimientos = (await a.nav.get(`/stores/${d.tienda}/inventory/movements?variantId=${d.M}`)).datos.data;
  assert.deepEqual(movimientos.map((m) => [m.reason, m.quantity, m.note, m.referenceType, m.referenceId]), [["purchase", 25, "OC-000001", "pedido_de_compra", d.compra]]);
  r = await a.nav.post(`/purchase-orders/${d.compra}/receive`, { items: [{ itemId: d.lineaM, quantity: 15 }] });
  assert.deepEqual([r.datos.status, r.datos.receivedAt !== null, (await hay(d.M)).onHand], ["received", true, 40]);
  assert.equal((await a.nav.post(`/purchase-orders/${d.compra}/receive`, { items: [{ itemId: d.lineaM, quantity: 1 }] })).status, 409, "recibido entero ya no admite más");
});

test("un borrador se borra, uno enviado se cancela y uno recibido se queda como está", async () => {
  const borrador = (await a.nav.get("/purchase-orders?status=draft")).datos.data[0].id;
  let r = await a.nav.borrar("/purchase-orders/" + borrador);
  assert.deepEqual([r.status, r.datos], [200, { deleted: true }]);
  assert.equal((await a.nav.get("/purchase-orders/" + borrador)).status, 404);
  const otra = await crear(a.nav, "/purchase-orders", { supplierId: d.textiles, warehouseId: d.principal, items: [{ variantId: d.L, quantity: 10, unitCost: "25" }] });
  assert.equal(otra.number, "OC-000002", "el número de un borrador borrado se vuelve a usar: no llegó a salir de casa");
  await a.nav.post(`/purchase-orders/${otra.id}/send`);
  await a.nav.post(`/purchase-orders/${otra.id}/receive`, { items: [{ itemId: otra.items[0].id, quantity: 4 }] });
  r = await a.nav.borrar("/purchase-orders/" + d.textiles);
  assert.equal(r.status, 404);
  r = await a.nav.borrar("/suppliers/" + d.textiles);
  assert.equal(r.status, 409, "con un pedido a medias no se borra el proveedor");
  r = await a.nav.borrar("/purchase-orders/" + otra.id);
  assert.deepEqual([r.status, r.datos], [200, { deleted: false }]);
  assert.equal((await a.nav.get("/purchase-orders/" + otra.id)).datos.status, "cancelled");
  assert.equal((await hay(d.L)).onHand, 24, "lo que ya había llegado se queda en el almacén");
  assert.equal((await a.nav.post(`/purchase-orders/${otra.id}/receive`, { items: [{ itemId: otra.items[0].id, quantity: 1 }] })).status, 409);
  assert.equal((await a.nav.borrar("/purchase-orders/" + d.compra)).status, 409, "recibido entero no se cancela");
  assert.deepEqual((await a.nav.get("/purchase-orders?status=open")).datos.data, []);
  assert.equal((await a.nav.borrar("/suppliers/" + d.textiles)).status, 204);
  assert.equal((await a.nav.get("/purchase-orders/" + d.compra)).datos.supplierName, "Textiles Manchegos, S. L.", "el pedido antiguo conserva a su proveedor");
  assert.deepEqual((await a.nav.get("/suppliers")).datos.data.map((p) => p.name), ["Almacenes Díaz e Hijos"]);
});

test("otra organización no ve las compras ni los proveedores; quien solo lee no compra; quien lleva una sola tienda tampoco", async () => {
  assert.deepEqual((await b.nav.get("/suppliers")).datos.data, []);
  assert.deepEqual((await b.nav.get("/purchase-orders")).datos.data, []);
  for (const [metodo, ruta, cuerpo] of [["GET", "/suppliers/" + d.otro], ["PATCH", "/suppliers/" + d.otro, { name: "Mío" }], ["GET", "/purchase-orders/" + d.compra], ["POST", `/purchase-orders/${d.compra}/send`], ["DELETE", "/purchase-orders/" + d.compra]])
    assert.equal((await b.nav.pedir(metodo, ruta, cuerpo)).status, 404, metodo + " " + ruta);
  const deB = (await crear(b.nav, "/stores", { name: "Azahar", kind: "physical" })).id;
  const almacenDeB = (await b.nav.get("/warehouses")).datos.data[0].id, proveedorDeB = (await crear(b.nav, "/suppliers", { name: "Papeles del Sur" })).id;
  assert.equal((await b.nav.post("/purchase-orders", { supplierId: d.otro, warehouseId: almacenDeB, items: [{ variantId: d.M, quantity: 1, unitCost: "1" }] })).status, 422, "ni el proveedor ni la variante de otra organización valen");
  assert.equal((await b.nav.post("/purchase-orders", { supplierId: proveedorDeB, warehouseId: almacenDeB, items: [{ variantId: d.M, quantity: 1, unitCost: "1" }] })).status, 422);
  assert.equal((await crear(b.nav, "/purchase-orders", { supplierId: proveedorDeB, warehouseId: almacenDeB, items: [{ variantId: (await crear(b.nav, `/stores/${deB}/products`, { title: "Cuaderno" })).variants[0].id, quantity: 5, unitCost: "1.20" }] })).number, "OC-000001", "cada organización lleva su numeración");

  const invitar = async (correo, rol, tienda) => {
    const i = await a.nav.post("/invitations", { email: correo, roleId: await rolDeSistema(e, rol), ...(tienda ? { storeId: tienda } : {}) });
    await e.olvidarTopes();
    await new Navegador(e.base).post(`/auth/invitations/${i.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Persona de prueba", password: CLAVE });
    return entrarComo(e, correo, CLAVE);
  };
  const marta = await invitar("marta-compras@ejemplo.es", "lector");
  for (const ruta of ["/suppliers", "/purchase-orders", "/purchase-orders/" + d.compra]) assert.equal((await marta.get(ruta)).status, 200, ruta);
  for (const [metodo, ruta, cuerpo] of [["POST", "/suppliers", { name: "Truco" }], ["POST", "/purchase-orders", { supplierId: d.otro, warehouseId: d.principal, items: [{ variantId: d.M, quantity: 1, unitCost: "1" }] }],
    ["POST", `/purchase-orders/${d.compra}/receive`, { items: [{ itemId: d.lineaM, quantity: 1 }] }], ["PUT", `/stores/${d.tienda}/variants/${d.M}/suppliers`, { suppliers: [] }]])
    assert.equal((await marta.pedir(metodo, ruta, cuerpo)).status, 403, metodo + " " + ruta);
  const lucia = await invitar("lucia-una-tienda@ejemplo.es", "administrador", d.tienda);
  assert.equal((await lucia.get("/suppliers")).status, 200);
  for (const [metodo, ruta, cuerpo] of [["GET", "/purchase-orders"], ["GET", "/purchase-orders/" + d.compra], ["POST", "/suppliers", { name: "Truco" }], ["POST", "/purchase-orders", { supplierId: d.otro, warehouseId: d.principal, items: [{ variantId: d.M, quantity: 1, unitCost: "1" }] }]]) {
    const r = await lucia.pedir(metodo, ruta, cuerpo);
    assert.equal(r.status, 403, metodo + " " + ruta);
    assert.match(r.datos.detail, /solo para una tienda/);
  }
  for (const grupo of ["compra.", "proveedor."]) assert.ok((await a.nav.get("/audit-logs?limit=5&action=" + grupo)).datos.data.length > 0, "falta en el registro: " + grupo);
});
