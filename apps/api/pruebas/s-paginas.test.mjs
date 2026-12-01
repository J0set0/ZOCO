// Las páginas propias de cada tienda: crear, guardar versiones, publicar, volver a una versión anterior y lo que ve el público.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario } from "./_ayuda.mjs";

let e, a, b, anonimo;
const d = {};
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const texto = (t, titulo) => ({ type: "texto", props: { ...(titulo ? { titulo } : {}), texto: t } });

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Lino Sur");
  b = await organizacionConPropietario(e, "Otra");
  anonimo = new Navegador(e.base);
  d.tienda = (await crear(a.nav, "/stores", { name: "Lino Sur", kind: "physical", shipping: { price: "4,95" } })).id;
  d.T = `/stores/${d.tienda}`; d.E = `/storefront/${d.tienda}`;
  const p = await crear(a.nav, d.T + "/products", { title: "Camisa de lino", variant: { sku: "CAM-1", trackInventory: false, price: { amount: "59" } } });
  await ok(a.nav.patch(`${d.T}/products/${p.id}`, { status: "active" }));
  const transferencia = (await a.nav.get(d.T + "/payment-methods")).datos.data.find((f) => f.provider === "transferencia");
  await ok(a.nav.patch(`${d.T}/payment-methods/${transferencia.id}`, { isEnabled: true }));
  await ok(a.nav.patch("/organizations/current", { billing: { legalName: "Lino Sur, S. L.", taxId: "B12345674", line1: "Calle Real, 1", postalCode: "41001", city: "Sevilla", country: "ES" } }));
  await ok(a.nav.patch(d.T + "/settings", { branding: { supportEmail: "hola@linosur.es" } }));
  await ok(a.nav.post(d.T + "/publish"));
});
after(() => e.cerrar());

test("crear una página le da una dirección a partir del título, sin repetirla, y nace en borrador sin que el público la vea", async () => {
  const p = await crear(a.nav, d.T + "/pages", { title: "Envíos y devoluciones" });
  assert.deepEqual([p.slug, p.status, p.version, p.content, p.publishedVersion], ["envios-y-devoluciones", "draft", 1, { sections: [] }, null]);
  const otra = await crear(a.nav, d.T + "/pages", { title: "Envíos y Devoluciones!" });
  assert.equal(otra.slug, "envios-y-devoluciones-2");
  let r = await a.nav.post(d.T + "/pages", { title: "Otra", slug: "envios-y-devoluciones" });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Ya hay otra página con esa dirección"]);
  r = await a.nav.post(d.T + "/pages", { title: "Mala", slug: "¡¡!!" });
  assert.deepEqual([r.status, r.datos.errors[0].field], [422, "slug"], "una dirección sin letras ni números no vale");
  r = await a.nav.post(d.T + "/pages", { title: "Escrita a mano", slug: "Quiénes Somos!" });
  assert.deepEqual([r.status, r.datos.slug], [201, "quienes-somos"], "la dirección escrita a mano se limpia sola");
  assert.equal((await a.nav.borrar(`${d.T}/pages/${r.datos.id}`)).status, 204);
  assert.equal((await anonimo.get(`${d.E}/pages/envios-y-devoluciones`)).status, 404);
  assert.equal((await a.nav.borrar(`${d.T}/pages/${otra.id}`)).status, 204);
  assert.deepEqual((await a.nav.get(d.T + "/pages")).datos.data.map((x) => x.title), ["Envíos y devoluciones"]);
  d.pagina = p.id;
});

test("guardar crea versiones; publicar enseña la última; los cambios no se ven hasta volver a publicar; se puede recuperar una anterior", async () => {
  const P = `${d.T}/pages/${d.pagina}`;
  let r = await a.nav.patch(P, { status: "published" });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "La página está vacía: escribe algo antes de publicarla"]);
  r = await a.nav.post(P + "/versions", { content: { sections: [texto("Enviamos en 24 horas.", "Plazos"), texto("   ")] } });
  assert.equal(r.status, 201, r.texto);
  assert.equal(r.datos.version, 2);
  r = await a.nav.patch(P, { status: "published" });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Hay algún bloque sin texto: escríbelo o quítalo antes de publicar"]);
  r = await a.nav.post(P + "/versions", { content: { sections: [texto("Enviamos en 24 horas.", "Plazos"), texto("Tienes 30 días para devolverlo.\n\n- Sin gastos\n- Con la etiqueta", "Devoluciones")] }, note: "Primera de verdad" });
  const bloques = r.datos.content.sections;
  assert.ok(bloques.every((x) => /^bloque-/.test(x.id)), "cada bloque recibe su identificador");
  r = await ok(a.nav.patch(P, { status: "published", seoDescription: "Plazos y devoluciones de Lino Sur" }));
  assert.deepEqual([r.status, r.publishedVersion, r.hasUnpublishedChanges], ["published", 3, false]);
  let publica = await anonimo.get(`${d.E}/pages/envios-y-devoluciones`);
  assert.equal(publica.status, 200, publica.texto);
  assert.deepEqual([publica.datos.title, publica.datos.seo.description, publica.datos.content.sections.map((x) => x.props.titulo)], ["Envíos y devoluciones", "Plazos y devoluciones de Lino Sur", ["Plazos", "Devoluciones"]]);
  assert.deepEqual((await anonimo.get(d.E)).datos.pages, [{ title: "Envíos y devoluciones", slug: "envios-y-devoluciones" }], "sale en el pie");
  // Guardar sin cambios no crea versión; con cambios, el público sigue viendo la publicada.
  r = await ok(a.nav.post(P + "/versions", { content: { sections: bloques } }));
  assert.equal(r.version, 3);
  r = await ok(a.nav.post(P + "/versions", { content: { sections: [{ ...bloques[0], props: { titulo: "Plazos", texto: "Enviamos en 48 horas." } }, bloques[1]] } }));
  assert.deepEqual([r.version, r.hasUnpublishedChanges], [4, true]);
  publica = await anonimo.get(`${d.E}/pages/envios-y-devoluciones`);
  assert.equal(publica.datos.content.sections[0].props.texto, "Enviamos en 24 horas.");
  // Las versiones, de la más nueva a la más vieja, con la publicada marcada; recuperar la 3 crea la 5 con su contenido.
  const versiones = (await a.nav.get(P + "/versions")).datos.data;
  assert.deepEqual(versiones.map((v) => [v.version, v.published, v.note]), [[4, false, null], [3, true, "Primera de verdad"], [2, false, null], [1, false, "Página creada"]]);
  r = await ok(a.nav.post(`${P}/versions/${versiones[1].id}/restore`));
  assert.deepEqual([r.version, r.content.sections[0].props.texto, r.hasUnpublishedChanges], [5, "Enviamos en 24 horas.", false], "recuperar lo publicado no deja cambios pendientes");
  assert.equal((await a.nav.get(P + "/versions")).datos.data[0].note, "Recuperada la versión 3");
  // Retirar la quita del público y del pie.
  await ok(a.nav.patch(P, { status: "draft" }));
  assert.equal((await anonimo.get(`${d.E}/pages/envios-y-devoluciones`)).status, 404);
  assert.deepEqual((await anonimo.get(d.E)).datos.pages, []);
});

test("las versiones no se pueden cambiar ni borrar en la base de datos, y otra organización no ve las páginas", async () => {
  await assert.rejects(e.raiz.query("SET ROLE zoco_app; UPDATE page_versions SET note = 'x'"), /permission denied|permiso denegado/);
  await e.raiz.query("RESET ROLE");
  assert.equal((await b.nav.get(`${d.T}/pages`)).status, 404);
  assert.equal((await b.nav.get(`${d.T}/pages/${d.pagina}`)).status, 404);
  const r = await a.nav.post(`${d.T}/pages/${d.pagina}/versions`, { content: { sections: [{ type: "script", props: { texto: "<script>" } }] } });
  assert.equal(r.status, 422, "solo bloques conocidos");
});
