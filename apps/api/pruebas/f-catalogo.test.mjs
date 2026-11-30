// El catálogo: categorías, características, productos, variantes y precios. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario, entrarComo, rolDeSistema } from "./_ayuda.mjs";

let e, a, b; // el entorno y dos organizaciones con su propietaria
const d = {};
const CLAVE = "una frase larga para entrar";
const titulos = (r) => r.datos.data.map((x) => x.title ?? x.name);
const nueva = async (nav, cuerpo) => { const r = await nav.post("/stores", cuerpo); assert.equal(r.status, 201, r.texto); return r.datos.id; };

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
  d.fisica = await nueva(a.nav, { name: "Bici Sur", kind: "physical", shipping: { price: "4.95" } });
  d.digital = await nueva(a.nav, { name: "Plantillas Cuadra", kind: "digital" });
  d.deB = await nueva(b.nav, { name: "Azahar", kind: "physical" });
  d.T = `/stores/${d.fisica}`; d.D = `/stores/${d.digital}`; d.B = `/stores/${d.deB}`;
});
after(() => e.cerrar());

test("las categorías forman un árbol: direcciones sin repetir, sin círculos y sin borrar una que tiene otras dentro", async () => {
  let r = await a.nav.post(d.T + "/categories", { name: "Ropa de ciclismo", description: "Maillots, culotes y chaquetas." });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.slug, r.datos.parentId, r.datos.products, r.datos.children], ["ropa-de-ciclismo", null, 0, 0]);
  d.ropa = r.datos.id;
  r = await a.nav.post(d.T + "/categories", { name: "Maillots", parentId: d.ropa, position: 1 });
  d.maillots = r.datos.id;
  r = await a.nav.post(d.T + "/categories", { name: "Maillots", parentId: d.ropa });
  assert.equal(r.datos.slug, "maillots-2", "el mismo nombre recibe otra dirección");
  d.maillots2 = r.datos.id;
  assert.equal((await a.nav.patch(`${d.T}/categories/${d.maillots2}`, { slug: "maillots" })).status, 422);
  r = await a.nav.patch(`${d.T}/categories/${d.maillots2}`, { name: "Culotes", slug: "culotes" });
  assert.deepEqual([r.status, r.datos.name, r.datos.slug], [200, "Culotes", "culotes"]);
  // Círculos: la madre no puede colgar de su hija ni de sí misma.
  for (const madre of [d.ropa, d.maillots]) {
    r = await a.nav.patch(`${d.T}/categories/${d.ropa}`, { parentId: madre });
    assert.equal(r.status, 422);
    assert.match(r.datos.errors[0].message, /no puede colgar de sí misma/);
  }
  assert.equal((await a.nav.post(d.T + "/categories", { name: "Huérfana", parentId: "00000000-0000-4000-8000-000000000000" })).status, 422);
  r = await a.nav.borrar(`${d.T}/categories/${d.ropa}`);
  assert.equal(r.status, 409);
  assert.equal(r.datos.title, "Esa categoría tiene otras dentro");
  r = await a.nav.get(d.T + "/categories");
  assert.deepEqual(r.datos.data.map((c) => [c.name, c.children]), [["Culotes", 0], ["Ropa de ciclismo", 2], ["Maillots", 0]], "por posición y, a igualdad, por nombre");
  assert.equal((await a.nav.get(`${d.T}/categories/${d.maillots}`)).datos.parentId, d.ropa);
  for (const malo of [{ name: "" }, { name: "x", slug: "Con Espacios" }, { name: "x", position: -1 }]) assert.equal((await a.nav.post(d.T + "/categories", malo)).status, 422, JSON.stringify(malo));
});

test("las características guardan sus valores en orden; no se puede quitar un valor que alguna variante usa", async () => {
  let r = await a.nav.post(d.T + "/attributes", { name: "Talla", values: ["S", "M", "L"] });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.key, r.datos.values.map((v) => v.value)], ["talla", ["S", "M", "L"]]);
  d.talla = r.datos; d.S = r.datos.values[0].id; d.M = r.datos.values[1].id; d.L = r.datos.values[2].id;
  r = await a.nav.post(d.T + "/attributes", { name: "Color", values: ["Rojo", "Azul"] });
  d.color = r.datos; d.rojo = r.datos.values[0].id; d.azul = r.datos.values[1].id;
  assert.equal((await a.nav.post(d.T + "/attributes", { name: "talla", values: ["Única"] })).status, 422, "nombre repetido");
  for (const malo of [{ name: "Vacía", values: [] }, { name: "Repetida", values: ["M", "m"] }, { values: ["x"] }]) assert.equal((await a.nav.post(d.T + "/attributes", malo)).status, 422, JSON.stringify(malo));
  r = await a.nav.patch(`${d.T}/attributes/${d.talla.id}`, { name: "Talla del maillot", values: ["XL", "L", "M", "S"] });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.name, r.datos.values.map((v) => v.value)], ["Talla del maillot", ["XL", "L", "M", "S"]]);
  assert.equal(r.datos.values.find((v) => v.value === "M").id, d.M, "los valores que siguen conservan su identificador");
  d.XL = r.datos.values[0].id;
  r = await a.nav.get(d.T + "/attributes");
  assert.deepEqual(r.datos.data.map((x) => x.name), ["Color", "Talla del maillot"]);
});

test("un producto nace en borrador con una variante; no se pone a la venta sin precio", async () => {
  let r = await a.nav.post(d.T + "/products", { title: "Maillot Sierra Nevada de manga corta" });
  assert.equal(r.status, 201, r.texto);
  d.maillot = r.datos.id;
  assert.deepEqual([r.datos.slug, r.datos.status, r.datos.delivery, r.datos.publishedAt, r.datos.categoryIds], ["maillot-sierra-nevada-de-manga-corta", "draft", "shipped", null, []]);
  const general = (await a.nav.get(d.T + "/tax-classes")).datos.data[0].id;
  assert.equal(r.datos.taxClassId, general, "sin indicar impuesto se usa el general de la tienda");
  assert.equal(r.datos.variants.length, 1);
  const v = r.datos.variants[0];
  assert.deepEqual([v.title, v.isDefault, v.sku, v.trackInventory, v.options, v.prices], ["Única", true, null, true, [], []]);
  d.unica = v.id;
  r = await a.nav.patch(`${d.T}/products/${d.maillot}`, { status: "active" });
  assert.equal(r.status, 422);
  assert.match(r.datos.errors[0].message, /la variante «Única» no tiene precio en EUR/);
  r = await a.nav.put(`${d.T}/products/${d.maillot}/variants/${d.unica}/prices`, { amount: "59,9", compareAtAmount: 79.9, costAmount: "24" });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.currency, r.datos.amount, r.datos.compareAtAmount, r.datos.costAmount], ["EUR", "59.90", "79.90", "24.00"]);
  r = await a.nav.patch(`${d.T}/products/${d.maillot}`, { status: "active", vendor: "Sierra", seoTitle: "Maillot de verano" });
  assert.equal(r.status, 200, r.texto);
  assert.equal(r.datos.status, "active");
  assert.ok(r.datos.publishedAt);
  for (const malo of [{ title: "" }, { status: "archived" }, { slug: "Con Espacios" }, { delivery: "paloma" }, { taxClassId: "00000000-0000-4000-8000-000000000000" }, {}])
    assert.equal((await a.nav.patch(`${d.T}/products/${d.maillot}`, malo)).status, 422, JSON.stringify(malo));
});

test("los precios guardan su historial: uno igual no añade nada, y el tachado tiene que ser mayor", async () => {
  const precios = `${d.T}/products/${d.maillot}/variants/${d.unica}/prices`;
  let r = await a.nav.put(precios, { amount: "59.90", compareAtAmount: "79.90", costAmount: "24.00" });
  assert.equal(r.status, 200);
  assert.equal((await a.nav.get(precios)).datos.history.length, 1, "el mismo precio no crea otra fila");
  r = await a.nav.put(precios, { amount: "49.90", compareAtAmount: "59.90" });
  assert.deepEqual([r.datos.amount, r.datos.compareAtAmount, r.datos.costAmount], ["49.90", "59.90", null]);
  r = await a.nav.get(precios);
  assert.deepEqual(r.datos.history.map((p) => p.amount), ["49.90", "59.90"]);
  assert.deepEqual(r.datos.current.map((p) => [p.currency, p.amount]), [["EUR", "49.90"]]);
  for (const malo of [{ amount: "49.90", compareAtAmount: "49.90" }, { amount: "10", compareAtAmount: "5" }, { amount: "-1" }, { amount: "1.999" }, { amount: "gratis" }, {}])
    assert.equal((await a.nav.put(precios, malo)).status, 422, JSON.stringify(malo));
  r = await a.nav.put(precios, { amount: "55", currency: "USD" });
  assert.equal(r.status, 422);
  assert.match(r.datos.errors[0].message, /La tienda no vende en USD/);
  await a.nav.put(d.T + "/currencies", { currencies: ["EUR", "USD"], default: "EUR" });
  r = await a.nav.put(precios, { amount: "55", currency: "usd" });
  assert.deepEqual([r.status, r.datos.currency, r.datos.amount], [200, "USD", "55.00"]);
  assert.deepEqual((await a.nav.get(precios)).datos.current.map((p) => p.currency).sort(), ["EUR", "USD"]);
  const registro = await a.nav.get("/audit-logs?action=precio.");
  assert.deepEqual(registro.datos.data.map((x) => [x.data.antes, x.data.ahora, x.data.moneda]), [[null, "55.00", "USD"], ["59.90", "49.90", "EUR"], [null, "59.90", "EUR"]]);
});

test("las variantes: una principal, referencias sin repetir y combinaciones de opciones que no se pisan", async () => {
  const variantes = `${d.T}/products/${d.maillot}/variants`;
  let r = await a.nav.patch(`${variantes}/${d.unica}`, { title: "M · Rojo", sku: "MAI-SN-M-R", weightGrams: 180, attributeValueIds: [d.M, d.rojo] });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(r.datos.options.map((o) => [o.attribute, o.value]).sort(), [["Color", "Rojo"], ["Talla del maillot", "M"]]);
  r = await a.nav.post(variantes, { title: "L · Rojo", sku: "MAI-SN-L-R", weightGrams: 190, attributeValueIds: [d.L, d.rojo], price: { amount: "49.90" } });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.isDefault, r.datos.position, r.datos.prices[0].amount, r.datos.weightGrams], [false, 1, "49.90", 190]);
  d.LR = r.datos.id;
  r = await a.nav.post(variantes, { title: "L · Rojo otra vez", attributeValueIds: [d.rojo, d.L] });
  assert.equal(r.status, 422);
  assert.equal(r.datos.errors[0].message, "Ya hay una variante con esa misma combinación: «L · Rojo»");
  r = await a.nav.post(variantes, { title: "Dos tallas", attributeValueIds: [d.M, d.L] });
  assert.equal(r.status, 422);
  assert.match(r.datos.errors[0].message, /solo puede tener un valor de cada característica/);
  r = await a.nav.post(variantes, { title: "Referencia repetida", sku: "MAI-SN-M-R" });
  assert.equal(r.status, 422);
  assert.match(r.datos.errors[0].message, /ya la usa otra variante/);
  for (const malo of [{ title: "" }, { title: "x", sku: "con espacios" }, { title: "x", weightGrams: -5 }, { title: "x", attributeValueIds: ["no-es-id"] }, { title: "x", attributeValueIds: ["00000000-0000-4000-8000-000000000000"] }])
    assert.equal((await a.nav.post(variantes, malo)).status, 422, JSON.stringify(malo));
  // Ya no se puede quitar un valor que una variante usa.
  r = await a.nav.patch(`${d.T}/attributes/${d.talla.id}`, { values: ["XL", "L", "S"] });
  assert.equal(r.status, 409);
  assert.equal(r.datos.title, "«M» está en uso");
  assert.equal((await a.nav.borrar(`${d.T}/attributes/${d.color.id}`)).status, 409);

  // La principal: se cambia marcando otra, y no se puede borrar mientras lo sea.
  assert.equal((await a.nav.patch(`${variantes}/${d.unica}`, { isDefault: false })).status, 422);
  assert.equal((await a.nav.borrar(`${variantes}/${d.unica}`)).status, 409);
  r = await a.nav.patch(`${variantes}/${d.LR}`, { isDefault: true });
  assert.equal(r.datos.isDefault, true);
  r = await a.nav.get(variantes);
  assert.deepEqual(r.datos.data.map((v) => [v.title, v.isDefault]), [["M · Rojo", false], ["L · Rojo", true]]);
  assert.equal((await a.nav.borrar(`${variantes}/${d.unica}`)).status, 204);
  assert.equal((await a.nav.get(`${variantes}/${d.unica}`)).status, 404);
  r = await a.nav.borrar(`${variantes}/${d.LR}`);
  assert.equal(r.status, 409);
  assert.equal(r.datos.title, "No se puede borrar la única variante");
  r = await a.nav.post(variantes, { title: "M · Azul", sku: "MAI-SN-M-R", attributeValueIds: [d.M, d.azul], price: { amount: "52" } });
  assert.equal(r.status, 201, "la referencia de una variante borrada queda libre");
  d.MA = r.datos.id;
});

test("la lista de productos busca por nombre y referencia, filtra por estado y categoría, y da el precio desde–hasta", async () => {
  let r = await a.nav.post(d.T + "/products", { title: "Culote Largo Térmico", description: "Para el invierno.", vendor: "Sierra", categoryIds: [d.maillots2, d.ropa],
    variant: { sku: "CUL-TERM", barcode: "8412345678905", weightGrams: 240, price: { amount: "89", costAmount: "40" } } });
  assert.equal(r.status, 201, r.texto);
  d.culote = r.datos.id;
  assert.deepEqual([r.datos.categoryIds, r.datos.variants[0].sku, r.datos.variants[0].prices[0].amount], [[d.maillots2, d.ropa], "CUL-TERM", "89.00"]);
  await a.nav.put(`${d.T}/products/${d.maillot}/categories`, { categoryIds: [d.maillots] });
  for (let i = 1; i <= 3; i++) await a.nav.post(d.T + "/products", { title: `Bidón ${i}`, variant: { price: { amount: String(4 + i) } } });

  r = await a.nav.get(d.T + "/products");
  assert.deepEqual(titulos(r), ["Bidón 3", "Bidón 2", "Bidón 1", "Culote Largo Térmico", "Maillot Sierra Nevada de manga corta"], "lo último creado, primero");
  const m = r.datos.data[4];
  assert.deepEqual([m.status, m.variants, m.sku, m.currency, m.priceFrom, m.priceTo], ["active", 2, "MAI-SN-L-R", "EUR", "49.90", "52.00"]);
  assert.ok(!("description" in m), "la lista no carga con las descripciones");
  assert.deepEqual(titulos(await a.nav.get(d.T + "/products?q=térmico")), ["Culote Largo Térmico"]);
  assert.deepEqual(titulos(await a.nav.get(d.T + "/products?q=mai-sn")), ["Maillot Sierra Nevada de manga corta"], "también por referencia");
  assert.deepEqual(titulos(await a.nav.get(`${d.T}/products?categoryId=${d.ropa}`)), ["Culote Largo Térmico"]);
  assert.deepEqual(titulos(await a.nav.get(d.T + "/products?status=active")), ["Maillot Sierra Nevada de manga corta"]);
  assert.equal((await a.nav.get(d.T + "/products?status=draft")).datos.data.length, 4);
  r = await a.nav.get(d.T + "/products?limit=2");
  const resto = await a.nav.get(`${d.T}/products?limit=2&cursor=${r.datos.nextCursor}`);
  assert.deepEqual(titulos(resto), ["Bidón 1", "Culote Largo Térmico"]);
  assert.equal((await a.nav.get(d.T + "/products?status=todos")).status, 422);
  r = await a.nav.get(d.T + "/categories");
  assert.deepEqual(r.datos.data.map((c) => [c.name, c.products]), [["Culotes", 1], ["Ropa de ciclismo", 1], ["Maillots", 1]]);
  assert.equal((await a.nav.put(`${d.T}/products/${d.culote}/categories`, { categoryIds: [d.ropa, "00000000-0000-4000-8000-000000000000"] })).status, 422);
});

test("lo que se envía y lo que se descarga cuadra con lo que vende la tienda", async () => {
  let r = await a.nav.post(d.D + "/products", { title: "Control de gastos 2027", variant: { weightGrams: 300, price: { amount: "9.99" } } });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.delivery, r.datos.variants[0].weightGrams, r.datos.variants[0].trackInventory], ["download", null, false], "un producto digital ni pesa ni lleva existencias");
  d.plantilla = r.datos.id;
  r = await a.nav.post(d.D + "/products", { title: "Agenda de papel", delivery: "shipped" });
  assert.equal(r.status, 422);
  assert.match(r.datos.errors[0].message, /Esta tienda es de productos digitales/);
  r = await a.nav.post(d.T + "/products", { title: "Guía de rutas en PDF", delivery: "download" });
  assert.equal(r.status, 422);
  assert.match(r.datos.errors[0].message, /Esta tienda no vende productos digitales/);
  assert.equal((await a.nav.patch(`${d.T}/products/${d.culote}`, { delivery: "download" })).status, 422);
  // Al pasar la tienda a «físicos y digitales» caben los dos.
  assert.equal((await a.nav.patch(d.T, { kind: "mixed" })).status, 200);
  r = await a.nav.post(d.T + "/products", { title: "Guía de rutas en PDF", delivery: "download", variant: { price: { amount: "5" } } });
  assert.equal(r.status, 201, r.texto);
  d.guia = r.datos.id;
  // Un producto que pasa a descargarse pierde el peso y deja de llevar existencias.
  r = await a.nav.patch(`${d.T}/products/${d.culote}`, { delivery: "download" });
  assert.deepEqual([r.datos.delivery, r.datos.variants[0].weightGrams, r.datos.variants[0].trackInventory], ["download", null, false]);
  await a.nav.patch(`${d.T}/products/${d.culote}`, { delivery: "shipped" });
});

test("duplicar un producto copia variantes, precios, opciones y categorías, pero no las referencias", async () => {
  const clave = { cabeceras: { "idempotency-key": "duplicar-maillot-0001" } };
  let r = await a.nav.post(`${d.T}/products/${d.maillot}/duplicate`, {}, clave);
  assert.equal(r.status, 201, r.texto);
  d.copia = r.datos.id;
  assert.deepEqual([r.datos.title, r.datos.slug, r.datos.status, r.datos.categoryIds], ["Copia de Maillot Sierra Nevada de manga corta", "copia-de-maillot-sierra-nevada-de-manga-corta", "draft", [d.maillots]]);
  assert.deepEqual(r.datos.variants.map((v) => [v.title, v.isDefault, v.sku, v.prices.map((p) => `${p.amount} ${p.currency}`).sort(), v.options.map((o) => o.value).sort()]),
    [["L · Rojo", true, null, ["49.90 EUR"], ["L", "Rojo"]], ["M · Azul", false, null, ["52.00 EUR"], ["Azul", "M"]]]);
  assert.equal((await a.nav.post(`${d.T}/products/${d.maillot}/duplicate`, {}, clave)).datos.id, d.copia, "la misma clave no crea otra copia");
  r = await a.nav.post(`${d.T}/products/${d.maillot}/duplicate`, { title: "Maillot Sierra Nevada" });
  assert.deepEqual([r.status, r.datos.slug], [201, "maillot-sierra-nevada"]);
  d.copia2 = r.datos.id;
  assert.equal((await a.nav.get(`${d.T}/products/${d.maillot}`)).datos.variants.length, 2, "el original sigue igual");
});

test("archivar retira de la lista habitual; borrar suelta la dirección y las referencias sin romper nada", async () => {
  let r = await a.nav.post(`${d.T}/products/${d.copia}/archive`);
  assert.deepEqual([r.status, r.datos.status], [200, "archived"]);
  assert.equal((await a.nav.post(`${d.T}/products/${d.copia}/archive`)).status, 200, "archivar dos veces no rompe");
  assert.ok(!titulos(await a.nav.get(d.T + "/products?limit=100")).includes("Copia de Maillot Sierra Nevada de manga corta"));
  assert.deepEqual(titulos(await a.nav.get(d.T + "/products?status=archived")), ["Copia de Maillot Sierra Nevada de manga corta"]);
  assert.equal((await a.nav.patch(`${d.T}/products/${d.copia}`, { status: "draft" })).datos.status, "draft", "se recupera volviendo a borrador");

  assert.equal((await a.nav.borrar(`${d.T}/products/${d.culote}`)).status, 204);
  assert.equal((await a.nav.get(`${d.T}/products/${d.culote}`)).status, 404);
  assert.equal((await a.nav.borrar(`${d.T}/products/${d.culote}`)).status, 404);
  assert.ok(!titulos(await a.nav.get(d.T + "/products?status=all&limit=100")).includes("Culote Largo Térmico"));
  r = await a.nav.post(d.T + "/products", { title: "Culote Largo Térmico", variant: { sku: "CUL-TERM" } });
  assert.equal(r.status, 201, r.texto);
  assert.equal(r.datos.slug, "culote-largo-termico", "la dirección y la referencia del borrado quedan libres");
  assert.deepEqual((await a.nav.get(d.T + "/categories")).datos.data.map((c) => [c.name, c.products]), [["Culotes", 0], ["Ropa de ciclismo", 0], ["Maillots", 3]]);
  // En la base de datos el producto borrado sigue ahí, para los pedidos que lo tengan.
  const fila = (await e.raiz.query("SELECT deleted_at IS NOT NULL AS borrado, status FROM products WHERE id = $1", [d.culote])).rows[0];
  assert.deepEqual(fila, { borrado: true, status: "archived" });
  // Borrar una categoría no borra sus productos.
  assert.equal((await a.nav.borrar(`${d.T}/categories/${d.maillots}`)).status, 204);
  assert.deepEqual((await a.nav.get(`${d.T}/products/${d.maillot}`)).datos.categoryIds, []);
});

test("nada de una tienda sirve en otra, y otra organización no ve ni toca el catálogo", async () => {
  const deLaDigital = (await a.nav.post(d.D + "/categories", { name: "Hojas de cálculo" })).datos.id;
  const impuestoDeLaDigital = (await a.nav.get(d.D + "/tax-classes")).datos.data[0].id;
  let r = await a.nav.post(d.T + "/products", { title: "Cruzado", categoryIds: [deLaDigital] });
  assert.equal(r.status, 422, "una categoría de otra tienda no vale");
  assert.equal((await a.nav.post(d.T + "/products", { title: "Cruzado", taxClassId: impuestoDeLaDigital })).status, 422);
  assert.equal((await a.nav.post(d.T + "/categories", { name: "Cruzada", parentId: deLaDigital })).status, 422);
  assert.equal((await a.nav.post(`${d.D}/products/${d.plantilla}/variants`, { title: "Cruzada", attributeValueIds: [d.M] })).status, 422, "ni un valor de otra tienda");
  assert.equal((await a.nav.get(`${d.D}/products/${d.maillot}`)).status, 404, "un producto no se abre desde otra tienda");
  assert.equal((await a.nav.get(`${d.T}/products/${d.plantilla}/variants/${d.LR}`)).status, 404);
  assert.ok(!titulos(await a.nav.get(d.T + "/products?status=all&limit=100")).includes("Cruzado"), "un intento fallido no deja nada a medias");

  for (const [metodo, ruta, cuerpo] of [["GET", "/products"], ["POST", "/products", { title: "Truco" }], ["GET", `/products/${d.maillot}`], ["PATCH", `/products/${d.maillot}`, { title: "Truco" }], ["DELETE", `/products/${d.maillot}`],
    ["POST", `/products/${d.maillot}/duplicate`, {}], ["GET", `/products/${d.maillot}/variants`], ["PUT", `/products/${d.maillot}/variants/${d.LR}/prices`, { amount: "1" }], ["GET", "/categories"], ["POST", "/categories", { name: "Truco" }],
    ["GET", "/attributes"], ["DELETE", `/attributes/${d.color.id}`]]) {
    r = await b.nav.pedir(metodo, d.T + ruta, cuerpo);
    assert.equal(r.status, 404, metodo + " " + ruta);
  }
  // Ni metiendo en su propia tienda cosas de la otra organización.
  assert.equal((await b.nav.get(`${d.B}/products/${d.maillot}`)).status, 404);
  assert.equal((await b.nav.post(d.B + "/products", { title: "Cruzado", categoryIds: [d.ropa] })).status, 422);
  assert.equal((await b.nav.post(d.B + "/products", { title: "Mismo nombre que en la otra", variant: { sku: "MAI-SN-L-R" } })).status, 201, "la misma referencia sí vale en otra tienda");
  assert.equal((await a.nav.get(`${d.T}/products/${d.maillot}`)).datos.title, "Maillot Sierra Nevada de manga corta");
});

test("quien solo puede leer ve el catálogo pero no lo cambia; en una tienda archivada nadie lo cambia", async () => {
  const i = await a.nav.post("/invitations", { email: "marta-catalogo@ejemplo.es", roleId: await rolDeSistema(e, "lector") });
  await e.olvidarTopes();
  await new Navegador(e.base).post(`/auth/invitations/${i.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Marta", password: CLAVE });
  const marta = await entrarComo(e, "marta-catalogo@ejemplo.es", CLAVE);
  for (const ruta of ["/products", `/products/${d.maillot}`, `/products/${d.maillot}/variants`, `/products/${d.maillot}/variants/${d.LR}/prices`, "/categories", "/attributes"]) assert.equal((await marta.get(d.T + ruta)).status, 200, ruta);
  for (const [metodo, ruta, cuerpo] of [["POST", "/products", { title: "Truco" }], ["PATCH", `/products/${d.maillot}`, { title: "Truco" }], ["DELETE", `/products/${d.maillot}`], ["POST", `/products/${d.maillot}/archive`],
    ["PUT", `/products/${d.maillot}/variants/${d.LR}/prices`, { amount: "1" }], ["POST", "/categories", { name: "Truco" }], ["POST", "/attributes", { name: "Truco", values: ["x"] }]])
    assert.equal((await marta.pedir(metodo, d.T + ruta, cuerpo)).status, 403, metodo + " " + ruta);

  await a.nav.post(d.D + "/archive");
  for (const [metodo, ruta, cuerpo] of [["POST", "/products", { title: "Otra plantilla" }], ["PATCH", `/products/${d.plantilla}`, { title: "Otra" }], ["DELETE", `/products/${d.plantilla}`], ["POST", "/categories", { name: "Otra" }]]) {
    const r = await a.nav.pedir(metodo, d.D + ruta, cuerpo);
    assert.equal(r.status, 409, metodo + " " + ruta);
    assert.equal(r.datos.title, "La tienda está archivada");
  }
  assert.equal((await a.nav.get(`${d.D}/products/${d.plantilla}`)).status, 200, "archivada se puede consultar");
  await a.nav.post(d.D + "/restore");
});

test("todo lo que cambia en el catálogo queda en el registro de actividad y se anuncia al resto de la plataforma", async () => {
  for (const grupo of ["producto.", "variante.", "precio.", "categoria.", "caracteristica."]) assert.ok((await a.nav.get("/audit-logs?limit=5&action=" + grupo)).datos.data.length > 0, "falta en el registro: " + grupo);
  const acciones = new Set((await a.nav.get("/audit-logs?limit=100&action=producto.")).datos.data.map((x) => x.action));
  for (const accion of ["producto.crear", "producto.cambiar", "producto.archivar", "producto.borrar", "producto.duplicar"]) assert.ok(acciones.has(accion), "falta " + accion);
  const sucesos = (await e.raiz.query("SELECT DISTINCT type FROM domain_events WHERE organization_id = $1 AND type LIKE 'producto.%' ORDER BY type", [a.org])).rows.map((f) => f.type);
  assert.deepEqual(sucesos, ["producto.borrado", "producto.cambiado", "producto.creado"]);
});
