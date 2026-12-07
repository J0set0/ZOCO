// Analítica: contar las visitas de la tienda sin guardar nada de quien visita, y las cifras que salen de ellas y de los pedidos
// (visitantes, conversión, ventas, margen, comparación con el periodo anterior y entre tiendas, productos, y lo que merece atención).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, entrarComo, Navegador, organizacionConPropietario, rolDeSistema } from "./_ayuda.mjs";

let e, a, anonimo, hoy;
const d = {};
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const crear = async (nav, ruta, cuerpo) => ok(nav.post(ruta, cuerpo));
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const IPAD = "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const CASA = { name: "Lucía Martín", line1: "Calle Mayor, 3", city: "La Solana", postalCode: "13240", region: "Ciudad Real", country: "ES", phone: "600 000 000" };
/** Quien visita: la tienda (que es la que habla con la API) pasa su dirección y su navegador. */
const de = (ip, navegador, mas = {}) => ({ cabeceras: { "x-forwarded-for": ip, ...(navegador ? { "x-zoco-navegador": navegador } : {}), ...mas } });
const visita = (quien, pagina, tienda = d.tienda) => anonimo.post(`/storefront/${tienda}/visits`, pagina, quien);
const filas = async (tienda = d.tienda) => (await e.raiz.query("SELECT to_char(date, 'YYYY-MM-DD') AS dia, visitor, page_views, saw_product, added_to_cart, began_checkout, purchased, source, device, landing FROM store_visits WHERE store_id = $1 ORDER BY created_at, visitor", [tienda])).rows;
const cifras = async (consulta = "") => ok(a.nav.get("/analytics" + consulta));
const dia = (n) => new Date(Date.parse(hoy + "T12:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);

async function tiendaPublicada(nombre, titulo, precio, coste) {
  const tienda = (await crear(a.nav, "/stores", { name: nombre, kind: "physical", shipping: { price: "4,95", minDays: 2, maxDays: 4 } })).id, T = "/stores/" + tienda;
  const producto = await crear(a.nav, T + "/products", { title: titulo, variant: { title: "Única", sku: "SKU-" + titulo.slice(0, 4).toUpperCase(), weightGrams: 200, price: { amount: precio } } });
  const variante = producto.variants[0].id;
  if (coste) await ok(a.nav.put(`${T}/products/${producto.id}/variants/${variante}/prices`, { amount: precio, costAmount: coste }));
  const almacen = (await a.nav.get("/warehouses")).datos.data[0].id;
  await ok(a.nav.post(T + "/inventory/adjustments", { variantId: variante, warehouseId: almacen, onHand: 50 }));
  await ok(a.nav.patch(`${T}/products/${producto.id}`, { status: "active" }));
  const tema = (await a.nav.get(T + "/themes")).datos.data.find((t) => t.isActive) ?? await crear(a.nav, T + "/themes", { templateKey: "lujo-sereno" });
  if (!tema.isActive) await ok(a.nav.post(`${T}/themes/${tema.id}/activate`));
  const transferencia = (await a.nav.get(T + "/payment-methods")).datos.data.find((f) => f.provider === "transferencia").id;
  await ok(a.nav.patch(`${T}/payment-methods/${transferencia}`, { isEnabled: true, config: { instructions: "Haz la transferencia a ES00 0000." } }));
  const envio = (await a.nav.get(T + "/shipping-methods")).datos.data[0].id;
  await ok(a.nav.patch(T + "/settings", { branding: { supportEmail: "hola@bicisur.es" } }));
  return { tienda, T, producto: producto.id, variante, transferencia, envio };
}
/** Una compra en la tienda, hecha por quien se diga, y cobrada (la transferencia se confirma en el panel). Devuelve el pedido. */
async function comprar(t, quien, cantidad = 1, cobrar = true) {
  const token = (await ok(anonimo.post(`/storefront/${t.tienda}/carts`, {}, quien))).token, C = `/storefront/${t.tienda}/carts/${token}`;
  await ok(anonimo.post(C + "/items", { variantId: t.variante, quantity: cantidad }, quien));
  const r = await anonimo.post(C + "/checkout", { email: "lucia@ejemplo.es", shippingAddress: CASA, shippingMethodId: t.envio, paymentMethodId: t.transferencia }, quien);
  assert.ok(r.status < 300, r.texto);
  const pedido = (await e.raiz.query("SELECT id FROM orders WHERE store_id = $1 ORDER BY created_at DESC LIMIT 1", [t.tienda])).rows[0].id;
  if (cobrar) {
    const pago = (await e.raiz.query("SELECT id FROM payments WHERE order_id = $1", [pedido])).rows[0].id;
    await ok(a.nav.post(`${t.T}/payments/${pago}/capture`));
  }
  return pedido;
}

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  anonimo = new Navegador(e.base);
  await ok(a.nav.patch("/organizations/current", { billing: { legalName: "Bici Sur, S. L.", taxId: "B12345674", line1: "Calle Ancha, 12", postalCode: "13300", city: "Valdepeñas", region: "Ciudad Real", country: "ES" } }));
  Object.assign(d, await tiendaPublicada("Bici Sur", "Timbre clásico", "24,20", "8"));
  d.borrador = await tiendaPublicada("Bici Sur · pruebas", "Bocina", "12,10", null);
  await ok(a.nav.post(d.T + "/publish"));
  hoy = (await e.raiz.query("SELECT to_char(now() AT TIME ZONE 'Europe/Madrid', 'YYYY-MM-DD') AS dia")).rows[0].dia;
  await e.olvidarTopes();
});
after(() => e.cerrar());

test("cuenta a cada visitante una vez al día, con lo que hizo, y no guarda nada de él: ni su dirección, ni su navegador", async () => {
  const ana = de("203.0.113.10", IPHONE), luis = de("203.0.113.11", MAC), eva = de("203.0.113.10", IPAD);
  assert.equal((await visita(ana, { kind: "inicio", referrer: "https://www.google.com/search?q=timbres+para+bici&usuario=ana@ejemplo.es" })).status, 204);
  await visita(ana, { kind: "producto", productId: d.producto, referrer: `https://tiendas.ejemplo.es/${d.tienda}` });
  await visita(ana, { kind: "producto", productId: d.producto });
  await visita(luis, { kind: "categoria", referrer: "https://instagram.com/" });
  // La misma dirección con otro navegador es otra persona (dos en la misma casa).
  await visita(eva, { kind: "pago" });

  const f = await filas();
  assert.equal(f.length, 3);
  assert.deepEqual(f.map((x) => [x.dia, x.page_views, x.saw_product, x.began_checkout, x.source, x.device, x.landing]), [
    [hoy, 3, true, false, "google.com", "movil", "inicio"],
    [hoy, 1, false, false, "instagram.com", "ordenador", "categoria"],
    [hoy, 1, false, true, null, "tableta", "carrito"],
  ]);
  assert.ok(f.every((x) => /^[0-9a-f]{32}$/.test(x.visitor)));
  // En toda la tabla no hay dónde guardar una dirección ni un navegador, y lo guardado no los contiene.
  const columnas = (await e.raiz.query("SELECT column_name FROM information_schema.columns WHERE table_name IN ('store_visits', 'product_views') ORDER BY 1")).rows.map((x) => x.column_name);
  assert.deepEqual(columnas.filter((c) => /ip|address|agent|email|customer|session|cookie|referr/.test(c)), []);
  const todo = JSON.stringify((await e.raiz.query("SELECT * FROM store_visits WHERE store_id = $1", [d.tienda])).rows);
  for (const secreto of ["203.0.113", "iPhone", "Macintosh", "ana@ejemplo.es", "timbres", "search"]) assert.equal(todo.includes(secreto), false, secreto);

  // El producto se ha visto dos veces.
  assert.deepEqual((await e.raiz.query("SELECT views, add_to_carts FROM product_views WHERE product_id = $1", [d.producto])).rows, [{ views: 2, add_to_carts: 0 }]);
});

test("la huella cambia cada día y en cada tienda: no sirve para seguir a nadie", async () => {
  const { VisitasServicio } = await import("../dist/analitica/visitas.servicio.js");
  const { peticionPublica } = await import("../dist/nucleo/vista-previa.js");
  const servicio = e.api.get(VisitasServicio);
  const huella = (tienda, fecha, visitante) => peticionPublica.run({ vista: null, respuesta: null, visitante: { noSeguir: false, ...visitante } }, () => servicio.quien(tienda, fecha)?.huella ?? null);
  const ana = { ip: "203.0.113.10", navegador: IPHONE };
  const una = huella(d.tienda, "2026-12-07", ana);
  assert.match(una, /^[0-9a-f]{32}$/);
  assert.equal(huella(d.tienda, "2026-12-07", ana), una, "el mismo día es la misma");
  assert.notEqual(huella(d.tienda, "2026-12-08", ana), una, "al día siguiente es otra");
  assert.notEqual(huella(d.borrador.tienda, "2026-12-07", ana), una, "en otra tienda es otra");
  assert.notEqual(huella(d.tienda, "2026-12-07", { ...ana, ip: "203.0.113.99" }), una);
  // La que hay guardada es la de hoy.
  assert.equal((await filas())[0].visitor, huella(d.tienda, hoy, ana));
  // Sin el secreto de la instalación no se puede rehacer: con otro secreto sale otra.
  const { CONFIGURACION } = await import("../dist/configuracion.js");
  const cfg = e.api.get(CONFIGURACION), secreto = cfg.secreto;
  try { cfg.secreto = "otro-secreto-de-otra-instalacion-0123456789"; assert.notEqual(huella(d.tienda, "2026-12-07", ana), una); } finally { cfg.secreto = secreto; }
});

test("no cuenta a los robots, ni a quien pide que no se le siga, ni las vistas previas, ni las tiendas sin publicar", async () => {
  const antes = (await filas()).length;
  for (const robot of ["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "facebookexternalhit/1.1", "curl/8.5.0", "Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/131.0", "node"])
    assert.equal((await visita(de("203.0.113.20", robot), { kind: "inicio" })).status, 204);
  assert.equal((await visita(de("203.0.113.21", null), { kind: "inicio" })).status, 204);
  assert.equal((await visita(de("203.0.113.22", MAC, { "x-zoco-no-seguir": "1" }), { kind: "inicio" })).status, 204);
  assert.equal((await visita(de("203.0.113.23", MAC, { "x-zoco-vista": "una-clave-de-vista-previa" }), { kind: "inicio" })).status, 204);
  assert.equal((await filas()).length, antes);
  // Una tienda sin publicar, o que no existe: responde igual y no apunta nada.
  assert.equal((await visita(de("203.0.113.24", MAC), { kind: "inicio" }, d.borrador.tienda)).status, 204);
  assert.equal((await visita(de("203.0.113.24", MAC), { kind: "inicio" }, "00000000-0000-4000-8000-000000000000")).status, 204);
  assert.equal((await filas(d.borrador.tienda)).length, 0);
  // Un producto de otra tienda no se apunta como visto en esta.
  await visita(de("203.0.113.25", MAC), { kind: "producto", productId: d.borrador.producto });
  assert.equal((await e.raiz.query("SELECT count(*)::int AS n FROM product_views WHERE product_id = $1", [d.borrador.producto])).rows[0].n, 0);
  // Lo que no tiene la forma esperada se rechaza.
  assert.equal((await visita(de("203.0.113.26", MAC), { kind: "portada" })).status, 422);
  assert.equal((await visita(de("203.0.113.26", MAC), { kind: "producto", productId: "no-es-un-identificador" })).status, 422);
  // De dónde vino: solo el nombre del sitio, y solo si es una web.
  await visita(de("203.0.113.27", MAC), { kind: "inicio", referrer: "javascript:alert(1)" });
  await visita(de("203.0.113.28", MAC), { kind: "inicio", referrer: "android-app://com.google.android.gm/" });
  assert.deepEqual((await filas()).slice(-2).map((x) => x.source), [null, null]);
});

test("añadir al carrito y comprar se apuntan a quien ya estaba contado, y a nadie más", async () => {
  const ana = de("203.0.113.10", IPHONE);
  const pedido = await comprar(d, ana, 2);
  const suya = (await filas()).find((x) => x.device === "movil");
  assert.deepEqual([suya.added_to_cart, suya.began_checkout, suya.purchased, suya.page_views], [true, true, true, 3]);
  assert.deepEqual((await e.raiz.query("SELECT views, add_to_carts FROM product_views WHERE product_id = $1", [d.producto])).rows, [{ views: 2, add_to_carts: 1 }]);
  // Quien no estaba contado (pidió que no se le siga) compra igual, y no aparece en la analítica.
  const cuantas = (await filas()).length;
  const discreto = de("203.0.113.40", MAC, { "x-zoco-no-seguir": "1" });
  await comprar(d, discreto, 1, false);
  // Y quien compra sin haber pasado por ninguna página contada (por ejemplo, con el contador bloqueado) tampoco crea una visita.
  await comprar(d, de("203.0.113.41", MAC), 1, false);
  assert.equal((await filas()).length, cuantas);
  assert.deepEqual((await e.raiz.query("SELECT add_to_carts FROM product_views WHERE product_id = $1", [d.producto])).rows, [{ add_to_carts: 1 }]);
  d.pedido = pedido;
});

test("las cifras del periodo: visitantes, páginas, embudo, pedidos cobrados, conversión, ventas y margen", async () => {
  const r = await cifras();
  assert.deepEqual([r.period.to, r.period.days, r.previous.days, r.currency, r.counting], [hoy, 30, 30, "EUR", true]);
  assert.equal(r.period.from, dia(-29));
  assert.deepEqual([r.previous.from, r.previous.to], [dia(-59), dia(-30)]);
  // Seis visitantes contados hoy (Ana, Luis, Eva y los tres de la prueba anterior), y un pedido cobrado: 2 timbres a 24,20 más 4,95 de envío.
  assert.deepEqual([r.totals.visitors, r.totals.pageViews, r.totals.orders, r.totals.sales, r.totals.units, r.totals.conversion, r.totals.averageOrder], [6, 8, 1, "53.35", 2, 16.7, "53.35"]);
  assert.deepEqual(r.funnel, { visitors: 6, sawProduct: 2, addedToCart: 1, beganCheckout: 2, purchased: 1 });
  // El margen: 2 timbres a 20,00 sin IVA (40,00) con un coste de 8,00 cada uno (16,00). Todo lo vendido tiene coste.
  assert.deepEqual(r.totals.margin, { revenue: "40.00", cost: "16.00", amount: "24.00", rate: 60, coverage: 100 });
  assert.equal(r.days.length, 30);
  assert.deepEqual(r.days.at(-1), { day: hoy, visitors: 6, orders: 1, sales: "53.35" });
  assert.ok(r.days.slice(0, -1).every((x) => x.visitors === 0 && x.orders === 0 && x.sales === "0.00"));
  assert.deepEqual(r.previousTotals, { visitors: 0, pageViews: 0, orders: 0, sales: "0.00", units: 0, conversion: null, averageOrder: null, margin: { revenue: "0.00", cost: "0.00", amount: "0.00", rate: null, coverage: null } });
  // Por tienda: la publicada tiene todo; la que está en borrador, nada.
  assert.deepEqual(r.stores.map((t) => [t.name, t.status, t.visitors, t.orders, t.sales, t.conversion]), [["Bici Sur", "published", 6, 1, "53.35", 16.7], ["Bici Sur · pruebas", "draft", 0, 0, "0.00", null]]);
  assert.deepEqual(r.products.map((p) => [p.title, p.storeName, p.views, p.addToCarts, p.units, p.sales, p.margin]), [["Timbre clásico", "Bici Sur", 2, 1, 2, "40.00", { amount: "24.00", rate: 60 }]]);
  assert.deepEqual(r.sources, [{ source: null, visitors: 4, purchasers: 0 }, { source: "google.com", visitors: 1, purchasers: 1 }, { source: "instagram.com", visitors: 1, purchasers: 0 }]);
  assert.deepEqual(r.devices, [{ device: "ordenador", visitors: 4, purchasers: 0 }, { device: "movil", visitors: 1, purchasers: 1 }, { device: "tableta", visitors: 1, purchasers: 0 }]);
  assert.deepEqual(r.alerts, []);
  // Los dos pedidos sin cobrar de la prueba anterior no son ventas.
  assert.equal((await e.raiz.query("SELECT count(*)::int AS n FROM orders WHERE store_id = $1", [d.tienda])).rows[0].n, 3);
});

test("se puede mirar una sola tienda y otro periodo; lo que no vale se dice", async () => {
  let r = await cifras("?storeId=" + d.borrador.tienda);
  assert.deepEqual([r.storeId, r.stores.length, r.totals.visitors, r.counting, r.storeOptions.length], [d.borrador.tienda, 1, 0, false, 2]);
  r = await cifras(`?from=${dia(-6)}&to=${hoy}`);
  assert.deepEqual([r.period.days, r.previous.from, r.previous.to, r.days.length, r.totals.visitors], [7, dia(-13), dia(-7), 7, 6]);
  r = await cifras(`?from=${dia(-10)}&to=${dia(-1)}`);
  assert.deepEqual([r.period.days, r.totals.visitors, r.totals.orders], [10, 0, 0]);
  // Los periodos con nombre: los últimos 7, 30 o 90 días y lo que va de mes.
  r = await cifras("?last=7");
  assert.deepEqual([r.period.from, r.period.to, r.period.days, r.totals.visitors], [dia(-6), hoy, 7, 6]);
  r = await cifras("?last=90");
  assert.deepEqual([r.period.from, r.period.days, r.previous.to], [dia(-89), 90, dia(-90)]);
  r = await cifras("?last=month");
  assert.deepEqual([r.period.from, r.period.to, r.period.days], [hoy.slice(0, 8) + "01", hoy, Number(hoy.slice(8))]);
  for (const [consulta, campo] of [["?last=15", "last"], [`?last=7&from=${dia(-3)}`, "last"], [`?from=${hoy}&to=${dia(-1)}`, "from"], [`?to=${dia(1)}`, "to"], [`?from=${dia(-500)}`, "from"], ["?from=2026-02-30", "from"], ["?from=ayer", "from"], ["?storeId=no", "storeId"]]) {
    const x = await a.nav.get("/analytics" + consulta);
    assert.equal(x.status, 422, consulta + " " + x.texto);
    assert.equal(x.datos.errors[0].field, campo, consulta);
  }
  assert.equal((await a.nav.get("/analytics?storeId=00000000-0000-4000-8000-000000000000")).status, 404);
});

test("compara con el periodo anterior y avisa de lo que merece atención, solo cuando hay datos para decirlo", async () => {
  // Los siete días anteriores entraron 120 personas y 12 compraron; estos siete, 181 y solo ha comprado una (la de hoy).
  const visitas = (desde, hasta, cuantas, compran) => e.raiz.query(
    `INSERT INTO store_visits (organization_id, store_id, date, visitor, page_views, saw_product, purchased, device)
     SELECT $1, $2, ($3::date + (n % ($4::date - $3::date + 1))), md5('v' || $3 || n), 2, true, n <= $6, 'movil' FROM generate_series(1, $5) n`, [a.org, d.tienda, desde, hasta, cuantas, compran]);
  await visitas(dia(-13), dia(-7), 120, 12);
  await visitas(dia(-6), dia(-1), 175, 0);
  // Doce pedidos cobrados la semana anterior (copias del de hoy, con su fecha cambiada).
  const base = (await e.raiz.query("SELECT * FROM orders WHERE id = $1", [d.pedido])).rows[0];
  for (let i = 0; i < 12; i++) {
    const nuevo = await comprar(d, de("203.0.113." + (100 + i), "node"), 1);
    await e.raiz.query("UPDATE orders SET paid_at = ($1::date + interval '12 hours') AT TIME ZONE 'Europe/Madrid', placed_at = ($1::date + interval '12 hours') AT TIME ZONE 'Europe/Madrid' WHERE id = $2", [dia(-13 + (i % 7)), nuevo]);
  }
  assert.ok(base);
  await e.olvidarTopes();
  // El producto, muy mirado y poco comprado esta semana; y otro que se mira y no se vende nada.
  const otro = await crear(a.nav, d.T + "/products", { title: "Luz trasera", variant: { title: "Única", sku: "LUZ-1", weightGrams: 80, price: { amount: "15" } } });
  await e.raiz.query("INSERT INTO product_views (organization_id, store_id, product_id, date, views) VALUES ($1, $2, $3, $4, 80)", [a.org, d.tienda, otro.id, dia(-2)]);

  const r = await cifras(`?from=${dia(-6)}&to=${hoy}&storeId=${d.tienda}`);
  assert.deepEqual([r.totals.visitors, r.totals.orders, r.previousTotals.visitors, r.previousTotals.orders], [181, 1, 120, 12]);
  assert.deepEqual([r.totals.conversion, r.previousTotals.conversion], [0.6, 10]);
  assert.equal(r.previousTotals.sales, (12 * 29.15).toFixed(2));
  assert.deepEqual(r.alerts.map((x) => [x.severity, x.title]), [
    ["warning", "Compra menos gente de la que entra"],
    ["info", "«Luz trasera» se mira mucho y no se vende"],
  ]);
  assert.match(r.alerts[0].detail, /De cada 100 visitantes compran 0,6; en los 7 días anteriores compraban 10,0\./);
  assert.match(r.alerts[1].detail, /80 visitas en 7 días y ninguna venta/);
  // Mirando las dos tiendas, el aviso dice de cuál habla.
  assert.equal((await cifras(`?from=${dia(-6)}&to=${hoy}`)).alerts[0].title, "Compra menos gente de la que entra en Bici Sur");

  // Si las visitas caen a menos de la mitad, también avisa; y con pocos datos no dice nada.
  await e.raiz.query("DELETE FROM store_visits WHERE store_id = $1 AND date >= $2 AND date < $3", [d.tienda, dia(-6), hoy]);
  const menos = await cifras(`?from=${dia(-6)}&to=${hoy}&storeId=${d.tienda}`);
  assert.deepEqual(menos.alerts.map((x) => x.title), ["Las visitas han bajado un 95 %", "«Luz trasera» se mira mucho y no se vende"]);
  assert.match(menos.alerts[0].detail, /6 visitantes en estos 7 días, frente a 120 en los 7 anteriores/);
  await e.raiz.query("DELETE FROM store_visits WHERE store_id = $1 AND date < $2", [d.tienda, hoy]);
  assert.deepEqual((await cifras(`?from=${dia(-6)}&to=${hoy}&storeId=${d.tienda}`)).alerts.map((x) => x.title), ["«Luz trasera» se mira mucho y no se vende"]);
});

test("avisa de lo vendido por debajo de su coste y de lo vendido sin coste puesto", async () => {
  // El timbre pasa a costar más de lo que se cobra por él, y se vende uno; la luz no tiene coste y se venden cuatro.
  await ok(a.nav.put(`${d.T}/products/${d.producto}/variants/${d.variante}/prices`, { amount: "24,20", costAmount: "30" }));
  const luz = (await e.raiz.query("SELECT v.id AS variante, p.id AS producto FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.store_id = $1 AND p.title = 'Luz trasera'", [d.tienda])).rows[0];
  const almacen = (await a.nav.get("/warehouses")).datos.data[0].id;
  await ok(a.nav.post(d.T + "/inventory/adjustments", { variantId: luz.variante, warehouseId: almacen, onHand: 50 }));
  await ok(a.nav.patch(`${d.T}/products/${luz.producto}`, { status: "active" }));
  await e.raiz.query("UPDATE orders SET paid_at = paid_at - interval '40 days', placed_at = placed_at - interval '40 days' WHERE store_id = $1", [d.tienda]);
  const delTimbre = await comprar(d, de("203.0.113.60", "node"), 1);
  await comprar({ ...d, variante: luz.variante }, de("203.0.113.61", "node"), 4);
  const r = await cifras(`?from=${dia(-6)}&to=${hoy}&storeId=${d.tienda}`);
  // Vendido sin IVA: 20,00 del timbre (con coste 30,00) y 49,59 de las cuatro luces (sin coste).
  assert.deepEqual(r.totals.margin, { revenue: "20.00", cost: "30.00", amount: "-10.00", rate: -50, coverage: 28.7 });
  const titulos = r.alerts.map((x) => [x.severity, x.title]);
  assert.deepEqual(titulos.filter(([, t]) => /coste|cuesta/.test(t)), [["error", "«Timbre clásico» se vende por menos de lo que cuesta"], ["info", "Falta el coste de buena parte de lo vendido"]]);
  assert.equal(titulos[0][0], "error", "lo más grave va lo primero");
  assert.deepEqual(r.products.map((p) => [p.title, p.units, p.sales, p.margin?.amount ?? null]), [["Luz trasera", 4, "49.59", null], ["Timbre clásico", 1, "20.00", "-10.00"]]);

  // Lo que se devuelve se resta de las ventas el día en que se devuelve: el timbre (24,20 más 4,95 de envío) vuelve entero.
  assert.deepEqual([r.totals.orders, r.totals.sales], [2, "94.10"]);
  const pago = (await e.raiz.query("SELECT id FROM payments WHERE order_id = $1", [delTimbre])).rows[0].id;
  await ok(a.nav.post(`${d.T}/payments/${pago}/refunds`, { reason: "Llegó rayado" }));
  const despues = await cifras(`?from=${dia(-6)}&to=${hoy}&storeId=${d.tienda}`);
  assert.deepEqual([despues.totals.orders, despues.totals.sales, despues.days.at(-1).sales], [2, "64.95", "64.95"]);

  // Si nada de lo vendido tiene coste, se dice así: sin margen y sin un «0 %» que no dice nada.
  await e.raiz.query("UPDATE order_items SET unit_cost = NULL WHERE store_id = $1", [d.tienda]);
  const sinCoste = await cifras(`?from=${dia(-6)}&to=${hoy}&storeId=${d.tienda}`);
  assert.deepEqual([sinCoste.totals.margin.rate, sinCoste.totals.margin.coverage], [null, 0]);
  assert.deepEqual(sinCoste.alerts.filter((x) => /coste/.test(x.title)).map((x) => x.title), ["Lo vendido no tiene coste puesto"]);
  assert.ok(!JSON.stringify(sinCoste.alerts).includes("0 %"));
});

test("solo la ve quien tiene permiso para ver las cifras, y cada cual las de sus tiendas", async () => {
  assert.equal((await new Navegador(e.base).get("/analytics")).status, 401);
  // Otra organización no ve nada de esta.
  const b = await organizacionConPropietario(e, "Otra empresa");
  const suya = await ok(b.nav.get("/analytics"));
  assert.deepEqual([suya.stores.length, suya.totals.visitors, suya.totals.orders, suya.counting], [0, 0, 0, false]);
  assert.equal((await b.nav.get("/analytics?storeId=" + d.tienda)).status, 404);
  // Una clave de la API sin el permiso de cifras, no; con él, sí.
  const sin = (await ok(a.nav.post("/api-keys", { name: "Almacén", scopes: ["tiendas.ver"] }))).key;
  const con = (await ok(a.nav.post("/api-keys", { name: "Cuadro de mando", scopes: ["analitica.ver"] }))).key;
  assert.equal((await fetch(e.base + "/api/v1/analytics", { headers: { authorization: "Bearer " + sin } })).status, 403);
  const r = await fetch(e.base + "/api/v1/analytics", { headers: { authorization: "Bearer " + con } });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).stores.length, 2);
  // Quien solo lleva una tienda ve solo esa.
  const { cifrarClave } = await import("../dist/nucleo/criptografia.js");
  const correo = `encargada-${Date.now().toString(36)}@ejemplo.es`;
  const usuario = (await e.raiz.query("INSERT INTO users (email, name, password_hash, email_verified_at) VALUES ($1,$2,$3, now()) RETURNING id", [correo, "Encargada", await cifrarClave("otra frase larga para entrar")])).rows[0].id;
  await e.raiz.query("INSERT INTO memberships (organization_id, user_id, role_id, store_id) VALUES ($1,$2,$3,$4)", [a.org, usuario, await rolDeSistema(e, "administrador"), d.borrador.tienda]);
  const c = await entrarComo(e, correo, "otra frase larga para entrar");
  const una = await ok(c.get("/analytics"));
  assert.deepEqual([una.stores.map((t) => t.name), una.storeOptions.length, una.totals.orders], [["Bici Sur · pruebas"], 1, 0]);
  assert.equal((await c.get("/analytics?storeId=" + d.tienda)).status, 404);
});
