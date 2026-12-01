// El aspecto de cada tienda: elegir plantilla, guardar varios temas, activar uno y lo que ve el público. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, entrarComo, Navegador, organizacionConPropietario } from "./_ayuda.mjs";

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
  d.T = `/stores/${d.tienda}`;
  // Lo justo para publicarla.
  const p = await crear(a.nav, d.T + "/products", { title: "Camisa de lino", variant: { sku: "CAM-1", trackInventory: false, price: { amount: "59" } } });
  await ok(a.nav.patch(`${d.T}/products/${p.id}`, { status: "active" }));
  const transferencia = (await a.nav.get(d.T + "/payment-methods")).datos.data.find((f) => f.provider === "transferencia");
  await ok(a.nav.patch(`${d.T}/payment-methods/${transferencia.id}`, { isEnabled: true }));
  await ok(a.nav.patch("/organizations/current", { billing: { legalName: "Lino Sur, S. L.", taxId: "B12345674", line1: "Calle Real, 1", postalCode: "41001", city: "Sevilla", country: "ES" } }));
  await ok(a.nav.patch(d.T + "/settings", { branding: { supportEmail: "hola@linosur.es" } }));
  await ok(a.nav.post(d.T + "/publish"));
});
after(() => e.cerrar());

test("se pueden elegir ocho plantillas; una tienda sin temas se ve con la de partida", async () => {
  const r = await a.nav.get("/templates");
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(r.datos.data.map((p) => p.key), ["lujo-sereno", "vende-rapido", "gran-catalogo", "moda-editorial", "imagen-y-movimiento", "belleza", "tecnologia", "alegre-y-de-barrio"]);
  assert.ok(r.datos.data.every((p) => p.name && p.description));
  assert.equal((await anonimo.get("/templates")).status, 401, "sin entrar no se ven");
  assert.deepEqual((await a.nav.get(d.T + "/themes")).datos, { data: [], activeTemplate: "lujo-sereno" });
  assert.deepEqual((await anonimo.get(`/storefront/${d.tienda}`)).datos.theme, { template: "lujo-sereno", tokens: {} });
});

test("crear, activar y borrar temas: solo uno activo, y es el que ve el público", async () => {
  let r = await a.nav.post(d.T + "/themes", { templateKey: "no-existe" });
  assert.deepEqual([r.status, r.datos.errors[0]], [422, { field: "templateKey", message: "Esa plantilla no existe" }]);
  const moda = await crear(a.nav, d.T + "/themes", { templateKey: "moda-editorial" });
  assert.deepEqual([moda.name, moda.templateName, moda.isActive], ["Moda editorial", "Moda editorial", false]);
  const barrio = await crear(a.nav, d.T + "/themes", { templateKey: "alegre-y-de-barrio", name: "Navidad" });
  assert.equal((await anonimo.get(`/storefront/${d.tienda}`)).datos.theme.template, "lujo-sereno", "crear no cambia lo que ve el público");
  r = await a.nav.post(`${d.T}/themes/${moda.id}/activate`);
  assert.deepEqual([r.status, r.datos.isActive], [200, true]);
  assert.equal((await anonimo.get(`/storefront/${d.tienda}`)).datos.theme.template, "moda-editorial");
  await ok(a.nav.post(`${d.T}/themes/${barrio.id}/activate`));
  const lista = (await a.nav.get(d.T + "/themes")).datos;
  assert.deepEqual([lista.activeTemplate, lista.data.map((t) => [t.name, t.isActive])], ["alegre-y-de-barrio", [["Navidad", true], ["Moda editorial", false]]]);
  assert.equal((await anonimo.get(`/storefront/${d.tienda}`)).datos.theme.template, "alegre-y-de-barrio");
  // El activo no se borra; otro sí.
  r = await a.nav.borrar(`${d.T}/themes/${barrio.id}`);
  assert.equal(r.status, 409);
  assert.equal((await a.nav.borrar(`${d.T}/themes/${moda.id}`)).status, 204);
  assert.equal((await a.nav.get(`${d.T}/themes/${moda.id}`)).status, 404);
  r = await a.nav.patch(`${d.T}/themes/${barrio.id}`, { name: "  " });
  assert.equal(r.status, 422);
  assert.equal((await ok(a.nav.patch(`${d.T}/themes/${barrio.id}`, { name: "Barrio de invierno" }))).name, "Barrio de invierno");
  const sucesos = await e.raiz.query("SELECT count(*)::int AS n FROM domain_events WHERE store_id = $1 AND type = 'theme.activated'", [d.tienda]);
  assert.equal(sucesos.rows[0].n, 2);
});

test("la base de datos no deja dos temas activos en la misma tienda ni una plantilla con un nombre raro", async () => {
  const org = (await e.raiz.query("SELECT organization_id FROM stores WHERE id = $1", [d.tienda])).rows[0].organization_id;
  await assert.rejects(e.raiz.query("INSERT INTO themes (organization_id, store_id, name, template_key, is_active) VALUES ($1, $2, 'Otro', 'belleza', true)", [org, d.tienda]), /themes_un_tema_activo/);
  await assert.rejects(e.raiz.query("INSERT INTO themes (organization_id, store_id, name, template_key) VALUES ($1, $2, 'Raro', '../malo')", [org, d.tienda]), /themes_template_key_check/);
});

test("quien solo puede ver tiendas no cambia el aspecto, y otra organización no ve nada", async () => {
  const rol = await crear(a.nav, "/roles", { name: "Solo mira", permissions: ["tiendas.ver"] });
  const inv = await crear(a.nav, "/invitations", { email: "mira@linosur.es", roleId: rol.id });
  await e.olvidarTopes();
  await new Navegador(e.base).post(`/auth/invitations/${inv.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Marta Gil", password: "una frase larga para entrar" });
  const mira = await entrarComo(e, "mira@linosur.es", "una frase larga para entrar");
  assert.equal((await mira.get(d.T + "/themes")).status, 200);
  assert.equal((await mira.post(d.T + "/themes", { templateKey: "belleza" })).status, 403);
  assert.equal((await b.nav.get(d.T + "/themes")).status, 404);
  assert.equal((await b.nav.post(d.T + "/themes", { templateKey: "belleza" })).status, 404);
});
