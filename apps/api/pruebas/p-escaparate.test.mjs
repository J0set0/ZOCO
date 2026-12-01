// La tienda pública: qué falta para publicar, publicar y retirar, y lo que ve el público (tienda, categorías, productos y fotos). API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario, entrarComo } from "./_ayuda.mjs";

let e, a, b, anonimo;
const d = {};
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const FISCALES = { legalName: "Bici Sur, S. L.", taxId: "B12345674", line1: "Calle Ancha, 12", postalCode: "13300", city: "Valdepeñas", region: "Ciudad Real", country: "ES" };
const png = (ancho, alto) => { const b = Buffer.alloc(2033, 7); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(b, 0); b.writeUInt32BE(ancho, 16); b.writeUInt32BE(alto, 20); return b; };

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
  anonimo = new Navegador(e.base);
  // Una tienda que guarda los precios sin IVA: el público los ve con el IVA dentro.
  d.tienda = (await crear(a.nav, "/stores", { name: "Bici Sur", kind: "physical", shipping: { price: "4,95", freeOver: 60, minDays: 2, maxDays: 4 } })).id;
  d.T = "/stores/" + d.tienda; d.E = "/storefront/" + d.tienda;
  await ok(a.nav.patch(d.T, { pricesIncludeTax: false }));
  const talla = await crear(a.nav, d.T + "/attributes", { name: "Talla", values: ["S", "M", "L"] });
  d.ropa = (await crear(a.nav, d.T + "/categories", { name: "Ropa de ciclismo" })).id;
  d.maillots = (await crear(a.nav, d.T + "/categories", { name: "Maillots", parentId: d.ropa })).id;
  const maillot = await crear(a.nav, d.T + "/products", { title: "Maillot Sierra Nevada", description: "Tejido transpirable.", vendor: "Sierra", categoryIds: [d.ropa, d.maillots],
    variant: { title: "S", sku: "MAI-S", attributeValueIds: [talla.values[0].id], price: { amount: "50", compareAtAmount: "60", costAmount: "20" } } });
  d.maillot = maillot.id; d.S = maillot.variants[0].id;
  d.M = (await crear(a.nav, `${d.T}/products/${d.maillot}/variants`, { title: "M", sku: "MAI-M", attributeValueIds: [talla.values[1].id], price: { amount: "50" } })).id;
  d.L = (await crear(a.nav, `${d.T}/products/${d.maillot}/variants`, { title: "L", sku: "MAI-L", attributeValueIds: [talla.values[2].id], price: { amount: "55" } })).id;
  const almacen = (await a.nav.get("/warehouses")).datos.data[0].id;
  for (const [v, n] of [[d.S, 2], [d.M, 10], [d.L, 0]]) await ok(a.nav.post(d.T + "/inventory/adjustments", { variantId: v, warehouseId: almacen, onHand: n }));
  d.guantes = (await crear(a.nav, d.T + "/products", { title: "Guantes de invierno", categoryIds: [d.ropa], variant: { sku: "GUA-1", trackInventory: false, price: { amount: "10" } } })).id;
  d.casco = (await crear(a.nav, d.T + "/products", { title: "Casco de carretera", variant: { sku: "CAS-1", price: { amount: "80" } } })).id; // se queda en borrador
  // Una foto para el maillot.
  const ap = await crear(a.nav, d.T + "/assets", { name: "maillot.png", kind: "image", byteSize: png(800, 1000).length });
  assert.equal((await a.nav.subir(ap.upload.url, png(800, 1000), "image/png")).status, 200);
  d.foto = ap.id;
  await crear(a.nav, `${d.T}/products/${d.maillot}/images`, { assetId: d.foto, alt: "Maillot de frente" });
  const ap2 = await crear(a.nav, d.T + "/assets", { name: "casco.png", kind: "image", byteSize: png(600, 600).length });
  await a.nav.subir(ap2.upload.url, png(600, 600), "image/png");
  d.fotoCasco = ap2.id;
  await crear(a.nav, `${d.T}/products/${d.casco}/images`, { assetId: d.fotoCasco });
});
after(() => e.cerrar());

test("una tienda en borrador no se ve; antes de publicar se dice qué le falta, y sin eso no se publica", async () => {
  assert.equal((await anonimo.get(d.E)).status, 404);
  assert.equal((await anonimo.get(d.E + "/products")).status, 404);
  let r = await a.nav.get(d.T + "/publish");
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.status, r.datos.ready, r.datos.checks.map((c) => [c.key, c.ok])],
    ["draft", false, [["products", false], ["payments", false], ["shipping", true], ["legal", false], ["contact", false]]]);
  assert.match(r.datos.checks[1].detail, /El pago de prueba no se ofrece al público/);
  r = await a.nav.post(d.T + "/publish");
  assert.deepEqual([r.status, r.datos.title, r.datos.errors.map((x) => x.field)], [422, "Todavía no se puede publicar", ["products", "payments", "legal", "contact"]]);
  // Se pone lo que falta.
  for (const p of [d.maillot, d.guantes]) await ok(a.nav.patch(`${d.T}/products/${p}`, { status: "active" }));
  const transferencia = (await a.nav.get(d.T + "/payment-methods")).datos.data.find((f) => f.provider === "transferencia");
  await ok(a.nav.patch(`${d.T}/payment-methods/${transferencia.id}`, { isEnabled: true }));
  await ok(a.nav.patch("/organizations/current", { billing: FISCALES }));
  await ok(a.nav.patch(d.T + "/settings", { branding: { displayName: "Bici Sur", supportEmail: "hola@bicisur.es", supportPhone: "926 00 00 00", primaryColor: "#0A7F5A" } }));
  r = await a.nav.get(d.T + "/publish");
  assert.deepEqual([r.datos.ready, r.datos.checks.every((c) => c.ok), r.datos.checks[0].detail], [true, true, "2 productos a la venta con precio"]);
});

test("publicada, la tienda enseña sus datos públicos: marca, contacto, aviso legal, formas de pago (sin la de prueba) y a dónde envía", async () => {
  let r = await a.nav.post(d.T + "/publish");
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.status, Boolean(r.datos.publishedAt)], ["published", true]);
  r = await anonimo.get(d.E);
  assert.equal(r.status, 200, r.texto);
  const t = r.datos;
  assert.deepEqual([t.name, t.currency, t.language, t.pricesIncludeTax, t.branding.primaryColor, t.contact, t.legal, t.paymentMethods.map(({ id: _id, surcharge: _recargo, ...f }) => f), t.shipsTo, t.hasCategories],
    ["Bici Sur", "EUR", "es", true, "#0A7F5A", { email: "hola@bicisur.es", phone: "926 00 00 00" },
      { name: "Bici Sur, S. L.", taxId: "B12345674", address: "Calle Ancha, 12, 13300 Valdepeñas, Ciudad Real" }, [{ provider: "transferencia", name: "Transferencia bancaria", online: false, countries: null }], ["ES"], true]);
  assert.match(r.cabeceras.get("cache-control"), /public, max-age=30/);
  assert.equal((await a.nav.get(d.T)).datos.status, "published", "el panel la ve publicada");
  const abierta = (await a.nav.get(d.T + "/publish")).datos.publishedAt;
  r = await a.nav.post(d.T + "/publish");
  assert.deepEqual([r.status, r.datos.publishedAt], [200, abierta], "publicar otra vez no cambia la fecha en que se abrió");
  const sucesos = await e.raiz.query("SELECT type FROM domain_events WHERE store_id = $1 AND type = 'store.published'", [d.tienda]);
  assert.equal(sucesos.rowCount, 1);
});

test("los productos a la venta salen con el IVA dentro, su foto, su precio desde y si quedan; los borradores no salen", async () => {
  let r = await anonimo.get(d.E + "/products");
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(r.datos.data.map((p) => [p.title, p.price, p.priceMax, p.compareAtPrice, p.available, p.variantCount, Boolean(p.image)]),
    [["Guantes de invierno", "12.10", null, null, true, 1, false], ["Maillot Sierra Nevada", "60.50", "66.55", "72.60", true, 3, true]]);
  assert.equal(r.datos.total, 2);
  assert.ok(!/costAmount|MAI-|cost/i.test(r.texto), "ni costes ni nada interno en la lista");
  const maillot = r.datos.data[1];
  assert.deepEqual([maillot.image.url, maillot.image.alt, maillot.image.width, maillot.image.height], [`/api/v1/storefront/${d.tienda}/images/${d.foto}`, "Maillot de frente", 800, 1000]);
  // Orden, búsqueda, categoría y páginas.
  r = await anonimo.get(d.E + "/products?sort=precio_desc");
  assert.deepEqual(r.datos.data.map((p) => p.title), ["Maillot Sierra Nevada", "Guantes de invierno"]);
  r = await anonimo.get(d.E + "/products?q=sierra");
  assert.deepEqual(r.datos.data.map((p) => p.title), ["Maillot Sierra Nevada"]);
  r = await anonimo.get(d.E + "/products?q=" + encodeURIComponent("100%_"));
  assert.deepEqual(r.datos.data, [], "los signos de la búsqueda no son comodines");
  r = await anonimo.get(d.E + "/products?category=maillots");
  assert.deepEqual(r.datos.data.map((p) => p.title), ["Maillot Sierra Nevada"]);
  r = await anonimo.get(d.E + "/products?category=no-existe");
  assert.deepEqual([r.status, r.datos.data], [200, []]);
  r = await anonimo.get(d.E + "/products?limit=1&sort=nombre");
  assert.deepEqual([r.datos.data.map((p) => p.title), Boolean(r.datos.nextCursor)], [["Guantes de invierno"], true]);
  r = await anonimo.get(`${d.E}/products?limit=1&sort=nombre&cursor=${r.datos.nextCursor}`);
  assert.deepEqual([r.datos.data.map((p) => p.title), r.datos.nextCursor], [["Maillot Sierra Nevada"], null]);
  for (const malo of ["?sort=raro", "?limit=500", "?cursor=no-es-un-numero"]) assert.equal((await anonimo.get(d.E + "/products" + malo)).status, 422, malo);
});

test("la ficha de un producto trae sus opciones, cada variante con su precio con IVA, si queda y si quedan pocas, sus fotos y sus categorías", async () => {
  let r = await anonimo.get(d.E + "/products/maillot-sierra-nevada");
  assert.equal(r.status, 200, r.texto);
  const p = r.datos;
  assert.deepEqual([p.title, p.description, p.vendor, p.delivery, p.taxRate, p.options, p.categories.map((c) => c.slug), p.images.length, p.seo.title],
    ["Maillot Sierra Nevada", "Tejido transpirable.", "Sierra", "shipped", "0.2100", [{ name: "Talla", values: ["S", "M", "L"] }], ["ropa-de-ciclismo", "maillots"], 1, "Maillot Sierra Nevada"]);
  assert.deepEqual(p.variants.map((v) => [v.title, v.options, v.price, v.compareAtPrice, v.available, v.lowStock]),
    [["S", { Talla: "S" }, "60.50", "72.60", true, true], ["M", { Talla: "M" }, "60.50", null, true, false], ["L", { Talla: "L" }, "66.55", null, false, false]]);
  assert.ok(!/costAmount|"cost/i.test(r.texto));
  r = await anonimo.get(d.E + "/products/guantes-de-invierno");
  assert.deepEqual([r.datos.variants.length, r.datos.variants[0].title, r.datos.variants[0].available, r.datos.options], [1, null, true, []], "sin control de existencias siempre queda");
  for (const ruta of ["/products/casco-de-carretera", "/products/no-existe", "/products/MAYUSCULAS", "/categories/no-existe"]) assert.equal((await anonimo.get(d.E + ruta)).status, 404, ruta);
  // Lo que se archiva deja de verse.
  await ok(a.nav.post(`${d.T}/products/${d.guantes}/archive`, {}));
  assert.equal((await anonimo.get(d.E + "/products/guantes-de-invierno")).status, 404);
  await ok(a.nav.patch(`${d.T}/products/${d.guantes}`, { status: "active" }));
});

test("las categorías salen en árbol con cuántos productos a la venta tienen; una categoría trae sus productos y sus subcategorías", async () => {
  let r = await anonimo.get(d.E + "/categories");
  assert.deepEqual(r.datos.data.map((c) => [c.name, c.slug, c.parentId === null, c.productCount]), [["Ropa de ciclismo", "ropa-de-ciclismo", true, 2], ["Maillots", "maillots", false, 1]]);
  r = await anonimo.get(d.E + "/categories/ropa-de-ciclismo");
  assert.deepEqual([r.datos.category.name, r.datos.category.children, r.datos.data.map((p) => p.title)], ["Ropa de ciclismo", [{ name: "Maillots", slug: "maillots" }], ["Guantes de invierno", "Maillot Sierra Nevada"]]);
});

test("las fotos de lo que está a la venta se ven sin entrar y se guardan; las de un borrador o de otra tienda, no", async () => {
  let r = await anonimo.bytes(`${d.E}/images/${d.foto}`);
  assert.equal(r.status, 200);
  assert.deepEqual([r.cabeceras.get("content-type"), r.cabeceras.get("cache-control"), r.cuerpo.length], ["image/png", "public, max-age=31536000, immutable", png(800, 1000).length]);
  assert.ok(r.cabeceras.get("etag"));
  assert.equal((await anonimo.bytes(`${d.E}/images/${d.fotoCasco}`)).status, 404, "el casco está en borrador");
  assert.equal((await anonimo.bytes(`${d.E}/images/00000000-0000-4000-8000-000000000000`)).status, 404);
});

test("solo quien puede publicar publica o retira; otra organización no ve nada; retirada, la tienda deja de verse", async () => {
  const otra = (await crear(b.nav, "/stores", { name: "Papelería Azahar", kind: "physical" })).id;
  assert.equal((await b.nav.post(d.T + "/publish")).status, 404, "otra organización no encuentra la tienda");
  assert.equal((await b.nav.get(d.T + "/publish")).status, 404);
  assert.equal((await anonimo.get("/storefront/" + otra)).status, 404);
  // Alguien que solo puede ver tiendas no publica.
  const rol = await crear(a.nav, "/roles", { name: "Solo mira", permissions: ["tiendas.ver"] });
  const inv = await crear(a.nav, "/invitations", { email: "mira@bicisur.es", roleId: rol.id });
  await e.olvidarTopes();
  await new Navegador(e.base).post(`/auth/invitations/${inv.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Marta Gil", password: "una frase larga para entrar" });
  const mira = await entrarComo(e, "mira@bicisur.es", "una frase larga para entrar");
  assert.equal((await mira.get(d.T + "/publish")).status, 200);
  assert.equal((await mira.post(d.T + "/unpublish")).status, 403);
  let r = await a.nav.post(d.T + "/unpublish");
  assert.deepEqual([r.status, r.datos.status, r.datos.publishedAt], [200, "draft", null]);
  assert.equal((await anonimo.get(d.E)).status, 404);
  assert.equal((await anonimo.bytes(`${d.E}/images/${d.foto}`)).status, 404, "retirada, ni sus fotos");
  // Una tienda archivada no se publica.
  await ok(a.nav.post(d.T + "/archive"));
  r = await a.nav.post(d.T + "/publish");
  assert.equal(r.status, 409, r.texto);
  assert.deepEqual((await a.nav.get(d.T + "/publish")).datos.checks, []);
});
