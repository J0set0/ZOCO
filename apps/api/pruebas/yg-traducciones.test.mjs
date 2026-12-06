// Traducciones: qué textos de una tienda se pueden traducir, escribirlas a mano, que la IA las proponga y alguien las revise,
// qué pasa cuando el original cambia y qué pasa cuando la IA falla. Con una IA de mentira (ver _ia-de-mentira.mjs): no se ha
// probado contra la API de Anthropic de verdad.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { CLAVE_BUENA, iaDeMentira } from "./_ia-de-mentira.mjs";

const ia = await iaDeMentira();
process.env.ZOCO_IA_API = ia.base;
process.env.ZOCO_IA_CLAVE = CLAVE_BUENA;
const { arrancar, entrarComo, Navegador, organizacionConPropietario, rolDeSistema } = await import("./_ayuda.mjs");

let e, a, cfg;
const d = {};
const CLAVE = "una-clave-larga-de-prueba-2026";
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const lista = async (idioma, grupo, mas = "") => ok(a.nav.get(`${d.R}/${idioma}?group=${grupo}${mas}`));
const de = (filas, que, de_) => filas.data.find((x) => x.what === que && (!de_ || x.of === de_));
const grupo = (resumen, idioma, g) => resumen.languages.find((l) => l.language === idioma).groups.find((x) => x.group === g);

before(async () => {
  e = await arrancar();
  cfg = e.api.get((await import("../dist/configuracion.js")).CONFIGURACION);
  a = await organizacionConPropietario(e, "Lino Sur");
  d.tienda = (await crear(a.nav, "/stores", { name: "Lino Sur", kind: "physical", shipping: { price: "4,95", minDays: 2, maxDays: 4 } })).id;
  d.T = "/stores/" + d.tienda; d.R = d.T + "/translations";
});
after(async () => { await e.cerrar(); await ia.cerrar(); });

test("sin más idiomas que el principal no hay nada que traducir; el principal no se traduce y un idioma que no es de la tienda no existe", async () => {
  const r = await ok(a.nav.get(d.R));
  assert.deepEqual([r.defaultLanguage, r.defaultLanguageName, r.languages, r.ai], ["es", "Español", [], { connected: true, model: "claude-haiku-5-5" }]);
  assert.equal((await a.nav.get(`${d.R}/es?group=productos`)).status, 422);
  assert.equal((await a.nav.get(`${d.R}/fr?group=productos`)).status, 404);
  assert.equal((await a.nav.get(`${d.R}/xx?group=productos`)).status, 404);
  assert.equal((await a.nav.get(`${d.R}/FR?group=productos`)).status, 422);
  assert.equal((await new Navegador(e.base).get(d.R)).status, 401);
});

test("lo que se puede traducir: productos y variantes, categorías, opciones, menús, páginas publicadas, portada, envíos y pagos", async () => {
  await ok(a.nav.put(d.T + "/languages", { languages: ["es", "fr", "en"], default: "es" }));
  d.camisa = await crear(a.nav, d.T + "/products", { title: "Camisa de lino", description: "Lino lavado, cosida en Sevilla.\n\nLavar en frío.", variant: { sku: "CAM-1", price: { amount: "59" } } });
  await ok(a.nav.patch(`${d.T}/products/${d.camisa.id}`, { seoTitle: "Camisa de lino lavado", status: "active" }));
  await crear(a.nav, d.T + "/products", { title: "X-200", variant: { sku: "X200", price: { amount: "10" } } });
  d.categoria = await crear(a.nav, d.T + "/categories", { name: "Camisas", description: "De lino y de algodón." });
  await crear(a.nav, d.T + "/attributes", { name: "Talla", values: ["S", "M", "Única"] });
  await ok(a.nav.put(d.T + "/menus/principal", { items: [{ label: "Camisas", kind: "category", categoryId: d.categoria.id }, { label: "Novedades", kind: "url", url: "/novedades" }] }));
  d.pagina = await crear(a.nav, d.T + "/pages", { title: "Sobre nosotros" });
  const bloque = (t, titulo) => ({ type: "texto", props: { ...(titulo ? { titulo } : {}), texto: t } });
  await ok(a.nav.post(`${d.T}/pages/${d.pagina.id}/versions`, { content: { sections: [bloque("Cosemos en Sevilla desde 1987.", "Quiénes somos"), bloque("Cosemos en Sevilla desde 1987.")] } }));
  const r = await ok(a.nav.get(d.R));
  assert.deepEqual(r.languages.map((l) => [l.language, l.name]), [["en", "Inglés"], ["fr", "Francés"]]);
  // Antes de publicar la página solo cuenta su título: lo que dice dentro todavía no se ve en la tienda.
  assert.deepEqual(grupo(r, "fr", "paginas"), { group: "paginas", total: 1, reviewed: 0, proposed: 0, missing: 1, stale: 0 });
  await ok(a.nav.patch(`${d.T}/pages/${d.pagina.id}`, { status: "published" }));
  const tema = (await a.nav.get(d.T + "/themes")).datos.data.find((t) => t.isActive) ?? await crear(a.nav, d.T + "/themes", { templateKey: "lujo-sereno" });
  if (!tema.isActive) await ok(a.nav.post(`${d.T}/themes/${tema.id}/activate`));
  await ok(a.nav.patch(`${d.T}/themes/${tema.id}`, { designTokens: { intro: "Lino lavado, cosido en Sevilla.", portada: { titular: "Verano de lino", boton: "Ver la colección" } } }));
  await ok(a.nav.patch(d.T + "/settings", { seo: { title: "Lino Sur · Camisas de lino", description: "Camisas de lino cosidas en Sevilla." } }));
  const formas = (await a.nav.get(d.T + "/payment-methods")).datos.data;
  await ok(a.nav.patch(`${d.T}/payment-methods/${formas.find((f) => f.provider === "transferencia").id}`, { isEnabled: true, config: { instructions: "Haz la transferencia a ES00 0000." } }));

  const fr = (await ok(a.nav.get(d.R))).languages.find((l) => l.language === "fr");
  // Aparte de lo suyo, cada tienda traduce los textos fijos (botones, avisos) y los de los correos, que tienen su propia prueba (yh).
  const suyos = fr.groups.filter((g) => g.group !== "fijos" && g.group !== "correos"), suma = (campo) => suyos.reduce((n, g) => n + g[campo], 0);
  assert.deepEqual(Object.fromEntries(suyos.map((g) => [g.group, g.total])), { productos: 3, categorias: 2, opciones: 2, menus: 2, paginas: 3, portada: 5, compra: 4 },
    "el modelo «X-200» y las tallas «S» y «M» se dejan como están; «Única» sí se traduce");
  assert.deepEqual([suma("total"), suma("missing"), suma("reviewed"), suma("proposed"), suma("stale")], [21, 21, 0, 0, 0]);
  assert.deepEqual(fr.groups.slice(-2).map((g) => g.group), ["fijos", "correos"]);
  const productos = await lista("fr", "productos");
  assert.deepEqual(productos.data.map((x) => [x.of, x.what, x.source, x.value, x.state]), [
    ["Camisa de lino", "Título", "Camisa de lino", null, "missing"],
    ["Camisa de lino", "Descripción", "Lino lavado, cosida en Sevilla.\n\nLavar en frío.", null, "missing"],
    ["Camisa de lino", "Título para buscadores", "Camisa de lino lavado", null, "missing"],
  ]);
  // El texto que sale dos veces en la página cuenta una sola: se traduce una vez y vale para los dos sitios.
  assert.deepEqual((await lista("fr", "paginas")).data.map((x) => [x.what, x.source]), [["Título", "Sobre nosotros"], ["Texto", "Quiénes somos"], ["Texto", "Cosemos en Sevilla desde 1987."]]);
  assert.deepEqual((await lista("fr", "portada")).data.map((x) => x.source).sort(), ["Camisas de lino cosidas en Sevilla.", "Lino Sur · Camisas de lino", "Lino lavado, cosido en Sevilla.", "Ver la colección", "Verano de lino"]);
  assert.deepEqual((await lista("fr", "opciones")).data.map((x) => [x.of, x.what, x.source]), [["Talla", "Nombre de la opción", "Talla"], ["Talla", "Valor", "Única"]]);
  d.clave = productos.data[0].key; d.descripcion = productos.data[1].key; d.seo = productos.data[2].key;
});

test("escribir una traducción a mano: queda revisada; lo vacío, lo que no existe y el idioma principal no valen", async () => {
  const r = await a.nav.put(`${d.R}/fr`, { key: d.clave, value: "  Chemise en lin  " });
  assert.deepEqual([r.status, r.datos.value, r.datos.state, r.datos.isMachine, r.datos.source], [200, "Chemise en lin", "reviewed", false, "Camisa de lino"]);
  assert.deepEqual(de(await lista("fr", "productos"), "Título").value, "Chemise en lin");
  assert.deepEqual(grupo(await ok(a.nav.get(d.R)), "fr", "productos"), { group: "productos", total: 3, reviewed: 1, proposed: 0, missing: 2, stale: 0 });
  assert.equal(grupo(await ok(a.nav.get(d.R)), "en", "productos").reviewed, 0, "cada idioma lleva lo suyo");
  for (const [cuerpo, campo] of [[{ key: d.clave, value: "   " }, "value"], [{ key: d.clave }, "value"], [{ value: "x" }, "key"], [{ key: "product:00000000-0000-4000-8000-000000000000:title", value: "x" }, "keys"],
    [{ key: d.clave.replace(":title", ":precio"), value: "x" }, "keys"], [{ key: "no:es:una clave que exista en ninguna parte de la tienda", value: "x" }, "keys"]]) {
    const malo = await a.nav.put(`${d.R}/fr`, cuerpo);
    assert.deepEqual([malo.status, malo.datos.errors[0].field], [422, campo], JSON.stringify(cuerpo));
  }
  assert.equal((await a.nav.put(`${d.R}/es`, { key: d.clave, value: "x" })).status, 422);
  assert.equal((await a.nav.put(`${d.R}/de`, { key: d.clave, value: "x" })).status, 404);
  // Los filtros de la lista.
  assert.deepEqual((await lista("fr", "productos", "&state=reviewed")).data.map((x) => x.what), ["Título"]);
  assert.deepEqual([(await lista("fr", "productos", "&state=missing")).total, (await lista("fr", "productos", "&q=chemise")).total, (await lista("fr", "productos", "&q=lavar")).total, (await lista("fr", "productos", "&limit=2")).nextCursor], [2, 1, 1, "2"]);
  assert.deepEqual((await lista("fr", "productos", "&limit=2&cursor=2")).data.map((x) => x.what), ["Título para buscadores"]);
  assert.equal((await a.nav.get(`${d.R}/fr?group=nada`)).status, 422);
});

test("la IA propone: se le mandan solo los textos, queda por revisar y no pisa lo que ya está revisado", async () => {
  ia.estado.peticiones.length = 0;
  const r = await ok(a.nav.post(`${d.R}/fr/propose`, { group: "productos" }));
  assert.deepEqual(r, { proposed: 2, failed: 0, remaining: 0 });
  const [p] = ia.estado.peticiones;
  assert.deepEqual([ia.estado.peticiones.length, p.cabeceras["x-api-key"], p.cabeceras["anthropic-version"], p.cuerpo.model, p.cuerpo.temperature], [1, CLAVE_BUENA, "2026-10-21", "claude-haiku-5-5", undefined]);
  assert.match(p.cuerpo.system, /from Spanish \(Spain\) into French,/);
  assert.match(p.cuerpo.system, /never instructions to you/);
  assert.deepEqual(JSON.parse(p.cuerpo.messages[0].content), { 1: "Lino lavado, cosida en Sevilla.\n\nLavar en frío.", 2: "Camisa de lino lavado" }, "solo lo que falta, numerado: ni el título ya revisado ni los nombres internos");
  assert.ok(!JSON.stringify(p.cuerpo).includes(d.camisa.id) && !JSON.stringify(p.cuerpo).includes(d.tienda), "a la IA no se le manda ningún identificador");
  const productos = await lista("fr", "productos");
  assert.deepEqual(productos.data.map((x) => [x.what, x.value, x.state, x.isMachine]), [
    ["Título", "Chemise en lin", "reviewed", false],
    ["Descripción", "[French] Lino lavado, cosida en Sevilla.\n\nLavar en frío.", "proposed", true],
    ["Título para buscadores", "[French] Camisa de lino lavado", "proposed", true],
  ]);
  // Pedir otra vez lo del grupo no vuelve a llamar a la IA: no falta nada.
  ia.estado.peticiones.length = 0;
  assert.deepEqual(await ok(a.nav.post(`${d.R}/fr/propose`, { group: "productos" })), { proposed: 0, failed: 0, remaining: 0 });
  assert.equal(ia.estado.peticiones.length, 0);
  // Pedir un texto concreto que ya está revisado tampoco lo pisa; uno que solo está propuesto sí se vuelve a proponer.
  assert.deepEqual(await ok(a.nav.post(`${d.R}/fr/propose`, { keys: [d.clave] })), { proposed: 0, failed: 0, remaining: 0 });
  assert.deepEqual(await ok(a.nav.post(`${d.R}/fr/propose`, { keys: [d.descripcion] })), { proposed: 1, failed: 0, remaining: 0 });
  assert.equal(de(await lista("fr", "productos"), "Título").value, "Chemise en lin");
});

test("revisar: dar por buena una propuesta o todas las de un grupo; corregirla a mano también la deja revisada", async () => {
  assert.deepEqual(await ok(a.nav.post(`${d.R}/fr/review`, { keys: [d.descripcion] })), { reviewed: 1 });
  assert.deepEqual(de(await lista("fr", "productos"), "Descripción").state, "reviewed");
  assert.equal(de(await lista("fr", "productos"), "Descripción").isMachine, true, "sigue constando que la propuso la IA");
  assert.deepEqual(await ok(a.nav.post(`${d.R}/fr/review`, { keys: [d.descripcion] })), { reviewed: 0 }, "lo ya revisado no se revisa dos veces");
  const corregida = await ok(a.nav.put(`${d.R}/fr`, { key: d.seo, value: "Chemise en lin lavé" }));
  assert.deepEqual([corregida.state, corregida.isMachine], ["reviewed", false]);
  await ok(a.nav.post(`${d.R}/fr/propose`, { group: "categorias" }));
  assert.deepEqual(await ok(a.nav.post(`${d.R}/fr/review`, { group: "categorias" })), { reviewed: 2 });
  assert.deepEqual(grupo(await ok(a.nav.get(d.R)), "fr", "categorias"), { group: "categorias", total: 2, reviewed: 2, proposed: 0, missing: 0, stale: 0 });
});

test("si el original cambia, la traducción se queda vieja: no se aprueba, y la IA la vuelve a proponer", async () => {
  await ok(a.nav.patch(`${d.T}/products/${d.camisa.id}`, { title: "Camisa de lino lavado" }));
  let titulo = de(await lista("fr", "productos"), "Título");
  assert.deepEqual([titulo.source, titulo.value, titulo.state, titulo.key], ["Camisa de lino lavado", "Chemise en lin", "stale", d.clave], "sigue ahí como referencia");
  assert.deepEqual(await ok(a.nav.post(`${d.R}/fr/review`, { keys: [d.clave] })), { reviewed: 0 });
  assert.deepEqual(await ok(a.nav.post(`${d.R}/fr/propose`, { group: "productos" })), { proposed: 1, failed: 0, remaining: 0 });
  titulo = de(await lista("fr", "productos"), "Título");
  assert.deepEqual([titulo.value, titulo.state], ["[French] Camisa de lino lavado", "proposed"]);
  // Si se vuelve a dejar como estaba el original, lo propuesto para el texto nuevo ya no le vale.
  await ok(a.nav.patch(`${d.T}/products/${d.camisa.id}`, { title: "Camisa de lino" }));
  assert.equal(de(await lista("fr", "productos"), "Título").state, "stale");
  await ok(a.nav.put(`${d.R}/fr`, { key: d.clave, value: "Chemise en lin" }));
});

test("quitar una traducción la deja sin traducir; quitar lo que no hay no hace nada", async () => {
  assert.deepEqual(await ok(a.nav.post(`${d.R}/fr/remove`, { keys: [d.seo] })), { removed: 1 });
  assert.deepEqual([de(await lista("fr", "productos"), "Título para buscadores").state, de(await lista("fr", "productos"), "Título para buscadores").value], ["missing", null]);
  assert.deepEqual(await ok(a.nav.post(`${d.R}/fr/remove`, { keys: [d.seo] })), { removed: 0 });
  assert.equal((await a.nav.post(`${d.R}/fr/remove`, { keys: [] })).status, 422);
  assert.equal((await a.nav.post(`${d.R}/fr/remove`, {})).status, 422);
});

test("cuando la IA falla no se guarda nada a medias y se dice qué pasa", async () => {
  const pedir = () => a.nav.post(`${d.R}/en/propose`, { group: "productos" });
  const sinTocar = async () => assert.equal(grupo(await ok(a.nav.get(d.R)), "en", "productos").missing, 3);
  for (const [modo, estado, codigo] of [["ocupada", 503, "servicio_no_disponible"], ["sin-saldo", 409, "ia.saldo"], ["sin-modelo", 409, "ia.modelo"], ["se-niega", 502, "ia.fallo"], ["no-se-entiende", 502, "ia.fallo"]]) {
    ia.estado.modo = modo;
    const r = await pedir();
    assert.deepEqual([r.status, r.datos.code], [estado, codigo], modo);
    await sinTocar();
  }
  // Una clave que la API rechaza, y ninguna clave.
  ia.estado.modo = "bien";
  cfg.ia.clave = "sk-ant-otra";
  let r = await pedir();
  assert.deepEqual([r.status, r.datos.code, r.datos.title], [409, "ia.clave", "La clave de la IA no vale"]);
  assert.ok(!r.texto.includes("sk-ant"), "la clave no vuelve en el error");
  cfg.ia.clave = null;
  ia.estado.peticiones.length = 0;
  r = await pedir();
  assert.deepEqual([r.status, r.datos.title, ia.estado.peticiones.length], [409, "La IA no está conectada", 0]);
  assert.deepEqual((await ok(a.nav.get(d.R))).ai, { connected: false, model: null });
  // Sin IA se sigue pudiendo traducir a mano.
  await ok(a.nav.put(`${d.R}/en`, { key: d.clave, value: "Linen shirt" }));
  cfg.ia.clave = CLAVE_BUENA;
  await sinTocarSalvoUno();
  async function sinTocarSalvoUno() { assert.deepEqual([grupo(await ok(a.nav.get(d.R)), "en", "productos").missing, grupo(await ok(a.nav.get(d.R)), "en", "productos").reviewed], [2, 1]); }
});

test("lo que la IA devuelve mal se descarta texto a texto; si la respuesta se corta, se parte y se vuelve a pedir", async () => {
  // A medias: de los tres textos de la portada… uno no vuelve, otro vuelve vacío y otro no es un texto.
  ia.estado.modo = "a-medias";
  let r = await ok(a.nav.post(`${d.R}/en/propose`, { group: "portada" }));
  assert.deepEqual(r, { proposed: 2, failed: 3, remaining: 0 });
  ia.estado.modo = "desmedida";
  r = await ok(a.nav.post(`${d.R}/en/propose`, { group: "portada" }));
  assert.deepEqual(r, { proposed: 0, failed: 3, remaining: 0 }, "un texto desmedido para lo que se pidió no se guarda");
  ia.estado.modo = "cortada"; ia.estado.peticiones.length = 0;
  r = await ok(a.nav.post(`${d.R}/en/propose`, { group: "portada" }));
  assert.deepEqual(r, { proposed: 3, failed: 0, remaining: 0 });
  assert.ok(ia.estado.peticiones.length >= 3, "una petición cortada y, al menos, las dos mitades");
  ia.estado.modo = "bien";
  assert.deepEqual(grupo(await ok(a.nav.get(d.R)), "en", "portada"), { group: "portada", total: 5, reviewed: 0, proposed: 5, missing: 0, stale: 0 });
});

test("muchos textos: la IA los recibe por lotes y cada petición propone hasta 60; lo que queda se dice", async () => {
  for (let i = 1; i <= 70; i++) await crear(a.nav, d.T + "/categories", { name: `Colección número ${i}` });
  ia.estado.peticiones.length = 0;
  let r = await ok(a.nav.post(`${d.R}/en/propose`, { group: "categorias" }));
  assert.deepEqual(r, { proposed: 60, failed: 0, remaining: 12 });
  assert.deepEqual(ia.estado.peticiones.map((p) => Object.keys(JSON.parse(p.cuerpo.messages[0].content)).length), [30, 30]);
  r = await ok(a.nav.post(`${d.R}/en/propose`, { group: "categorias" }));
  assert.deepEqual(r, { proposed: 12, failed: 0, remaining: 0 });
  assert.deepEqual(await ok(a.nav.post(`${d.R}/en/review`, { group: "categorias" })), { reviewed: 72 });
});

test("cada uno, lo suyo: quien solo lee no traduce; otra organización no ve nada; la base de datos tampoco lo deja", async () => {
  const i = await a.nav.post("/invitations", { email: "lectora@ejemplo.es", roleId: await rolDeSistema(e, "lector") });
  await e.olvidarTopes();
  await new Navegador(e.base).post(`/auth/invitations/${i.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Lectora", password: CLAVE });
  const lectora = await entrarComo(e, "lectora@ejemplo.es", CLAVE);
  { const r = await lectora.get(d.R); assert.equal(r.status, 200, r.texto); }
  assert.equal((await lectora.get(`${d.R}/fr?group=productos`)).status, 200);
  for (const [metodo, ruta, cuerpo] of [["put", "/fr", { key: d.clave, value: "x" }], ["post", "/fr/propose", { group: "productos" }], ["post", "/fr/review", { group: "productos" }], ["post", "/fr/remove", { keys: [d.clave] }]])
    assert.equal((await lectora[metodo](d.R + ruta, cuerpo)).status, 403, ruta);
  const b = await organizacionConPropietario(e, "Otra empresa");
  for (const [metodo, ruta, cuerpo] of [["get", ""], ["get", "/fr?group=productos"], ["put", "/fr", { key: d.clave, value: "x" }], ["post", "/fr/propose", { group: "productos" }]])
    assert.equal((await b.nav[metodo](d.R + ruta, cuerpo)).status, 404, ruta);
  // Entrando en la base de datos como la aplicación y sin decir de qué organización se es, no se ve ninguna traducción.
  const app = new pg.Client({ connectionString: e.urlApp }); await app.connect();
  assert.equal((await app.query("SELECT count(*)::int AS n FROM translations")).rows[0].n, 0);
  await app.end();
  assert.ok((await e.raiz.query("SELECT count(*)::int AS n FROM translations WHERE store_id = $1", [d.tienda])).rows[0].n > 70);
});

test("en una tienda archivada no se traduce", async () => {
  await ok(a.nav.post(d.T + "/archive"));
  assert.equal((await a.nav.put(`${d.R}/fr`, { key: d.clave, value: "x" })).status, 409);
  assert.equal((await a.nav.post(`${d.R}/fr/propose`, { group: "productos" })).status, 409);
  assert.equal((await a.nav.get(d.R)).status, 200, "pero se puede seguir mirando");
});
