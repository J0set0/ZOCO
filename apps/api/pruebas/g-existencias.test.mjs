// Existencias: almacenes, ajustes, traspasos, movimientos y avisos de pocas unidades. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario, entrarComo, rolDeSistema } from "./_ayuda.mjs";

let e, a, b;
const d = {};
const CLAVE = "una frase larga para entrar";
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const fila = async (nav, tienda, variante) => (await nav.get(`/stores/${tienda}/inventory?limit=100`)).datos.data.find((x) => x.id === variante);
const ajustar = (cuerpo, opciones) => a.nav.post(`/stores/${d.fisica}/inventory/adjustments`, cuerpo, opciones);

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
});
after(() => e.cerrar());

test("una tienda con género propio nace con su almacén; las digitales y las de dropshipping, sin ninguno", async () => {
  assert.deepEqual((await a.nav.get("/warehouses")).datos.data, []);
  d.fisica = (await crear(a.nav, "/stores", { name: "Bici Sur", kind: "physical" })).id;
  let r = await a.nav.get("/warehouses");
  assert.deepEqual(r.datos.data.map((x) => [x.code, x.name, x.country, x.isActive, x.stores.map((s) => s.name)]), [["PRINCIPAL", "Almacén principal", "ES", true, ["Bici Sur"]]]);
  d.principal = r.datos.data[0].id;
  d.mixta = (await crear(a.nav, "/stores", { name: "Bici Sur Outlet", kind: "mixed" })).id;
  d.digital = (await crear(a.nav, "/stores", { name: "Plantillas Cuadra", kind: "digital" })).id;
  d.drop = (await crear(a.nav, "/stores", { name: "Bici Sur Dropshipping", kind: "dropshipping" })).id;
  r = await a.nav.get("/warehouses");
  assert.equal(r.datos.data.length, 1, "la segunda tienda usa el almacén que ya había");
  assert.deepEqual(r.datos.data[0].stores.map((s) => s.name).sort(), ["Bici Sur", "Bici Sur Outlet"]);
  assert.deepEqual((await a.nav.get(`/stores/${d.digital}/inventory`)).datos, { data: [], nextCursor: null, warehouses: [] });
  // En dropshipping el género es del proveedor: sus variantes nacen sin control de existencias.
  const p = await crear(a.nav, `/stores/${d.drop}/products`, { title: "Portabidón de carbono" });
  assert.equal(p.variants[0].trackInventory, false);
});

test("los almacenes: código automático sin repetir, y uno con género dentro no se borra", async () => {
  let r = await a.nav.post("/warehouses", { name: "Nave de Valdepeñas", city: "Valdepeñas", region: "Ciudad Real", postalCode: "13300" });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.code, r.datos.city, r.datos.country, r.datos.stores], ["NAVE-DE-VALDEPENAS", "Valdepeñas", "ES", []]);
  d.nave = r.datos.id;
  r = await a.nav.post("/warehouses", { name: "Otra nave", code: "principal" });
  assert.equal(r.status, 422);
  assert.equal(r.datos.errors[0].message, "Ese código ya lo usa otro almacén");
  r = await a.nav.patch("/warehouses/" + d.nave, { name: "Nave de Valdepeñas (polígono)", code: "valdepenas", isActive: true });
  assert.deepEqual([r.status, r.datos.name, r.datos.code], [200, "Nave de Valdepeñas (polígono)", "VALDEPENAS"]);
  for (const malo of [{ name: "" }, { name: "x", code: "con espacios" }, { name: "x", country: "ZZ" }]) assert.equal((await a.nav.post("/warehouses", malo)).status, 422, JSON.stringify(malo));
  assert.equal((await a.nav.patch("/warehouses/" + d.nave, {})).status, 422);
  const sobra = (await crear(a.nav, "/warehouses", { name: "Trastero" })).id;
  assert.equal((await a.nav.borrar("/warehouses/" + sobra)).status, 204);
  assert.equal((await a.nav.get("/warehouses/" + sobra)).status, 404);
  assert.equal((await crear(a.nav, "/warehouses", { name: "Trastero" })).code, "TRASTERO", "el código del borrado queda libre");
});

test("cada tienda elige qué almacenes usa, por orden; solo en esos puede tener género", async () => {
  let r = await a.nav.put(`/stores/${d.fisica}/warehouses`, { warehouseIds: [d.principal, d.nave] });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual((await a.nav.get(`/stores/${d.fisica}/inventory`)).datos.warehouses.map((x) => x.name), ["Almacén principal", "Nave de Valdepeñas (polígono)"]);
  for (const malo of [{ warehouseIds: [d.principal, d.principal] }, { warehouseIds: ["00000000-0000-4000-8000-000000000000"] }, {}]) assert.equal((await a.nav.put(`/stores/${d.fisica}/warehouses`, malo)).status, 422, JSON.stringify(malo));
  const p = await crear(a.nav, `/stores/${d.fisica}/products`, { title: "Maillot Sierra Nevada", variant: { title: "M", sku: "MAI-M", price: { amount: "59.90" } } });
  d.producto = p.id; d.M = p.variants[0].id;
  d.L = (await crear(a.nav, `/stores/${d.fisica}/products/${p.id}/variants`, { title: "L", sku: "MAI-L" })).id;
  d.guia = (await crear(a.nav, `/stores/${d.mixta}/products`, { title: "Guía de rutas en PDF", delivery: "download" })).variants[0].id;
  r = await a.nav.get(`/stores/${d.fisica}/inventory`);
  assert.deepEqual(r.datos.data.map((x) => [x.productTitle, x.title, x.sku, x.onHand, x.reserved, x.available, x.lowStockThreshold, x.low]), [["Maillot Sierra Nevada", "M", "MAI-M", 0, 0, 0, null, false], ["Maillot Sierra Nevada", "L", "MAI-L", 0, 0, 0, null, false]]);
  assert.deepEqual(r.datos.data[0].warehouses.map((w) => [w.name, w.onHand]), [["Almacén principal", 0], ["Nave de Valdepeñas (polígono)", 0]]);
  assert.deepEqual((await a.nav.get(`/stores/${d.mixta}/inventory`)).datos.data, [], "lo que se descarga no aparece en existencias");
});

test("los ajustes suman, restan o fijan lo contado; nunca dejan menos de cero y repetir la petición no cuenta dos veces", async () => {
  let r = await ajustar({ variantId: d.M, warehouseId: d.principal, quantity: 10, note: "Recuento inicial" });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual(r.datos, { variantId: d.M, warehouseId: d.principal, onHand: 10, changed: 10 });
  assert.deepEqual((await ajustar({ variantId: d.M, warehouseId: d.principal, quantity: -3 })).datos.onHand, 7);
  r = await ajustar({ variantId: d.M, warehouseId: d.principal, quantity: -8 });
  assert.equal(r.status, 422);
  assert.equal(r.datos.errors[0].message, "No hay bastante: en ese almacén hay 7");
  r = await ajustar({ variantId: d.M, warehouseId: d.principal, onHand: 20, note: "Inventario de noviembre" });
  assert.deepEqual([r.datos.onHand, r.datos.changed], [20, 13], "al fijar lo contado se apunta la diferencia");
  assert.deepEqual((await ajustar({ variantId: d.M, warehouseId: d.principal, onHand: 20 })).datos.changed, 0, "si coincide no se apunta nada");
  const clave = { cabeceras: { "idempotency-key": "ajuste-maillot-0001" } };
  assert.equal((await ajustar({ variantId: d.L, warehouseId: d.principal, quantity: 4 }, clave)).datos.onHand, 4);
  assert.equal((await ajustar({ variantId: d.L, warehouseId: d.principal, quantity: 4 }, clave)).datos.onHand, 4);
  assert.equal((await fila(a.nav, d.fisica, d.L)).onHand, 4, "la misma clave no suma dos veces");
  for (const [malo, campo] of [[{ variantId: d.M, warehouseId: d.principal }, "quantity"], [{ variantId: d.M, warehouseId: d.principal, quantity: 1, onHand: 5 }, "quantity"], [{ variantId: d.M, warehouseId: d.principal, quantity: 0 }, "quantity"],
    [{ variantId: d.M, warehouseId: d.principal, quantity: 1.5 }, "quantity"], [{ variantId: d.M, warehouseId: d.principal, onHand: -1 }, "onHand"], [{ variantId: d.guia, warehouseId: d.principal, quantity: 1 }, "variantId"],
    [{ variantId: "00000000-0000-4000-8000-000000000000", warehouseId: d.principal, quantity: 1 }, "variantId"], [{ variantId: d.M, warehouseId: (await a.nav.get("/warehouses")).datos.data.find((x) => x.code === "TRASTERO").id, quantity: 1 }, "warehouseId"]]) {
    r = await ajustar(malo);
    assert.equal(r.status, 422, JSON.stringify(malo));
    assert.equal(r.datos.errors[0].field, campo, JSON.stringify(malo));
  }
  r = await a.nav.post(`/stores/${d.mixta}/inventory/adjustments`, { variantId: d.guia, warehouseId: d.principal, quantity: 1 });
  assert.match(r.datos.errors[0].message, /Un producto que se descarga no lleva existencias/);
  assert.equal((await fila(a.nav, d.fisica, d.M)).onHand, 20, "los intentos fallidos no cambian nada");
});

test("un traspaso mueve unidades de un almacén a otro, o no mueve nada", async () => {
  const traspasar = (cuerpo) => a.nav.post(`/stores/${d.fisica}/inventory/transfers`, cuerpo);
  let r = await traspasar({ variantId: d.M, fromWarehouseId: d.principal, toWarehouseId: d.nave, quantity: 5, note: "Para la feria" });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.from.onHand, r.datos.to.onHand], [15, 5]);
  r = await traspasar({ variantId: d.M, fromWarehouseId: d.nave, toWarehouseId: d.principal, quantity: 6 });
  assert.equal(r.status, 422);
  assert.equal(r.datos.errors[0].message, "No hay bastante: en ese almacén hay 5");
  const f = await fila(a.nav, d.fisica, d.M);
  assert.deepEqual([f.onHand, f.warehouses.map((w) => w.onHand)], [20, [15, 5]], "si no hay bastante no sale ni entra nada");
  for (const malo of [{ variantId: d.M, fromWarehouseId: d.principal, toWarehouseId: d.principal, quantity: 1 }, { variantId: d.M, fromWarehouseId: d.principal, toWarehouseId: d.nave, quantity: 0 }, { variantId: d.M, fromWarehouseId: d.principal, toWarehouseId: d.nave, quantity: -2 }])
    assert.equal((await traspasar(malo)).status, 422, JSON.stringify(malo));
  // Con género dentro, ni la tienda puede dejar de usar el almacén ni el almacén se puede borrar.
  r = await a.nav.put(`/stores/${d.fisica}/warehouses`, { warehouseIds: [d.principal] });
  assert.equal(r.status, 409);
  assert.match(r.datos.title, /aún tiene existencias en «Nave de Valdepeñas/);
  r = await a.nav.borrar("/warehouses/" + d.nave);
  assert.equal(r.status, 409);
  assert.match(r.datos.detail, /Quedan 5 unidades/);
});

test("cada entrada y salida queda apuntada, con quién la hizo, y no se puede borrar", async () => {
  let r = await a.nav.get(`/stores/${d.fisica}/inventory/movements?variantId=${d.M}`);
  assert.deepEqual(r.datos.data.map((m) => [m.reason, m.quantity, m.warehouseName, m.note]), [
    ["transfer_in", 5, "Nave de Valdepeñas (polígono)", "Para la feria"], ["transfer_out", -5, "Almacén principal", "Para la feria"],
    ["adjustment", 13, "Almacén principal", "Inventario de noviembre"], ["adjustment", -3, "Almacén principal", null], ["adjustment", 10, "Almacén principal", "Recuento inicial"]]);
  assert.deepEqual([r.datos.data[0].productTitle, r.datos.data[0].variantTitle, r.datos.data[0].sku, r.datos.data[0].by], ["Maillot Sierra Nevada", "M", "MAI-M", "Propietaria 1"]);
  assert.equal(r.datos.data.reduce((n, m) => n + m.quantity, 0), 20, "la suma de los movimientos da lo que hay");
  assert.equal((await a.nav.get(`/stores/${d.fisica}/inventory/movements?warehouseId=${d.nave}`)).datos.data.length, 1);
  assert.equal((await a.nav.get(`/stores/${d.fisica}/inventory/movements?limit=2`)).datos.nextCursor !== null, true);
  // La aplicación no puede cambiar ni borrar un movimiento: la base de datos no le deja.
  const app = new (await import("pg")).default.Client({ connectionString: e.urlApp });
  await app.connect();
  try {
    await app.query("BEGIN"); await app.query("SELECT set_config('app.organization_id', $1, true)", [a.org]);
    await assert.rejects(app.query("DELETE FROM stock_movements"), /permission denied/);
    await app.query("ROLLBACK"); await app.query("BEGIN"); await app.query("SELECT set_config('app.organization_id', $1, true)", [a.org]);
    await assert.rejects(app.query("UPDATE stock_movements SET quantity = 999"), /permission denied/);
    await app.query("ROLLBACK");
  } finally { await app.end(); }
});

test("el aviso de pocas existencias cuenta lo disponible: lo que hay menos lo apartado para pedidos", async () => {
  const aviso = (variante, n) => a.nav.patch(`/stores/${d.fisica}/inventory/${variante}/threshold`, { lowStockThreshold: n });
  let r = await aviso(d.M, 8);
  assert.deepEqual([r.status, r.datos.lowStockThreshold], [200, 8]);
  await aviso(d.L, 5);
  let f = await fila(a.nav, d.fisica, d.M);
  assert.deepEqual([f.lowStockThreshold, f.low], [8, false]);
  r = await a.nav.get(`/stores/${d.fisica}/inventory?low=true`);
  assert.deepEqual(r.datos.data.map((x) => x.title), ["L"], "de la L quedan 4 y se avisa con 5");
  // Un pedido aparta 14 de las 15 del almacén principal: quedan 6 disponibles entre los dos almacenes.
  await e.raiz.query("UPDATE stock_items SET reserved = 14 WHERE variant_id = $1 AND warehouse_id = $2", [d.M, d.principal]);
  f = await fila(a.nav, d.fisica, d.M);
  assert.deepEqual([f.onHand, f.reserved, f.available, f.low], [20, 14, 6, true]);
  assert.deepEqual((await a.nav.get(`/stores/${d.fisica}/inventory?low=true`)).datos.data.map((x) => x.title), ["M", "L"]);
  r = await ajustar({ variantId: d.M, warehouseId: d.principal, quantity: -2 });
  assert.equal(r.status, 422);
  assert.equal(r.datos.errors[0].message, "No hay bastante: en ese almacén hay 15, y 14 están apartadas para pedidos");
  assert.equal((await ajustar({ variantId: d.M, warehouseId: d.principal, onHand: 13 })).status, 422, "tampoco al fijar lo contado");
  assert.equal((await ajustar({ variantId: d.M, warehouseId: d.principal, quantity: -1 })).datos.onHand, 14);
  await e.raiz.query("UPDATE stock_items SET reserved = 0 WHERE variant_id = $1", [d.M]);
  assert.equal((await aviso(d.M, null)).datos.lowStockThreshold, null);
  assert.equal((await fila(a.nav, d.fisica, d.M)).low, false);
  for (const malo of [-1, 2.5, "muchas"]) assert.equal((await aviso(d.M, malo)).status, 422, String(malo));
  assert.equal((await aviso(d.guia, 3)).status, 422);
  assert.deepEqual((await a.nav.get(`/stores/${d.fisica}/inventory?q=mai-l`)).datos.data.map((x) => x.title), ["L"]);
  assert.deepEqual((await a.nav.get(`/stores/${d.fisica}/inventory?q=sierra`)).datos.data.length, 2);
});

test("otra organización no ve los almacenes ni las existencias; quien solo lee no cambia nada; archivada no se toca", async () => {
  assert.deepEqual((await b.nav.get("/warehouses")).datos.data, []);
  for (const [metodo, ruta, cuerpo] of [["GET", "/warehouses/" + d.principal], ["PATCH", "/warehouses/" + d.principal, { name: "Mío" }], ["DELETE", "/warehouses/" + d.nave], ["GET", `/stores/${d.fisica}/inventory`],
    ["POST", `/stores/${d.fisica}/inventory/adjustments`, { variantId: d.M, warehouseId: d.principal, quantity: 1 }], ["GET", `/stores/${d.fisica}/inventory/movements`], ["PUT", `/stores/${d.fisica}/warehouses`, { warehouseIds: [] }]])
    assert.equal((await b.nav.pedir(metodo, ruta, cuerpo)).status, 404, metodo + " " + ruta);
  // Ni usando en su tienda un almacén de la otra organización.
  const deB = (await crear(b.nav, "/stores", { name: "Azahar", kind: "physical" })).id;
  assert.equal((await b.nav.put(`/stores/${deB}/warehouses`, { warehouseIds: [d.nave] })).status, 422);
  const pB = await crear(b.nav, `/stores/${deB}/products`, { title: "Cuaderno" });
  assert.equal((await b.nav.post(`/stores/${deB}/inventory/adjustments`, { variantId: pB.variants[0].id, warehouseId: d.principal, quantity: 1 })).status, 422);
  assert.equal((await b.nav.post(`/stores/${deB}/inventory/adjustments`, { variantId: d.M, warehouseId: (await b.nav.get("/warehouses")).datos.data[0].id, quantity: 1 })).status, 422);

  const i = await a.nav.post("/invitations", { email: "marta-almacen@ejemplo.es", roleId: await rolDeSistema(e, "lector") });
  await e.olvidarTopes();
  await new Navegador(e.base).post(`/auth/invitations/${i.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Marta", password: CLAVE });
  const marta = await entrarComo(e, "marta-almacen@ejemplo.es", CLAVE);
  for (const ruta of ["/warehouses", `/stores/${d.fisica}/inventory`, `/stores/${d.fisica}/inventory/movements`]) assert.equal((await marta.get(ruta)).status, 200, ruta);
  for (const [metodo, ruta, cuerpo] of [["POST", "/warehouses", { name: "Truco" }], ["PATCH", "/warehouses/" + d.nave, { name: "Truco" }], ["PUT", `/stores/${d.fisica}/warehouses`, { warehouseIds: [d.principal] }],
    ["POST", `/stores/${d.fisica}/inventory/adjustments`, { variantId: d.M, warehouseId: d.principal, quantity: 1 }], ["PATCH", `/stores/${d.fisica}/inventory/${d.M}/threshold`, { lowStockThreshold: 1 }]])
    assert.equal((await marta.pedir(metodo, ruta, cuerpo)).status, 403, metodo + " " + ruta);

  await a.nav.post(`/stores/${d.fisica}/archive`);
  const r = await ajustar({ variantId: d.M, warehouseId: d.principal, quantity: 1 });
  assert.deepEqual([r.status, r.datos.title], [409, "La tienda está archivada"]);
  assert.equal((await a.nav.get(`/stores/${d.fisica}/inventory`)).status, 200);
  await a.nav.post(`/stores/${d.fisica}/restore`);
  for (const grupo of ["existencias.", "almacen."]) assert.ok((await a.nav.get("/audit-logs?limit=5&action=" + grupo)).datos.data.length > 0, "falta en el registro: " + grupo);
});

test("una tienda duplicada usa los mismos almacenes, pero empieza sin género", async () => {
  const copia = (await crear(a.nav, `/stores/${d.fisica}/duplicate`, { name: "Bici Sur Portugal" })).id;
  const r = await a.nav.get(`/stores/${copia}/inventory`);
  assert.deepEqual(r.datos.warehouses.map((x) => x.name), ["Almacén principal", "Nave de Valdepeñas (polígono)"]);
  assert.deepEqual(r.datos.data, []);
});
