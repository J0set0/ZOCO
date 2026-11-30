// Pruebas de separación entre organizaciones contra una base de datos PostgreSQL real.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import pg from "pg";
import { crearConexion, conOrganizacion } from "../dist/index.js";

const admin = new URL(process.env.ZOCO_PRUEBAS_ADMIN_URL ?? "postgresql://zoco:zoco@localhost:5432/postgres");
admin.pathname = "/zoco_prueba";
const app = new URL(admin); app.username = "zoco_app"; app.password = "zoco_app_pruebas";

const raiz = new pg.Client({ connectionString: admin.toString() });
const conexion = crearConexion(app.toString(), 4);
const d = {}; // identificadores creados para las pruebas

before(async () => {
  await raiz.connect();
  const uno = async (sql, p) => (await raiz.query(sql, p)).rows[0].id;
  d.orgA = await uno("INSERT INTO organizations (name, slug) VALUES ('Organización A','a') RETURNING id");
  d.orgB = await uno("INSERT INTO organizations (name, slug) VALUES ('Organización B','b') RETURNING id");
  d.ana = await uno("INSERT INTO users (email, name, password_hash) VALUES ('ana@ejemplo.es','Ana','x') RETURNING id");
  d.luis = await uno("INSERT INTO users (email, name, password_hash) VALUES ('luis@ejemplo.es','Luis','x') RETURNING id");
  d.rol = await uno("SELECT id FROM roles WHERE key='propietario' AND organization_id IS NULL");
  d.tiendaA = await uno("INSERT INTO stores (organization_id, name, slug) VALUES ($1,'Tienda A','tienda') RETURNING id", [d.orgA]);
  d.tiendaB = await uno("INSERT INTO stores (organization_id, name, slug) VALUES ($1,'Tienda B','tienda') RETURNING id", [d.orgB]);
  await raiz.query("INSERT INTO memberships (organization_id, user_id, role_id) VALUES ($1,$2,$3),($4,$2,$3),($4,$5,$3)", [d.orgA, d.ana, d.rol, d.orgB, d.luis]);
  await raiz.query("INSERT INTO audit_logs (organization_id, action, entity_type) VALUES ($1,'crear','tienda'),($2,'crear','tienda')", [d.orgA, d.orgB]);
});
after(async () => { await conexion.end(); await raiz.end(); });

test("la base de datos, con todas las migraciones aplicadas, coincide exactamente con el esquema", () => {
  const r = spawnSync("pnpm", ["exec", "prisma", "migrate", "diff", "--from-config-datasource", "--to-schema", "prisma/schema.prisma", "--exit-code"],
    { env: { ...process.env, DATABASE_URL: admin.toString() }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("el usuario de la aplicación no puede saltarse las reglas", async () => {
  const r = await raiz.query("SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname='zoco_app'");
  assert.deepEqual(r.rows[0], { rolsuper: false, rolbypassrls: false });
});

test("sin organización fijada no se ve ninguna tienda", async () => {
  const filas = await conOrganizacion(conexion, {}, (c) => c.query("SELECT id FROM stores"));
  assert.equal(filas.rowCount, 0);
});

test("cada organización ve solo sus tiendas", async () => {
  const a = await conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("SELECT id FROM stores"));
  const b = await conOrganizacion(conexion, { organizationId: d.orgB }, (c) => c.query("SELECT id FROM stores"));
  assert.deepEqual(a.rows.map((f) => f.id), [d.tiendaA]);
  assert.deepEqual(b.rows.map((f) => f.id), [d.tiendaB]);
});

test("no se puede leer una tienda ajena ni pidiéndola por su identificador", async () => {
  const r = await conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("SELECT id FROM stores WHERE id=$1", [d.tiendaB]));
  assert.equal(r.rowCount, 0);
});

test("no se puede crear una tienda a nombre de otra organización", async () => {
  await assert.rejects(
    conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("INSERT INTO stores (organization_id, name, slug) VALUES ($1,'Intrusa','intrusa')", [d.orgB])),
    /row-level security/,
  );
});

test("no se puede cambiar ni borrar una tienda ajena", async () => {
  const cambio = await conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("UPDATE stores SET name='Robada' WHERE id=$1", [d.tiendaB]));
  const borrado = await conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("DELETE FROM stores WHERE id=$1", [d.tiendaB]));
  assert.equal(cambio.rowCount, 0);
  assert.equal(borrado.rowCount, 0);
  const sigue = await raiz.query("SELECT name FROM stores WHERE id=$1", [d.tiendaB]);
  assert.equal(sigue.rows[0].name, "Tienda B");
});

test("no se puede mover una tienda propia a otra organización", async () => {
  await assert.rejects(
    conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("UPDATE stores SET organization_id=$1 WHERE id=$2", [d.orgB, d.tiendaA])),
    /row-level security/,
  );
});

test("un dominio no puede apuntar a una tienda de otra organización", async () => {
  await assert.rejects(
    conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("INSERT INTO store_domains (organization_id, store_id, hostname) VALUES ($1,$2,'robo.ejemplo.es')", [d.orgA, d.tiendaB])),
    /foreign key/,
  );
});

test("dos organizaciones pueden usar el mismo nombre corto de tienda, pero no repetirlo dentro de una", async () => {
  await assert.rejects(
    conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("INSERT INTO stores (organization_id, name, slug) VALUES ($1,'Otra','tienda')", [d.orgA])),
    /duplicate key/,
  );
});

test("la auditoría se puede leer y anotar, pero no modificar ni borrar", async () => {
  const ver = await conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("SELECT organization_id FROM audit_logs"));
  assert.equal(ver.rowCount, 1);
  assert.equal(ver.rows[0].organization_id, d.orgA);
  await conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("INSERT INTO audit_logs (organization_id, action, entity_type) VALUES ($1,'editar','tienda')", [d.orgA]));
  await assert.rejects(conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("UPDATE audit_logs SET action='x'")), /permission denied/);
  await assert.rejects(conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("DELETE FROM audit_logs")), /permission denied/);
});

test("al entrar, una persona ve sus pertenencias y no las de otros", async () => {
  const ana = await conOrganizacion(conexion, { userId: d.ana }, (c) => c.query("SELECT organization_id FROM memberships ORDER BY 1"));
  assert.equal(ana.rowCount, 2);
  const luis = await conOrganizacion(conexion, { userId: d.luis }, (c) => c.query("SELECT user_id FROM memberships"));
  assert.deepEqual(luis.rows.map((f) => f.user_id), [d.luis]);
});

test("los roles de sistema se ven desde cualquier organización, pero no se pueden tocar", async () => {
  const ver = await conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("SELECT key FROM roles ORDER BY key"));
  assert.deepEqual(ver.rows.map((f) => f.key), ["administrador", "lector", "propietario"]);
  const cambio = await conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("UPDATE roles SET name='Trampa' WHERE organization_id IS NULL"));
  assert.equal(cambio.rowCount, 0);
});

test("una tienda nueva es de productos físicos si no se dice otra cosa, y admite los cuatro tipos", async () => {
  const defecto = await raiz.query("SELECT kind FROM stores WHERE id=$1", [d.tiendaA]);
  assert.equal(defecto.rows[0].kind, "physical");
  for (const tipo of ["physical", "dropshipping", "digital", "mixed"]) {
    const r = await conOrganizacion(conexion, { organizationId: d.orgA }, (c) =>
      c.query("INSERT INTO stores (organization_id, name, slug, kind) VALUES ($1,$2,$3,$4) RETURNING kind", [d.orgA, "Tienda " + tipo, "tipo-" + tipo, tipo]));
    assert.equal(r.rows[0].kind, tipo);
  }
});

test("no se admite un tipo de tienda que no existe", async () => {
  await assert.rejects(
    conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("INSERT INTO stores (organization_id, name, slug, kind) VALUES ($1,'Rara','rara','servicios')", [d.orgA])),
    /invalid input value for enum store_kind/,
  );
});

test("la organización fijada no se queda pegada a la conexión", async () => {
  await conOrganizacion(conexion, { organizationId: d.orgA }, (c) => c.query("SELECT 1"));
  const c = await conexion.connect();
  try {
    const r = await c.query("SELECT count(*)::int AS n FROM stores");
    assert.equal(r.rows[0].n, 0);
  } finally { c.release(); }
});
