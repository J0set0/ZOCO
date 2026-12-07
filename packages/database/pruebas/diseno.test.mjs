// Pruebas del DISEÑO de la base de datos de las fases 1 a 3, contra PostgreSQL real.
// La base de datos «zoco_diseno» la prepara pruebas/preparar-diseno.mjs.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import pg from "pg";
import { crearConexion, conOrganizacion } from "../dist/index.js";

const admin = new URL(process.env.ZOCO_PRUEBAS_ADMIN_URL ?? "postgresql://zoco:zoco@localhost:5432/postgres");
admin.pathname = "/zoco_diseno";
const app = new URL(admin); app.username = "zoco_app"; app.password = "zoco_app_pruebas";

const raiz = new pg.Client({ connectionString: admin.toString() });
const conexion = crearConexion(app.toString(), 4);
const d = {};

const nombres = async (sql, p) => (await raiz.query(sql, p)).rows.map((f) => f.t ?? Object.values(f).join("."));
/** Inserta una fila y devuelve su identificador. */
const alta = async (c, tabla, datos) => {
  const cols = Object.keys(datos);
  const r = await c.query(
    `INSERT INTO "${tabla}" (${cols.map((x) => `"${x}"`).join(", ")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING id`,
    Object.values(datos),
  );
  return r.rows[0].id;
};
const como = (organizationId, userId) => (tarea) => conOrganizacion(conexion, { organizationId, userId }, tarea);
let comoA, comoB;
const TABLAS = `SELECT c.relname AS t, c.oid FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname <> '_prisma_migrations'`;

before(async () => {
  await raiz.connect();
  const uno = async (sql, p) => (await raiz.query(sql, p)).rows[0].id;
  d.orgA = await uno("INSERT INTO organizations (name, slug) VALUES ('Organización A','a') RETURNING id");
  d.orgB = await uno("INSERT INTO organizations (name, slug) VALUES ('Organización B','b') RETURNING id");
  d.ana = await uno("INSERT INTO users (email, name, password_hash) VALUES ('ana@ejemplo.es','Ana','huella-de-ana') RETURNING id");
  d.carmen = await uno("INSERT INTO users (email, name, password_hash) VALUES ('carmen@ejemplo.es','Carmen','huella-de-carmen') RETURNING id");
  d.luis = await uno("INSERT INTO users (email, name, password_hash) VALUES ('luis@ejemplo.es','Luis','huella-de-luis') RETURNING id");
  d.rol = await uno("SELECT id FROM roles WHERE key='propietario' AND organization_id IS NULL");
  d.a1 = await uno("INSERT INTO stores (organization_id, name, slug, kind) VALUES ($1,'Tienda A1','a1','mixed') RETURNING id", [d.orgA]);
  d.a2 = await uno("INSERT INTO stores (organization_id, name, slug) VALUES ($1,'Tienda A2','a2') RETURNING id", [d.orgA]);
  d.b1 = await uno("INSERT INTO stores (organization_id, name, slug) VALUES ($1,'Tienda B1','b1') RETURNING id", [d.orgB]);
  await raiz.query("INSERT INTO memberships (organization_id, user_id, role_id) VALUES ($1,$2,$5),($1,$3,$5),($4,$6,$5)",
    [d.orgA, d.ana, d.carmen, d.orgB, d.rol, d.luis]);
  comoA = como(d.orgA, d.ana);
  comoB = como(d.orgB, d.luis);

  // Una compra completa en la tienda A1, hecha con el usuario de la aplicación.
  await comoA(async (c) => {
    const t = { organization_id: d.orgA, store_id: d.a1 };
    d.impuesto = await alta(c, "tax_classes", { ...t, key: "general", name: "IVA general" });
    d.producto = await alta(c, "products", { ...t, title: "Lámpara de mesa", slug: "lampara-de-mesa", tax_class_id: d.impuesto });
    d.variante = await alta(c, "product_variants", { ...t, product_id: d.producto, title: "Única", sku: "LAMP-1", is_default: true });
    await alta(c, "product_prices", { ...t, variant_id: d.variante, currency: "EUR", amount: "49.90", cost_amount: "21.00" });
    d.almacen = await alta(c, "warehouses", { organization_id: d.orgA, code: "CENTRAL", name: "Almacén central" });
    await alta(c, "store_warehouses", { ...t, warehouse_id: d.almacen });
    await alta(c, "stock_items", { ...t, warehouse_id: d.almacen, variant_id: d.variante, on_hand: 12 });
    d.movimiento = await alta(c, "stock_movements", { ...t, warehouse_id: d.almacen, variant_id: d.variante, quantity: 12, reason: "purchase" });
    d.cliente = await alta(c, "customers", { ...t, email: "marta@ejemplo.es", first_name: "Marta" });
    await alta(c, "customer_consents", { ...t, customer_id: d.cliente, purpose: "marketing_email", granted: true, source: "pago" });
    d.carrito = await alta(c, "carts", { ...t, customer_id: d.cliente, token_hash: "huella-carrito-1", currency: "EUR" });
    await alta(c, "cart_items", { ...t, cart_id: d.carrito, variant_id: d.variante, quantity: 1, unit_price: "49.90" });
    d.pedido = await alta(c, "orders", { ...t, number: 1, customer_id: d.cliente, cart_id: d.carrito, email: "marta@ejemplo.es", currency: "EUR", subtotal: "49.90", tax_total: "8.66", total: "49.90" });
    d.linea = await alta(c, "order_items", { ...t, order_id: d.pedido, variant_id: d.variante, product_title: "Lámpara de mesa", delivery: "shipped", quantity: 1, unit_price: "49.90", unit_cost: "21.00", tax_rate: "0.21", tax_amount: "8.66", total: "49.90" });
    await alta(c, "order_addresses", { ...t, order_id: d.pedido, kind: "shipping", name: "Marta Ruiz", line1: "Calle Mayor 1", city: "Ciudad Real", postal_code: "13001", country: "ES" });
    await alta(c, "order_status_history", { ...t, order_id: d.pedido, to_status: "pending" });
    d.pago = await alta(c, "payments", { ...t, order_id: d.pedido, provider: "pruebas", amount: "49.90", currency: "EUR", card_last4: "4242", idempotency_key: "pago-1" });
    await alta(c, "shipments", { ...t, order_id: d.pedido, warehouse_id: d.almacen });
    d.factura = await alta(c, "invoices", { ...t, order_id: d.pedido, series: "A", number: 1, currency: "EUR", subtotal: "41.24", tax_total: "8.66", total: "49.90", seller: "{}", buyer: "{}", lines: "[]" });
    // Un producto digital, con su archivo y su permiso de descarga.
    d.archivo = await alta(c, "assets", { ...t, storage_key: `org/${d.orgA}/store/${d.a1}/guia.pdf`, kind: "download", mime_type: "application/pdf", byte_size: 120000, checksum_sha256: "abc", original_name: "guia.pdf" });
    const digital = await alta(c, "products", { ...t, title: "Guía en PDF", slug: "guia-en-pdf", delivery: "download" });
    const vDigital = await alta(c, "product_variants", { ...t, product_id: digital, title: "PDF", is_default: true, track_inventory: false });
    const fichero = await alta(c, "digital_files", { ...t, variant_id: vDigital, asset_id: d.archivo, name: "Guía" });
    const lineaDigital = await alta(c, "order_items", { ...t, order_id: d.pedido, variant_id: vDigital, product_title: "Guía en PDF", delivery: "download", quantity: 1, unit_price: "0", total: "0" });
    await alta(c, "download_grants", { ...t, order_item_id: lineaDigital, digital_file_id: fichero, customer_id: d.cliente, token_hash: "huella-descarga-1" });
    // Tienda pública y centro de mando.
    const tema = await alta(c, "themes", { ...t, name: "Principal", template_key: "lujo-sereno", is_active: true });
    d.pagina = await alta(c, "pages", { ...t, kind: "home", slug: "inicio", title: "Inicio" });
    const version = await alta(c, "page_versions", { ...t, page_id: d.pagina, version: 1, content: "{}" });
    const publicacion = await alta(c, "store_publications", { ...t, version: 1, theme_id: tema, design_tokens: "{}" });
    await alta(c, "publication_pages", { ...t, publication_id: publicacion, page_id: d.pagina, page_version_id: version });
    await alta(c, "daily_store_metrics", { ...t, date: "2026-11-30", currency: "EUR", orders_count: 1, gross_revenue: "49.90" });
    const alerta = await alta(c, "alerts", { ...t, type: "inventory.low_stock", severity: "warning", title: "Quedan pocas lámparas" });
    await alta(c, "notifications", { organization_id: d.orgA, user_id: d.ana, alert_id: alerta, title: "Quedan pocas lámparas" });
    // El aviso para otra persona se crea sin leerlo de vuelta: quien lo crea no puede verlo.
    await c.query("INSERT INTO notifications (organization_id, user_id, title) VALUES ($1,$2,'Aviso para Carmen')", [d.orgA, d.carmen]);
  });
  d.conDatos = ["tax_classes", "products", "product_variants", "product_prices", "warehouses", "store_warehouses", "stock_items", "stock_movements",
    "customers", "customer_consents", "carts", "cart_items", "orders", "order_items", "order_addresses", "order_status_history", "payments",
    "shipments", "invoices", "assets", "digital_files", "download_grants", "themes", "pages", "page_versions", "store_publications",
    "publication_pages", "daily_store_metrics", "alerts"];
});
after(async () => { await conexion.end(); await raiz.end(); });

// ───────────────────────── Normas que debe cumplir todo el diseño ─────────────────────────

test("el diseño aplicado coincide exactamente con el esquema diseñado", () => {
  const r = spawnSync("pnpm", ["exec", "prisma", "migrate", "diff", "--from-config-datasource", "--to-schema", "diseno/fases-1-3.prisma", "--exit-code"],
    { env: { ...process.env, DATABASE_URL: admin.toString() }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("hay 108 tablas y todas tienen un identificador UUID", async () => {
  const todas = await nombres(TABLAS);
  assert.equal(todas.length, 108);
  const sin = await nombres(`${TABLAS} AND c.relname NOT IN ('role_permissions','store_settings')
    AND NOT EXISTS (SELECT 1 FROM information_schema.columns k WHERE k.table_schema='public' AND k.table_name=c.relname AND k.column_name='id' AND k.data_type='uuid')`);
  assert.deepEqual(sin, []);
});

test("el dinero es decimal exacto y no hay ningún número con coma flotante", async () => {
  const flotantes = await nombres("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public' AND data_type IN ('real','double precision')");
  assert.deepEqual(flotantes, []);
  const malos = await nombres(`SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public'
    AND column_name ~ '(amount|total|price|cost|revenue|net_sales|free_over|cash_collected|cost_of_goods)$'
    AND NOT (data_type='numeric' AND numeric_precision=14 AND numeric_scale=2)`);
  assert.deepEqual(malos, []);
  const cuantos = await raiz.query("SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema='public' AND data_type='numeric' AND numeric_scale=2");
  assert.ok(cuantos.rows[0].n >= 30, "se esperaban al menos 30 columnas de dinero y hay " + cuantos.rows[0].n);
});

test("todas las fechas con hora llevan zona horaria", async () => {
  const sin = await nombres("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public' AND data_type='timestamp without time zone' AND table_name <> '_prisma_migrations'");
  assert.deepEqual(sin, []);
});

test("toda tabla con datos de una organización está protegida, y las que no, están en la lista de comunes", async () => {
  const sinProteger = await nombres(`${TABLAS}
    AND EXISTS (SELECT 1 FROM information_schema.columns k WHERE k.table_schema='public' AND k.table_name=c.relname AND k.column_name='organization_id')
    AND NOT (c.relrowsecurity AND c.relforcerowsecurity AND EXISTS (
      SELECT 1 FROM pg_policies p WHERE p.tablename=c.relname AND 'zoco_app' = ANY(p.roles)
        AND (coalesce(p.qual,'') || coalesce(p.with_check,'')) LIKE '%app_organization_id()%'))`);
  assert.deepEqual(sinProteger, []);
  const comunes = await nombres(`${TABLAS}
    AND NOT EXISTS (SELECT 1 FROM information_schema.columns k WHERE k.table_schema='public' AND k.table_name=c.relname AND k.column_name='organization_id')
    ORDER BY 1`);
  assert.deepEqual(comunes, ["mfa_recovery_codes", "organizations", "permissions", "role_permissions", "sessions", "user_tokens", "users"]);
  const abiertas = await nombres(`${TABLAS} AND c.relname IN ('mfa_recovery_codes','organizations','sessions','user_tokens','users') AND NOT (c.relrowsecurity AND c.relforcerowsecurity)`);
  assert.deepEqual(abiertas, []);
});

test("toda referencia a una tienda arrastra la organización", async () => {
  const sueltas = await nombres(`${TABLAS} AND c.relname <> 'audit_logs'
    AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attname='store_id' AND NOT a.attisdropped)
    AND NOT EXISTS (
      SELECT 1 FROM pg_constraint k WHERE k.conrelid=c.oid AND k.contype='f' AND k.confrelid='stores'::regclass
        AND (SELECT array_agg(a.attname::text ORDER BY a.attname) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum = ANY(k.conkey))
            = ARRAY['organization_id','store_id'])`);
  assert.deepEqual(sueltas, []);
});

test("ninguna referencia entre tablas de datos puede cruzar de una organización a otra", async () => {
  const cruzables = await nombres(`
    SELECT k.conrelid::regclass::text AS t, k.conname FROM pg_constraint k
    WHERE k.contype='f' AND k.connamespace='public'::regnamespace
      AND k.confrelid::regclass::text NOT IN ('organizations','users','roles','permissions','components')
      AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid=k.conrelid  AND a.attname='organization_id' AND a.attnotnull)
      AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid=k.confrelid AND a.attname='organization_id')
      AND NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid=k.conrelid AND a.attnum = ANY(k.conkey) AND a.attname IN ('organization_id','store_id'))
      AND k.conname <> 'audit_logs_store_id_fkey'`);
  assert.deepEqual(cruzables, []);
});

test("todas las referencias tienen un índice que las cubre", async () => {
  const sinIndice = await nombres(`
    SELECT k.conrelid::regclass::text AS t, k.conname FROM pg_constraint k
    WHERE k.contype='f' AND k.connamespace='public'::regnamespace
      AND NOT EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid=k.conrelid AND i.indkey[0] = ANY(k.conkey))`);
  assert.deepEqual(sinIndice, []);
});

test("lo que es historia solo se puede añadir, y lo que es dinero no se puede borrar", async () => {
  const puede = async (tabla, que) => (await raiz.query("SELECT has_table_privilege('zoco_app', $1, $2) AS p", [tabla, que])).rows[0].p;
  for (const tabla of ["audit_logs", "security_events", "stock_movements", "customer_consents", "order_status_history", "invoices", "page_versions", "store_publications", "publication_pages", "discount_redemptions", "gift_card_transactions"]) {
    assert.equal(await puede(tabla, "INSERT"), true, tabla);
    assert.equal(await puede(tabla, "UPDATE"), false, "se puede cambiar " + tabla);
    assert.equal(await puede(tabla, "DELETE"), false, "se puede borrar " + tabla);
  }
  for (const tabla of ["orders", "payments", "refunds", "returns", "gift_cards"]) assert.equal(await puede(tabla, "DELETE"), false, "se puede borrar " + tabla);
});

test("no existe ninguna columna donde guardar una tarjeta o su código de seguridad", async () => {
  const malas = await nombres("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public' AND column_name ~* '(card_number|cardnumber|^pan$|cvv|cvc|security_code|card_exp)'");
  assert.deepEqual(malas, []);
});

test("los usuarios de la base de datos de la aplicación no son administradores ni se saltan las reglas", async () => {
  const r = await raiz.query("SELECT rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname IN ('zoco_app','zoco_acceso') ORDER BY 1");
  assert.deepEqual(r.rows, [
    { rolname: "zoco_acceso", rolsuper: false, rolbypassrls: false, rolcreatedb: false, rolcreaterole: false },
    { rolname: "zoco_app", rolsuper: false, rolbypassrls: false, rolcreatedb: false, rolcreaterole: false },
  ]);
});

test("los tres roles de partida reciben los permisos nuevos", async () => {
  const r = await raiz.query(`SELECT r.key, count(*)::int AS n FROM roles r JOIN role_permissions rp ON rp.role_id=r.id WHERE r.organization_id IS NULL GROUP BY 1 ORDER BY 1`);
  assert.deepEqual(r.rows, [{ key: "administrador", n: 28 }, { key: "lector", n: 7 }, { key: "propietario", n: 29 }]);
});

// ───────────────────────── Comportamiento, con el usuario de la aplicación ─────────────────────────

test("una compra completa se guarda, y otra organización no ve nada de ella", async () => {
  for (const tabla of d.conDatos) {
    const propia = await comoA((c) => c.query(`SELECT count(*)::int AS n FROM "${tabla}"`));
    const ajena = await comoB((c) => c.query(`SELECT count(*)::int AS n FROM "${tabla}"`));
    const nadie = await conOrganizacion(conexion, {}, (c) => c.query(`SELECT count(*)::int AS n FROM "${tabla}"`));
    assert.ok(propia.rows[0].n >= 1, "la organización A no ve sus " + tabla);
    assert.equal(ajena.rows[0].n, 0, "la organización B ve " + tabla + " de A");
    assert.equal(nadie.rows[0].n, 0, "sin organización se ve " + tabla);
  }
});

test("no se puede guardar nada a nombre de otra organización", async () => {
  await assert.rejects(comoB((c) => alta(c, "products", { organization_id: d.orgA, store_id: d.a1, title: "Intruso", slug: "intruso" })), { code: "42501" });
  await assert.rejects(comoB((c) => alta(c, "warehouses", { organization_id: d.orgA, code: "X", name: "Intruso" })), { code: "42501" });
});

test("un pedido no puede llevar un producto de otra organización, ni de otra tienda de la misma", async () => {
  const pedido = (org, tienda) => ({ organization_id: org, store_id: tienda, number: 1, email: "x@ejemplo.es", currency: "EUR", subtotal: "1", total: "1" });
  const linea = (org, tienda, order_id) => ({ organization_id: org, store_id: tienda, order_id, variant_id: d.variante, product_title: "x", delivery: "shipped", quantity: 1, unit_price: "1", total: "1" });
  await assert.rejects(comoB(async (c) => alta(c, "order_items", linea(d.orgB, d.b1, await alta(c, "orders", pedido(d.orgB, d.b1))))), { code: "23503" });
  await assert.rejects(comoA(async (c) => alta(c, "order_items", linea(d.orgA, d.a2, await alta(c, "orders", pedido(d.orgA, d.a2))))), { code: "23503" });
  // Tampoco una tienda puede colgar de una organización que no es la suya.
  await assert.rejects(comoA((c) => alta(c, "products", { organization_id: d.orgA, store_id: d.b1, title: "x", slug: "x" })), { code: "23503" });
});

test("el número de pedido no se repite dentro de una tienda, pero cada tienda lleva su cuenta", async () => {
  const pedido = (tienda) => ({ organization_id: d.orgA, store_id: tienda, number: 1, email: "x@ejemplo.es", currency: "EUR", subtotal: "1", total: "1" });
  await assert.rejects(comoA((c) => alta(c, "orders", pedido(d.a1))), { code: "23505" });
  assert.ok(await comoA((c) => alta(c, "orders", pedido(d.a2))));
});

test("la base de datos rechaza cantidades e importes imposibles", async () => {
  const t = { organization_id: d.orgA, store_id: d.a1 };
  await assert.rejects(comoA((c) => c.query("UPDATE cart_items SET quantity = 0")), { code: "23514" });
  await assert.rejects(comoA((c) => alta(c, "product_prices", { ...t, variant_id: d.variante, currency: "USD", amount: "-1" })), { code: "23514" });
  await assert.rejects(comoA((c) => c.query("UPDATE stock_items SET on_hand = -1")), { code: "23514" });
  await assert.rejects(comoA((c) => c.query("UPDATE payments SET card_last4 = '4242424242424242'")), { code: "23514" });
  await assert.rejects(comoA((c) => alta(c, "tax_rates", { ...t, tax_class_id: d.impuesto, country: "ES", name: "IVA", rate: "21" })), { code: "23514" });
  await assert.rejects(comoA((c) => alta(c, "stock_movements", { ...t, warehouse_id: d.almacen, variant_id: d.variante, quantity: 0, reason: "adjustment" })), { code: "23514" });
});

test("un producto solo puede tener una variante principal, y una tienda un solo tema activo", async () => {
  const t = { organization_id: d.orgA, store_id: d.a1 };
  await assert.rejects(comoA((c) => alta(c, "product_variants", { ...t, product_id: d.producto, title: "Otra", is_default: true })), { code: "23505" });
  await assert.rejects(comoA((c) => alta(c, "themes", { ...t, name: "Segundo", template_key: "belleza", is_active: true })), { code: "23505" });
  assert.ok(await comoA((c) => alta(c, "themes", { ...t, name: "Borrador", template_key: "belleza" })));
});

test("un archivo no se puede apuntar en la carpeta de otra organización", async () => {
  const archivo = (ruta) => ({ organization_id: d.orgA, storage_key: ruta, kind: "image", mime_type: "image/png", byte_size: 10, checksum_sha256: "x", original_name: "x.png" });
  await assert.rejects(comoA((c) => alta(c, "assets", archivo(`org/${d.orgB}/logo.png`))), { code: "23514" });
  await assert.rejects(comoA((c) => alta(c, "assets", archivo(`org/${d.orgA}/../${d.orgB}/logo.png`))), { code: "23514" });
  assert.ok(await comoA((c) => alta(c, "assets", archivo(`org/${d.orgA}/logo.png`))));
});

test("los movimientos de existencias, las facturas y los pedidos no se pueden alterar ni borrar", async () => {
  await assert.rejects(comoA((c) => c.query("UPDATE stock_movements SET quantity = 99")), { code: "42501" });
  await assert.rejects(comoA((c) => c.query("UPDATE invoices SET total = 0")), { code: "42501" });
  await assert.rejects(comoA((c) => c.query("DELETE FROM invoices")), { code: "42501" });
  await assert.rejects(comoA((c) => c.query("DELETE FROM orders")), { code: "42501" });
  await assert.rejects(comoA((c) => c.query("DELETE FROM payments")), { code: "42501" });
});

test("la aplicación no puede leer contraseñas ni crear personas por su cuenta", async () => {
  await assert.rejects(comoA((c) => c.query("SELECT password_hash FROM users")), { code: "42501" });
  await assert.rejects(comoA((c) => c.query("SELECT mfa_secret FROM users")), { code: "42501" });
  await assert.rejects(comoA((c) => c.query("SELECT * FROM users")), { code: "42501" });
  await assert.rejects(comoA((c) => c.query("INSERT INTO users (email, name, password_hash) VALUES ('x@ejemplo.es','x','x')")), { code: "42501" });
  await assert.rejects(comoA((c) => c.query("UPDATE users SET email = 'otra@ejemplo.es'")), { code: "42501" });
  await assert.rejects(comoA((c) => c.query("SELECT 1 FROM user_tokens")), { code: "42501" });
  await assert.rejects(comoA((c) => c.query("SELECT token_hash FROM sessions")), { code: "42501" });
});

test("cada persona ve a quienes comparten su organización, y solo puede cambiar su propio nombre", async () => {
  const ve = await comoA((c) => c.query("SELECT email FROM users ORDER BY email"));
  assert.deepEqual(ve.rows.map((f) => f.email), ["ana@ejemplo.es", "carmen@ejemplo.es"]);
  const cambia = await comoA((c) => c.query("UPDATE users SET name = 'Ana María'"));
  assert.equal(cambia.rowCount, 1);
  const nadie = await conOrganizacion(conexion, {}, (c) => c.query("SELECT id FROM users"));
  assert.equal(nadie.rowCount, 0);
});

test("se entra por las funciones de acceso: buscar por correo, abrir sesión y recuperarla solo si sigue viva", async () => {
  const sin = (tarea) => conOrganizacion(conexion, {}, tarea);
  const luis = await sin((c) => c.query("SELECT * FROM acceso_usuario_por_correo('LUIS@ejemplo.es')"));
  assert.equal(luis.rows[0].password_hash, "huella-de-luis");
  assert.equal((await sin((c) => c.query("SELECT * FROM acceso_usuario_por_correo('nadie@ejemplo.es')"))).rowCount, 0);

  const nueva = await sin((c) => c.query("SELECT acceso_registrar_usuario('nuria@ejemplo.es','Nuria','huella-de-nuria') AS id"));
  assert.match(nueva.rows[0].id, /^[0-9a-f-]{36}$/);

  await sin((c) => c.query("SELECT acceso_abrir_sesion($1,'huella-viva', now() + interval '1 hour', '203.0.113.5', 'Navegador')", [d.luis]));
  await sin((c) => c.query("SELECT acceso_abrir_sesion($1,'huella-caducada', now() - interval '1 minute', NULL, NULL)", [d.luis]));
  const viva = await sin((c) => c.query("SELECT * FROM acceso_sesion('huella-viva')"));
  assert.equal(viva.rows[0].user_id, d.luis);
  assert.equal((await sin((c) => c.query("SELECT * FROM acceso_sesion('huella-caducada')"))).rowCount, 0);
  assert.equal((await sin((c) => c.query("SELECT * FROM acceso_sesion('inventada')"))).rowCount, 0);

  // Cada persona ve y cierra solo sus sesiones; cerrada, deja de valer.
  assert.equal((await comoA((c) => c.query("SELECT id FROM sessions"))).rowCount, 0);
  assert.equal((await comoB((c) => c.query("SELECT id FROM sessions"))).rowCount, 2);
  await comoB((c) => c.query("UPDATE sessions SET revoked_at = now() WHERE id = $1", [viva.rows[0].id]));
  assert.equal((await sin((c) => c.query("SELECT * FROM acceso_sesion('huella-viva')"))).rowCount, 0);

  // Una persona desactivada pierde sus sesiones aunque no hayan caducado.
  await sin((c) => c.query("SELECT acceso_abrir_sesion($1,'huella-de-carmen', now() + interval '1 hour', NULL, NULL)", [d.carmen]));
  await raiz.query("UPDATE users SET is_active = false WHERE id = $1", [d.carmen]);
  assert.equal((await sin((c) => c.query("SELECT * FROM acceso_sesion('huella-de-carmen')"))).rowCount, 0);
  await raiz.query("UPDATE users SET is_active = true WHERE id = $1", [d.carmen]);
});

test("cada persona ve solo sus avisos, aunque sean de su misma organización", async () => {
  const deAna = await comoA((c) => c.query("SELECT title FROM notifications"));
  assert.deepEqual(deAna.rows.map((f) => f.title), ["Quedan pocas lámparas"]);
  const deCarmen = await como(d.orgA, d.carmen)((c) => c.query("SELECT title FROM notifications"));
  assert.deepEqual(deCarmen.rows.map((f) => f.title), ["Aviso para Carmen"]);
  assert.equal((await comoB((c) => c.query("SELECT 1 FROM notifications"))).rowCount, 0);
});

test("cupones, packs y tarjetas regalo: se guardan bien y la base de datos rechaza los datos imposibles", async () => {
  const t = { organization_id: d.orgA, store_id: d.a1 };
  const descuento = await comoA((c) => alta(c, "discounts", { ...t, name: "Diez por ciento", kind: "percentage", percent: "0.10" }));
  await comoA((c) => alta(c, "coupons", { ...t, discount_id: descuento, code: "BIENVENIDA" }));
  // El código no distingue mayúsculas: «bienvenida» ya existe.
  await assert.rejects(comoA((c) => alta(c, "coupons", { ...t, discount_id: descuento, code: "bienvenida" })), { code: "23505" });
  await assert.rejects(comoA((c) => alta(c, "discounts", { ...t, name: "Sin porcentaje", kind: "percentage" })), { code: "23514" });
  await assert.rejects(comoA((c) => alta(c, "discounts", { ...t, name: "Mil por cien", kind: "percentage", percent: "10" })), { code: "23514" });
  await assert.rejects(comoA((c) => alta(c, "discount_targets", { ...t, discount_id: descuento })), { code: "23514" });
  await comoA((c) => alta(c, "discount_targets", { ...t, discount_id: descuento, product_id: d.producto }));
  await comoA((c) => alta(c, "discount_redemptions", { ...t, discount_id: descuento, order_id: d.pedido, amount: "4.99" }));

  const pack = await comoA((c) => alta(c, "products", { ...t, title: "Pack de dos lámparas", slug: "pack-dos-lamparas", is_bundle: true }));
  const vPack = await comoA((c) => alta(c, "product_variants", { ...t, product_id: pack, title: "Pack", is_default: true }));
  await comoA((c) => alta(c, "bundle_items", { ...t, bundle_variant_id: vPack, component_variant_id: d.variante, quantity: 2 }));
  await assert.rejects(comoA((c) => alta(c, "bundle_items", { ...t, bundle_variant_id: vPack, component_variant_id: vPack, quantity: 2 })), { code: "23514" });
  await assert.rejects(comoA((c) => alta(c, "bundle_items", { ...t, bundle_variant_id: vPack, component_variant_id: d.variante, quantity: 100 })), { code: "23514" });

  const tarjeta = await comoA((c) => alta(c, "gift_cards", { ...t, code_hash: "huella-tarjeta-1", code_last4: "9F2K", currency: "EUR", initial_amount: "50", balance_amount: "50" }));
  await comoA((c) => alta(c, "gift_card_transactions", { ...t, gift_card_id: tarjeta, order_id: d.pedido, amount: "-20" }));
  await assert.rejects(comoA((c) => c.query("UPDATE gift_cards SET balance_amount = 80 WHERE id = $1", [tarjeta])), { code: "23514" });
  await assert.rejects(comoA((c) => c.query("UPDATE gift_cards SET balance_amount = -1 WHERE id = $1", [tarjeta])), { code: "23514" });
  await assert.rejects(comoA((c) => c.query("UPDATE gift_card_transactions SET amount = 0")), { code: "42501" });
  for (const tabla of ["discounts", "coupons", "bundle_items", "gift_cards", "gift_card_transactions"])
    assert.equal((await comoB((c) => c.query(`SELECT 1 FROM "${tabla}"`))).rowCount, 0, tabla);
});

test("una importación repetida no duplica: cada ficha de origen se apunta una sola vez", async () => {
  const t = { organization_id: d.orgA, store_id: d.a1 };
  const trabajo = await comoA((c) => alta(c, "import_jobs", { ...t, source: "woocommerce", entity: "products", total_rows: 2 }));
  await comoA((c) => alta(c, "import_job_errors", { ...t, import_job_id: trabajo, row_number: 2, message: "Falta el precio" }));
  const ficha = { ...t, source: "woocommerce", entity_type: "product", external_id: "1001", entity_id: d.producto };
  await comoA((c) => alta(c, "import_mappings", ficha));
  await assert.rejects(comoA((c) => alta(c, "import_mappings", ficha)), { code: "23505" });
  // La misma ficha de origen sí puede existir en otra tienda.
  await comoA((c) => alta(c, "import_mappings", { ...ficha, store_id: d.a2 }));
  await assert.rejects(comoA((c) => alta(c, "export_jobs", { organization_id: d.orgA, entity: "customers", format: "exe" })), { code: "23514" });
  assert.equal((await comoB((c) => c.query("SELECT 1 FROM import_jobs"))).rowCount, 0);
});

test("los sucesos de seguridad se pueden anotar sin organización, pero no a nombre de otra", async () => {
  const sin = (tarea) => conOrganizacion(conexion, {}, tarea);
  await sin((c) => c.query("INSERT INTO security_events (type, severity) VALUES ('entrada.fallida','warning')"));
  await assert.rejects(sin((c) => c.query("INSERT INTO security_events (organization_id, type) VALUES ($1,'x')", [d.orgA])), { code: "42501" });
  await comoA((c) => c.query("INSERT INTO security_events (organization_id, type) VALUES ($1,'clave.cambiada')", [d.orgA]));
  assert.equal((await comoA((c) => c.query("SELECT 1 FROM security_events"))).rowCount, 1);
  assert.equal((await comoB((c) => c.query("SELECT 1 FROM security_events"))).rowCount, 0);
});
