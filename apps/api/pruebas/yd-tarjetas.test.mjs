// Tarjetas regalo en el panel: crearlas (el código se ve una sola vez y no se guarda), verlas con sus movimientos, anularlas,
// y que ni otra organización ni un empleado sin permiso puedan tocarlas.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { arrancar, Navegador, organizacionConPropietario, entrarComo, rolDeSistema } from "./_ayuda.mjs";

let e, a, b;
const d = {};
const CLAVE = "una frase larga para entrar";
const crear = async (nav, ruta, cuerpo, o) => { const r = await nav.post(ruta, cuerpo, o); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Casa Albar");
  b = await organizacionConPropietario(e, "Otra");
  d.tienda = (await crear(a.nav, "/stores", { name: "Casa Albar", kind: "physical" })).id;
  d.otra = (await crear(a.nav, "/stores", { name: "Casa Albar Outlet", kind: "physical" })).id;
  d.ajena = (await crear(b.nav, "/stores", { name: "Otra tienda", kind: "physical" })).id;
  d.G = `/stores/${d.tienda}/gift-cards`;
  d.cliente = (await crear(a.nav, `/stores/${d.tienda}/customers`, { email: "lucia@ejemplo.es", firstName: "Lucía", lastName: "Martín" })).id;
  d.clienteDeOtra = (await crear(a.nav, `/stores/${d.otra}/customers`, { email: "paco@ejemplo.es" })).id;
});
after(() => e.cerrar());

test("crear una tarjeta: lo que falta o no cuadra se dice en su campo", async () => {
  const mal = async (cuerpo, campo) => { const r = await a.nav.post(d.G, cuerpo); assert.equal(r.status, 422, r.texto); assert.ok(r.datos.errors.some((x) => x.field === campo), campo + " " + r.texto); };
  await mal({}, "amount");
  await mal({ amount: "0" }, "amount");
  await mal({ amount: "5000,01" }, "amount");
  await mal({ amount: "cincuenta" }, "amount");
  await mal({ amount: "50", expiresAt: "2020-01-01" }, "expiresAt");
  await mal({ amount: "50", customerId: d.clienteDeOtra }, "customerId"); // de otra tienda de la misma organización
  await mal({ amount: "50", note: "x".repeat(201) }, "note");
  assert.equal((await a.nav.post(d.G, { amount: "50", code: "LOQUEYOQUIERA" })).status, 422, "el código no lo elige nadie");
  assert.equal((await a.nav.get(d.G)).datos.data.length, 0);
});

test("el código se enseña una vez, y en la base de datos solo queda su huella y sus cuatro últimos caracteres", async () => {
  const t = await crear(a.nav, d.G, { amount: "50,00", customerId: d.cliente, note: "  Regalo de cumpleaños  ", expiresAt: "2030-01-01T00:00:00Z" });
  d.t = t.id;
  assert.match(t.code, /^[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){3}$/, "dieciséis letras y números que no se confunden, de cuatro en cuatro");
  assert.equal(t.last4, t.code.slice(-4));
  assert.deepEqual([t.initialAmount, t.balance, t.currency, t.status, t.note], ["50.00", "50.00", "EUR", "active", "Regalo de cumpleaños"]);
  assert.deepEqual(t.customer, { id: d.cliente, name: "Lucía Martín", email: "lucia@ejemplo.es" });

  const limpio = t.code.replaceAll("-", "");
  const fila = (await e.raiz.query("SELECT * FROM gift_cards WHERE id=$1", [t.id])).rows[0];
  assert.match(fila.code_hash, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(fila).includes(limpio) && !JSON.stringify(fila).includes(t.code), "el código no está en la fila");
  // Ni en el registro de actividad ni en los movimientos.
  for (const tabla of ["audit_logs", "domain_events", "gift_card_transactions"]) {
    const todo = JSON.stringify((await e.raiz.query(`SELECT * FROM ${tabla}`)).rows);
    assert.ok(!todo.includes(limpio) && !todo.includes(t.code), "el código no está en " + tabla);
  }
  const apunte = (await e.raiz.query("SELECT action, data FROM audit_logs WHERE entity_id=$1", [t.id])).rows;
  assert.deepEqual(apunte.map((x) => x.action), ["tarjeta_regalo.crear"]);
  assert.deepEqual(apunte[0].data, { importe: "50.00", termina: t.last4 });

  // Verla después ya no enseña el código, ni en la lista ni en su ficha.
  const ficha = (await a.nav.get(`${d.G}/${t.id}`)).datos, lista = (await a.nav.get(d.G)).datos;
  assert.equal(ficha.code, undefined);
  assert.ok(!JSON.stringify(ficha).includes(limpio) && !JSON.stringify(lista).includes(limpio));
  assert.equal(lista.data.length, 1);
  assert.equal(lista.data[0].last4, t.last4);
  assert.deepEqual(ficha.transactions.map((m) => [m.amount, m.note, m.order]), [["50.00", "Saldo inicial", null]]);
});

test("cada tarjeta lleva un código distinto, y la misma petición repetida con su clave no crea dos", async () => {
  const codigos = new Set();
  for (let i = 0; i < 5; i++) codigos.add((await crear(a.nav, d.G, { amount: "10" })).code);
  assert.equal(codigos.size, 5);
  const antes = (await a.nav.get(d.G)).datos.data.length;
  const cabeceras = { "idempotency-key": "tarjeta-de-prueba-0001" };
  const r1 = await a.nav.post(d.G, { amount: "25" }, { cabeceras }), r2 = await a.nav.post(d.G, { amount: "25" }, { cabeceras });
  assert.equal(r1.status, 201, r1.texto);
  assert.equal(r2.datos.id, r1.datos.id, "la segunda vez devuelve la misma tarjeta");
  assert.match(r1.datos.code, /^[A-Z2-9-]{19}$/);
  assert.equal(r2.datos.code, null, "pero ya sin el código: no se guarda en ningún sitio");
  const guardado = JSON.stringify((await e.raiz.query("SELECT * FROM idempotency_keys")).rows);
  assert.ok(guardado.includes(r1.datos.id) && !guardado.includes(r1.datos.code) && !guardado.includes(r1.datos.code.replaceAll("-", "")), "la respuesta guardada no lleva el código");
  assert.equal((await a.nav.get(d.G)).datos.data.length, antes + 1);
  assert.equal((await a.nav.post(d.G, { amount: "30" }, { cabeceras })).status, 422, "la misma clave con otros datos se rechaza");
  // La lista va por páginas, de la más nueva a la más antigua.
  const p1 = (await a.nav.get(d.G + "?limit=3")).datos;
  assert.equal(p1.data.length, 3);
  assert.ok(p1.nextCursor);
  const p2 = (await a.nav.get(`${d.G}?limit=3&cursor=${p1.nextCursor}`)).datos;
  assert.equal(new Set([...p1.data, ...p2.data].map((x) => x.id)).size, 6);
});

test("la clave para no repetir es de cada organización: otra puede usar la misma y crea su propia tarjeta", async () => {
  const r = await b.nav.post(`/stores/${d.ajena}/gift-cards`, { amount: "25" }, { cabeceras: { "idempotency-key": "tarjeta-de-prueba-0001" } });
  assert.equal(r.status, 201, r.texto);
  assert.match(r.datos.code, /^[A-Z2-9-]{19}$/);
});

test("anular una tarjeta: deja de valer con el saldo que tuviera, y anularla otra vez no cambia nada", async () => {
  const r = await a.nav.post(`${d.G}/${d.t}/disable`);
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.status, r.datos.balance], ["disabled", "50.00"]);
  assert.ok(r.datos.disabledAt);
  const otra = await a.nav.post(`${d.G}/${d.t}/disable`);
  assert.equal(otra.status, 200);
  assert.equal(otra.datos.disabledAt, r.datos.disabledAt);
  const apuntes = (await e.raiz.query("SELECT action FROM audit_logs WHERE entity_id=$1 ORDER BY created_at", [d.t])).rows.map((x) => x.action);
  assert.deepEqual(apuntes, ["tarjeta_regalo.crear", "tarjeta_regalo.anular"]);
});

test("en qué está una tarjeta: caducada y gastada se ven como tales", async () => {
  const cad = await crear(a.nav, d.G, { amount: "20", expiresAt: new Date(Date.now() + 3600_000).toISOString() });
  await e.raiz.query("UPDATE gift_cards SET expires_at = now() - interval '1 minute' WHERE id=$1", [cad.id]);
  assert.equal((await a.nav.get(`${d.G}/${cad.id}`)).datos.status, "expired");
  const gastada = await crear(a.nav, d.G, { amount: "20" });
  await e.raiz.query("UPDATE gift_cards SET balance_amount = 0 WHERE id=$1", [gastada.id]);
  assert.equal((await a.nav.get(`${d.G}/${gastada.id}`)).datos.status, "used_up");
});

test("la base de datos no deja un saldo imposible, ni borrar tarjetas, ni tocar o borrar movimientos", async () => {
  await assert.rejects(e.raiz.query("UPDATE gift_cards SET balance_amount = -1 WHERE id=$1", [d.t]), /gift_cards_saldo_valido/);
  await assert.rejects(e.raiz.query("UPDATE gift_cards SET balance_amount = 50.01 WHERE id=$1", [d.t]), /gift_cards_saldo_valido/);
  const c = new pg.Client({ connectionString: e.urlApp });
  await c.connect();
  try {
    await c.query("BEGIN"); await c.query("SELECT set_config('app.organization_id', $1, true)", [a.org]);
    assert.equal((await c.query("SELECT count(*)::int AS n FROM gift_cards WHERE id=$1", [d.t])).rows[0].n, 1);
    await assert.rejects(c.query("DELETE FROM gift_cards WHERE id=$1", [d.t]), /permission denied/);
    await c.query("ROLLBACK"); await c.query("BEGIN"); await c.query("SELECT set_config('app.organization_id', $1, true)", [a.org]);
    await assert.rejects(c.query("UPDATE gift_card_transactions SET amount = 999"), /permission denied/);
    await c.query("ROLLBACK"); await c.query("BEGIN"); await c.query("SELECT set_config('app.organization_id', $1, true)", [a.org]);
    await assert.rejects(c.query("DELETE FROM gift_card_transactions"), /permission denied/);
    await c.query("ROLLBACK"); await c.query("BEGIN"); await c.query("SELECT set_config('app.organization_id', $1, true)", [b.org]);
    assert.equal((await c.query("SELECT count(*)::int AS n FROM gift_cards WHERE store_id=$1", [d.tienda])).rows[0].n, 0, "otra organización no ve ni una");
    await c.query("ROLLBACK");
  } finally { await c.end(); }
});

test("otra organización, otra tienda y quien no ha entrado no pueden ver ni tocar las tarjetas", async () => {
  for (const r of [await b.nav.get(d.G), await b.nav.post(d.G, { amount: "10" }), await b.nav.get(`${d.G}/${d.t}`), await b.nav.post(`${d.G}/${d.t}/disable`)]) assert.equal(r.status, 404, r.texto);
  // La tarjeta de una tienda no se ve desde otra tienda de la misma organización.
  assert.equal((await a.nav.get(`/stores/${d.otra}/gift-cards/${d.t}`)).status, 404);
  assert.equal((await a.nav.get(`/stores/${d.otra}/gift-cards`)).datos.data.length, 0);
  const nadie = new Navegador(e.base);
  for (const r of [await nadie.get(d.G), await nadie.post(d.G, { amount: "10" })]) assert.equal(r.status, 401, r.texto);
});

test("un empleado que solo mira no puede crear ni anular tarjetas", async () => {
  const i = await a.nav.post("/invitations", { email: "marta-tarjetas@ejemplo.es", roleId: await rolDeSistema(e, "lector") });
  assert.equal(i.status, 201, i.texto);
  await new Navegador(e.base).post(`/auth/invitations/${i.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Marta Ruiz", password: CLAVE });
  const marta = await entrarComo(e, "marta-tarjetas@ejemplo.es", CLAVE);
  assert.equal((await marta.post(d.G, { amount: "10" })).status, 403);
  assert.equal((await marta.post(`${d.G}/${d.t}/disable`)).status, 403);
  const antes = (await a.nav.get(`${d.G}/${d.t}`)).datos;
  assert.equal(antes.status, "disabled");
});

test("una tienda archivada conserva sus tarjetas a la vista, pero no se crean más", async () => {
  const t = (await crear(a.nav, "/stores", { name: "Para archivar", kind: "physical" })).id, G = `/stores/${t}/gift-cards`;
  const tarjeta = await crear(a.nav, G, { amount: "15" });
  const arch = await a.nav.post(`/stores/${t}/archive`);
  assert.ok(arch.status < 300, arch.texto);
  assert.equal((await a.nav.get(G)).datos.data.length, 1);
  assert.equal((await a.nav.get(`${G}/${tarjeta.id}`)).status, 200);
  assert.ok([409, 422].includes((await a.nav.post(G, { amount: "15" })).status));
});
