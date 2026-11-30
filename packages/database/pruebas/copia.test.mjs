// Copia de seguridad y restauración de verdad: se saca una copia, se restaura en otra base de datos
// y se comprueba que vuelve todo, también las reglas de separación entre organizaciones.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { crearConexion, conOrganizacion } from "../dist/index.js";

const admin = new URL(process.env.ZOCO_PRUEBAS_ADMIN_URL ?? "postgresql://zoco:zoco@localhost:5432/postgres");
const origen = new URL(admin); origen.pathname = "/zoco_prueba";
const destino = new URL(admin); destino.pathname = "/zoco_restaurada";

/** Busca pg_dump y pg_restore: en la variable ZOCO_PG_BIN, en el PATH o donde los deja la instalación de PostgreSQL. */
function herramienta(nombre) {
  const sitios = [process.env.ZOCO_PG_BIN, ...(process.env.PATH ?? "").split(":")];
  if (existsSync("/usr/lib/postgresql")) for (const v of readdirSync("/usr/lib/postgresql")) sitios.push(`/usr/lib/postgresql/${v}/bin`);
  for (const s of sitios) if (s && existsSync(join(s, nombre))) return join(s, nombre);
  return null;
}
const pgDump = herramienta("pg_dump"), pgRestore = herramienta("pg_restore");
const falta = pgDump && pgRestore ? false : "no se encuentran pg_dump y pg_restore (indica su carpeta en ZOCO_PG_BIN)";
const archivo = join(mkdtempSync(join(tmpdir(), "zoco-copia-")), "copia.dump");
const raiz = new pg.Client({ connectionString: admin.toString() });
const d = {};
// Se cuentan solo las filas de esta prueba y los catálogos fijos: otras pruebas escriben a la vez en la misma base de datos.
const CUENTAS = `SELECT (SELECT count(*) FROM organizations WHERE id IN ($1,$2))::int AS organizaciones,
  (SELECT count(*) FROM stores WHERE organization_id = $1)::int AS tiendas, (SELECT count(*) FROM products WHERE organization_id = $1)::int AS productos,
  (SELECT count(*) FROM permissions)::int AS permisos, (SELECT count(*) FROM roles WHERE organization_id IS NULL)::int AS roles`;

before(async () => {
  await raiz.connect();
  const bd = new pg.Client({ connectionString: origen.toString() });
  await bd.connect();
  const uno = async (sql, p) => (await bd.query(sql, p)).rows[0].id;
  d.org = await uno("INSERT INTO organizations (name, slug) VALUES ('Copia S. L.','copia-prueba') RETURNING id");
  d.otra = await uno("INSERT INTO organizations (name, slug) VALUES ('Otra S. L.','copia-otra') RETURNING id");
  d.tienda = await uno("INSERT INTO stores (organization_id, name, slug, kind) VALUES ($1,'Tienda de la copia','copia','digital') RETURNING id", [d.org]);
  d.producto = await uno("INSERT INTO products (organization_id, store_id, title, slug, delivery) VALUES ($1,$2,'Guía de riego','guia-de-riego','download') RETURNING id", [d.org, d.tienda]);
  d.variante = await uno("INSERT INTO product_variants (organization_id, store_id, product_id, title, is_default) VALUES ($1,$2,$3,'PDF',true) RETURNING id", [d.org, d.tienda, d.producto]);
  await bd.query("INSERT INTO product_prices (organization_id, store_id, variant_id, currency, amount) VALUES ($1,$2,$3,'EUR',12.50)", [d.org, d.tienda, d.variante]);
  d.cuentas = (await bd.query(CUENTAS, [d.org, d.otra])).rows[0];
  await bd.end();
});
after(async () => {
  await raiz.query("DROP DATABASE IF EXISTS zoco_restaurada WITH (FORCE)");
  await raiz.end();
});

test("se saca una copia de la base de datos a un archivo", { skip: falta }, () => {
  const r = spawnSync(pgDump, ["--format=custom", "--no-owner", "--file", archivo, "--dbname", origen.toString()], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(statSync(archivo).size > 10000, "la copia está vacía");
});

test("la copia se restaura en una base de datos vacía sin ningún error", { skip: falta }, async () => {
  await raiz.query("DROP DATABASE IF EXISTS zoco_restaurada WITH (FORCE)");
  await raiz.query("CREATE DATABASE zoco_restaurada");
  const r = spawnSync(pgRestore, ["--exit-on-error", "--no-owner", "--dbname", destino.toString(), archivo], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});

test("tras restaurar están todos los datos, con sus importes exactos", { skip: falta }, async () => {
  const bd = new pg.Client({ connectionString: destino.toString() });
  await bd.connect();
  try {
    const cuentas = (await bd.query(CUENTAS, [d.org, d.otra])).rows[0];
    assert.deepEqual(cuentas, d.cuentas);
    const precio = await bd.query("SELECT p.amount::text, s.kind::text, pr.title FROM product_prices p JOIN stores s ON s.id = p.store_id JOIN product_variants v ON v.id = p.variant_id JOIN products pr ON pr.id = v.product_id WHERE p.variant_id = $1", [d.variante]);
    assert.deepEqual(precio.rows, [{ amount: "12.50", kind: "digital", title: "Guía de riego" }]);
  } finally { await bd.end(); }
});

test("tras restaurar siguen en pie las reglas: cada organización ve solo lo suyo y las contraseñas no se leen", { skip: falta }, async () => {
  const app = new URL(destino); app.username = "zoco_app"; app.password = "zoco_app_pruebas";
  const conexion = crearConexion(app.toString(), 2);
  try {
    const propia = await conOrganizacion(conexion, { organizationId: d.org }, (c) => c.query("SELECT title FROM products"));
    assert.deepEqual(propia.rows, [{ title: "Guía de riego" }]);
    const ajena = await conOrganizacion(conexion, { organizationId: d.otra }, (c) => c.query("SELECT title FROM products"));
    assert.equal(ajena.rowCount, 0);
    const nadie = await conOrganizacion(conexion, {}, (c) => c.query("SELECT id FROM stores"));
    assert.equal(nadie.rowCount, 0);
    await assert.rejects(conOrganizacion(conexion, { organizationId: d.org }, (c) => c.query("SELECT password_hash FROM users")), { code: "42501" });
    await assert.rejects(conOrganizacion(conexion, { organizationId: d.org }, (c) => c.query("UPDATE audit_logs SET action = 'x'")), { code: "42501" });
    const funciones = await conOrganizacion(conexion, {}, (c) => c.query("SELECT * FROM acceso_usuario_por_correo('nadie@ejemplo.es')"));
    assert.equal(funciones.rowCount, 0);
  } finally { await conexion.end(); }
});

test("la restaurada coincide con el esquema, como la original", { skip: falta }, () => {
  const r = spawnSync("pnpm", ["exec", "prisma", "migrate", "diff", "--from-config-datasource", "--to-schema", "prisma/schema.prisma", "--exit-code"],
    { env: { ...process.env, DATABASE_URL: destino.toString() }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
