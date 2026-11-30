// Los clientes de cada tienda: datos, direcciones, grupos, permisos, exportar y derecho al olvido. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario, entrarComo, rolDeSistema } from "./_ayuda.mjs";

let e, a, b;
const d = {};
const CLAVE = "una frase larga para entrar";
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const nombres = (r) => r.datos.data.map((x) => x.name);
const CASA = { name: "Lucía Ortega Ruiz", line1: "Calle Real, 12, 2.º B", city: "La Solana", region: "Ciudad Real", postalCode: "13240", country: "es", phone: "926 000 111" };

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
  d.tienda = (await crear(a.nav, "/stores", { name: "Bici Sur", kind: "physical" })).id;
  d.otra = (await crear(a.nav, "/stores", { name: "Plantillas Cuadra", kind: "digital" })).id;
  d.deB = (await crear(b.nav, "/stores", { name: "Azahar", kind: "physical" })).id;
  d.T = `/stores/${d.tienda}`;
});
after(() => e.cerrar());

test("un cliente se da de alta con su correo; el mismo correo no se repite en la tienda, pero sí cabe en otra", async () => {
  assert.deepEqual((await a.nav.get(d.T + "/customers")).datos, { data: [], nextCursor: null });
  let r = await a.nav.post(d.T + "/customers", { email: " Lucia.Ortega@Ejemplo.es ", firstName: "Lucía", lastName: "Ortega Ruiz", phone: "+34 600 111 222", locale: "es", notes: "Prefiere que la llamen por la tarde.", marketingEmail: true });
  assert.equal(r.status, 201, r.texto);
  d.lucia = r.datos.id;
  assert.deepEqual([r.datos.email, r.datos.name, r.datos.phone, r.datos.addresses, r.datos.segments, r.datos.consents, r.datos.orders, r.datos.anonymizedAt],
    ["lucia.ortega@ejemplo.es", "Lucía Ortega Ruiz", "+34 600 111 222", [], [], { marketing_email: true }, 0, null]);
  assert.ok(!/password/i.test(r.texto), "la contraseña del cliente nunca sale");
  r = await a.nav.post(d.T + "/customers", { email: "LUCIA.ortega@ejemplo.es" });
  assert.equal(r.status, 422);
  assert.equal(r.datos.errors[0].message, "Ya hay un cliente con ese correo en esta tienda");
  assert.equal((await a.nav.post(`/stores/${d.otra}/customers`, { email: "lucia.ortega@ejemplo.es" })).status, 201, "cada tienda guarda sus clientes por separado");
  r = await crear(a.nav, d.T + "/customers", { email: "solo-correo@ejemplo.es" });
  assert.deepEqual([r.name, r.consents], ["solo-correo@ejemplo.es", {}], "sin nombre se enseña el correo, y sin permiso no se le escribe");
  d.solo = r.id;
  for (const malo of [{ email: "no-es-correo" }, { email: "x@ejemplo.es", phone: "abc" }, { email: "x@ejemplo.es", locale: "castellano" }, { firstName: "Sin correo" }, { email: "x@ejemplo.es", segmentIds: ["00000000-0000-4000-8000-000000000000"] }])
    assert.equal((await a.nav.post(d.T + "/customers", malo)).status, 422, JSON.stringify(malo));
  r = await a.nav.patch(`${d.T}/customers/${d.solo}`, { firstName: "Andrés", lastName: "Peña", email: "lucia.ortega@ejemplo.es" });
  assert.equal(r.status, 422, "al cambiar tampoco puede coger el correo de otro");
  r = await a.nav.patch(`${d.T}/customers/${d.solo}`, { firstName: "Andrés", lastName: "Peña", phone: null });
  assert.deepEqual([r.status, r.datos.name, r.datos.phone], [200, "Andrés Peña", null]);
  assert.equal((await a.nav.patch(`${d.T}/customers/${d.solo}`, {})).status, 422);
});

test("la lista busca por nombre, correo o teléfono, va por páginas y dice quién acepta correos", async () => {
  for (let i = 1; i <= 3; i++) await crear(a.nav, d.T + "/customers", { email: `cliente${i}@ejemplo.es`, firstName: "Cliente", lastName: `Número ${i}` });
  let r = await a.nav.get(d.T + "/customers");
  assert.deepEqual(nombres(r), ["Cliente Número 3", "Cliente Número 2", "Cliente Número 1", "Andrés Peña", "Lucía Ortega Ruiz"], "los últimos, primero");
  assert.deepEqual(r.datos.data.map((c) => c.marketingEmail), [false, false, false, false, true]);
  assert.ok(!("notes" in r.datos.data[0]), "la lista no carga con las notas");
  assert.deepEqual(nombres(await a.nav.get(d.T + "/customers?q=ortega")), ["Lucía Ortega Ruiz"]);
  assert.deepEqual(nombres(await a.nav.get(d.T + "/customers?q=LUCIA.ORTEGA@")), ["Lucía Ortega Ruiz"]);
  assert.deepEqual(nombres(await a.nav.get(d.T + "/customers?q=600 111")), ["Lucía Ortega Ruiz"]);
  r = await a.nav.get(d.T + "/customers?limit=2");
  assert.deepEqual(nombres(await a.nav.get(`${d.T}/customers?limit=2&cursor=${r.datos.nextCursor}`)), ["Cliente Número 1", "Andrés Peña"]);
});

test("las direcciones: la primera es la habitual, y solo hay una habitual de envío y una de facturación", async () => {
  const D = `${d.T}/customers/${d.lucia}/addresses`;
  let r = await a.nav.post(D, CASA);
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.country, r.datos.countryName, r.datos.isDefaultShipping, r.datos.isDefaultBilling], ["ES", "España", true, true]);
  d.casa = r.datos.id;
  r = await a.nav.post(D, { name: "Bici Sur, S. L.", company: "Bici Sur, S. L.", taxId: "B13000000", line1: "Polígono Industrial, nave 4", city: "Valdepeñas", postalCode: "13300", country: "ES", isDefaultBilling: true });
  assert.deepEqual([r.datos.isDefaultShipping, r.datos.isDefaultBilling], [false, true]);
  d.empresa = r.datos.id;
  r = await a.nav.get(D);
  assert.deepEqual(r.datos.data.map((x) => [x.city, x.isDefaultShipping, x.isDefaultBilling]), [["La Solana", true, false], ["Valdepeñas", false, true]]);
  r = await a.nav.patch(`${D}/${d.empresa}`, { isDefaultShipping: true, line2: "Preguntar por recepción" });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual((await a.nav.get(D)).datos.data.map((x) => [x.isDefaultShipping, x.isDefaultBilling]), [[false, false], [true, true]]);
  for (const [malo, campo] of [[{ ...CASA, postalCode: "1324" }, "postalCode"], [{ ...CASA, postalCode: "99000" }, "postalCode"], [{ ...CASA, country: "XX" }, "country"], [{ ...CASA, line1: "" }, "line1"], [{ ...CASA, phone: "llámame" }, "phone"]]) {
    r = await a.nav.post(D, malo);
    assert.equal(r.status, 422, JSON.stringify(malo));
    assert.equal(r.datos.errors[0].field, campo);
  }
  assert.equal((await a.nav.post(D, { ...CASA, country: "PT", postalCode: "1000-205", city: "Lisboa" })).status, 201, "fuera de España el código postal es libre");
  r = await a.nav.patch(`${D}/${d.casa}`, { postalCode: "abc" });
  assert.equal(r.status, 422, "al cambiar solo el código postal se comprueba con el país que ya tenía");
  assert.equal(r.datos.errors[0].field, "postalCode");
  assert.equal((await a.nav.patch(`${D}/${d.casa}`, { country: "FR", postalCode: "75001", city: "París" })).status, 200);
  assert.equal((await a.nav.patch(`${D}/${d.casa}`, { country: "ES" })).status, 422, "al volver a España, el código postal francés que tenía ya no vale");
  assert.equal((await a.nav.patch(`${D}/${d.casa}`, { country: "ES", postalCode: "13240", city: "La Solana" })).status, 200);
  assert.equal((await a.nav.borrar(`${D}/${d.casa}`)).status, 204);
  assert.equal((await a.nav.borrar(`${D}/${d.casa}`)).status, 404);
  assert.equal((await a.nav.patch(`${d.T}/customers/${d.solo}/addresses/${d.empresa}`, { city: "Truco" })).status, 404, "la dirección de un cliente no se toca desde otro");
  assert.equal((await a.nav.get(`${d.T}/customers/${d.lucia}`)).datos.addresses.length, 2);
});

test("los permisos se apuntan uno detrás de otro y no se pueden cambiar: vale el último de cada finalidad", async () => {
  const P = `${d.T}/customers/${d.lucia}/consents`;
  let r = await a.nav.post(P, { purpose: "marketing_email", granted: false });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.purpose, r.datos.granted, r.datos.source], ["marketing_email", false, "panel"]);
  await a.nav.post(P, { purpose: "marketing_sms", granted: true, source: "llamada", policyVersion: "2026-11" });
  await a.nav.post(P, { purpose: "marketing_email", granted: true });
  await a.nav.post(P, { purpose: "marketing_email", granted: false });
  r = await a.nav.get(P);
  assert.deepEqual(r.datos.current, { marketing_email: false, marketing_sms: true });
  assert.deepEqual(r.datos.history.map((p) => [p.purpose, p.granted, p.source]), [["marketing_email", false, "panel"], ["marketing_email", true, "panel"], ["marketing_sms", true, "llamada"], ["marketing_email", false, "panel"], ["marketing_email", true, "panel"]]);
  assert.equal((await a.nav.get(d.T + "/customers?q=ortega")).datos.data[0].marketingEmail, false);
  for (const malo of [{ purpose: "publicidad", granted: true }, { purpose: "marketing_email" }, { purpose: "marketing_email", granted: "sí" }]) assert.equal((await a.nav.post(P, malo)).status, 422, JSON.stringify(malo));
  // La aplicación no puede cambiar ni borrar un permiso apuntado: la base de datos no le deja.
  const app = new (await import("pg")).default.Client({ connectionString: e.urlApp });
  await app.connect();
  try {
    for (const orden of ["UPDATE customer_consents SET granted = true", "DELETE FROM customer_consents"]) {
      await app.query("BEGIN"); await app.query("SELECT set_config('app.organization_id', $1, true)", [a.org]);
      await assert.rejects(app.query(orden), /permission denied/);
      await app.query("ROLLBACK");
    }
  } finally { await app.end(); }
});

test("los grupos reúnen clientes a mano; borrar un grupo no borra a nadie", async () => {
  let r = await a.nav.post(d.T + "/segments", { name: "Clientes del club" });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.name, r.datos.customers, r.datos.isDynamic], ["Clientes del club", 0, false]);
  d.club = r.datos.id;
  d.mayoristas = (await crear(a.nav, d.T + "/segments", { name: "Mayoristas" })).id;
  assert.equal((await a.nav.post(d.T + "/segments", { name: "clientes del CLUB" })).status, 422);
  assert.equal((await a.nav.patch(`${d.T}/segments/${d.mayoristas}`, { name: "Clientes del club" })).status, 422);
  r = await a.nav.patch(`${d.T}/customers/${d.lucia}`, { segmentIds: [d.club, d.mayoristas] });
  assert.deepEqual(r.datos.segments.map((g) => g.name), ["Clientes del club", "Mayoristas"]);
  await a.nav.patch(`${d.T}/customers/${d.solo}`, { segmentIds: [d.club] });
  assert.deepEqual((await a.nav.get(d.T + "/segments")).datos.data.map((g) => [g.name, g.customers]), [["Clientes del club", 2], ["Mayoristas", 1]]);
  assert.deepEqual(nombres(await a.nav.get(`${d.T}/customers?segmentId=${d.mayoristas}`)), ["Lucía Ortega Ruiz"]);
  const deOtraTienda = (await crear(a.nav, `/stores/${d.otra}/segments`, { name: "De otra tienda" })).id;
  assert.equal((await a.nav.patch(`${d.T}/customers/${d.lucia}`, { segmentIds: [deOtraTienda] })).status, 422, "un grupo de otra tienda no vale");
  assert.equal((await a.nav.borrar(`${d.T}/segments/${d.mayoristas}`)).status, 204);
  assert.deepEqual((await a.nav.get(`${d.T}/customers/${d.lucia}`)).datos.segments.map((g) => g.name), ["Clientes del club"]);
  assert.equal((await a.nav.get(`${d.T}/segments/${d.mayoristas}`)).status, 404);
});

test("el cliente puede llevarse todos sus datos, y pedir que se borren sin que se pierda el hueco de sus pedidos", async () => {
  let r = await a.nav.get(`${d.T}/customers/${d.lucia}/export`);
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.store.name, r.datos.customer.email, r.datos.customer.notes, r.datos.addresses.length, r.datos.segments, r.datos.consents.length, r.datos.orders],
    ["Bici Sur", "lucia.ortega@ejemplo.es", "Prefiere que la llamen por la tarde.", 2, ["Clientes del club"], 5, []]);
  const clave = { cabeceras: { "idempotency-key": "olvidar-a-lucia-0001" } };
  r = await a.nav.post(`${d.T}/customers/${d.lucia}/anonymize`, {}, clave);
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.email, r.datos.name, r.datos.firstName, r.datos.lastName, r.datos.phone, r.datos.notes, r.datos.addresses, r.datos.segments, r.datos.consents],
    [`borrado-${d.lucia}@cliente.invalid`, `borrado-${d.lucia}@cliente.invalid`, null, null, null, null, [], [], { marketing_email: false, marketing_sms: false }]);
  assert.ok(r.datos.anonymizedAt);
  assert.equal((await a.nav.post(`${d.T}/customers/${d.lucia}/anonymize`, {}, clave)).status, 200, "pedirlo dos veces no rompe nada");
  // En la base de datos no queda rastro de sus datos personales, salvo los permisos, que son la prueba de lo que aceptó.
  const fila = (await e.raiz.query("SELECT email, first_name, last_name, phone, notes, password_hash FROM customers WHERE id = $1", [d.lucia])).rows[0];
  assert.deepEqual(fila, { email: `borrado-${d.lucia}@cliente.invalid`, first_name: null, last_name: null, phone: null, notes: null, password_hash: null });
  assert.equal((await e.raiz.query("SELECT count(*)::int AS n FROM customer_addresses WHERE customer_id = $1", [d.lucia])).rows[0].n, 0);
  assert.ok(!JSON.stringify((await a.nav.get("/audit-logs?limit=100&action=cliente.")).datos).includes("ortega"), "el registro de actividad no guarda datos personales del cliente");
  // Ya no sale en la lista ni se puede cambiar; su correo queda libre por si vuelve.
  assert.ok(!nombres(await a.nav.get(d.T + "/customers?limit=100")).some((n) => n.includes("borrado")));
  for (const [metodo, ruta, cuerpo] of [["PATCH", "", { firstName: "Otra vez" }], ["POST", "/addresses", CASA], ["POST", "/consents", { purpose: "marketing_email", granted: true }]]) {
    r = await a.nav.pedir(metodo, `${d.T}/customers/${d.lucia}${ruta}`, cuerpo);
    assert.equal(r.status, 409, metodo + " " + ruta);
    assert.equal(r.datos.title, "Los datos de este cliente se borraron");
  }
  assert.equal((await a.nav.post(d.T + "/customers", { email: "lucia.ortega@ejemplo.es" })).status, 201);
  assert.deepEqual((await a.nav.get(d.T + "/segments")).datos.data.map((g) => [g.name, g.customers]), [["Clientes del club", 1]]);
});

test("otra organización no ve los clientes; quien solo lee no cambia ni exporta; en una tienda archivada no se toca nada", async () => {
  for (const [metodo, ruta, cuerpo] of [["GET", "/customers"], ["POST", "/customers", { email: "truco@ejemplo.es" }], ["GET", `/customers/${d.solo}`], ["PATCH", `/customers/${d.solo}`, { firstName: "Truco" }], ["GET", `/customers/${d.solo}/addresses`],
    ["GET", `/customers/${d.solo}/consents`], ["GET", `/customers/${d.solo}/export`], ["POST", `/customers/${d.solo}/anonymize`, {}], ["GET", "/segments"], ["DELETE", `/segments/${d.club}`]])
    assert.equal((await b.nav.pedir(metodo, d.T + ruta, cuerpo)).status, 404, metodo + " " + ruta);
  assert.equal((await b.nav.get(`/stores/${d.deB}/customers/${d.solo}`)).status, 404, "ni pidiéndolo desde su propia tienda");
  assert.equal((await a.nav.get(`/stores/${d.otra}/customers/${d.solo}`)).status, 404, "un cliente no se abre desde otra tienda de la misma organización");

  const i = await a.nav.post("/invitations", { email: "marta-clientes@ejemplo.es", roleId: await rolDeSistema(e, "lector") });
  await e.olvidarTopes();
  await new Navegador(e.base).post(`/auth/invitations/${i.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Marta", password: CLAVE });
  const marta = await entrarComo(e, "marta-clientes@ejemplo.es", CLAVE);
  for (const ruta of ["/customers", `/customers/${d.solo}`, `/customers/${d.solo}/addresses`, `/customers/${d.solo}/consents`, "/segments"]) assert.equal((await marta.get(d.T + ruta)).status, 200, ruta);
  for (const [metodo, ruta, cuerpo] of [["POST", "/customers", { email: "truco@ejemplo.es" }], ["PATCH", `/customers/${d.solo}`, { firstName: "Truco" }], ["POST", `/customers/${d.solo}/addresses`, CASA], ["POST", `/customers/${d.solo}/consents`, { purpose: "marketing_email", granted: true }],
    ["POST", `/customers/${d.solo}/anonymize`, {}], ["GET", `/customers/${d.solo}/export`], ["POST", "/segments", { name: "Truco" }]])
    assert.equal((await marta.pedir(metodo, d.T + ruta, cuerpo)).status, 403, metodo + " " + ruta);

  await a.nav.post(d.T + "/archive");
  const r = await a.nav.patch(`${d.T}/customers/${d.solo}`, { firstName: "Otro" });
  assert.deepEqual([r.status, r.datos.title], [409, "La tienda está archivada"]);
  assert.equal((await a.nav.get(`${d.T}/customers/${d.solo}`)).status, 200);
  await a.nav.post(d.T + "/restore");
  const acciones = new Set((await a.nav.get("/audit-logs?limit=100&action=cliente.")).datos.data.map((x) => x.action));
  for (const accion of ["cliente.crear", "cliente.cambiar", "cliente.permiso", "cliente.exportar", "cliente.olvidar"]) assert.ok(acciones.has(accion), "falta " + accion);
});
