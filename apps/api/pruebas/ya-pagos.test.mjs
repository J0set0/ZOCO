// El pago en línea: conectar Stripe, Redsys y GoCardless con claves que nunca vuelven a la pantalla, mandar a quien compra a pagar,
// los avisos firmados (y los falsos, que se descartan), las devoluciones por el proveedor y los pedidos que se quedan sin pagar.
// Todo contra proveedores de mentira (ver _pasarelas-de-mentira.mjs): no se ha probado contra Stripe, Redsys ni GoCardless de verdad.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { pasarelasDeMentira, firmaRedsys, CLAVE_REDSYS, STRIPE_BUENA, GOCARDLESS_BUENO, SECRETO_STRIPE, SECRETO_GC } from "./_pasarelas-de-mentira.mjs";

const falso = await pasarelasDeMentira();
process.env.ZOCO_STRIPE_API = falso.base;
process.env.ZOCO_REDSYS_PRUEBAS = falso.base;
process.env.ZOCO_GOCARDLESS_PRUEBAS = falso.base;
process.env.ZOCO_URL_TIENDA = "https://tiendas.zoco.test";
const { arrancar, Navegador, organizacionConPropietario } = await import("./_ayuda.mjs");

let e, a, anonimo;
const d = {};
const CASA = { name: "Lucía Martín Ortega", line1: "Calle Mayor, 3", city: "La Solana", postalCode: "13240", region: "Ciudad Real", country: "ES" };
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const forma = (proveedor) => d.formas[proveedor];

/** Manda un aviso a la API tal cual lo mandaría el proveedor (los bytes exactos que se firman). */
async function aviso(proveedor, cuerpo, cabeceras = {}, tienda = d.tienda) {
  const r = await fetch(`${e.base}/api/v1/payments/webhooks/${proveedor}?store=${tienda}`, { method: "POST", headers: { "content-type": proveedor === "redsys" ? "application/x-www-form-urlencoded" : "application/json", ...cabeceras }, body: cuerpo });
  const texto = await r.text();
  return { status: r.status, datos: texto ? JSON.parse(texto) : null };
}
const firmaStripe = (cuerpo, t = Math.floor(Date.now() / 1000), secreto = SECRETO_STRIPE) => `t=${t},v1=${createHmac("sha256", secreto).update(`${t}.${cuerpo}`).digest("hex")}`;
function avisoStripe(tipo, sesion, extra = {}) {
  const cuerpo = JSON.stringify({ id: `evt_${Math.random().toString(36).slice(2)}`, type: tipo, data: { object: { id: sesion.id, object: "checkout.session", client_reference_id: sesion.client_reference_id,
    payment_intent: sesion.payment_intent, payment_status: sesion.payment_status, status: sesion.status, amount_total: sesion.amount_total, ...extra } } });
  return { cuerpo, firma: firmaStripe(cuerpo) };
}
function avisoRedsys({ pedido, importe, respuesta = "0000", pagoId, marca = "1", comercio = "999008881", clave = CLAVE_REDSYS }) {
  const p = Buffer.from(JSON.stringify({ Ds_Date: "01%2F12%2F2026", Ds_Hour: "12%3A30", Ds_Amount: String(importe), Ds_Currency: "978", Ds_Order: pedido, Ds_MerchantCode: comercio, Ds_Terminal: "001",
    Ds_Response: respuesta, Ds_TransactionType: "0", Ds_SecurePayment: "1", Ds_MerchantData: pagoId, Ds_Card_Brand: marca, Ds_AuthorisationCode: "999999" })).toString("base64");
  const firma = firmaRedsys(clave, pedido, p).replace(/\+/g, "-").replace(/\//g, "_");
  return new URLSearchParams({ Ds_SignatureVersion: "HMAC_SHA256_V1", Ds_MerchantParameters: p, Ds_Signature: firma }).toString();
}
const firmaGc = (cuerpo, secreto = SECRETO_GC) => createHmac("sha256", secreto).update(cuerpo).digest("hex");

/** Un pedido nuevo en la tienda con una forma de pago. Devuelve su enlace secreto y el pedido como lo ve quien compra. */
async function comprar(proveedor, extra = {}, variante = d.guia) {
  await e.olvidarTopes();
  const carrito = (await ok(anonimo.post(d.E + "/carts"))).token;
  await ok(anonimo.post(`${d.E}/carts/${carrito}/items`, { variantId: variante }));
  const r = await anonimo.post(`${d.E}/carts/${carrito}/checkout`, { email: "lucia@ejemplo.es", paymentMethodId: forma(proveedor), ...extra });
  assert.equal(r.status, 201, r.texto);
  return { clave: r.datos.orderToken, pedido: r.datos.order };
}
const pagar = (clave) => e.olvidarTopes().then(() => anonimo.post(`${d.E}/orders/${clave}/pay`));
const pedidoDe = async (nombre) => { const id = (await ok(a.nav.get(d.T + "/orders?limit=100"))).data.find((p) => p.name === nombre).id; return ok(a.nav.get(`${d.T}/orders/${id}`)); };

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  anonimo = new Navegador(e.base);
  d.tienda = (await crear(a.nav, "/stores", { name: "Bici Sur", kind: "mixed", shipping: { price: "4,95" } })).id;
  d.T = "/stores/" + d.tienda; d.E = "/storefront/" + d.tienda;
  const guia = await crear(a.nav, d.T + "/products", { title: "Guía de puertos", delivery: "download", variant: { price: { amount: "9.90" } } });
  const casco = await crear(a.nav, d.T + "/products", { title: "Casco", variant: { sku: "CAS-1", weightGrams: 300, price: { amount: "40" } } });
  d.guia = guia.variants[0].id; d.casco = casco.variants[0].id;
  const almacen = (await a.nav.get("/warehouses")).datos.data[0].id;
  await ok(a.nav.post(d.T + "/inventory/adjustments", { variantId: d.casco, warehouseId: almacen, onHand: 2 }));
  for (const p of [guia.id, casco.id]) await ok(a.nav.patch(`${d.T}/products/${p}`, { status: "active" }));
  d.envio = (await a.nav.get(d.T + "/shipping-methods")).datos.data[0].id;
  await ok(a.nav.patch("/organizations/current", { billing: { legalName: "Bici Sur, S. L.", taxId: "B12345674", line1: "Calle Ancha, 12", postalCode: "13300", city: "Valdepeñas", country: "ES" } }));
  const transferencia = (await a.nav.get(d.T + "/payment-methods")).datos.data.find((f) => f.provider === "transferencia").id;
  await ok(a.nav.patch(`${d.T}/payment-methods/${transferencia}`, { isEnabled: true }));
  d.transferencia = transferencia;
  await ok(a.nav.patch(d.T + "/settings", { branding: { supportEmail: "hola@bicisur.es" } }));
  await ok(a.nav.post(d.T + "/publish"));
});
after(async () => { await e?.cerrar(); await falso.cerrar(); });

test("la firma de Redsys coincide con la que sale de OpenSSL para el ejemplo de su guía", async () => {
  const { firmaDeRedsys } = await import("../dist/pagos/redsys.js");
  const p = Buffer.from(JSON.stringify({ DS_MERCHANT_AMOUNT: "145", DS_MERCHANT_ORDER: "1446117555", DS_MERCHANT_MERCHANTCODE: "999008881", DS_MERCHANT_CURRENCY: "978", DS_MERCHANT_TRANSACTIONTYPE: "0", DS_MERCHANT_TERMINAL: "1" })).toString("base64");
  // Calculada aparte con «openssl enc -des-ede3-cbc» y «openssl dgst -sha256 -mac HMAC».
  assert.equal(firmaDeRedsys(CLAVE_REDSYS, "1446117555", p), "aMzfUNuC8ipMbc/zZjK9IhbKfFxYCtIvd7gYOrCcviU=");
});

test("conectar Stripe: las claves se comprueban, se guardan cifradas y nunca vuelven; sin conectar no se puede activar", async () => {
  const s = await crear(a.nav, d.T + "/payment-methods", { provider: "stripe" });
  assert.deepEqual([s.displayName, s.isEnabled, s.connected, s.online.webhookUrl], ["Tarjeta", false, false, `https://tiendas.zoco.test/api/v1/payments/webhooks/stripe?store=${d.tienda}`]);
  assert.deepEqual(s.online.fields.map((f) => [f.key, f.secret, f.filled, f.value]), [["secretKey", true, false, null], ["webhookSecret", true, false, null]]);
  let r = await a.nav.patch(`${d.T}/payment-methods/${s.id}`, { isEnabled: true });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Conecta antes Stripe con tus claves para poder activarla"]);
  r = await a.nav.put(`${d.T}/payment-methods/${s.id}/credentials`, { credentials: { secretKey: "pk_test_123", otra: "x" } });
  assert.deepEqual([r.status, r.datos.errors.map((x) => [x.field, x.message])], [422, [["credentials.secretKey", "Tiene que empezar por sk_test_, sk_live_, rk_test_ o rk_live_"],
    ["credentials.webhookSecret", "Falta: secreto de firma de los avisos"], ["credentials.otra", "Stripe no usa este dato"]]]);
  // Una clave con buen aspecto pero que Stripe no acepta: se guarda, y la prueba lo dice claro.
  let c = await ok(a.nav.put(`${d.T}/payment-methods/${s.id}/credentials`, { credentials: { secretKey: "sk_test_OtraQueNoVale99999", webhookSecret: SECRETO_STRIPE } }));
  assert.deepEqual([c.connected, c.isTestMode, c.online.fields.map((f) => [f.filled, f.value])], [true, true, [[true, null], [true, null]]]);
  r = await a.nav.post(`${d.T}/payment-methods/${s.id}/test`);
  assert.deepEqual([r.status, r.datos.title, r.datos.detail], [502, "Stripe no lo ha aceptado", "La clave secreta no es válida o está revocada. Cópiala otra vez desde el panel de Stripe."]);
  // Se cambia solo la clave: el secreto de los avisos sigue como estaba.
  c = await ok(a.nav.put(`${d.T}/payment-methods/${s.id}/credentials`, { credentials: { secretKey: STRIPE_BUENA } }));
  assert.match((await ok(a.nav.post(`${d.T}/payment-methods/${s.id}/test`))).message, /^Stripe acepta la clave secreta/);
  const texto = JSON.stringify(await ok(a.nav.get(d.T + "/payment-methods")));
  for (const secreto of [STRIPE_BUENA, SECRETO_STRIPE, "v1."]) assert.ok(!texto.includes(secreto), "la lista no enseña " + secreto);
  const fila = (await e.raiz.query("SELECT credentials_ref FROM payment_methods WHERE id = $1", [s.id])).rows[0].credentials_ref;
  assert.match(fila, /^v1\./);
  for (const secreto of [STRIPE_BUENA, SECRETO_STRIPE, "sk_test", "whsec"]) assert.ok(!fila.includes(secreto), "en la base de datos no está " + secreto + " en claro");
  const registro = JSON.stringify((await ok(a.nav.get("/audit-logs?limit=50"))).data);
  assert.ok(registro.includes("forma_de_pago.conectar") && !registro.includes(STRIPE_BUENA), "el registro dice que se conectó, sin las claves");
  // La base de datos tampoco deja guardar unas claves sin cifrar.
  await assert.rejects(e.raiz.query("UPDATE payment_methods SET credentials_ref = 'sk_test_123' WHERE id = $1", [s.id]), /payment_methods_credentials_ref_check/);
  await ok(a.nav.patch(`${d.T}/payment-methods/${s.id}`, { isEnabled: true }));
  // Desconectar borra las claves y la desactiva; la base de datos no deja tenerla activa sin claves.
  const sin = await ok(a.nav.borrar(`${d.T}/payment-methods/${s.id}/credentials`));
  assert.deepEqual([sin.connected, sin.isEnabled], [false, false]);
  await assert.rejects(e.raiz.query("UPDATE payment_methods SET is_enabled = true WHERE id = $1", [s.id]), /payment_methods_en_linea_conectada_check/);
  await ok(a.nav.put(`${d.T}/payment-methods/${s.id}/credentials`, { credentials: { secretKey: STRIPE_BUENA, webhookSecret: SECRETO_STRIPE } }));
  await ok(a.nav.patch(`${d.T}/payment-methods/${s.id}`, { isEnabled: true }));
  d.formas = { stripe: s.id };
});

test("conectar Redsys y GoCardless: datos que no son secretos a la vista, entorno de pruebas y países del pago desde el banco", async () => {
  const rs = await crear(a.nav, d.T + "/payment-methods", { provider: "redsys" });
  let r = await a.nav.put(`${d.T}/payment-methods/${rs.id}/credentials`, { credentials: { merchantCode: "99900888", terminal: "1", secretKey: CLAVE_REDSYS, environment: "pruebas" } });
  assert.deepEqual(r.datos.errors.map((x) => x.message), ["Son 9 cifras"]);
  const c = await ok(a.nav.put(`${d.T}/payment-methods/${rs.id}/credentials`, { credentials: { merchantCode: "999008881", terminal: "1", secretKey: CLAVE_REDSYS, environment: "pruebas" } }));
  assert.deepEqual(c.online.fields.map((f) => [f.key, f.value]), [["merchantCode", "999008881"], ["terminal", "1"], ["secretKey", null], ["environment", "pruebas"]]);
  assert.deepEqual([c.isTestMode, c.online.webhookUrl], [true, null], "Redsys recibe la dirección de avisos en cada cobro: no hay que darla de alta");
  assert.match((await ok(a.nav.post(`${d.T}/payment-methods/${rs.id}/test`))).message, /formato de Redsys/);
  await ok(a.nav.patch(`${d.T}/payment-methods/${rs.id}`, { isEnabled: true }));

  const gc = await crear(a.nav, d.T + "/payment-methods", { provider: "gocardless" });
  assert.deepEqual([gc.displayName, gc.config.countries], ["Pago desde tu banco", ["DE", "FR", "IE"]]);
  await ok(a.nav.put(`${d.T}/payment-methods/${gc.id}/credentials`, { credentials: { accessToken: GOCARDLESS_BUENO, webhookSecret: SECRETO_GC } }));
  assert.match((await ok(a.nav.post(`${d.T}/payment-methods/${gc.id}/test`))).message, /^GoCardless acepta el token/);
  const cambiada = await ok(a.nav.patch(`${d.T}/payment-methods/${gc.id}`, { isEnabled: true, config: { countries: ["FR", "DE"] } }));
  assert.deepEqual(cambiada.config, { countries: ["FR", "DE"] });
  // El panel no cobra una tarjeta: con estas formas paga el cliente desde la tienda.
  const pedidoManual = await crear(a.nav, d.T + "/orders", { email: "x@ejemplo.es", items: [{ variantId: d.guia, quantity: 1 }] });
  r = await a.nav.post(`${d.T}/orders/${pedidoManual.id}/payments`, { paymentMethodId: rs.id });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Con «Tarjeta» paga el cliente desde la tienda: el panel no puede cobrar una tarjeta ni un banco"]);
  d.formas.redsys = rs.id; d.formas.gocardless = gc.id;
  // La tienda pública las ofrece (conectadas y activas), con los países del pago desde el banco.
  const t = await ok(anonimo.get(d.E));
  assert.deepEqual(t.paymentMethods.filter((f) => f.online).map((f) => [f.provider, f.name, f.countries]), [["stripe", "Tarjeta", null], ["redsys", "Tarjeta", null], ["gocardless", "Pago desde tu banco", ["FR", "DE"]]]);
});

test("Stripe: se manda a pagar, el aviso firmado da el pedido por cobrado una sola vez y uno falso no toca nada", async () => {
  const { clave, pedido } = await comprar("stripe");
  assert.deepEqual([pedido.paymentStatus, pedido.payment.provider, pedido.payment.online, pedido.payment.canPay, pedido.payment.instructions], ["unpaid", "stripe", true, true, null]);
  assert.match(e.correos.at(-1).texto, /Si no terminaste de pagar, puedes hacerlo desde el enlace de tu pedido\. Si no se paga en 2 horas, el pedido se cancela solo\./);
  const ir = await ok(pagar(clave));
  assert.equal(ir.type, "redirect");
  const sesion = [...falso.s.sesiones.values()].at(-1);
  assert.equal(ir.url, sesion.url);
  assert.deepEqual([sesion.amount_total, sesion.currency, sesion.customer_email, sesion.success_url, sesion.cancel_url],
    [990, "eur", "lucia@ejemplo.es", `https://tiendas.zoco.test/${d.tienda}/pedido/${clave}?pago=vuelta`, `https://tiendas.zoco.test/${d.tienda}/pedido/${clave}?pago=cancelado`]);
  // Volver a pedir el pago cierra el intento anterior en Stripe y abre otro: no se puede pagar dos veces.
  const otra = await ok(pagar(clave));
  const segunda = [...falso.s.sesiones.values()].at(-1);
  assert.notEqual(otra.url, ir.url);
  assert.equal(sesion.status, "expired");
  let p = await pedidoDe(pedido.name);
  assert.deepEqual(p.payments.map((x) => x.status).sort(), ["cancelled", "pending"]);

  // Un aviso sin firma, con otra firma o viejo se descarta sin tocar nada.
  falso.pagarStripe(segunda.id);
  const bueno = avisoStripe("checkout.session.completed", segunda);
  for (const cabeceras of [{}, { "stripe-signature": firmaStripe(bueno.cuerpo, undefined, "whsec_OtroSecretoCualquiera1") }, { "stripe-signature": firmaStripe(bueno.cuerpo, Math.floor(Date.now() / 1000) - 600) }]) {
    const r = await aviso("stripe", bueno.cuerpo, cabeceras);
    assert.deepEqual([r.status, r.datos.code], [400, "pago.firma_no_valida"]);
  }
  assert.equal((await pedidoDe(pedido.name)).paymentStatus, "unpaid");
  assert.equal((await e.raiz.query("SELECT count(*)::int AS n FROM webhook_events WHERE store_id = $1", [d.tienda])).rows[0].n, 0, "lo que no viene firmado no se guarda");
  // El bueno, dos veces: cuenta una.
  let r = await aviso("stripe", bueno.cuerpo, { "stripe-signature": bueno.firma });
  assert.deepEqual([r.status, r.datos], [200, { received: true, events: 1 }]);
  r = await aviso("stripe", bueno.cuerpo, { "stripe-signature": bueno.firma });
  assert.deepEqual(r.datos, { received: true, events: 0 });
  p = await pedidoDe(pedido.name);
  const cobro = p.payments.find((x) => x.status === "captured");
  assert.deepEqual([p.paymentStatus, p.status, cobro.providerPaymentId, cobro.amount], ["paid", "confirmed", segunda.payment_intent, "9.90"]);
  assert.equal((await ok(a.nav.get(`${d.T}/orders/${p.id}/invoices`))).data.length, 1, "la factura sale sola al cobrar");
  assert.equal((await ok(anonimo.get(`${d.E}/orders/${clave}`))).payment.canPay, false);
  assert.deepEqual((await ok(pagar(clave))), { type: "paid" }, "un pedido pagado no se vuelve a mandar a pagar");
  const guardado = (await e.raiz.query("SELECT payload FROM webhook_events WHERE store_id = $1", [d.tienda])).rows[0].payload;
  assert.ok(!JSON.stringify(guardado).includes("lucia@"), "del aviso no se guardan datos de quien compra");
  d.stripe = { clave, nombre: pedido.name, primera: sesion, segunda };
});

test("un cobro que llega de más (de un intento ya cerrado) queda a la vista y se devuelve sin tocar el pedido ni su factura", async () => {
  const { primera, nombre } = d.stripe;
  // Justo antes de cerrarse, alguien pagó también la primera página de pago.
  falso.pagarStripe(primera.id); primera.status = "complete";
  const av = avisoStripe("checkout.session.completed", primera);
  assert.equal((await aviso("stripe", av.cuerpo, { "stripe-signature": av.firma })).status, 200);
  let p = await pedidoDe(nombre);
  const [principal, deMas] = p.payments.filter((x) => x.status === "captured").sort((x, y) => x.capturedAt.localeCompare(y.capturedAt));
  assert.equal(deMas.providerPaymentId, primera.payment_intent);
  const historia = (await ok(a.nav.get(`${d.T}/orders/${p.id}/history`))).data.map((h) => h.note);
  assert.ok(historia.includes("Ha llegado un cobro de 9,90 EUR con Tarjeta de un pedido que ya estaba cobrado. Devuélvelo desde los cobros del pedido."), historia.join(" | "));
  await ok(a.nav.post(`${d.T}/payments/${deMas.id}/refunds`, { reason: "Cobrado dos veces" }, { cabeceras: { "idempotency-key": "devolver-de-mas-1" } }));
  assert.deepEqual(falso.s.devoluciones.at(-1), { proveedor: "stripe", referencia: primera.payment_intent, importe: 990, clave: `${deMas.id}:devolver-de-mas-1`, respuesta: falso.s.devoluciones.at(-1).respuesta });
  p = await pedidoDe(nombre);
  assert.deepEqual([p.paymentStatus, (await ok(a.nav.get(`${d.T}/orders/${p.id}/invoices`))).data.length], ["paid", 1], "el pedido sigue cobrado y sin rectificativa");
  // El del pedido sí lo deja devuelto, con su rectificativa, y lo devuelve Stripe.
  await ok(a.nav.post(`${d.T}/payments/${principal.id}/refunds`, { reason: "No lo quiere" }));
  assert.equal(falso.s.devoluciones.at(-1).referencia, principal.providerPaymentId);
  p = await pedidoDe(nombre);
  assert.deepEqual([p.paymentStatus, (await ok(a.nav.get(`${d.T}/orders/${p.id}/invoices`))).data.length], ["refunded", 2]);
  const devoluciones = (await e.raiz.query("SELECT provider_refund_id FROM refunds WHERE order_id = $1 ORDER BY created_at", [p.id])).rows.map((x) => x.provider_refund_id);
  assert.ok(devoluciones.every((x) => /^re_\d+$/.test(x)), devoluciones.join());
});

test("al volver de pagar se pregunta a Stripe, por si su aviso no ha llegado; si Stripe no responde, no se devuelve nada", async () => {
  const { clave, pedido } = await comprar("stripe");
  await ok(pagar(clave));
  falso.pagarStripe([...falso.s.sesiones.values()].at(-1).id);
  assert.deepEqual(await ok(anonimo.post(`${d.E}/orders/${clave}/pay/check`)), { paymentStatus: "paid", status: "confirmed" });
  const p = await pedidoDe(pedido.name);
  falso.s.caido = true;
  const r = await a.nav.post(`${d.T}/payments/${p.payments.find((x) => x.status === "captured").id}/refunds`, {});
  falso.s.caido = false;
  assert.deepEqual([r.status, r.datos.title, r.datos.detail], [502, "Stripe no responde", "Inténtalo dentro de un momento. No se ha cobrado ni devuelto nada."]);
  assert.equal((await pedidoDe(pedido.name)).paymentStatus, "paid", "si el proveedor no la hace, no se apunta ninguna devolución");
});

test("desde «Mi cuenta» se paga un pedido propio sin buscar el correo, y se vuelve a la página del pedido en la cuenta", async () => {
  const { pedido } = await comprar("stripe");
  await e.olvidarTopes();
  await ok(anonimo.post(`${d.E}/customers/login-code`, { email: "lucia@ejemplo.es" }));
  const codigo = /\n(\d{6})\n/.exec([...e.correos].reverse().find((x) => x.para === "lucia@ejemplo.es").texto)[1];
  const { token } = await ok(anonimo.post(`${d.E}/customers/login`, { email: "lucia@ejemplo.es", code: codigo }));
  const con = (t) => ({ cabeceras: { "x-zoco-cliente": t } });
  const numero = pedido.number ?? (await ok(anonimo.get(`${d.E}/customers/me/orders`, con(token)))).data.find((x) => x.name === pedido.name).number;
  const ruta = `${d.E}/customers/me/orders/${numero}/pay`;
  const ir = await ok(anonimo.post(ruta, undefined, con(token)));
  assert.equal(ir.type, "redirect");
  const sesion = [...falso.s.sesiones.values()].at(-1);
  assert.deepEqual([sesion.success_url, sesion.cancel_url], [`https://tiendas.zoco.test/${d.tienda}/cuenta/pedido/${numero}?pago=vuelta`, `https://tiendas.zoco.test/${d.tienda}/cuenta/pedido/${numero}?pago=cancelado`]);
  // Sin sesión, con una sesión que no vale o con un pedido que no es suyo, no se abre nada.
  await e.olvidarTopes();
  assert.equal((await anonimo.post(ruta)).status, 401);
  assert.equal((await anonimo.post(ruta, undefined, con("x".repeat(43)))).status, 401);
  const carrito = (await ok(anonimo.post(d.E + "/carts"))).token;
  await ok(anonimo.post(`${d.E}/carts/${carrito}/items`, { variantId: d.guia }));
  await ok(anonimo.post(`${d.E}/carts/${carrito}/checkout`, { email: "otra@ejemplo.es", paymentMethodId: d.transferencia }));
  await ok(anonimo.post(`${d.E}/customers/login-code`, { email: "otra@ejemplo.es" }));
  const otro = /\n(\d{6})\n/.exec([...e.correos].reverse().find((x) => x.para === "otra@ejemplo.es").texto)[1];
  const ajena = (await ok(anonimo.post(`${d.E}/customers/login`, { email: "otra@ejemplo.es", code: otro }))).token;
  assert.equal((await anonimo.post(ruta, undefined, con(ajena))).status, 404);
  assert.equal((await anonimo.post(`${ruta}/check`, undefined, con(ajena))).status, 404);
  assert.equal([...falso.s.sesiones.values()].at(-1).id, sesion.id, "no se ha abierto otro intento de pago");
  // Al volver de pagar, la comprobación desde la cuenta da el pedido por pagado.
  falso.pagarStripe(sesion.id);
  assert.deepEqual(await ok(anonimo.post(`${ruta}/check`, undefined, con(token))), { paymentStatus: "paid", status: "confirmed" });
  assert.deepEqual(await ok(anonimo.post(ruta, undefined, con(token))), { type: "paid" });
});

test("cobrado el pedido, quien compra recibe «Pago recibido» una sola vez; uno sin cobrar o hecho en el panel, no", async () => {
  const { CarritoServicio } = await import("../dist/escaparate/carrito.servicio.js");
  const carrito = e.api.get(CarritoServicio);
  await carrito.avisarCobros(); // los que ya estaban cobrados de pruebas anteriores
  const { clave, pedido } = await comprar("stripe");
  await ok(pagar(clave));
  assert.equal(await carrito.avisarCobros(), 0, "sin cobrar, no se avisa");
  falso.pagarStripe([...falso.s.sesiones.values()].at(-1).id);
  await ok(anonimo.post(`${d.E}/orders/${clave}/pay/check`));
  // Un pedido a mano desde el panel, cobrado, no avisa: no lo hizo el cliente en la tienda.
  const manual = await ok(a.nav.post(d.T + "/orders", { email: "taller@ejemplo.es", items: [{ variantId: d.guia, quantity: 1 }] }));
  const prueba = (await a.nav.get(d.T + "/payment-methods")).datos.data.find((f) => f.provider === "prueba").id;
  await ok(a.nav.post(`${d.T}/orders/${manual.id}/payments`, { paymentMethodId: prueba }));
  const antes = e.correos.length;
  assert.equal(await carrito.avisarCobros(), 1);
  const aviso = e.correos.at(-1);
  assert.equal(e.correos.length, antes + 1);
  assert.deepEqual([aviso.para, aviso.asunto], ["lucia@ejemplo.es", `Pago recibido: tu pedido ${pedido.name} en Bici Sur`]);
  assert.match(aviso.texto, /Hemos recibido el pago de tu pedido #\d+ en Bici Sur: 9,90 €\. Gracias\./);
  assert.match(aviso.texto, /Ya puedes descargar lo que has comprado/);
  assert.match(aviso.texto, /escríbenos a hola@bicisur\.es/);
  assert.equal(await carrito.avisarCobros(), 0, "no se repite");
});

test("Redsys: formulario firmado hacia el banco, aviso firmado con el resultado, pago rechazado que se puede repetir y devolución por su servicio", async () => {
  const { clave, pedido } = await comprar("redsys");
  const ir = await ok(pagar(clave));
  assert.deepEqual([ir.type, ir.action, Object.keys(ir.fields)], ["form", `${falso.base}/sis/realizarPago`, ["Ds_SignatureVersion", "Ds_MerchantParameters", "Ds_Signature"]]);
  const p = JSON.parse(Buffer.from(ir.fields.Ds_MerchantParameters, "base64").toString());
  assert.equal(ir.fields.Ds_Signature, firmaRedsys(CLAVE_REDSYS, p.DS_MERCHANT_ORDER, ir.fields.Ds_MerchantParameters), "la firma cuadra con una hecha aparte");
  assert.match(p.DS_MERCHANT_ORDER, /^\d{4}[0-9A-Za-z]{8}$/);
  assert.deepEqual([p.DS_MERCHANT_AMOUNT, p.DS_MERCHANT_CURRENCY, p.DS_MERCHANT_MERCHANTCODE, p.DS_MERCHANT_TERMINAL, p.DS_MERCHANT_TRANSACTIONTYPE, p.DS_MERCHANT_CONSUMERLANGUAGE, p.DS_MERCHANT_MERCHANTURL],
    ["990", "978", "999008881", "1", "0", "001", `https://tiendas.zoco.test/api/v1/payments/webhooks/redsys?store=${d.tienda}`]);
  // Rechazada por el banco: el pedido queda con el pago fallido y se puede volver a intentar.
  assert.equal((await aviso("redsys", avisoRedsys({ pedido: p.DS_MERCHANT_ORDER, importe: 990, respuesta: "0190", pagoId: p.DS_MERCHANT_MERCHANTDATA }))).status, 200);
  let visto = await ok(anonimo.get(`${d.E}/orders/${clave}`));
  assert.deepEqual([visto.paymentStatus, visto.payment.canPay], ["failed", true]);
  const otra = await ok(pagar(clave));
  const p2 = JSON.parse(Buffer.from(otra.fields.Ds_MerchantParameters, "base64").toString());
  assert.notEqual(p2.DS_MERCHANT_ORDER, p.DS_MERCHANT_ORDER, "cada intento lleva su número de pedido de Redsys");
  // Un aviso de otro comercio, o firmado con otra clave, no vale.
  for (const malo of [avisoRedsys({ pedido: p2.DS_MERCHANT_ORDER, importe: 990, pagoId: p2.DS_MERCHANT_MERCHANTDATA, comercio: "999008882" }),
    avisoRedsys({ pedido: p2.DS_MERCHANT_ORDER, importe: 990, pagoId: p2.DS_MERCHANT_MERCHANTDATA, clave: "Mk9m98IfEblmPfrpsawt7BmxObt98Jev" })])
    assert.equal((await aviso("redsys", malo)).status, 400);
  // Un importe que no cuadra no da el pedido por pagado.
  await aviso("redsys", avisoRedsys({ pedido: p2.DS_MERCHANT_ORDER, importe: 100, pagoId: p2.DS_MERCHANT_MERCHANTDATA, respuesta: "0001" }));
  assert.equal((await ok(anonimo.get(`${d.E}/orders/${clave}`))).paymentStatus, "unpaid");
  assert.equal((await aviso("redsys", avisoRedsys({ pedido: p2.DS_MERCHANT_ORDER, importe: 990, pagoId: p2.DS_MERCHANT_MERCHANTDATA, respuesta: "0000" }))).status, 200);
  visto = await ok(anonimo.get(`${d.E}/orders/${clave}`));
  assert.deepEqual([visto.paymentStatus, visto.status, visto.payment.canPay], ["paid", "confirmed", false]);
  const enPanel = await pedidoDe(pedido.name);
  const cobro = enPanel.payments.find((x) => x.status === "captured");
  assert.deepEqual([cobro.cardBrand, cobro.providerPaymentId], ["visa", p2.DS_MERCHANT_ORDER]);
  assert.ok(enPanel.payments.some((x) => x.status === "failed" && x.errorMessage === "El banco ha denegado el pago"));
  await ok(a.nav.post(`${d.T}/payments/${cobro.id}/refunds`, { reason: "Se equivocó de talla" }));
  assert.deepEqual(falso.s.devoluciones.at(-1), { proveedor: "redsys", referencia: p2.DS_MERCHANT_ORDER, importe: 990, tipo: "3" });
  assert.equal((await pedidoDe(pedido.name)).paymentStatus, "refunded");
});

test("Redsys no deja cerrar una página de pago: al abrir otra, la anterior se da por cerrada, y si aun así se paga llega como cobro de más", async () => {
  const { clave, pedido } = await comprar("redsys");
  const p1 = JSON.parse(Buffer.from((await ok(pagar(clave))).fields.Ds_MerchantParameters, "base64").toString());
  const p2 = JSON.parse(Buffer.from((await ok(pagar(clave))).fields.Ds_MerchantParameters, "base64").toString());
  let enPanel = await pedidoDe(pedido.name);
  assert.deepEqual(enPanel.payments.map((x) => [x.providerPaymentId, x.status]).sort(), [[p1.DS_MERCHANT_ORDER, "cancelled"], [p2.DS_MERCHANT_ORDER, "pending"]].sort());
  await aviso("redsys", avisoRedsys({ pedido: p2.DS_MERCHANT_ORDER, importe: 990, pagoId: p2.DS_MERCHANT_MERCHANTDATA }));
  await aviso("redsys", avisoRedsys({ pedido: p1.DS_MERCHANT_ORDER, importe: 990, pagoId: p1.DS_MERCHANT_MERCHANTDATA }));
  enPanel = await pedidoDe(pedido.name);
  assert.deepEqual([enPanel.paymentStatus, enPanel.payments.filter((x) => x.status === "captured").length, enPanel.payments.some((x) => x.status === "pending")], ["paid", 2, false]);
  const historia = (await ok(a.nav.get(`${d.T}/orders/${enPanel.id}/history`))).data.map((h) => h.note);
  assert.ok(historia.some((n) => /^Ha llegado un cobro de 9,90 EUR con Tarjeta de un pedido que ya estaba cobrado/.test(n ?? "")));
});

test("GoCardless: solo con bancos de sus países, el pago se pide y después llega, y la devolución confirma lo devuelto", async () => {
  let r = await (async () => { await e.olvidarTopes(); const c = (await ok(anonimo.post(d.E + "/carts"))).token; await ok(anonimo.post(`${d.E}/carts/${c}/items`, { variantId: d.guia }));
    return anonimo.post(`${d.E}/carts/${c}/checkout`, { email: "lucia@ejemplo.es", paymentMethodId: forma("gocardless") }); })();
  assert.deepEqual([r.status, r.datos.errors[0]], [422, { field: "payerCountry", message: "Elige el país de tu banco" }]);
  r = await (async () => { await e.olvidarTopes(); const c = (await ok(anonimo.post(d.E + "/carts"))).token; await ok(anonimo.post(`${d.E}/carts/${c}/items`, { variantId: d.guia }));
    return anonimo.post(`${d.E}/carts/${c}/checkout`, { email: "lucia@ejemplo.es", paymentMethodId: forma("gocardless"), payerCountry: "ES" }); })();
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "«Pago desde tu banco» no está disponible con bancos de España"]);
  const { clave, pedido } = await comprar("gocardless", { payerCountry: "FR" });
  const ir = await ok(pagar(clave));
  const br = [...falso.s.peticionesGc.values()].at(-1);
  assert.deepEqual([ir.type, ir.url, br.payment_request], ["redirect", `${falso.base}/flujo/${br.id}`, { description: `Pedido ${pedido.name} · Bici Sur`, amount: 990, currency: "EUR" }]);
  const pm = falso.pagarGoCardless(br.id);
  const cuerpo = JSON.stringify({ events: [
    { id: "EV001", resource_type: "billing_requests", action: "fulfilled", links: { billing_request: br.id, payment_request_payment: pm } },
    { id: "EV002", resource_type: "payments", action: "confirmed", links: { payment: pm } },
  ] });
  assert.equal((await aviso("gocardless", cuerpo, { "webhook-signature": firmaGc(cuerpo, "otro-secreto-cualquiera") })).status, 400);
  r = await aviso("gocardless", cuerpo, { "webhook-signature": firmaGc(cuerpo) });
  assert.deepEqual([r.status, r.datos], [200, { received: true, events: 2 }]);
  const p = await pedidoDe(pedido.name);
  assert.deepEqual([p.paymentStatus, p.payments[0].providerPaymentId], ["paid", pm]);
  await ok(a.nav.post(`${d.T}/payments/${p.payments[0].id}/refunds`, {}));
  const dev = falso.s.devoluciones.at(-1);
  assert.deepEqual([dev.proveedor, dev.referencia, dev.importe, dev.total], ["gocardless", pm, 990, 990]);
});

test("los pedidos que se quedan sin pagar se cancelan solos y sueltan el género; uno que se acaba de pagar, no", async () => {
  const { PagosServicio } = await import("../dist/pagos/pagos.servicio.js");
  const pagos = e.api.get(PagosServicio);
  const reservado = async () => (await e.raiz.query("SELECT sum(reserved)::int AS n FROM stock_items WHERE variant_id = $1", [d.casco])).rows[0].n;
  const sinPagar = await comprar("stripe", { shippingAddress: CASA, shippingMethodId: d.envio }, d.casco);
  await ok(pagar(sinPagar.clave));
  const pagado = await comprar("stripe", { shippingAddress: CASA, shippingMethodId: d.envio }, d.casco);
  await ok(pagar(pagado.clave));
  const sesionPagada = [...falso.s.sesiones.values()].at(-1), sesionSinPagar = [...falso.s.sesiones.values()].at(-2);
  falso.pagarStripe(sesionPagada.id); // pagó, pero el aviso de Stripe se ha perdido
  assert.equal(await reservado(), 2);
  assert.equal(await pagos.barrer(new Date()), 0, "antes de las 2 horas no se toca nada");
  assert.equal(await pagos.barrer(new Date(Date.now() + 3 * 3600_000)), 1);
  const cancelado = await pedidoDe(sinPagar.pedido.name), cobrado = await pedidoDe(pagado.pedido.name);
  assert.deepEqual([cancelado.status, cancelado.cancelReason, cobrado.paymentStatus, cobrado.status],
    ["cancelled", "Sin pagar en 2 horas: se cancela solo y el género vuelve a estar a la venta", "paid", "confirmed"]);
  assert.equal(sesionSinPagar.status, "expired", "la página de pago se cierra en Stripe");
  assert.equal(await reservado(), 1, "el casco del pedido cancelado vuelve a estar a la venta");
  assert.equal((await pagar(sinPagar.clave)).status, 409, "un pedido cancelado ya no se puede pagar");
});
