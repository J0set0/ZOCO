// Packs de productos: montar un pack con lo que lleva (y lo que no se puede), cuántos quedan según lo que lleva, venderlo apartando
// lo que lleva, darle salida, devolverlo aunque después se haya cambiado el pack, y lo que pasa si algo de lo que lleva deja de venderse.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario } from "./_ayuda.mjs";

let e, a, anonimo;
const d = {};
const CASA = { name: "Lucía Martín Ortega", line1: "Calle Mayor, 3", city: "La Solana", postalCode: "13240", region: "Ciudad Real", country: "ES" };
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const libres = async (variante) => (await e.raiz.query("SELECT coalesce(sum(on_hand), 0)::int AS hay, coalesce(sum(reserved), 0)::int AS apartado FROM stock_items WHERE variant_id = $1", [variante])).rows[0];
const pack = (items) => a.nav.put(`${d.T}/products/${d.pack}/bundle`, { items });

async function comprar(variante, cantidad = 1) {
  await e.olvidarTopes();
  const carrito = (await ok(anonimo.post(d.E + "/carts"))).token;
  const r = await anonimo.post(`${d.E}/carts/${carrito}/items`, { variantId: variante, quantity: cantidad });
  if (r.status >= 300) return r;
  return anonimo.post(`${d.E}/carts/${carrito}/checkout`, { email: "lucia@ejemplo.es", paymentMethodId: d.transferencia, shippingAddress: CASA, shippingMethodId: d.envio });
}

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Casa Albar");
  anonimo = new Navegador(e.base);
  d.tienda = (await crear(a.nav, "/stores", { name: "Casa Albar", kind: "mixed", shipping: { price: "4,95" } })).id;
  d.T = "/stores/" + d.tienda; d.E = "/storefront/" + d.tienda;
  const clases = (await ok(a.nav.get(d.T + "/tax-classes"))).data;
  d.reducido = clases.find((c) => c.key === "reducido").id;
  const nuevo = async (title, extra = {}) => crear(a.nav, d.T + "/products", { title, ...extra, variant: { price: { amount: "10" }, ...(extra.variant ?? {}) } });
  const bolso = await nuevo("Bolso Alba", { variant: { sku: "BOL-1", weightGrams: 800, price: { amount: "120" } } });
  const cartera = await nuevo("Cartera Brisa", { variant: { sku: "CAR-1", weightGrams: 200, price: { amount: "45" } } });
  const guia = await nuevo("Guía de cuidados", { delivery: "download" });
  const libro = await nuevo("Libro de piel", { taxClassId: d.reducido, variant: { weightGrams: 300 } });
  const caja = await nuevo("Pack regalo", { variant: { sku: "PACK-1", price: { amount: "180" } } });
  d.bolso = bolso.variants[0].id; d.cartera = cartera.variants[0].id; d.guia = guia.variants[0].id; d.libro = libro.variants[0].id;
  d.pack = caja.id; d.varPack = caja.variants[0].id; d.carteraProducto = cartera.id;
  const almacen = (await a.nav.get("/warehouses")).datos.data[0].id;
  d.almacen = almacen;
  await ok(a.nav.post(d.T + "/inventory/adjustments", { variantId: d.bolso, warehouseId: almacen, onHand: 5 }));
  await ok(a.nav.post(d.T + "/inventory/adjustments", { variantId: d.cartera, warehouseId: almacen, onHand: 3 }));
  for (const p of [bolso.id, cartera.id, caja.id]) await ok(a.nav.patch(`${d.T}/products/${p}`, { status: "active" }));
  d.envio = (await a.nav.get(d.T + "/shipping-methods")).datos.data[0].id;
  d.transferencia = (await a.nav.get(d.T + "/payment-methods")).datos.data.find((f) => f.provider === "transferencia").id;
  await ok(a.nav.patch(`${d.T}/payment-methods/${d.transferencia}`, { isEnabled: true }));
  await ok(a.nav.patch("/organizations/current", { billing: { legalName: "Casa Albar, S. L.", taxId: "B12345674", line1: "Calle Ancha, 12", postalCode: "13300", city: "Valdepeñas", country: "ES" } }));
  await ok(a.nav.patch(d.T + "/settings", { branding: { supportEmail: "hola@casaalbar.es" } }));
  await ok(a.nav.post(d.T + "/publish"));
});
after(async () => { await e?.cerrar(); });

test("montar un pack: lo que lleva, lo que no puede llevar y sus reglas", async () => {
  const fallo = async (items, campo, mensaje) => {
    const r = await pack(items);
    assert.equal(r.status, 422, r.texto);
    assert.deepEqual([r.datos.errors[0].field, r.datos.errors[0].message], [campo, mensaje]);
  };
  await fallo([{ variantId: d.varPack, quantity: 2 }], "items.0.variantId", "Un pack no puede llevarse a sí mismo");
  await fallo([{ variantId: d.bolso, quantity: 1 }, { variantId: d.guia, quantity: 1 }], "items.1.variantId", "«Guía de cuidados» se descarga: un pack solo lleva productos que se envían");
  await fallo([{ variantId: d.bolso, quantity: 1 }, { variantId: d.libro, quantity: 1 }], "items.1.variantId", "«Libro de piel» lleva otro tipo de IVA que el pack. Todo lo del pack tiene que llevar el mismo, para que la factura sea correcta");
  await fallo([{ variantId: d.bolso, quantity: 1 }], "items", "Un pack lleva al menos dos cosas (o dos unidades de una)");
  await fallo([{ variantId: d.bolso, quantity: 1 }, { variantId: d.bolso, quantity: 1 }], "items", "Hay una cosa repetida: súmale las unidades");
  await fallo([{ variantId: d.bolso, quantity: 100 }], "items.0.quantity", "Como mucho 99");
  await fallo([{ variantId: "00000000-0000-4000-8000-000000000000", quantity: 2 }], "items.0.variantId", "Ese producto no existe en esta tienda");

  const opciones = (await ok(a.nav.get(`${d.T}/products/${d.pack}/bundle/options`))).data;
  assert.deepEqual(opciones.map((x) => [x.title, x.sku]), [["Bolso Alba", "BOL-1"], ["Cartera Brisa", "CAR-1"]], "solo lo que se envía, con su mismo IVA y sin el propio pack");
  const p = await ok(pack([{ variantId: d.bolso, quantity: 1 }, { variantId: d.cartera, quantity: 2 }]));
  assert.equal(p.isBundle, true);
  assert.deepEqual(p.bundle.items.map((x) => [x.title, x.quantity, x.sku, x.available]), [["Bolso Alba", 1, "BOL-1", true], ["Cartera Brisa", 2, "CAR-1", true]]);
  assert.deepEqual([p.variants[0].weightGrams, p.variants[0].trackInventory], [1200, true], "pesa lo que lleva y cuenta existencias porque lo que lleva las cuenta");

  // Un pack no tiene existencias propias, no se compra a un proveedor y no tiene más variantes.
  let r = await a.nav.post(d.T + "/inventory/adjustments", { variantId: d.varPack, warehouseId: d.almacen, onHand: 4 });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Un pack no tiene existencias propias: salen de lo que lleva"]);
  r = await a.nav.post(`${d.T}/products/${d.pack}/variants`, { title: "Grande" });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Un pack es de una sola variante. Para otra combinación, crea otro pack"]);
  assert.ok(!(await ok(a.nav.get(d.T + "/inventory?limit=100"))).data.some((x) => x.variantId === d.varPack), "un pack no sale en las existencias");
  // Ni otro pack dentro, ni cambiar el IVA de algo que está en un pack.
  const otro = await crear(a.nav, d.T + "/products", { title: "Pack doble", variant: { price: { amount: "300" } } });
  r = await a.nav.put(`${d.T}/products/${otro.id}/bundle`, { items: [{ variantId: d.varPack, quantity: 2 }] });
  assert.equal(r.datos.errors[0].message, "«Pack regalo» ya es un pack: un pack no puede llevar otro pack");
  r = await a.nav.patch(`${d.T}/products/${d.carteraProducto}`, { taxClassId: d.reducido });
  assert.equal(r.datos.errors[0].message, "Está dentro del pack «Pack regalo», que lleva su mismo tipo de IVA. Quítalo del pack para cambiarlo");
  // Duplicar un pack copia lo que lleva.
  const copia = await ok(a.nav.post(`${d.T}/products/${d.pack}/duplicate`, {}));
  assert.deepEqual(copia.bundle.items.map((x) => [x.title, x.quantity]), [["Bolso Alba", 1], ["Cartera Brisa", 2]]);
  // Sin nada deja de ser pack.
  const suelto = await ok(a.nav.put(`${d.T}/products/${copia.id}/bundle`, { items: [] }));
  assert.deepEqual([suelto.isBundle, suelto.bundle], [false, null]);
});

test("en la tienda: dice lo que lleva y quedan tantos como salgan de lo que lleva; al venderlo se aparta y sale lo que lleva", async () => {
  let ficha = await ok(anonimo.get(`${d.E}/products/pack-regalo`));
  assert.deepEqual(ficha.bundle, [{ title: "Bolso Alba", quantity: 1 }, { title: "Cartera Brisa", quantity: 2 }]);
  assert.deepEqual([ficha.variants[0].available, ficha.variants[0].lowStock], [true, true], "con 3 carteras sale 1 pack: quedan pocos");
  // Dos no salen: solo hay carteras para uno.
  let r = await comprar(d.varPack, 2);
  assert.equal(r.status, 422, r.texto);
  assert.match(JSON.stringify(r.datos), /quedan? 1|queda 1/);
  r = await comprar(d.varPack, 1);
  assert.equal(r.status, 201, r.texto);
  const pedido = r.datos.order;
  assert.deepEqual(pedido.items.map((l) => [l.title, l.quantity, l.bundle]), [["Pack regalo", 1, [{ title: "Bolso Alba", quantity: 1 }, { title: "Cartera Brisa", quantity: 2 }]]]);
  assert.deepEqual([await libres(d.bolso), await libres(d.cartera), await libres(d.varPack)], [{ hay: 5, apartado: 1 }, { hay: 3, apartado: 2 }, { hay: 0, apartado: 0 }]);
  ficha = await ok(anonimo.get(`${d.E}/products/pack-regalo`));
  assert.equal(ficha.variants[0].available, false, "con una cartera libre ya no sale otro pack");
  assert.equal((await ok(anonimo.get(`${d.E}/products/bolso-alba`))).variants[0].available, true, "el bolso suelto sigue a la venta");

  // En el panel: la línea dice lo que lleva; al darle salida, sale lo que lleva.
  const lista = (await ok(a.nav.get(d.T + "/orders?limit=10"))).data;
  d.pedido = lista.find((p) => p.name === pedido.name).id; d.O = `${d.T}/orders/${d.pedido}`;
  let p = await ok(a.nav.get(d.O));
  assert.deepEqual(p.items[0].bundleItems.map((x) => [x.title, x.quantity]), [["Bolso Alba", 1], ["Cartera Brisa", 2]]);
  p = await ok(a.nav.post(d.O + "/shipments", { carrier: "Correos" }));
  assert.equal(p.fulfillmentStatus, "fulfilled");
  assert.deepEqual([await libres(d.bolso), await libres(d.cartera)], [{ hay: 4, apartado: 0 }, { hay: 1, apartado: 0 }]);
  const salidas = (await e.raiz.query("SELECT v.sku, m.quantity FROM stock_movements m JOIN product_variants v ON v.id = m.variant_id WHERE m.reason = 'sale' AND m.store_id = $1 ORDER BY v.sku", [d.tienda])).rows;
  assert.deepEqual(salidas.map((x) => [x.sku, x.quantity]), [["BOL-1", -1], ["CAR-1", -2]]);

  // Aunque después el pack lleve otra cosa, al devolverlo vuelve lo que llevaba cuando se vendió.
  await ok(a.nav.post(d.T + "/inventory/adjustments", { variantId: d.cartera, warehouseId: d.almacen, onHand: 5 }));
  await ok(pack([{ variantId: d.bolso, quantity: 2 }]));
  p = await ok(a.nav.post(d.O + "/returns", { items: [{ orderItemId: p.items[0].id, quantity: 1 }], refund: false }));
  assert.deepEqual([await libres(d.bolso), await libres(d.cartera)], [{ hay: 5, apartado: 0 }, { hay: 7, apartado: 0 }]);
});

test("cada paquete que sale de un pedido de la tienda se avisa por correo una vez, y si va en partes lo dice", async () => {
  const { CarritoServicio } = await import("../dist/escaparate/carrito.servicio.js");
  const carrito = e.api.get(CarritoServicio);
  // El paquete del pack de la prueba anterior, que salió entero.
  assert.equal(await carrito.avisarEnvios(), 1);
  let aviso = e.correos.at(-1);
  assert.match(aviso.asunto, /^Tu pedido #\d+ en Casa Albar ha salido$/);
  assert.match(aviso.texto, /ha salido con Correos\. Va:\n\n1 × Pack regalo\n/);
  assert.doesNotMatch(aviso.texto, /otro paquete/);

  const r = await comprar(d.bolso, 2);
  assert.equal(r.status, 201, r.texto);
  const id = (await ok(a.nav.get(d.T + "/orders?limit=10"))).data.find((p) => p.name === r.datos.order.name).id;
  const linea = (await ok(a.nav.get(`${d.T}/orders/${id}`))).items[0].id;
  await ok(a.nav.post(`${d.T}/orders/${id}/shipments`, { carrier: "SEUR", trackingNumber: "SE123", trackingUrl: "https://seur.example/SE123", items: [{ orderItemId: linea, quantity: 1 }] }));
  assert.equal(await carrito.avisarEnvios(), 1);
  aviso = e.correos.at(-1);
  assert.deepEqual([aviso.para, aviso.asunto], ["lucia@ejemplo.es", `Ha salido una parte de tu pedido ${r.datos.order.name} en Casa Albar`]);
  assert.match(aviso.texto, /con SEUR\. En este paquete va:\n\n1 × Bolso Alba\n/);
  assert.match(aviso.texto, /Número de seguimiento: SE123\.\nPuedes seguir el paquete aquí:\nhttps:\/\/seur\.example\/SE123/);
  assert.match(aviso.texto, /Lo demás irá en otro paquete/);
  await ok(a.nav.post(`${d.T}/orders/${id}/shipments`, { carrier: "SEUR" }));
  assert.equal(await carrito.avisarEnvios(), 1);
  assert.doesNotMatch(e.correos.at(-1).texto, /otro paquete/, "el último paquete ya no dice que falta otro");
  assert.equal(await carrito.avisarEnvios(), 0, "no se repite");
  // Los pedidos hechos a mano en el panel no avisan.
  const manual = await ok(a.nav.post(d.T + "/orders", { email: "taller@ejemplo.es", items: [{ variantId: d.bolso, quantity: 1 }] }));
  await ok(a.nav.post(`${d.T}/orders/${manual.id}/shipments`, {}));
  assert.equal(await carrito.avisarEnvios(), 0);
});

test("si algo de lo que lleva deja de venderse, el pack tampoco se vende; cancelar suelta lo apartado", async () => {
  await ok(pack([{ variantId: d.bolso, quantity: 1 }, { variantId: d.cartera, quantity: 1 }]));
  let r = await comprar(d.varPack, 2);
  assert.equal(r.status, 201, r.texto);
  const nombre = r.datos.order.name;
  assert.deepEqual([(await libres(d.bolso)).apartado, (await libres(d.cartera)).apartado], [2, 2]);
  const id = (await ok(a.nav.get(d.T + "/orders?limit=10"))).data.find((p) => p.name === nombre).id;
  await ok(a.nav.post(`${d.T}/orders/${id}/cancel`, {}));
  assert.deepEqual([(await libres(d.bolso)).apartado, (await libres(d.cartera)).apartado], [0, 0], "al cancelar, lo que lleva vuelve a la venta");

  await ok(a.nav.post(`${d.T}/products/${d.carteraProducto}/archive`));
  const ficha = await ok(anonimo.get(`${d.E}/products/pack-regalo`));
  assert.equal(ficha.variants[0].available, false);
  assert.equal((await ok(a.nav.get(`${d.T}/products/${d.pack}`))).bundle.items[1].available, false, "el panel dice qué es lo que ya no se vende");
  // Por el panel tampoco se puede vender.
  r = await a.nav.post(d.T + "/orders", { email: "lucia@ejemplo.es", items: [{ variantId: d.varPack, quantity: 1 }] });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Algo de lo que lleva «Pack regalo» ya no se vende"]);
});
