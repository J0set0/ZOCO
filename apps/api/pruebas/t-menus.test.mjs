// Los menús de cada tienda: el de arriba y el del pie, con enlaces a páginas, productos, categorías y direcciones, y lo que ve el público.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario } from "./_ayuda.mjs";

let e, a, b, anonimo;
const d = {};
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Lino Sur");
  b = await organizacionConPropietario(e, "Otra");
  anonimo = new Navegador(e.base);
  d.tienda = (await crear(a.nav, "/stores", { name: "Lino Sur", kind: "physical", shipping: { price: "4,95" } })).id;
  d.T = `/stores/${d.tienda}`; d.E = `/storefront/${d.tienda}`;
  d.producto = await crear(a.nav, d.T + "/products", { title: "Camisa de lino", variant: { sku: "CAM-1", trackInventory: false, price: { amount: "59" } } });
  await ok(a.nav.patch(`${d.T}/products/${d.producto.id}`, { status: "active" }));
  d.borrador = await crear(a.nav, d.T + "/products", { title: "Pantalón sin terminar", variant: { sku: "PAN-1", trackInventory: false, price: { amount: "79" } } });
  d.categoria = await crear(a.nav, d.T + "/categories", { name: "Camisas" });
  d.pagina = await crear(a.nav, d.T + "/pages", { title: "Sobre nosotros", content: { sections: [{ type: "texto", props: { texto: "Tejemos en Sevilla." } }] } });
  await ok(a.nav.patch(`${d.T}/pages/${d.pagina.id}`, { status: "published" }));
  const transferencia = (await a.nav.get(d.T + "/payment-methods")).datos.data.find((f) => f.provider === "transferencia");
  await ok(a.nav.patch(`${d.T}/payment-methods/${transferencia.id}`, { isEnabled: true }));
  await ok(a.nav.patch("/organizations/current", { billing: { legalName: "Lino Sur, S. L.", taxId: "B12345674", line1: "Calle Real, 1", postalCode: "41001", city: "Sevilla", country: "ES" } }));
  await ok(a.nav.patch(d.T + "/settings", { branding: { supportEmail: "hola@linosur.es" } }));
  await ok(a.nav.post(d.T + "/publish"));
});
after(() => e.cerrar());

test("sin menú propio, la tienda pinta el de siempre; guardado, el público ve sus enlaces en orden y solo los que llevan a algo visible", async () => {
  let menus = await ok(a.nav.get(d.T + "/menus"));
  assert.deepEqual(menus.data.map((m) => [m.key, m.name, m.custom, m.items.length]), [["principal", "Menú de arriba", false, 0], ["pie", "Menú del pie", false, 0]]);
  assert.deepEqual((await anonimo.get(d.E)).datos.menus, { principal: null, pie: null });
  const m = await ok(a.nav.put(d.T + "/menus/principal", { items: [
    { label: "Camisas", kind: "category", categoryId: d.categoria.id },
    { label: "La camisa", kind: "product", productId: d.producto.id },
    { label: "Lo que viene", kind: "product", productId: d.borrador.id },
    { label: "Quiénes somos", kind: "page", pageId: d.pagina.id },
    { label: "Todo", kind: "url", url: "/coleccion" },
    { label: "Instagram", kind: "url", url: "https://instagram.com/linosur" },
  ] }));
  assert.deepEqual(m.items.map((x) => [x.label, x.target, x.visible]), [["Camisas", "Camisas", true], ["La camisa", "Camisa de lino", true], ["Lo que viene", "Pantalón sin terminar", false], ["Quiénes somos", "Sobre nosotros", true], ["Todo", "/coleccion", true], ["Instagram", "https://instagram.com/linosur", true]]);
  const publico = (await anonimo.get(d.E)).datos.menus;
  assert.equal(publico.pie, null);
  assert.deepEqual(publico.principal, [
    { label: "Camisas", kind: "category", path: "/coleccion/camisas", url: null },
    { label: "La camisa", kind: "product", path: "/producto/camisa-de-lino", url: null },
    { label: "Quiénes somos", kind: "page", path: "/pagina/sobre-nosotros", url: null },
    { label: "Todo", kind: "url", path: "/coleccion", url: null },
    { label: "Instagram", kind: "url", path: null, url: "https://instagram.com/linosur" },
  ], "el producto en borrador no sale");
  assert.deepEqual((await anonimo.get(`${d.E}/menus/principal`)).datos.items.length, 5);
  assert.equal((await anonimo.get(`${d.E}/menus/otro`)).status, 404);
  // Retirar la página la quita del menú público, sin borrar el enlace.
  await ok(a.nav.patch(`${d.T}/pages/${d.pagina.id}`, { status: "draft" }));
  assert.ok(!(await anonimo.get(d.E)).datos.menus.principal.some((x) => x.kind === "page"));
  assert.equal((await ok(a.nav.get(d.T + "/menus/principal"))).items.find((x) => x.kind === "page").visible, false);
  // Guardar otra vez sustituye el menú entero; quitarlo vuelve al de siempre.
  await ok(a.nav.put(d.T + "/menus/principal", { items: [{ label: "Camisas", kind: "category", categoryId: d.categoria.id }] }));
  assert.deepEqual((await anonimo.get(d.E)).datos.menus.principal.map((x) => x.label), ["Camisas"]);
  // Una categoría que está en un menú no se borra sin quitarla antes.
  const r = await a.nav.borrar(`${d.T}/categories/${d.categoria.id}`);
  assert.deepEqual([r.status, r.datos.title], [409, "Esa categoría está en un menú de la tienda"]);
  menus = await ok(a.nav.borrar(d.T + "/menus/principal"));
  assert.deepEqual([menus.custom, menus.items], [false, []]);
  assert.equal((await anonimo.get(d.E)).datos.menus.principal, null);
});

test("los enlaces se comprueban: a dónde llevan, que sean de la tienda y direcciones seguras", async () => {
  const mal = async (items, campo, mensaje) => {
    const r = await a.nav.put(d.T + "/menus/pie", { items });
    assert.equal(r.status, 422, r.texto);
    const err = r.datos.errors.find((x) => x.field === campo);
    assert.ok(err, `${campo}: ${r.texto}`);
    if (mensaje) assert.equal(err.message, mensaje);
  };
  await mal([{ label: "", kind: "page", pageId: d.pagina.id }], "items.0.label", "Escribe el texto del enlace");
  await mal([{ label: "Sin destino", kind: "page" }], "items.0.pageId", "Elige la página");
  await mal([{ label: "Malo", kind: "url", url: "javascript:alert(1)" }], "items.0.url");
  await mal([{ label: "Malo", kind: "url", url: "//otra-web.com" }], "items.0.url");
  await mal([{ label: "Sin cifrar", kind: "url", url: "http://web.com" }], "items.0.url");
  await mal([{ label: "Raro", kind: "boton" }], "items.0.kind");
  // Algo de otra tienda (u otra organización) no existe para esta.
  const ajena = (await crear(b.nav, "/stores", { name: "Ajena", kind: "physical" })).id;
  const suya = await crear(b.nav, `/stores/${ajena}/categories`, { name: "Suya" });
  await mal([{ label: "Ajena", kind: "category", categoryId: suya.id }], "items.0.categoryId", "Esa categoría ya no existe");
  await mal(Array.from({ length: 13 }, (_, i) => ({ label: `Enlace ${i}`, kind: "url", url: "/coleccion" })), "items", "Este menú lleva como mucho 12 enlaces");
  assert.equal((await a.nav.put(d.T + "/menus/lateral", { items: [] })).status, 404);
  // Otra organización no ve ni cambia los menús de esta tienda.
  assert.equal((await b.nav.get(d.T + "/menus")).status, 404);
  assert.equal((await b.nav.put(d.T + "/menus/pie", { items: [] })).status, 404);
  // La base de datos tampoco deja guardar una dirección peligrosa aunque alguien se salte la API.
  await assert.rejects(e.raiz.query(`INSERT INTO navigation_menus (organization_id, store_id, key, name) SELECT organization_id, id, 'lateral', 'x' FROM stores WHERE id = '${d.tienda}'`), /navigation_menus_key_check/);
});
