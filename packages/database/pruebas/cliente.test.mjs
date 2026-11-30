// El cliente con tipos que usa la aplicación: respeta la separación y nunca devuelve contraseñas.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { crearCliente, conContexto } from "../dist/index.js";

const admin = new URL(process.env.ZOCO_PRUEBAS_ADMIN_URL ?? "postgresql://zoco:zoco@localhost:5432/postgres");
admin.pathname = "/zoco_prueba";
const app = new URL(admin); app.username = "zoco_app"; app.password = "zoco_app_pruebas";
const raiz = new pg.Client({ connectionString: admin.toString() });
// La base de datos se pone a propósito en otra zona horaria: el cliente debe ser inmune.
const previo = new pg.Client({ connectionString: admin.toString() });
await previo.connect();
await previo.query("ALTER DATABASE zoco_prueba SET timezone TO 'Asia/Tokyo'");
await previo.end();
const cliente = crearCliente(app.toString(), 3);
const d = {};

before(async () => {
  await raiz.connect();
  const uno = async (sql, p) => (await raiz.query(sql, p)).rows[0].id;
  d.orgA = await uno("INSERT INTO organizations (name, slug) VALUES ('Cliente A','cliente-a') RETURNING id");
  d.orgB = await uno("INSERT INTO organizations (name, slug) VALUES ('Cliente B','cliente-b') RETURNING id");
  d.eva = await uno("INSERT INTO users (email, name, password_hash, mfa_secret) VALUES ('eva@ejemplo.es','Eva','huella-secreta','secreto-mfa') RETURNING id");
  d.rol = await uno("SELECT id FROM roles WHERE key='propietario' AND organization_id IS NULL");
  await raiz.query("INSERT INTO memberships (organization_id, user_id, role_id) VALUES ($1,$2,$3)", [d.orgA, d.eva, d.rol]);
});
after(async () => { await cliente.$disconnect(); await raiz.query("ALTER DATABASE zoco_prueba RESET timezone"); await raiz.end(); });

test("con el cliente con tipos, cada organización crea y ve solo sus tiendas", async () => {
  const tienda = await conContexto(cliente, { organizationId: d.orgA }, (tx) =>
    tx.store.create({ data: { organizationId: d.orgA, name: "Tienda con tipos", slug: "con-tipos", kind: "digital" } }));
  assert.equal(tienda.kind, "digital");
  assert.equal(tienda.country, "ES");
  const propias = await conContexto(cliente, { organizationId: d.orgA }, (tx) => tx.store.findMany({ select: { slug: true } }));
  assert.deepEqual(propias, [{ slug: "con-tipos" }]);
  assert.equal(await conContexto(cliente, { organizationId: d.orgB }, (tx) => tx.store.count()), 0);
  assert.equal(await conContexto(cliente, {}, (tx) => tx.store.count()), 0);
});

test("no puede crear una tienda a nombre de otra organización, y si falla no queda nada a medias", async () => {
  await assert.rejects(conContexto(cliente, { organizationId: d.orgB }, async (tx) => {
    await tx.store.create({ data: { organizationId: d.orgB, name: "Queda fuera", slug: "queda-fuera" } });
    return tx.store.create({ data: { organizationId: d.orgA, name: "Intrusa", slug: "intrusa" } });
  }));
  assert.equal(await conContexto(cliente, { organizationId: d.orgB }, (tx) => tx.store.count()), 0);
});

test("al leer personas nunca vienen la contraseña ni el secreto del doble paso, ni pidiéndolos", async () => {
  const personas = await conContexto(cliente, { organizationId: d.orgA, userId: d.eva }, (tx) => tx.user.findMany({ where: { id: d.eva } }));
  assert.equal(personas.length, 1);
  assert.equal(personas[0].email, "eva@ejemplo.es");
  assert.ok(!("passwordHash" in personas[0]) && !("mfaSecret" in personas[0]));
  await assert.rejects(conContexto(cliente, { organizationId: d.orgA, userId: d.eva }, (tx) => tx.user.findMany({ omit: { passwordHash: false } })));
  await assert.rejects(conContexto(cliente, { organizationId: d.orgA, userId: d.eva }, (tx) => tx.$queryRaw`SELECT mfa_secret FROM users`));
});

test("el dinero vuelve como decimal exacto, no como número con coma flotante", async () => {
  const precio = await conContexto(cliente, { organizationId: d.orgA }, async (tx) => {
    const t = await tx.store.findFirstOrThrow({ where: { slug: "con-tipos" } });
    const p = await tx.product.create({ data: { organizationId: d.orgA, storeId: t.id, title: "Plantilla", slug: "plantilla", delivery: "download" } });
    const v = await tx.productVariant.create({ data: { organizationId: d.orgA, storeId: t.id, productId: p.id, title: "Única", isDefault: true } });
    return tx.productPrice.create({ data: { organizationId: d.orgA, storeId: t.id, variantId: v.id, currency: "EUR", amount: "0.10" } });
  });
  assert.equal(precio.amount.plus("0.20").toFixed(2), "0.30");
});

test("las fechas no se desplazan aunque la base de datos esté en otra zona horaria", async () => {
  const cuando = new Date("2026-12-31T23:30:00.000Z");
  // Como dato suelto de una consulta…
  const suelta = await cliente.$queryRaw`SELECT ${cuando}::timestamptz = '2026-12-31T23:30:00Z'::timestamptz AS igual, current_setting('TimeZone') AS zona`;
  assert.deepEqual(suelta, [{ igual: true, zona: "UTC" }]);
  // …y guardada en una tabla y leída de vuelta, por el cliente y por otro programa.
  const tienda = await conContexto(cliente, { organizationId: d.orgA }, (tx) =>
    tx.store.create({ data: { organizationId: d.orgA, name: "Con fecha", slug: "con-fecha", publishedAt: cuando } }));
  assert.equal(tienda.publishedAt.toISOString(), "2026-12-31T23:30:00.000Z");
  const directa = await raiz.query("SELECT published_at = '2026-12-31T23:30:00Z'::timestamptz AS igual FROM stores WHERE id = $1", [tienda.id]);
  assert.equal(directa.rows[0].igual, true);
});
