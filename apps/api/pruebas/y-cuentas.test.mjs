// «Mi cuenta» en la tienda: entrar con un código por correo (y así darse de alta) o con contraseña, sus datos, sus pedidos y sus
// descargas, sin que nadie pueda averiguar quién es cliente ni probar códigos a ciegas.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario } from "./_ayuda.mjs";

let e, a, anonimo;
const d = {};
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const con = (token) => ({ cabeceras: { "x-zoco-cliente": token } });
const pdf = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.from("Guía de puertos. ".repeat(200))]);
const C = () => `${d.E}/customers`;
const ultimoCodigo = (correo) => { const m = [...e.correos].reverse().find((x) => x.para === correo); return m ? /\n(\d{6})\n/.exec(m.texto)?.[1] : undefined; };
async function entrarConCodigo(correo) {
  await e.olvidarTopes();
  await ok(anonimo.post(C() + "/login-code", { email: correo }));
  return ok(anonimo.post(C() + "/login", { email: correo, code: ultimoCodigo(correo) }));
}

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  anonimo = new Navegador(e.base);
  d.tienda = (await crear(a.nav, "/stores", { name: "Bici Sur", kind: "mixed", shipping: { price: "4,95" } })).id;
  d.T = "/stores/" + d.tienda; d.E = "/storefront/" + d.tienda;
  const guia = await crear(a.nav, d.T + "/products", { title: "Guía de puertos", delivery: "download", variant: { price: { amount: "9.90" } } });
  const ap = await crear(a.nav, d.T + "/assets", { name: "guia.pdf", kind: "download", byteSize: pdf.length });
  assert.equal((await a.nav.subir(ap.upload.url, pdf)).status, 200);
  await ok(a.nav.put(`${d.T}/products/${guia.id}/variants/${guia.variants[0].id}/digital-file`, { assetId: ap.id, downloadLimit: 2 }));
  await ok(a.nav.patch(`${d.T}/products/${guia.id}`, { status: "active" }));
  d.guia = guia.variants[0].id;
  const formas = (await a.nav.get(d.T + "/payment-methods")).datos.data;
  d.transferencia = formas.find((f) => f.provider === "transferencia").id;
  await ok(a.nav.patch(`${d.T}/payment-methods/${d.transferencia}`, { isEnabled: true }));
  await ok(a.nav.patch("/organizations/current", { billing: { legalName: "Bici Sur, S. L.", taxId: "B12345674", line1: "Calle Ancha, 12", postalCode: "13300", city: "Valdepeñas", country: "ES" } }));
  await ok(a.nav.patch(d.T + "/settings", { branding: { supportEmail: "hola@bicisur.es" } }));
  await ok(a.nav.post(d.T + "/publish"));
});
after(() => e.cerrar());

test("entrar con un código: llega por correo, solo vale una vez, cinco fallos lo anulan, y el código nuevo anula el anterior", async () => {
  await e.olvidarTopes();
  const r = await anonimo.post(C() + "/login-code", { email: "Lucia@Ejemplo.es" });
  assert.deepEqual([r.status, r.datos], [202, { sent: true, minutes: 10 }]);
  const correo = e.correos.at(-1);
  assert.equal(correo.para, "lucia@ejemplo.es");
  assert.match(correo.asunto, /^Tu código para entrar en Bici Sur: \d{6}$/);
  assert.equal(correo.responderA, "hola@bicisur.es");
  const codigo = ultimoCodigo("lucia@ejemplo.es");
  // Un correo que no es de nadie recibe la misma respuesta (y su código, porque entrar con él es darse de alta).
  assert.deepEqual((await anonimo.post(C() + "/login-code", { email: "nadie@ejemplo.es" })).datos, { sent: true, minutes: 10 });
  const malo = codigo === "000000" ? "111111" : "000000";
  let x = await anonimo.post(C() + "/login", { email: "lucia@ejemplo.es", code: malo });
  assert.deepEqual([x.status, x.datos.detail], [401, "Ese código no es el que te hemos mandado."]);
  const entrada = await ok(anonimo.post(C() + "/login", { email: "LUCIA@ejemplo.es", code: codigo }));
  assert.match(entrada.token, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(entrada.customer, { email: "lucia@ejemplo.es", firstName: null, lastName: null, phone: null, hasPassword: false }, "entrar con el código la da de alta");
  x = await anonimo.post(C() + "/login", { email: "lucia@ejemplo.es", code: codigo });
  assert.equal(x.status, 401, "el código solo vale una vez");
  // Cinco fallos anulan el código, aunque luego se acierte.
  await e.olvidarTopes();
  await ok(anonimo.post(C() + "/login-code", { email: "lucia@ejemplo.es" }));
  const otro = ultimoCodigo("lucia@ejemplo.es");
  for (let i = 0; i < 5; i++) { await e.olvidarTopes(); x = await anonimo.post(C() + "/login", { email: "lucia@ejemplo.es", code: otro === "000000" ? "111111" : "000000" }); }
  assert.equal(x.datos.detail, "Demasiados intentos con ese código. Pide otro.");
  assert.equal((await anonimo.post(C() + "/login", { email: "lucia@ejemplo.es", code: otro })).status, 401);
  // Pedir otro deja sin valor el anterior.
  await ok(anonimo.post(C() + "/login-code", { email: "pepe@ejemplo.es" }));
  const primero = ultimoCodigo("pepe@ejemplo.es");
  await ok(anonimo.post(C() + "/login-code", { email: "pepe@ejemplo.es" }));
  if (primero !== ultimoCodigo("pepe@ejemplo.es")) assert.equal((await anonimo.post(C() + "/login", { email: "pepe@ejemplo.es", code: primero })).status, 401);
  // En la base de datos no está el código, solo su huella.
  const fila = (await e.raiz.query("SELECT code_hash FROM customer_login_codes WHERE email = 'pepe@ejemplo.es' ORDER BY created_at DESC LIMIT 1")).rows[0];
  assert.ok(!fila.code_hash.includes(ultimoCodigo("pepe@ejemplo.es")));
  // Más de cinco códigos en una hora: la respuesta es igual, pero no sale otro correo.
  for (let i = 0; i < 4; i++) { await e.olvidarTopes(); await ok(anonimo.post(C() + "/login-code", { email: "pepe@ejemplo.es" })); }
  const antes = e.correos.length;
  await e.olvidarTopes();
  assert.equal((await anonimo.post(C() + "/login-code", { email: "pepe@ejemplo.es" })).status, 202);
  assert.equal(e.correos.length, antes);
});

test("sus datos y su contraseña: con ella también se entra; cambiarla cierra las demás sesiones; sin sesión no se ve nada", async () => {
  const { token } = await entrarConCodigo("marta@ejemplo.es");
  assert.equal((await anonimo.get(C() + "/me")).status, 401);
  assert.equal((await anonimo.get(C() + "/me", con("x".repeat(43)))).status, 401);
  let yo = await ok(anonimo.patch(C() + "/me", { firstName: "Marta", lastName: "Ruiz", phone: "600 111 222" }, con(token)));
  assert.deepEqual([yo.firstName, yo.lastName, yo.phone, yo.hasPassword], ["Marta", "Ruiz", "600 111 222", false]);
  let r = await anonimo.post(C() + "/me/password", { password: "corta" }, con(token));
  assert.equal(r.status, 422);
  yo = await ok(anonimo.post(C() + "/me/password", { password: "una frase larga de verdad" }, con(token)));
  assert.equal(yo.hasPassword, true);
  await e.olvidarTopes();
  const otra = await ok(anonimo.post(C() + "/login", { email: "Marta@ejemplo.es", password: "una frase larga de verdad" }));
  r = await anonimo.post(C() + "/login", { email: "marta@ejemplo.es", password: "no es esta" });
  const nadie = await anonimo.post(C() + "/login", { email: "nadie-nunca@ejemplo.es", password: "no es esta" });
  assert.deepEqual([r.status, r.datos.detail], [401, nadie.datos.detail], "mismo mensaje exista o no la cuenta");
  r = await anonimo.post(C() + "/me/password", { password: "otra frase larga distinta" }, con(otra.token));
  assert.deepEqual([r.status, r.datos.errors[0].field], [422, "currentPassword"], "para cambiarla hay que dar la de ahora");
  await ok(anonimo.post(C() + "/me/password", { password: "otra frase larga distinta", currentPassword: "una frase larga de verdad" }, con(otra.token)));
  assert.equal((await anonimo.get(C() + "/me", con(token))).status, 401, "las demás sesiones se cierran");
  assert.equal((await anonimo.get(C() + "/me", con(otra.token))).status, 200);
  assert.equal((await anonimo.post(C() + "/logout", undefined, con(otra.token))).status, 204);
  assert.equal((await anonimo.get(C() + "/me", con(otra.token))).status, 401, "al salir, la sesión deja de valer");
});

test("sus pedidos y sus descargas: solo los suyos, y un enlace para descargar que cuenta", async () => {
  await e.olvidarTopes();
  const carrito = (await ok(anonimo.post(d.E + "/carts"))).token;
  await ok(anonimo.post(`${d.E}/carts/${carrito}/items`, { variantId: d.guia }));
  const compra = await anonimo.post(`${d.E}/carts/${carrito}/checkout`, { email: "rosa@ejemplo.es", paymentMethodId: d.transferencia });
  assert.equal(compra.status, 201, compra.texto);
  const { token } = await entrarConCodigo("rosa@ejemplo.es");
  let pedidos = (await ok(anonimo.get(C() + "/me/orders", con(token)))).data;
  assert.deepEqual(pedidos.map((p) => [p.name, p.total, p.paymentStatus, p.units]), [[compra.datos.order.name, "9.90", "unpaid", 1]]);
  const uno = await ok(anonimo.get(`${C()}/me/orders/${pedidos[0].number}`, con(token)));
  assert.equal(uno.items[0].title, "Guía de puertos");
  assert.deepEqual((await ok(anonimo.get(C() + "/me/downloads", con(token)))).data, [], "sin cobrar no hay descarga");
  // Cobrado en el panel, aparece la descarga.
  const id = (await ok(a.nav.get(d.T + "/orders"))).data[0].id;
  const pago = (await ok(a.nav.get(`${d.T}/orders/${id}`))).payments[0].id;
  await ok(a.nav.post(`${d.T}/payments/${pago}/capture`));
  const descargas = (await ok(anonimo.get(C() + "/me/downloads", con(token)))).data;
  assert.deepEqual(descargas.map((x) => [x.title, x.order, x.downloads, x.downloadLimit, x.status]), [["Guía de puertos", compra.datos.order.name, 0, 2, "active"]]);
  const { url } = await ok(anonimo.post(`${C()}/me/downloads/${descargas[0].id}/link`, undefined, con(token)));
  const bajada = await anonimo.bytes(url.replace("http://localhost:3000/api/v1", ""));
  assert.deepEqual([bajada.status, bajada.cuerpo.equals(pdf)], [200, true]);
  assert.equal((await ok(anonimo.get(C() + "/me/downloads", con(token)))).data[0].downloads, 1, "la descarga cuenta");
  // Otro cliente no ve ni descarga lo de Rosa.
  const ajeno = (await entrarConCodigo("otro@ejemplo.es")).token;
  assert.deepEqual((await ok(anonimo.get(C() + "/me/orders", con(ajeno)))).data, []);
  assert.equal((await anonimo.get(`${C()}/me/orders/${pedidos[0].number}`, con(ajeno))).status, 404);
  assert.equal((await anonimo.post(`${C()}/me/downloads/${descargas[0].id}/link`, undefined, con(ajeno))).status, 404);
  // La sesión es de una tienda: en otra no vale.
  const otraTienda = (await crear(a.nav, "/stores", { name: "Segunda", kind: "physical" })).id;
  assert.equal((await anonimo.get(`/storefront/${otraTienda}/customers/me`, con(token))).status, 404, "otra tienda sin publicar no existe");
  pedidos = (await ok(anonimo.get(C() + "/me/orders", con(token)))).data;
  assert.equal(pedidos[0].paymentStatus, "paid");
});
