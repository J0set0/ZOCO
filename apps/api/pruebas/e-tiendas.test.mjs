// Las tiendas: crearlas según lo que venden, cambiarlas, duplicarlas, archivarlas y configurarlas. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario, entrarComo, rolDeSistema } from "./_ayuda.mjs";

let e, a, b; // el entorno y dos organizaciones con su propietaria
const d = {};
const CLAVE = "una frase larga para entrar";
const nombres = (r) => r.datos.data.map((x) => x.name ?? x.displayName);

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
});
after(() => e.cerrar());

test("una tienda de productos físicos nace con el IVA de España, sus formas de pago y el envío que se le indique", async () => {
  let r = await a.nav.get("/stores");
  assert.deepEqual(r.datos, { data: [], nextCursor: null });
  r = await a.nav.post("/stores", { name: "Bici Sur · Recambios y Accesorios", kind: "physical", shipping: { price: "4,95", freeOver: 60, minDays: 2, maxDays: 4 } });
  assert.equal(r.status, 201, r.texto);
  d.fisica = r.datos.id;
  assert.deepEqual([r.datos.slug, r.datos.status, r.datos.kind, r.datos.country, r.datos.timezone, r.datos.defaultLanguage, r.datos.defaultCurrency, r.datos.pricesIncludeTax],
    ["bici-sur-recambios-y-accesorios", "draft", "physical", "ES", "Europe/Madrid", "es", "EUR", true]);

  r = await a.nav.get("/stores/" + d.fisica);
  assert.deepEqual([r.datos.languages, r.datos.currencies, r.datos.ships], [["es"], ["EUR"], true]);
  r = await a.nav.get(`/stores/${d.fisica}/tax-classes`);
  assert.deepEqual(r.datos.data.map((c) => [c.key, c.name, c.rates, c.products]), [["general", "IVA general", 1, 0], ["reducido", "IVA reducido", 1, 0], ["superreducido", "IVA superreducido", 1, 0]]);
  r = await a.nav.get(`/stores/${d.fisica}/tax-rates`);
  assert.deepEqual(r.datos.data.map((p) => [p.name, p.rate, p.country, p.countryName, p.region]), [["IVA general", "0.2100", "ES", "España", null], ["IVA reducido", "0.1000", "ES", "España", null], ["IVA superreducido", "0.0400", "ES", "España", null]]);
  r = await a.nav.get(`/stores/${d.fisica}/payment-methods`);
  assert.deepEqual(r.datos.data.map((p) => [p.provider, p.displayName, p.isEnabled, p.isTestMode, p.connected]),
    [["prueba", "Pago de prueba", true, true, false], ["transferencia", "Transferencia bancaria", false, false, false], ["contra_reembolso", "Contra reembolso", false, false, false]]);
  assert.ok(!/credentialsRef/i.test(r.texto), "nunca se dice dónde se guardan las credenciales");
  r = await a.nav.get(`/stores/${d.fisica}/shipping-zones`);
  assert.deepEqual(r.datos.data.map((z) => [z.name, z.countries, z.countryNames, z.methods]), [["España", ["ES"], ["España"], 1]]);
  d.zona = r.datos.data[0].id;
  r = await a.nav.get(`/stores/${d.fisica}/shipping-methods`);
  assert.deepEqual(r.datos.data.map((x) => [x.name, x.price, x.freeOver, x.minDays, x.maxDays, x.isEnabled, x.zoneId]), [["Envío estándar", "4.95", "60.00", 2, 4, true, d.zona]]);
  d.envio = r.datos.data[0].id;
});

test("una tienda de productos digitales nace sin envíos ni contra reembolso, y una de fuera de España sin porcentajes inventados", async () => {
  let r = await a.nav.post("/stores", { name: "Plantillas Cuadra", kind: "digital", shipping: { price: "3.00" } });
  assert.equal(r.status, 201, r.texto);
  d.digital = r.datos.id;
  assert.equal((await a.nav.get("/stores/" + d.digital)).datos.ships, false);
  assert.deepEqual((await a.nav.get(`/stores/${d.digital}/shipping-zones`)).datos.data, [], "aunque se envíe un precio de envío, una tienda digital no lo crea");
  assert.deepEqual((await a.nav.get(`/stores/${d.digital}/payment-methods`)).datos.data.map((p) => p.provider), ["prueba", "transferencia"]);
  r = await a.nav.post(`/stores/${d.digital}/payment-methods`, { provider: "contra_reembolso" });
  assert.equal(r.status, 422);
  assert.match(r.datos.errors[0].message, /no envía paquetes/);

  r = await a.nav.post("/stores", { name: "Bici Sur Portugal", kind: "dropshipping", country: "pt", defaultLanguage: "pt-PT", timezone: "Europe/Lisbon" });
  assert.equal(r.status, 201, r.texto);
  d.portugal = r.datos.id;
  assert.deepEqual([r.datos.country, r.datos.defaultLanguage, r.datos.timezone], ["PT", "pt-PT", "Europe/Lisbon"]);
  assert.deepEqual((await a.nav.get(`/stores/${d.portugal}/tax-classes`)).datos.data.map((c) => [c.key, c.rates]), [["general", 0]]);
  assert.deepEqual((await a.nav.get(`/stores/${d.portugal}/tax-rates`)).datos.data, []);
  assert.deepEqual((await a.nav.get(`/stores/${d.portugal}/payment-methods`)).datos.data.map((p) => p.provider), ["prueba", "transferencia"], "en dropshipping el paquete no sale de la tienda: sin contra reembolso");
  assert.deepEqual((await a.nav.get(`/stores/${d.portugal}/shipping-zones`)).datos.data, [], "sin precio de envío indicado no se inventa ninguno");
});

test("los datos de una tienda se validan y cada error dice qué campo falla, en español", async () => {
  let r = await a.nav.post("/stores", { name: "  ", kind: "tienda", country: "ZZ", defaultCurrency: "PTA", defaultLanguage: "castellano", timezone: "Madrid", shipping: { price: "-1", minDays: 5, maxDays: 2 } });
  assert.equal(r.status, 422);
  assert.deepEqual(r.datos.errors.map((x) => x.field).sort(), ["country", "defaultCurrency", "defaultLanguage", "kind", "name", "shipping.maxDays", "shipping.price", "timezone"]);
  assert.match(r.datos.errors.find((x) => x.field === "country").message, /Ese país no existe/);
  r = await a.nav.post("/stores", { name: "Con plazos al revés", kind: "physical", shipping: { price: "1", minDays: 5, maxDays: 2 } });
  assert.equal(r.status, 422);
  assert.equal(r.datos.errors[0].field, "shipping.maxDays");
  for (const noEsPais of ["EU", "UN", "ES ", "ESP", "es-ES"]) assert.equal((await a.nav.post("/stores", { name: "País raro", kind: "digital", country: noEsPais.trim() === "ES" ? "E S" : noEsPais })).status, 422, noEsPais);
  assert.equal((await a.nav.get("/stores?status=todas")).status, 422);
  assert.equal((await a.nav.get("/stores/no-es-un-identificador")).status, 422);
  assert.equal((await a.nav.get("/stores/00000000-0000-4000-8000-000000000000")).status, 404);
});

test("dos tiendas con el mismo nombre reciben direcciones distintas, y la dirección se puede cambiar si está libre", async () => {
  let r = await a.nav.post("/stores", { name: "Plantillas Cuadra", kind: "digital" });
  assert.equal(r.status, 201);
  assert.equal(r.datos.slug, "plantillas-cuadra-2");
  d.repetida = r.datos.id;
  r = await a.nav.patch("/stores/" + d.repetida, { slug: "plantillas-cuadra" });
  assert.equal(r.status, 422);
  assert.deepEqual(r.datos.errors, [{ field: "slug", message: "Esa dirección ya la usa otra de tus tiendas" }]);
  assert.equal((await a.nav.patch("/stores/" + d.repetida, { slug: "Con Espacios" })).status, 422);
  r = await a.nav.patch("/stores/" + d.repetida, { slug: "cuadra-empresas", name: "Cuadra para empresas", kind: "mixed", pricesIncludeTax: false });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.slug, r.datos.name, r.datos.kind, r.datos.pricesIncludeTax], ["cuadra-empresas", "Cuadra para empresas", "mixed", false]);
  assert.equal((await a.nav.patch("/stores/" + d.repetida, {})).status, 422);
  // La misma dirección sí puede existir en otra organización.
  r = await b.nav.post("/stores", { name: "Plantillas Cuadra", kind: "digital" });
  assert.equal(r.datos.slug, "plantillas-cuadra");
  d.deB = r.datos.id;
});

test("la lista va por páginas y separa las tiendas archivadas; archivar y recuperar se pueden repetir sin romper nada", async () => {
  let r = await a.nav.get("/stores?limit=3");
  assert.equal(r.datos.data.length, 3);
  assert.ok(r.datos.nextCursor);
  const resto = await a.nav.get("/stores?limit=3&cursor=" + r.datos.nextCursor);
  assert.deepEqual(nombres(resto), ["Cuadra para empresas"]);
  assert.equal(resto.datos.nextCursor, null);

  r = await a.nav.post(`/stores/${d.repetida}/archive`);
  assert.equal(r.status, 200);
  assert.equal(r.datos.status, "archived");
  assert.equal((await a.nav.post(`/stores/${d.repetida}/archive`)).datos.status, "archived");
  assert.equal((await a.nav.get("/stores")).datos.data.length, 3);
  assert.deepEqual(nombres(await a.nav.get("/stores?status=archived")), ["Cuadra para empresas"]);
  assert.equal((await a.nav.get("/stores?status=all")).datos.data.length, 4);
  // Archivada no se toca: ni sus datos ni su configuración.
  for (const [metodo, ruta, cuerpo] of [["PATCH", "", { name: "Otra" }], ["PATCH", "/settings", { seo: { title: "x" } }], ["PUT", "/languages", { languages: ["es"], default: "es" }],
    ["POST", "/tax-classes", { name: "Exento" }], ["POST", "/shipping-zones", { name: "Francia", countries: ["FR"] }], ["POST", "/payment-methods", { provider: "contra_reembolso" }]]) {
    const x = await a.nav.pedir(metodo, `/stores/${d.repetida}${ruta}`, cuerpo);
    assert.equal(x.status, 409, metodo + " " + ruta);
    assert.equal(x.datos.title, "La tienda está archivada");
  }
  assert.equal((await a.nav.get(`/stores/${d.repetida}/tax-classes`)).status, 200, "archivada se puede seguir consultando");
  r = await a.nav.post(`/stores/${d.repetida}/restore`);
  assert.deepEqual([r.status, r.datos.status], [200, "draft"]);
  assert.equal((await a.nav.post(`/stores/${d.repetida}/restore`)).datos.status, "draft");
  assert.equal((await a.nav.get("/stores")).datos.data.length, 4);
});

test("la marca, el SEO y la IA de la tienda se cambian por partes, y un valor vacío quita el dato", async () => {
  let r = await a.nav.get(`/stores/${d.fisica}/settings`);
  assert.deepEqual([r.datos.branding, r.datos.seo, r.datos.ai], [{}, {}, {}]);
  r = await a.nav.patch(`/stores/${d.fisica}/settings`, { branding: { displayName: "Bici Sur", primaryColor: "#0A7F5A", supportEmail: "Hola@BiciSur.es" }, seo: { title: "Recambios de bicicleta", indexable: true } });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(r.datos.branding, { displayName: "Bici Sur", primaryColor: "#0A7F5A", supportEmail: "hola@bicisur.es" });
  r = await a.nav.patch(`/stores/${d.fisica}/settings`, { branding: { primaryColor: null, supportPhone: "926 000 000" }, ai: { tone: "cercano", audience: "Ciclistas de carretera y montaña" } });
  assert.deepEqual(r.datos.branding, { displayName: "Bici Sur", supportEmail: "hola@bicisur.es", supportPhone: "926 000 000" });
  assert.deepEqual(r.datos.seo, { title: "Recambios de bicicleta", indexable: true }, "lo que no se envía no cambia");
  assert.deepEqual(r.datos.ai, { tone: "cercano", audience: "Ciclistas de carretera y montaña" });
  for (const malo of [{ branding: { primaryColor: "verde" } }, { seo: { title: "x".repeat(71) } }, { ai: { tone: "borde" } }, { branding: { apiKey: "secreto" } }, { pagos: {} }, {}])
    assert.equal((await a.nav.patch(`/stores/${d.fisica}/settings`, malo)).status, 422, JSON.stringify(malo));
});

test("los idiomas y las monedas se fijan de una vez, siempre con uno principal", async () => {
  let r = await a.nav.put(`/stores/${d.fisica}/languages`, { languages: ["pt-PT", "es", "en"], default: "es" });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(r.datos, { languages: ["es", "en", "pt-PT"], default: "es" });
  r = await a.nav.put(`/stores/${d.fisica}/currencies`, { currencies: ["usd", "EUR"], default: "USD" });
  assert.deepEqual(r.datos, { currencies: ["USD", "EUR"], default: "USD" });
  r = await a.nav.get("/stores/" + d.fisica);
  assert.deepEqual([r.datos.languages, r.datos.defaultLanguage, r.datos.currencies, r.datos.defaultCurrency], [["es", "en", "pt-PT"], "es", ["USD", "EUR"], "USD"]);
  await a.nav.put(`/stores/${d.fisica}/currencies`, { currencies: ["EUR"], default: "EUR" });
  for (const malo of [{ languages: [], default: "es" }, { languages: ["es", "es"], default: "es" }, { languages: ["es"], default: "en" }, { languages: ["español"], default: "español" }])
    assert.equal((await a.nav.put(`/stores/${d.fisica}/languages`, malo)).status, 422, JSON.stringify(malo));
  for (const malo of [{ currencies: ["EUR", "PTA"], default: "EUR" }, { currencies: ["EUR"], default: "USD" }])
    assert.equal((await a.nav.put(`/stores/${d.fisica}/currencies`, malo)).status, 422, JSON.stringify(malo));
  assert.deepEqual((await a.nav.get("/stores/" + d.fisica)).datos.languages, ["es", "en", "pt-PT"], "un intento fallido no deja la tienda sin idiomas");
});

test("los impuestos: tipos y porcentajes por país, sin repetidos y sin dejar la tienda sin ninguno", async () => {
  let r = await a.nav.post(`/stores/${d.fisica}/tax-classes`, { name: "Exento de IVA" });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.key, r.datos.name, r.datos.rates], ["exento_de_iva", "Exento de IVA", 0]);
  d.exento = r.datos.id;
  r = await a.nav.post(`/stores/${d.fisica}/tax-classes`, { name: "exento de IVA" });
  assert.equal(r.status, 422);
  assert.equal(r.datos.errors[0].message, "Ya hay un tipo de impuesto con ese nombre");
  r = await a.nav.patch(`/stores/${d.fisica}/tax-classes/${d.exento}`, { name: "Exento" });
  assert.deepEqual([r.status, r.datos.name, r.datos.key], [200, "Exento", "exento_de_iva"]);

  r = await a.nav.post(`/stores/${d.fisica}/tax-rates`, { taxClassId: d.exento, country: "ES", name: "Exento", rate: "0" });
  assert.equal(r.status, 201, r.texto);
  assert.equal(r.datos.rate, "0.0000");
  d.porcentaje = r.datos.id;
  r = await a.nav.post(`/stores/${d.fisica}/tax-rates`, { taxClassId: d.exento, country: "es", name: "Otro exento", rate: "0.05" });
  assert.equal(r.status, 422);
  assert.match(r.datos.errors[0].message, /ya tiene un porcentaje para España/);
  r = await a.nav.post(`/stores/${d.fisica}/tax-rates`, { taxClassId: d.exento, country: "ES", region: "Canarias", name: "IGIC", rate: 0.07 });
  assert.equal(r.status, 201, "el mismo país con otra región sí cabe");
  assert.deepEqual([r.datos.rate, r.datos.region], ["0.0700", "Canarias"]);
  d.igic = r.datos.id;
  r = await a.nav.patch(`/stores/${d.fisica}/tax-rates/${d.igic}`, { region: null });
  assert.equal(r.status, 422, "al cambiarlo tampoco puede pisar a otro");
  r = await a.nav.patch(`/stores/${d.fisica}/tax-rates/${d.igic}`, { rate: "0,03", name: "IGIC reducido" });
  assert.deepEqual([r.status, r.datos.rate, r.datos.name], [200, "0.0300", "IGIC reducido"]);
  for (const malo of [{ rate: "21" }, { rate: "1.5" }, { rate: "-0.1" }, { rate: "veintiuno" }, { country: "XX" }])
    assert.equal((await a.nav.patch(`/stores/${d.fisica}/tax-rates/${d.igic}`, malo)).status, 422, JSON.stringify(malo));
  assert.equal((await a.nav.post(`/stores/${d.fisica}/tax-rates`, { taxClassId: "00000000-0000-4000-8000-000000000000", country: "ES", name: "x", rate: "0.1" })).status, 422);
  r = await a.nav.get(`/stores/${d.fisica}/tax-rates?taxClassId=${d.exento}`);
  assert.deepEqual(r.datos.data.map((p) => p.name), ["Exento", "IGIC reducido"]);

  assert.equal((await a.nav.borrar(`/stores/${d.fisica}/tax-rates/${d.porcentaje}`)).status, 204);
  assert.equal((await a.nav.borrar(`/stores/${d.fisica}/tax-rates/${d.porcentaje}`)).status, 404);
  assert.equal((await a.nav.borrar(`/stores/${d.fisica}/tax-classes/${d.exento}`)).status, 204, "al borrar el tipo se van sus porcentajes");
  assert.equal((await a.nav.get(`/stores/${d.fisica}/tax-rates`)).datos.data.length, 3);
  // La tienda de Portugal solo tiene un tipo: no se puede quedar sin ninguno.
  const unico = (await a.nav.get(`/stores/${d.portugal}/tax-classes`)).datos.data[0].id;
  r = await a.nav.borrar(`/stores/${d.portugal}/tax-classes/${unico}`);
  assert.equal(r.status, 409);
  assert.equal(r.datos.title, "No se puede borrar el único tipo de impuesto");
});

test("las formas de pago: solo las que ZOCO sabe cobrar, una de cada, y nunca con credenciales por aquí", async () => {
  let r = await a.nav.post(`/stores/${d.fisica}/payment-methods`, { provider: "paypal" });
  assert.equal(r.status, 422);
  assert.equal(r.datos.errors[0].message, "Esa forma de pago todavía no está disponible en ZOCO");
  // Las de tarjeta o banco se añaden sin activar: sin sus claves no sabrían cobrar (las claves van por su propia dirección, ver ya-pagos).
  r = await a.nav.post(`/stores/${d.fisica}/payment-methods`, { provider: "stripe", isEnabled: true });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Conecta antes Stripe con tus claves para poder activarla"]);
  r = await a.nav.post(`/stores/${d.fisica}/payment-methods`, { provider: "transferencia" });
  assert.equal(r.status, 422);
  assert.equal(r.datos.errors[0].message, "La tienda ya tiene esa forma de pago");
  const formas = (await a.nav.get(`/stores/${d.fisica}/payment-methods`)).datos.data;
  const transferencia = formas.find((f) => f.provider === "transferencia"), reembolso = formas.find((f) => f.provider === "contra_reembolso");
  r = await a.nav.patch(`/stores/${d.fisica}/payment-methods/${transferencia.id}`, { isEnabled: true, displayName: "Transferencia o Bizum", config: { instructions: "Indica el número de pedido en el concepto." } });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.isEnabled, r.datos.displayName, r.datos.config, r.datos.isTestMode], [true, "Transferencia o Bizum", { instructions: "Indica el número de pedido en el concepto." }, false]);
  r = await a.nav.patch(`/stores/${d.fisica}/payment-methods/${reembolso.id}`, { config: { surcharge: "2,5" } });
  assert.deepEqual(r.datos.config, { surcharge: "2.5" });
  for (const malo of [{ config: { secretKey: "sk_live_x" } }, { config: { surcharge: "-1" } }, { isEnabled: "sí" }, { credentialsRef: "x" }, {}])
    assert.equal((await a.nav.patch(`/stores/${d.fisica}/payment-methods/${reembolso.id}`, malo)).status, 422, JSON.stringify(malo));
  assert.equal((await a.nav.borrar(`/stores/${d.fisica}/payment-methods/${reembolso.id}`)).status, 204);
  r = await a.nav.post(`/stores/${d.fisica}/payment-methods`, { provider: "contra_reembolso", isEnabled: true, config: { surcharge: "3" } });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.displayName, r.datos.providerName, r.datos.isEnabled, r.datos.connected], ["Contra reembolso", "Contra reembolso", true, false]);
});

test("los envíos: un país solo cabe en una zona, y los tramos de cada envío tienen que cuadrar", async () => {
  let r = await a.nav.post(`/stores/${d.fisica}/shipping-zones`, { name: "Unión Europea", countries: ["pt", "FR", "ES"] });
  assert.equal(r.status, 422);
  assert.equal(r.datos.errors[0].message, "España ya está en la zona «España»");
  r = await a.nav.post(`/stores/${d.fisica}/shipping-zones`, { name: "Portugal y Francia", countries: ["pt", "FR"] });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.countries, r.datos.countryNames, r.datos.methods], [["PT", "FR"], ["Portugal", "Francia"], 0]);
  d.zona2 = r.datos.id;
  assert.equal((await a.nav.patch(`/stores/${d.fisica}/shipping-zones/${d.zona2}`, { countries: ["PT", "ES"] })).status, 422);
  r = await a.nav.patch(`/stores/${d.fisica}/shipping-zones/${d.zona2}`, { countries: ["PT", "FR", "IT"], name: "Europa cercana" });
  assert.deepEqual([r.status, r.datos.name, r.datos.countries], [200, "Europa cercana", ["PT", "FR", "IT"]]);
  for (const malo of [{ name: "Sin países", countries: [] }, { name: "Repetidos", countries: ["DE", "DE"] }, { name: "Inventado", countries: ["XX"] }])
    assert.equal((await a.nav.post(`/stores/${d.fisica}/shipping-zones`, malo)).status, 422, malo.name);

  r = await a.nav.post(`/stores/${d.fisica}/shipping-methods`, { zoneId: d.zona2, name: "Envío internacional", carrier: "Correos", price: 12.5, minWeightGrams: 0, maxWeightGrams: 5000, minDays: 4, maxDays: 8 });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.price, r.datos.freeOver, r.datos.carrier, r.datos.maxWeightGrams, r.datos.isEnabled], ["12.50", null, "Correos", 5000, true]);
  d.envio2 = r.datos.id;
  r = await a.nav.post(`/stores/${d.fisica}/shipping-methods`, { zoneId: d.zona2, name: "Al revés", price: "1", minWeightGrams: 500, maxWeightGrams: 100, minDays: 9, maxDays: 2, minOrderAmount: "50", maxOrderAmount: "10" });
  assert.equal(r.status, 422);
  assert.deepEqual(r.datos.errors.map((x) => x.field), ["maxOrderAmount", "maxWeightGrams", "maxDays"]);
  r = await a.nav.patch(`/stores/${d.fisica}/shipping-methods/${d.envio2}`, { minDays: 10 });
  assert.equal(r.status, 422, "al cambiar solo el mínimo se compara con el máximo que ya había");
  assert.equal(r.datos.errors[0].field, "maxDays");
  r = await a.nav.patch(`/stores/${d.fisica}/shipping-methods/${d.envio2}`, { price: "9,90", freeOver: "150", isEnabled: false, carrier: null });
  assert.deepEqual([r.status, r.datos.price, r.datos.freeOver, r.datos.isEnabled, r.datos.carrier], [200, "9.90", "150.00", false, null]);
  for (const malo of [{ price: "-1" }, { price: "1.999" }, { price: "gratis" }, { minDays: 1.5 }, { zoneId: "00000000-0000-4000-8000-000000000000" }])
    assert.equal((await a.nav.patch(`/stores/${d.fisica}/shipping-methods/${d.envio2}`, malo)).status, 422, JSON.stringify(malo));
  assert.deepEqual((await a.nav.get(`/stores/${d.fisica}/shipping-methods?zoneId=${d.zona2}`)).datos.data.map((x) => x.name), ["Envío internacional"]);
  assert.equal((await a.nav.get(`/stores/${d.fisica}/shipping-methods`)).datos.data.length, 2);
  assert.equal((await a.nav.borrar(`/stores/${d.fisica}/shipping-zones/${d.zona2}`)).status, 204);
  assert.deepEqual((await a.nav.get(`/stores/${d.fisica}/shipping-methods`)).datos.data.map((x) => x.name), ["Envío estándar"], "al borrar una zona se van sus envíos");
  assert.equal((await a.nav.borrar(`/stores/${d.fisica}/shipping-methods/${d.envio}`)).status, 204);
  assert.equal((await a.nav.borrar(`/stores/${d.fisica}/shipping-methods/${d.envio}`)).status, 404);
});

test("duplicar una tienda copia toda su configuración, y repetir la petición con la misma clave no crea dos", async () => {
  await a.nav.post(`/stores/${d.fisica}/shipping-methods`, { zoneId: d.zona, name: "Recogida en tienda", price: "0" });
  const clave = { cabeceras: { "idempotency-key": "duplicar-bici-sur-0001" } };
  let r = await a.nav.post(`/stores/${d.fisica}/duplicate`, { name: "Bici Sur Outlet" }, clave);
  assert.equal(r.status, 201, r.texto);
  d.copia = r.datos.id;
  assert.deepEqual([r.datos.name, r.datos.slug, r.datos.status, r.datos.kind, r.datos.duplicatedFromStoreId], ["Bici Sur Outlet", "bici-sur-outlet", "draft", "physical", d.fisica]);
  const otraVez = await a.nav.post(`/stores/${d.fisica}/duplicate`, { name: "Bici Sur Outlet" }, clave);
  assert.equal(otraVez.status, 201);
  assert.equal(otraVez.datos.id, d.copia, "la misma clave devuelve la misma tienda");
  r = await a.nav.post(`/stores/${d.fisica}/duplicate`, { name: "Otro nombre" }, clave);
  assert.equal(r.status, 422, "la misma clave con otros datos se rechaza");
  assert.equal(r.datos.errors[0].field, "Idempotency-Key");
  assert.equal((await a.nav.post(`/stores/${d.fisica}/duplicate`, {}, { cabeceras: { "idempotency-key": "corta" } })).status, 422);
  assert.equal((await a.nav.get("/stores?status=all&limit=100")).datos.data.filter((t) => t.name === "Bici Sur Outlet").length, 1);
  // Otra organización puede usar la misma clave sin chocar con esta.
  r = await b.nav.post(`/stores/${d.deB}/duplicate`, {}, clave);
  assert.equal(r.status, 201);
  assert.equal(r.datos.name, "Copia de Plantillas Cuadra");

  const de = async (id, ruta) => (await a.nav.get(`/stores/${id}${ruta}`)).datos;
  const sinIds = (lista, campos) => lista.data.map((x) => campos.map((c) => x[c]));
  const [o, c] = await Promise.all([de(d.fisica, ""), de(d.copia, "")]);
  assert.deepEqual([c.languages, c.currencies, c.country, c.pricesIncludeTax], [o.languages, o.currencies, o.country, o.pricesIncludeTax]);
  const ajustes = async (id) => { const { branding, seo, ai } = await de(id, "/settings"); return { branding, seo, ai }; };
  assert.deepEqual(await ajustes(d.copia), await ajustes(d.fisica));
  for (const [ruta, campos] of [["/tax-classes", ["key", "name", "rates"]], ["/tax-rates", ["name", "rate", "country", "region"]], ["/payment-methods", ["provider", "displayName", "isEnabled", "config"]],
    ["/shipping-zones", ["name", "countries", "methods"]], ["/shipping-methods", ["name", "price", "freeOver", "isEnabled"]]])
    assert.deepEqual(sinIds(await de(d.copia, ruta), campos), sinIds(await de(d.fisica, ruta), campos), ruta);
  // Son dos tiendas distintas: cambiar la copia no toca la original.
  const zonaDeLaCopia = (await de(d.copia, "/shipping-zones")).data[0].id;
  assert.notEqual(zonaDeLaCopia, d.zona);
  await a.nav.borrar(`/stores/${d.copia}/shipping-zones/${zonaDeLaCopia}`);
  assert.equal((await de(d.fisica, "/shipping-zones")).data.length, 1);
  r = await a.nav.post(`/stores/${d.fisica}/shipping-methods`, { zoneId: zonaDeLaCopia, name: "Cruzado", price: "1" });
  assert.equal(r.status, 422, "no se puede usar en una tienda la zona de otra");
});

test("otra organización no ve ni toca las tiendas de esta, ni lo que cuelga de ellas", async () => {
  assert.deepEqual(nombres(await b.nav.get("/stores?status=all")), ["Plantillas Cuadra", "Copia de Plantillas Cuadra"]);
  for (const [metodo, ruta, cuerpo] of [["GET", ""], ["PATCH", "", { name: "Mía" }], ["POST", "/archive"], ["POST", "/duplicate", {}], ["GET", "/settings"], ["PATCH", "/settings", { seo: { title: "x" } }],
    ["PUT", "/languages", { languages: ["es"], default: "es" }], ["GET", "/tax-classes"], ["POST", "/tax-classes", { name: "Truco" }], ["GET", "/payment-methods"], ["GET", "/shipping-zones"],
    ["POST", "/shipping-zones", { name: "Truco", countries: ["DE"] }], ["GET", "/shipping-methods"], ["DELETE", "/shipping-zones/" + d.zona]]) {
    const r = await b.nav.pedir(metodo, `/stores/${d.fisica}${ruta}`, cuerpo);
    assert.equal(r.status, 404, metodo + " " + ruta);
  }
  // Tampoco puede colgar de su propia tienda algo que es de la otra organización.
  const tipoDeA = (await a.nav.get(`/stores/${d.fisica}/tax-classes`)).datos.data[0].id;
  assert.equal((await b.nav.post(`/stores/${d.deB}/tax-rates`, { taxClassId: tipoDeA, country: "ES", name: "Cruzado", rate: "0.1" })).status, 422);
  assert.equal((await b.nav.post(`/stores/${d.deB}/shipping-methods`, { zoneId: d.zona, name: "Cruzado", price: "1" })).status, 422);
  assert.equal((await a.nav.get("/stores/" + d.fisica)).datos.name, "Bici Sur · Recambios y Accesorios", "y nada ha cambiado");
});

test("quien solo puede leer ve las tiendas pero no las cambia; quien tiene acceso a una sola tienda no ve las demás", async () => {
  const lector = await rolDeSistema(e, "lector"), admin = await rolDeSistema(e, "administrador");
  const invitar = async (correo, rol, tienda) => {
    const i = await a.nav.post("/invitations", { email: correo, roleId: rol, ...(tienda ? { storeId: tienda } : {}) });
    assert.equal(i.status, 201, i.texto);
    await e.olvidarTopes();
    const r = await new Navegador(e.base).post(`/auth/invitations/${i.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Persona de prueba", password: CLAVE });
    assert.equal(r.status, 200, r.texto);
    return entrarComo(e, correo, CLAVE);
  };
  const marta = await invitar("marta-tiendas@ejemplo.es", lector);
  assert.equal((await marta.get("/stores")).datos.data.length, 5);
  assert.equal((await marta.get(`/stores/${d.fisica}/payment-methods`)).status, 200);
  for (const [metodo, ruta, cuerpo] of [["POST", "/stores", { name: "Truco", kind: "digital" }], ["PATCH", "/stores/" + d.fisica, { name: "Truco" }], ["POST", `/stores/${d.fisica}/archive`], ["POST", `/stores/${d.fisica}/duplicate`, {}],
    ["PATCH", `/stores/${d.fisica}/settings`, { seo: { title: "x" } }], ["POST", `/stores/${d.fisica}/tax-classes`, { name: "Truco" }], ["DELETE", `/stores/${d.fisica}/shipping-zones/${d.zona}`]]) {
    const r = await marta.pedir(metodo, ruta, cuerpo);
    assert.equal(r.status, 403, metodo + " " + ruta);
  }
  const lucia = await invitar("lucia-digital@ejemplo.es", admin, d.digital);
  assert.deepEqual(nombres(await lucia.get("/stores?status=all")), ["Plantillas Cuadra"]);
  assert.equal((await lucia.get("/stores/" + d.fisica)).status, 404);
  assert.equal((await lucia.patch("/stores/" + d.fisica, { name: "Truco" })).status, 404);
  assert.equal((await lucia.get(`/stores/${d.fisica}/tax-classes`)).status, 404);
  assert.equal((await lucia.patch("/stores/" + d.digital, { name: "Plantillas Cuadra 2027" })).status, 200, "en su tienda sí puede");
  const r = await lucia.post("/stores", { name: "Otra más", kind: "digital" });
  assert.equal(r.status, 403);
  assert.match(r.datos.detail, /solo para una tienda/);
  assert.equal((await lucia.post(`/stores/${d.digital}/duplicate`, {})).status, 403);
});

test("un programa con clave de la API trabaja con las tiendas según sus permisos, y todo queda en el registro de actividad", async () => {
  let r = await a.nav.post("/api-keys", { name: "Programa de la gestoría", scopes: ["tiendas.ver"] });
  const programa = (metodo, ruta, cuerpo) => new Navegador(e.base).pedir(metodo, ruta, cuerpo, { cabeceras: { authorization: "Bearer " + r.datos.key } });
  assert.equal((await programa("GET", `/stores/${d.fisica}/tax-rates`)).status, 200);
  assert.equal((await programa("POST", `/stores/${d.fisica}/tax-classes`, { name: "Truco" })).status, 403);

  const registro = await a.nav.get("/audit-logs?limit=100&action=tienda.");
  const acciones = new Set(registro.datos.data.map((x) => x.action));
  for (const accion of ["tienda.crear", "tienda.cambiar", "tienda.archivar", "tienda.recuperar", "tienda.duplicar", "tienda.configurar"]) assert.ok(acciones.has(accion), "falta en el registro: " + accion);
  for (const grupo of ["impuesto.", "forma_de_pago.", "envio."]) assert.ok((await a.nav.get("/audit-logs?limit=5&action=" + grupo)).datos.data.length > 0, "falta en el registro: " + grupo);
  const sucesos = await e.raiz.query("SELECT type, count(*)::int AS n FROM domain_events WHERE organization_id = $1 GROUP BY type ORDER BY type", [a.org]);
  assert.deepEqual(sucesos.rows, [{ type: "tienda.archivada", n: 1 }, { type: "tienda.creada", n: 5 }]);
});
