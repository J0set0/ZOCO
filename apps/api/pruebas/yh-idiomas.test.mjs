// La tienda pública en varios idiomas: qué contesta la API según el idioma en el que se ve la tienda, que solo sale lo revisado,
// los textos fijos (con su inglés de serie), los avisos de error en el idioma de quien compra y los correos del pedido en el idioma
// en el que se compró. API real, PostgreSQL y Redis. La IA no interviene: aquí todo se traduce a mano.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { arrancar, Navegador, organizacionConPropietario } from "./_ayuda.mjs";

let e, a, anonimo, AVISOS, FIJOS, INGLES, TEXTOS_DE_LOS_CORREOS;
const d = {};
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const en = (idioma) => (idioma ? { cabeceras: { "x-zoco-idioma": idioma } } : {});
const ver = async (ruta, idioma) => ok(anonimo.get(d.E + ruta, en(idioma)));
const lista = async (idioma, grupo, mas = "") => ok(a.nav.get(`${d.R}/${idioma}?group=${grupo}&limit=100${mas}`));
const clave = async (idioma, grupo, original, que) => (await lista(idioma, grupo, "&q=" + encodeURIComponent(original))).data.find((x) => x.source === original && (!que || x.what === que)).key;
const traducir = async (idioma, grupo, original, valor, que) => ok(a.nav.put(`${d.R}/${idioma}`, { key: await clave(idioma, grupo, original, que), value: valor }));
const CASA = { name: "Emma Clarke", line1: "Calle Mayor, 3", city: "La Solana", postalCode: "13240", region: "Ciudad Real", country: "ES", phone: "600 000 000" };
/** Las traducciones se recuerdan unos segundos: para ver un cambio al momento, se olvida lo recordado (en la vida real tarda 20 s). */
const alDia = () => { for (const mapa of [d.servicio.recordadas, d.servicio.tiendasVistas]) mapa.clear(); };

before(async () => {
  e = await arrancar();
  ({ AVISOS } = await import("../dist/traducciones/avisos.js"));
  ({ INGLES } = await import("../dist/traducciones/ingles.js"));
  ({ TEXTOS_DE_LOS_CORREOS } = await import("../dist/traducciones/fijos.js"));
  const servicio = await import("../dist/traducciones/traducciones.servicio.js");
  FIJOS = servicio.FIJOS; d.servicio = e.api.get(servicio.TraduccionesServicio);
  a = await organizacionConPropietario(e, "Lino Norte");
  anonimo = new Navegador(e.base);
  d.tienda = (await crear(a.nav, "/stores", { name: "Lino Norte", kind: "physical", shipping: { price: "4,95", minDays: 2, maxDays: 4 } })).id;
  d.T = "/stores/" + d.tienda; d.R = d.T + "/translations"; d.E = "/storefront/" + d.tienda;
  await ok(a.nav.put(d.T + "/languages", { languages: ["es", "en", "fr"], default: "es" }));
  const talla = await crear(a.nav, d.T + "/attributes", { name: "Talla", values: ["Única", "Grande"] });
  d.categoria = await crear(a.nav, d.T + "/categories", { name: "Camisas", description: "De lino y de algodón." });
  d.camisa = await crear(a.nav, d.T + "/products", { title: "Camisa de lino", description: "Lino lavado, cosida en Sevilla.", categoryIds: [d.categoria.id],
    variant: { title: "Grande", sku: "CAM-G", weightGrams: 200, attributeValueIds: [talla.values.find((v) => v.value === "Grande").id], price: { amount: "59" } } });
  d.variante = d.camisa.variants[0].id;
  const almacen = (await a.nav.get("/warehouses")).datos.data[0].id;
  await ok(a.nav.post(d.T + "/inventory/adjustments", { variantId: d.variante, warehouseId: almacen, onHand: 2 }));
  await ok(a.nav.patch(`${d.T}/products/${d.camisa.id}`, { status: "active" }));
  await ok(a.nav.put(d.T + "/menus/principal", { items: [{ label: "Camisas", kind: "category", categoryId: d.categoria.id }] }));
  d.pagina = await crear(a.nav, d.T + "/pages", { title: "Sobre nosotros" });
  await ok(a.nav.post(`${d.T}/pages/${d.pagina.id}/versions`, { content: { sections: [{ type: "texto", props: { titulo: "Quiénes somos", texto: "Cosemos en Sevilla desde 1987." } }] } }));
  await ok(a.nav.patch(`${d.T}/pages/${d.pagina.id}`, { status: "published" }));
  const tema = (await a.nav.get(d.T + "/themes")).datos.data.find((t) => t.isActive) ?? await crear(a.nav, d.T + "/themes", { templateKey: "lujo-sereno" });
  if (!tema.isActive) await ok(a.nav.post(`${d.T}/themes/${tema.id}/activate`));
  await ok(a.nav.patch(`${d.T}/themes/${tema.id}`, { designTokens: { portada: { titular: "Verano de lino" } } }));
  const formas = (await a.nav.get(d.T + "/payment-methods")).datos.data;
  d.transferencia = formas.find((f) => f.provider === "transferencia").id;
  await ok(a.nav.patch(`${d.T}/payment-methods/${d.transferencia}`, { isEnabled: true, config: { instructions: "Haz la transferencia a ES00 0000." } }));
  d.envio = (await a.nav.get(d.T + "/shipping-methods")).datos.data[0];
  await ok(a.nav.patch("/organizations/current", { billing: { legalName: "Lino Norte, S. L.", taxId: "B12345674", line1: "Calle Ancha, 12", postalCode: "13300", city: "Valdepeñas", region: "Ciudad Real", country: "ES" } }));
  await ok(a.nav.patch(d.T + "/settings", { branding: { supportEmail: "hola@linonorte.es" } }));
  await ok(a.nav.post(d.T + "/publish"));
  await e.olvidarTopes();
});
after(() => e.cerrar());

test("la lista de textos fijos está al día, todos tienen su inglés de serie y cada traducción guarda los huecos de su original", () => {
  assert.match(execFileSync("node", ["../../scripts/textos-fijos.mjs", "--comprobar"], { encoding: "utf8" }), /está al día/);
  const huecos = (t) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
  assert.deepEqual(FIJOS.filter((t) => !INGLES[t]), [], "textos fijos sin inglés");
  assert.deepEqual(FIJOS.filter((t) => huecos(t) !== huecos(INGLES[t])), [], "traducciones con otros huecos que su original");
  assert.deepEqual(Object.keys(INGLES).filter((t) => !FIJOS.includes(t)), [], "inglés de textos que ya no existen");
  assert.ok(FIJOS.length > 400 && AVISOS.length > 80 && TEXTOS_DE_LOS_CORREOS.length > 30);
});

test("sin decir idioma, o diciendo uno que la tienda no tiene, todo sale en el principal; cada respuesta dice en qué idioma va", async () => {
  for (const idioma of [undefined, "es", "de", "xx", "EN"]) {
    const t = await ver("", idioma);
    assert.deepEqual([t.language, t.defaultLanguage, t.languages, t.ui], ["es", "es", ["es", "en", "fr"], undefined], String(idioma));
    assert.equal((await ver("/products/camisa-de-lino", idioma)).title, "Camisa de lino");
  }
  const r = await anonimo.get(d.E, en("en"));
  assert.equal(r.cabeceras.get("vary"), "x-zoco-idioma", "quien guarde la respuesta sabe que cambia con el idioma");
});

test("en inglés, los textos fijos vienen con su inglés de serie; lo de la tienda sigue en español hasta que alguien lo traduce y lo revisa", async () => {
  const t = await ver("", "en");
  assert.deepEqual([t.language, t.defaultLanguage, t.ui["Añadir a la cesta"], t.ui["Quedan {importe}"], t.ui["Tu pedido {pedido} en {tienda}"]], ["en", "es", "Add to basket", "{importe} left", "Your order {pedido} from {tienda}"]);
  assert.equal(Object.keys(t.ui).length, FIJOS.length);
  const p = await ver("/products/camisa-de-lino", "en");
  assert.deepEqual([p.title, p.description, p.options, p.variants[0].title, p.variants[0].options, p.categories], ["Camisa de lino", "Lino lavado, cosida en Sevilla.", [{ name: "Talla", values: ["Grande"] }], "Grande", { Talla: "Grande" }, [{ name: "Camisas", slug: "camisas" }]]);
  // En francés no hay nada de serie: los textos fijos se ven en español hasta que se traducen.
  assert.equal((await ver("", "fr")).ui, undefined);
});

test("lo traducido y revisado se ve en su idioma en toda la tienda: productos, opciones, categorías, menús, páginas, portada, envíos y pagos", async () => {
  await traducir("en", "productos", "Camisa de lino", "Linen shirt", "Título");
  await traducir("en", "productos", "Lino lavado, cosida en Sevilla.", "Washed linen, sewn in Seville.");
  await traducir("en", "productos", "Grande", "Large");
  await traducir("en", "opciones", "Talla", "Size");
  await traducir("en", "opciones", "Grande", "Large");
  await traducir("en", "categorias", "Camisas", "Shirts");
  await traducir("en", "menus", "Camisas", "Shirts");
  await traducir("en", "paginas", "Sobre nosotros", "About us");
  await traducir("en", "paginas", "Cosemos en Sevilla desde 1987.", "We have been sewing in Seville since 1987.");
  await traducir("en", "portada", "Verano de lino", "Linen summer");
  await traducir("en", "compra", d.envio.name, "Standard delivery");
  await traducir("en", "compra", "Transferencia bancaria", "Bank transfer");
  await traducir("en", "compra", "Haz la transferencia a ES00 0000.", "Send the transfer to ES00 0000.");
  alDia();
  const t = await ver("", "en");
  assert.deepEqual([t.menus.principal[0].label, t.pages[0].title, t.theme.tokens.portada.titular, t.paymentMethods.find((f) => f.provider === "transferencia").name], ["Shirts", "About us", "Linen summer", "Bank transfer"]);
  const p = await ver("/products/camisa-de-lino", "en");
  assert.deepEqual([p.title, p.description, p.seo.title, p.seo.description, p.options, p.variants[0].title, p.variants[0].options, p.categories],
    ["Linen shirt", "Washed linen, sewn in Seville.", "Linen shirt", "Washed linen, sewn in Seville.", [{ name: "Size", values: ["Large"] }], "Large", { Size: "Large" }, [{ name: "Shirts", slug: "camisas" }]]);
  assert.deepEqual((await ver("/products", "en")).data.map((x) => x.title), ["Linen shirt"]);
  assert.deepEqual((await ver("/categories", "en")).data.map((c) => [c.name, c.description]), [["Shirts", "De lino y de algodón."]], "lo que no está traducido se queda en el principal");
  assert.equal((await ver("/categories/camisas", "en")).category.name, "Shirts");
  assert.equal((await ver("/menus/principal", "en")).items[0].label, "Shirts");
  const pagina = await ver("/pages/sobre-nosotros", "en");
  assert.deepEqual([pagina.title, pagina.seo.title, pagina.content.sections[0].props], ["About us", "About us", { titulo: "Quiénes somos", texto: "We have been sewing in Seville since 1987." }]);
  // En español y en francés (donde no se ha traducido nada) todo sigue igual.
  for (const idioma of [undefined, "fr"]) assert.deepEqual([(await ver("/products/camisa-de-lino", idioma)).title, (await ver("", idioma)).menus.principal[0].label], ["Camisa de lino", "Camisas"], String(idioma));
});

test("lo que propone la IA y nadie ha revisado, y lo que se ha quedado viejo, no se ve en la tienda", async () => {
  // Una propuesta sin revisar, puesta como la deja la IA (por debajo, para no depender de ella en esta prueba).
  const k = (await clave("en", "categorias", "De lino y de algodón.")).split(":");
  const huella = (await import("../dist/traducciones/textos.js")).huella("De lino y de algodón.");
  await e.raiz.query(`INSERT INTO translations (organization_id, store_id, entity_type, entity_id, field, language, value, is_machine, source_hash) VALUES ((SELECT organization_id FROM stores WHERE id = $1), $1, $2, $3, $4, 'en', 'Linen and cotton.', true, $5)`, [d.tienda, k[0], k[1], k[2], huella]);
  alDia();
  assert.equal((await lista("en", "categorias", "&state=proposed")).total, 1);
  assert.equal((await ver("/categories", "en")).data[0].description, "De lino y de algodón.", "por revisar: no se ve");
  await ok(a.nav.post(`${d.R}/en/review`, { group: "categorias" })); alDia();
  assert.equal((await ver("/categories", "en")).data[0].description, "Linen and cotton.");
  // Si cambia el original, la traducción ya no vale: se ve el original nuevo hasta que se actualice.
  await ok(a.nav.patch(`${d.T}/categories/${d.categoria.id}`, { description: "De lino, de algodón y de cáñamo." })); alDia();
  assert.equal((await ver("/categories", "en")).data[0].description, "De lino, de algodón y de cáñamo.");
  assert.equal((await lista("en", "categorias", "&state=stale")).total, 1);
});

test("el panel: en inglés los textos fijos y los correos cuentan como revisados (son los de serie) y se pueden cambiar; en francés faltan todos", async () => {
  const r = await ok(a.nav.get(d.R));
  const grupo = (idioma, g) => r.languages.find((l) => l.language === idioma).groups.find((x) => x.group === g);
  assert.deepEqual(r.languages.map((l) => [l.language, l.isDefault]), [["en", false], ["fr", false]]);
  const fijos = grupo("en", "fijos"), correos = grupo("en", "correos");
  assert.deepEqual([fijos.total, fijos.reviewed, fijos.missing, correos.reviewed, correos.missing, fijos.total + correos.total], [fijos.total, fijos.total, 0, correos.total, 0, FIJOS.length]);
  assert.deepEqual([grupo("fr", "fijos").missing, grupo("fr", "correos").missing], [fijos.total, correos.total]);
  let x = (await lista("en", "fijos", "&q=" + encodeURIComponent("Añadir a la cesta"))).data[0];
  assert.deepEqual([x.source, x.value, x.state, x.builtIn, x.of], ["Añadir a la cesta", "Add to basket", "reviewed", true, "Botones y avisos de la tienda"]);
  // La tienda prefiere «Add to cart»: manda lo suyo. Si lo quita, vuelve el de serie.
  await ok(a.nav.put(`${d.R}/en`, { key: x.key, value: "Add to cart" })); alDia();
  assert.equal((await ver("", "en")).ui["Añadir a la cesta"], "Add to cart");
  x = (await lista("en", "fijos", "&q=" + encodeURIComponent("Añadir a la cesta"))).data[0];
  assert.deepEqual([x.value, x.builtIn], ["Add to cart", false]);
  await ok(a.nav.post(`${d.R}/en/remove`, { keys: [x.key] })); alDia();
  assert.equal((await ver("", "en")).ui["Añadir a la cesta"], "Add to basket");
  // En francés, a mano: solo lo revisado llega a la tienda.
  await traducir("fr", "fijos", "Añadir a la cesta", "Ajouter au panier");
  await traducir("fr", "fijos", "De «{producto}» solo quedan {n}", "Il ne reste que {n} « {producto} »"); alDia();
  assert.deepEqual((await ver("", "fr")).ui, { "Añadir a la cesta": "Ajouter au panier", "De «{producto}» solo quedan {n}": "Il ne reste que {n} « {producto} »" });
  // El español es el idioma de los textos fijos: en una tienda en español no hay nada que traducir a él.
  assert.equal((await a.nav.get(`${d.R}/es?group=fijos`)).status, 422);
});

test("los avisos a quien compra salen en su idioma: los que son siempre iguales y los que llevan una cifra o un nombre dentro", async () => {
  const carrito = async (idioma) => (await ok(anonimo.post(d.E + "/carts", {}, en(idioma)))).token;
  const mensaje = async (idioma, ruta, cuerpo) => { const r = await anonimo.post(`${d.E}/carts/${await carrito(idioma)}${ruta}`, cuerpo, en(idioma)); assert.ok(r.status >= 400, r.texto); return r.datos.errors?.[0]?.message ?? r.datos.title; };
  assert.deepEqual([await mensaje("en", "/coupon", { code: "NOEXISTE" }), await mensaje(undefined, "/coupon", { code: "NOEXISTE" }), await mensaje("fr", "/coupon", { code: "NOEXISTE" })],
    ["That code does not exist in this shop", "Ese código no existe en esta tienda", "Ese código no existe en esta tienda"]);
  assert.equal(await mensaje("en", "/items", { variantId: d.variante, quantity: 500 }), "At most 99 units", "también los de los datos mal escritos, que se dan antes de mirar la tienda");
  // Quedan 2 camisas: el aviso lleva el nombre del producto y la cifra, cada uno en su hueco de la traducción.
  assert.equal(await mensaje(undefined, "/items", { variantId: d.variante, quantity: 5 }), "De «Camisa de lino · Grande» solo quedan 2");
  assert.equal(await mensaje("en", "/items", { variantId: d.variante, quantity: 5 }), "Only 2 of “Camisa de lino · Grande” are left");
  assert.equal(await mensaje("fr", "/items", { variantId: d.variante, quantity: 5 }), "Il ne reste que 2 « Camisa de lino · Grande »");
  const r = await anonimo.get(`${d.E}/carts/${"x".repeat(43)}`, en("en"));
  assert.deepEqual([r.status, r.datos.title, r.datos.detail], [404, "That basket does not exist", "It may have been removed."]);
  // Fuera de la tienda pública (el panel), los avisos van siempre en español, aunque llegue la cabecera.
  assert.equal((await a.nav.get(d.T + "/products/00000000-0000-4000-8000-000000000000", en("en"))).datos.title, "Ese producto no existe");
});

test("comprando en inglés: la cesta, los envíos y el pedido salen en inglés, el pedido guarda el idioma y su correo va en inglés", async () => {
  const idioma = en("en");
  const token = (await ok(anonimo.post(d.E + "/carts", {}, idioma))).token, C = `${d.E}/carts/${token}`;
  const cesta = await ok(anonimo.post(C + "/items", { variantId: d.variante, quantity: 1 }, idioma));
  assert.deepEqual([cesta.items[0].title, cesta.items[0].variantTitle, cesta.items[0].options], ["Linen shirt", "Large", { Size: "Large" }]);
  assert.deepEqual((await ok(anonimo.get(C + "/shipping-options?country=ES", idioma))).data.map((f) => f.name), ["Standard delivery"]);
  e.correos.length = 0;
  const r = await anonimo.post(C + "/checkout", { email: "emma@example.com", shippingAddress: CASA, shippingMethodId: d.envio.id, paymentMethodId: d.transferencia }, idioma);
  assert.equal(r.status, 201, r.texto);
  d.pedidoEn = r.datos;
  assert.deepEqual([r.datos.order.items[0].title, r.datos.order.items[0].variantTitle, r.datos.order.payment.name, r.datos.order.payment.instructions], ["Linen shirt", "Large", "Bank transfer", "Send the transfer to ES00 0000."]);
  const fila = (await e.raiz.query("SELECT language, (SELECT locale FROM customers c WHERE c.id = o.customer_id) AS locale FROM orders o WHERE store_id = $1 ORDER BY created_at DESC LIMIT 1", [d.tienda])).rows[0];
  assert.deepEqual(fila, { language: "en", locale: "en" });
  const [correo] = e.correos;
  assert.equal(correo.asunto, `Your order ${r.datos.order.name} from Lino Norte`);
  for (const trozo of ["Hello Emma,", `We have received your order ${r.datos.order.name} from Lino Norte. Thank you for your purchase.`, "1 × Linen shirt (Large): €59.00", "Delivery (Standard delivery): €4.95",
    "Total: €63.95, taxes included.", "How to pay: Bank transfer.", "Send the transfer to ES00 0000.", "You can follow your order at this link:", `/${d.tienda}/en/pedido/${r.datos.orderToken}`,
    "If you have any questions, reply to this email or write to us at hola@linonorte.es."]) assert.ok(correo.texto.includes(trozo), `falta «${trozo}» en:\n${correo.texto}`);
  assert.ok(!/Hola|pedido |Gracias/.test(correo.texto.replace(/\/pedido\//, "")), "no queda nada en español:\n" + correo.texto);
  // El mismo pedido, visto después en español (con su enlace sin idioma), sale en español: el idioma lo pone quien mira.
  assert.equal((await ver(`/orders/${r.datos.orderToken}`)).items[0].title, "Camisa de lino");
});

test("los correos que salen solos días después (pago recibido, paquete enviado) van en el idioma en el que se compró", async () => {
  const { CarritoServicio } = await import("../dist/escaparate/carrito.servicio.js");
  const carrito = e.api.get(CarritoServicio);
  await carrito.avisarCobros(); await carrito.avisarEnvios();
  const pedidos = (await ok(a.nav.get(d.T + "/orders"))).data, pedido = await ok(a.nav.get(`${d.T}/orders/${pedidos[0].id}`));
  await ok(a.nav.post(`${d.T}/payments/${pedido.payments[0].id}/capture`));
  e.correos.length = 0;
  assert.equal(await carrito.avisarCobros(), 1);
  assert.equal(e.correos[0].asunto, `Payment received: your order ${d.pedidoEn.order.name} from Lino Norte`);
  assert.ok(e.correos[0].texto.includes(`We have received the payment for your order ${d.pedidoEn.order.name} from Lino Norte: €63.95. Thank you.`) && e.correos[0].texto.includes("We are now preparing it for delivery."), e.correos[0].texto);
  await ok(a.nav.post(`${d.T}/orders/${pedidos[0].id}/shipments`, { carrier: "SEUR", trackingNumber: "ES123" }));
  e.correos.length = 0;
  assert.equal(await carrito.avisarEnvios(), 1);
  assert.equal(e.correos[0].asunto, `Your order ${d.pedidoEn.order.name} from Lino Norte has been dispatched`);
  for (const trozo of [`Your order ${d.pedidoEn.order.name} from Lino Norte has been dispatched with SEUR. It contains:`, "Tracking number: ES123."]) assert.ok(e.correos[0].texto.includes(trozo), `falta «${trozo}» en:\n${e.correos[0].texto}`);
});

test("comprando en español todo sigue como siempre, y el código para entrar en la cuenta llega en el idioma en el que se pide", async () => {
  await ok(a.nav.post(d.T + "/inventory/adjustments", { variantId: d.variante, warehouseId: (await a.nav.get("/warehouses")).datos.data[0].id, onHand: 5 }));
  const token = (await ok(anonimo.post(d.E + "/carts"))).token, C = `${d.E}/carts/${token}`;
  await ok(anonimo.post(C + "/items", { variantId: d.variante, quantity: 1 }));
  e.correos.length = 0;
  const r = await anonimo.post(C + "/checkout", { email: "lucia@ejemplo.es", shippingAddress: { ...CASA, name: "Lucía Martín" }, shippingMethodId: d.envio.id, paymentMethodId: d.transferencia });
  assert.equal(r.status, 201, r.texto);
  assert.equal(e.correos[0].asunto, `Tu pedido ${r.datos.order.name} en Lino Norte`);
  for (const trozo of ["Hola, Lucía:", "1 × Camisa de lino (Grande): 59,00 €", `Envío (${d.envio.name}): 4,95 €`, "Total: 63,95 €, impuestos incluidos.", "Cómo pagar: Transferencia bancaria.", `/${d.tienda}/pedido/${r.datos.orderToken}`])
    assert.ok(e.correos[0].texto.includes(trozo), `falta «${trozo}» en:\n${e.correos[0].texto}`);
  assert.equal((await e.raiz.query("SELECT language FROM orders WHERE store_id = $1 ORDER BY created_at DESC LIMIT 1", [d.tienda])).rows[0].language, "es");
  await e.olvidarTopes();
  e.correos.length = 0;
  await ok(anonimo.post(d.E + "/customers/login-code", { email: "emma@example.com" }, en("en")));
  await ok(anonimo.post(d.E + "/customers/login-code", { email: "lucia@ejemplo.es" }));
  assert.match(e.correos[0].asunto, /^Your code to sign in to Lino Norte: \d{6}$/);
  assert.ok(e.correos[0].texto.includes("It expires in 10 minutes and can only be used once."));
  assert.match(e.correos[1].asunto, /^Tu código para entrar en Lino Norte: \d{6}$/);
});

test("una tienda cuyo idioma principal no es el español: sus textos fijos salen en su idioma, y en el panel solo se traducen esos", async () => {
  const t = (await crear(a.nav, "/stores", { name: "Linen North", kind: "digital", defaultLanguage: "en" })).id, T = "/stores/" + t, R = T + "/translations";
  const patron = await crear(a.nav, T + "/products", { title: "Sewing pattern", delivery: "download", variant: { sku: "PAT-1", price: { amount: "9" } } });
  await ok(a.nav.patch(`${T}/products/${patron.id}`, { status: "active" }));
  await ok(a.nav.patch(`${T}/payment-methods/${(await a.nav.get(T + "/payment-methods")).datos.data.find((f) => f.provider === "transferencia").id}`, { isEnabled: true, config: { instructions: "Transfer to ES00 0000." } }));
  await ok(a.nav.patch(T + "/settings", { branding: { supportEmail: "hello@linennorth.com" } }));
  await ok(a.nav.post(T + "/publish"));
  let publica = await ok(anonimo.get("/storefront/" + t));
  assert.deepEqual([publica.language, publica.defaultLanguage, publica.ui["Añadir a la cesta"]], ["en", "en", "Add to basket"]);
  let r = await ok(a.nav.get(R));
  assert.deepEqual(r.languages.map((l) => [l.language, l.isDefault, l.groups.map((g) => g.group)]), [["en", true, ["fijos", "correos"]]]);
  assert.equal((await a.nav.get(`${R}/en?group=productos`)).datos.total, 0, "lo que escribe la tienda ya está en su idioma");
  // Con el francés de segundo idioma: lo de la tienda se traduce del inglés, y los fijos, del español.
  await ok(a.nav.put(T + "/languages", { languages: ["en", "fr", "es"], default: "en" }));
  r = await ok(a.nav.get(R));
  const grupos = Object.fromEntries(r.languages.map((l) => [l.language, l.groups.map((g) => g.group)]));
  assert.deepEqual([Object.keys(grupos), grupos.en, grupos.es.includes("productos"), grupos.es.some((g) => g === "fijos" || g === "correos"), ["productos", "fijos", "correos"].every((g) => grupos.fr.includes(g))],
    [["en", "es", "fr"], ["fijos", "correos"], true, false, true]);
  publica = await ok(anonimo.get("/storefront/" + t, en("es")));
  assert.deepEqual([publica.language, publica.ui], ["es", undefined], "en español los textos fijos son los originales");
  const x = (await ok(a.nav.get(`${R}/en?group=fijos&q=${encodeURIComponent("Añadir a la cesta")}`))).data[0];
  await ok(a.nav.put(`${R}/en`, { key: x.key, value: "Add to bag" })); alDia();
  assert.equal((await ok(anonimo.get("/storefront/" + t))).ui["Añadir a la cesta"], "Add to bag");
});
