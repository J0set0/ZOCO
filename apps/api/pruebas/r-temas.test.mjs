// El aspecto de cada tienda: elegir plantilla, guardar varios temas, activar uno y lo que ve el público. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, entrarComo, Navegador, organizacionConPropietario } from "./_ayuda.mjs";

let e, a, b, anonimo;
const d = {};
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const png = (ancho, alto) => { const b = Buffer.alloc(2033, 7); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(b, 0); b.writeUInt32BE(ancho, 16); b.writeUInt32BE(alto, 20); return b; };
const subir = async (nav, T, nombre, bytes) => { const a = await crear(nav, T + "/assets", { name: nombre, kind: "image", byteSize: bytes.length }); assert.equal((await nav.subir(a.upload.url, bytes, "image/png")).status, 200); return a.id; };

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
  // Cada plantilla dice cómo es su portada y sus colores y letras: de ahí parte el constructor visual.
  assert.deepEqual(r.datos.data[0].home, { boton: "Ver la colección", destacados: "Lo más querido", cantidad: 4, categorias: 3 });
  assert.deepEqual(r.datos.data[0].style, { fondo: "#F5F1EA", texto: "#221E1A", acento: "#8A5A3B", titulos: "Cormorant Garamond", letra: "Jost", boton: { fondo: "#221E1A", texto: "#FBF8F3", radio: 0, mayusculas: true } });
  assert.ok(r.datos.data.every((p) => p.home.boton && p.home.destacados && /^#[0-9A-F]{6}$/.test(p.style.fondo) && p.style.titulos && p.style.letra
    && /^#[0-9A-F]{6}$/.test(p.style.boton.fondo) && /^#[0-9A-F]{6}$/.test(p.style.boton.texto) && p.style.boton.radio >= 0 && typeof p.style.boton.mayusculas === "boolean"));
  assert.equal((await anonimo.get("/templates")).status, 401, "sin entrar no se ven");
  assert.deepEqual((await a.nav.get(d.T + "/themes")).datos, { data: [], activeTemplate: "lujo-sereno" });
  assert.deepEqual((await anonimo.get(`/storefront/${d.tienda}`)).datos.theme, { template: "lujo-sereno", tokens: {}, images: { logo: null, hero: null, all: {} }, draft: false, previewing: null });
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

test("ajustar el tema: logo, foto y textos de portada, presentación, color y aviso; las fotos se ven en público y no se pueden borrar mientras se usan", async () => {
  const tema = (await a.nav.get(d.T + "/themes")).datos.data.find((t) => t.isActive);
  const logo = await subir(a.nav, d.T, "logo.png", png(400, 120)), portada = await subir(a.nav, d.T, "portada.png", png(1600, 1000));
  let r = await a.nav.patch(`${d.T}/themes/${tema.id}`, { designTokens: { acento: "#FFE14D", logo: "00000000-0000-4000-8000-000000000000", portada: { foto: "no-es" } } });
  assert.deepEqual([r.status, r.datos.errors.map((x) => x.field).sort()], [422, ["designTokens.portada.foto"]], "primero la forma");
  r = await a.nav.patch(`${d.T}/themes/${tema.id}`, { designTokens: { acento: "#FFE14D", logo: "00000000-0000-4000-8000-000000000000" } });
  assert.deepEqual([r.status, r.datos.errors.map((x) => x.field).sort()], [422, ["designTokens.acento", "designTokens.logo"]], "después, que se lea y que la foto sea de la tienda");
  r = await a.nav.patch(`${d.T}/themes/${tema.id}`, { designTokens: { cualquierCosa: true } });
  assert.equal(r.status, 422, "solo se ajusta lo que está previsto");
  r = await a.nav.patch(`${d.T}/themes/${tema.id}`, { designTokens: { acento: "#1f5c4a", logo, intro: "  Lino lavado, cosido en Sevilla.  ", anuncio: false, portada: { titular: "Verano de lino", boton: "", foto: portada } } });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(r.datos.designTokens, { acento: "#1F5C4A", logo, intro: "Lino lavado, cosido en Sevilla.", anuncio: false, portada: { titular: "Verano de lino", foto: portada } }, "lo vacío no se guarda");
  const publica = (await anonimo.get(`/storefront/${d.tienda}`)).datos.theme;
  assert.deepEqual([publica.tokens.portada.titular, publica.images.logo.url, publica.images.logo.width, publica.images.hero.height], ["Verano de lino", `/api/v1/storefront/${d.tienda}/images/${logo}`, 400, 1000]);
  assert.equal((await anonimo.bytes(`/storefront/${d.tienda}/images/${logo}`)).status, 200, "el logo se ve sin entrar");
  const otra = await subir(a.nav, d.T, "otra.png", png(10, 10));
  assert.equal((await anonimo.bytes(`/storefront/${d.tienda}/images/${otra}`)).status, 404, "una foto que no usa nada no se ve");
  r = await a.nav.borrar(`${d.T}/assets/${portada}`);
  assert.deepEqual([r.status, r.datos.title], [409, "Esta foto se está usando"]);
  // Quitar el ajuste la deja libre.
  await ok(a.nav.patch(`${d.T}/themes/${tema.id}`, { designTokens: { logo } }));
  assert.equal((await anonimo.bytes(`/storefront/${d.tienda}/images/${portada}`)).status, 404);
  assert.equal((await a.nav.borrar(`${d.T}/assets/${portada}`)).status, 204);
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
