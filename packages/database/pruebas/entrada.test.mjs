// Las funciones de entrada al programa, contra PostgreSQL real y con el usuario de la aplicación.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { crearConexion, conOrganizacion } from "../dist/index.js";

const admin = new URL(process.env.ZOCO_PRUEBAS_ADMIN_URL ?? "postgresql://zoco:zoco@localhost:5432/postgres");
admin.pathname = "/zoco_prueba";
const app = new URL(admin); app.username = "zoco_app"; app.password = "zoco_app_pruebas";
const raiz = new pg.Client({ connectionString: admin.toString() });
const conexion = crearConexion(app.toString(), 3);
const sin = (sql, p) => conOrganizacion(conexion, {}, (c) => c.query(sql, p));
const como = (userId) => (sql, p) => conOrganizacion(conexion, { userId }, (c) => c.query(sql, p));
const d = {};

before(async () => {
  await raiz.connect();
  d.sara = (await sin("SELECT acceso_registrar_usuario('sara@ejemplo.es','Sara','huella-1') AS id")).rows[0].id;
  d.tomas = (await sin("SELECT acceso_registrar_usuario('tomas@ejemplo.es','Tomás','huella-t') AS id")).rows[0].id;
});
after(async () => { await conexion.end(); await raiz.end(); });

test("se sabe si ya hay alguna persona dada de alta", async () => {
  assert.equal((await sin("SELECT acceso_hay_personas() AS hay")).rows[0].hay, true);
});

test("ninguna función de acceso la puede usar cualquiera: solo la aplicación", async () => {
  const r = await raiz.query(`SELECT p.proname FROM pg_proc p WHERE p.proname LIKE 'acceso\\_%'
    AND (has_function_privilege('public', p.oid, 'EXECUTE') OR NOT has_function_privilege('zoco_app', p.oid, 'EXECUTE')
         OR NOT p.prosecdef OR pg_get_userbyid(p.proowner) <> 'zoco_acceso')`);
  assert.deepEqual(r.rows, []);
  const cuantas = await raiz.query("SELECT count(*)::int AS n FROM pg_proc WHERE proname LIKE 'acceso\\_%'");
  assert.equal(cuantas.rows[0].n, 19);
});

test("administra la instalación quien es propietario de la primera organización, y nadie más", async () => {
  const administra = async (usuario) => (await sin("SELECT acceso_administra_la_instalacion($1) AS si", [usuario])).rows[0].si;
  const rol = async (clave) => (await raiz.query("SELECT id FROM roles WHERE key = $1 AND organization_id IS NULL", [clave])).rows[0].id;
  const persona = async (correo) => (await sin("SELECT acceso_registrar_usuario($1, 'Persona', 'huella') AS id", [correo])).rows[0].id;
  // Las pruebas comparten base de datos: la primera organización es la de fecha más antigua, y se le pone una anterior a todas.
  const primera = (await raiz.query("INSERT INTO organizations (name, slug, created_at) VALUES ('La primera', 'la-primera-de-todas', '1999-01-01') RETURNING id")).rows[0].id;
  const segunda = (await raiz.query("INSERT INTO organizations (name, slug) VALUES ('La segunda', 'la-segunda-de-todas') RETURNING id")).rows[0].id;
  const [duena, ayudante, otra, nadie] = await Promise.all(["duena@ejemplo.es", "ayudante@ejemplo.es", "otra-duena@ejemplo.es", "nadie@ejemplo.es"].map(persona));
  await raiz.query("INSERT INTO memberships (organization_id, user_id, role_id) VALUES ($1,$2,$3), ($1,$4,$5), ($6,$7,$3)",
    [primera, duena, await rol("propietario"), ayudante, await rol("administrador"), segunda, otra]);
  assert.deepEqual(await Promise.all([duena, ayudante, otra, nadie].map(administra)), [true, false, false, false]);
  // Un rol propio de la organización que se llame igual no vale: tiene que ser el de sistema.
  const falso = (await raiz.query("INSERT INTO roles (organization_id, key, name) VALUES ($1, 'propietario', 'Propietario de pega') RETURNING id", [primera])).rows[0].id;
  await raiz.query("UPDATE memberships SET role_id = $1 WHERE user_id = $2", [falso, ayudante]);
  assert.equal(await administra(ayudante), false);
  // Si la propiedad pasa a otra persona, pasa también la administración de la instalación.
  await raiz.query("UPDATE memberships SET role_id = $1 WHERE user_id = $2", [await rol("propietario"), ayudante]);
  await raiz.query("UPDATE memberships SET role_id = $1 WHERE user_id = $2", [await rol("administrador"), duena]);
  assert.deepEqual(await Promise.all([duena, ayudante].map(administra)), [false, true]);
  // Una organización borrada no cuenta: la primera pasa a ser la siguiente.
  await raiz.query("UPDATE organizations SET deleted_at = now() WHERE id = $1", [primera]);
  await raiz.query("UPDATE organizations SET created_at = '1999-06-01' WHERE id = $1", [segunda]);
  assert.deepEqual(await Promise.all([ayudante, otra].map(administra)), [false, true]);
  await raiz.query("DELETE FROM organizations WHERE id = ANY($1)", [[primera, segunda]]);
});

test("cambiar la contraseña cierra las demás sesiones y deja abierta la actual", async () => {
  const s1 = (await sin("SELECT acceso_abrir_sesion($1,'sesion-sara-1', now() + interval '1 hour', NULL, NULL) AS id", [d.sara])).rows[0].id;
  await sin("SELECT acceso_abrir_sesion($1,'sesion-sara-2', now() + interval '1 hour', NULL, NULL)", [d.sara]);
  await sin("SELECT acceso_abrir_sesion($1,'sesion-tomas', now() + interval '1 hour', NULL, NULL)", [d.tomas]);
  await sin("SELECT acceso_cambiar_clave($1,'huella-2',$2)", [d.sara, s1]);
  assert.equal((await sin("SELECT * FROM acceso_usuario($1)", [d.sara])).rows[0].password_hash, "huella-2");
  assert.equal((await sin("SELECT * FROM acceso_sesion('sesion-sara-1')")).rowCount, 1);
  assert.equal((await sin("SELECT * FROM acceso_sesion('sesion-sara-2')")).rowCount, 0);
  assert.equal((await sin("SELECT * FROM acceso_sesion('sesion-tomas')")).rowCount, 1, "no debe tocar las sesiones de otra persona");
  await sin("SELECT acceso_cambiar_clave($1,'huella-3',NULL)", [d.sara]);
  assert.equal((await sin("SELECT * FROM acceso_sesion('sesion-sara-1')")).rowCount, 0);
});

test("una sesión se alarga mientras se usa, pero nunca más de siete días desde que se abrió", async () => {
  const id = (await sin("SELECT acceso_abrir_sesion($1,'sesion-larga', now() + interval '1 hour', NULL, NULL) AS id", [d.tomas])).rows[0].id;
  await sin("SELECT acceso_tocar_sesion($1, now() + interval '12 hours')", [id]);
  const doce = (await sin("SELECT expires_at > now() + interval '11 hours' AS vale FROM acceso_sesion('sesion-larga')")).rows[0].vale;
  assert.equal(doce, true);
  await sin("SELECT acceso_tocar_sesion($1, now() + interval '30 days')", [id]);
  const tope = (await sin("SELECT expires_at < now() + interval '7 days 1 minute' AS vale FROM acceso_sesion('sesion-larga')")).rows[0].vale;
  assert.equal(tope, true);
  await sin("SELECT acceso_sesion_verificada($1)", [id]);
  assert.ok((await sin("SELECT mfa_verified_at FROM acceso_sesion('sesion-larga')")).rows[0].mfa_verified_at);
});

test("un enlace de un solo uso vale una vez, para su propósito, y pedir otro anula el anterior", async () => {
  await sin("SELECT acceso_crear_enlace($1,'password_reset','enlace-1', now() + interval '1 hour')", [d.sara]);
  assert.equal((await sin("SELECT acceso_usar_enlace('enlace-1','email_verification') AS de")).rows[0].de, null);
  assert.equal((await sin("SELECT acceso_usar_enlace('enlace-1','password_reset') AS de")).rows[0].de, d.sara);
  assert.equal((await sin("SELECT acceso_usar_enlace('enlace-1','password_reset') AS de")).rows[0].de, null);
  await sin("SELECT acceso_crear_enlace($1,'password_reset','enlace-2', now() + interval '1 hour')", [d.sara]);
  await sin("SELECT acceso_crear_enlace($1,'password_reset','enlace-3', now() + interval '1 hour')", [d.sara]);
  assert.equal((await sin("SELECT acceso_usar_enlace('enlace-2','password_reset') AS de")).rows[0].de, null);
  assert.equal((await sin("SELECT acceso_usar_enlace('enlace-3','password_reset') AS de")).rows[0].de, d.sara);
});

test("un enlace caducado no vale, ni el de una persona desactivada", async () => {
  await sin("SELECT acceso_crear_enlace($1,'password_reset','enlace-viejo', now() - interval '1 minute')", [d.sara]);
  assert.equal((await sin("SELECT acceso_usar_enlace('enlace-viejo','password_reset') AS de")).rows[0].de, null);
  await sin("SELECT acceso_crear_enlace($1,'password_reset','enlace-inactivo', now() + interval '1 hour')", [d.tomas]);
  await raiz.query("UPDATE users SET is_active = false WHERE id = $1", [d.tomas]);
  assert.equal((await sin("SELECT acceso_usar_enlace('enlace-inactivo','password_reset') AS de")).rows[0].de, null);
  await raiz.query("UPDATE users SET is_active = true WHERE id = $1", [d.tomas]);
});

test("el doble paso se guarda, se activa al confirmarlo y al quitarlo se borran sus códigos de rescate", async () => {
  await sin("SELECT acceso_guardar_doble_paso($1,'secreto-cifrado')", [d.sara]);
  let u = (await sin("SELECT * FROM acceso_usuario($1)", [d.sara])).rows[0];
  assert.equal(u.mfa_secret, "secreto-cifrado");
  assert.equal(u.mfa_enabled_at, null);
  await sin("SELECT acceso_activar_doble_paso($1)", [d.sara]);
  u = (await sin("SELECT * FROM acceso_usuario($1)", [d.sara])).rows[0];
  assert.ok(u.mfa_enabled_at);
  await como(d.sara)("INSERT INTO mfa_recovery_codes (user_id, code_hash) VALUES ($1,'rescate-1'),($1,'rescate-2')", [d.sara]);
  assert.equal((await como(d.tomas)("SELECT 1 FROM mfa_recovery_codes")).rowCount, 0, "otra persona no ve los códigos");
  assert.equal((await sin("SELECT acceso_gastar_codigo_de_rescate($1,'rescate-1') AS vale", [d.sara])).rows[0].vale, true);
  assert.equal((await sin("SELECT acceso_gastar_codigo_de_rescate($1,'rescate-1') AS vale", [d.sara])).rows[0].vale, false, "un código de rescate solo vale una vez");
  assert.equal((await sin("SELECT acceso_gastar_codigo_de_rescate($1,'rescate-2') AS vale", [d.tomas])).rows[0].vale, false, "no vale el código de otra persona");
  await sin("SELECT acceso_quitar_doble_paso($1)", [d.sara]);
  u = (await sin("SELECT * FROM acceso_usuario($1)", [d.sara])).rows[0];
  assert.equal(u.mfa_secret, null);
  assert.equal((await como(d.sara)("SELECT 1 FROM mfa_recovery_codes")).rowCount, 0);
});

test("activar el doble paso sin haber guardado un secreto no hace nada", async () => {
  await sin("SELECT acceso_activar_doble_paso($1)", [d.tomas]);
  assert.equal((await sin("SELECT * FROM acceso_usuario($1)", [d.tomas])).rows[0].mfa_enabled_at, null);
});

test("una organización nueva se crea con el usuario de la aplicación, con su primera persona como propietaria", async () => {
  const id = (await raiz.query("SELECT gen_random_uuid() AS id")).rows[0].id;
  const rol = (await raiz.query("SELECT id FROM roles WHERE key='propietario' AND organization_id IS NULL")).rows[0].id;
  await conOrganizacion(conexion, { organizationId: id, userId: d.sara }, async (c) => {
    await c.query("INSERT INTO organizations (id, name, slug) VALUES ($1,'Sara S. L.','sara-sl')", [id]);
    await c.query("INSERT INTO memberships (organization_id, user_id, role_id) VALUES ($1,$2,$3)", [id, d.sara, rol]);
    await c.query("INSERT INTO audit_logs (organization_id, actor_user_id, action, entity_type, entity_id) VALUES ($1,$2,'organizacion.crear','organizacion',$3)", [id, d.sara, String(id)]);
  });
  const mias = await como(d.sara)("SELECT organization_id FROM memberships");
  assert.deepEqual(mias.rows.map((f) => f.organization_id), [id]);
  // Con otra organización fijada no se puede crear esta.
  const otra = (await raiz.query("SELECT gen_random_uuid() AS id")).rows[0].id;
  await assert.rejects(conOrganizacion(conexion, { organizationId: id }, (c) => c.query("INSERT INTO organizations (id, name, slug) VALUES ($1,'Otra','otra-x')", [otra])), { code: "42501" });
});

test("la aplicación no puede cambiar los permisos de los roles de sistema, solo los de los roles propios", async () => {
  const org = (await raiz.query("INSERT INTO organizations (name, slug) VALUES ('Roles S. L.','roles-sl') RETURNING id")).rows[0].id;
  const sistema = (await raiz.query("SELECT id FROM roles WHERE key='lector' AND organization_id IS NULL")).rows[0].id;
  const permiso = (await raiz.query("SELECT id FROM permissions WHERE key='pagos.reembolsar'")).rows[0].id;
  const enOrg = (sql, p) => conOrganizacion(conexion, { organizationId: org }, (c) => c.query(sql, p));
  await assert.rejects(enOrg("INSERT INTO role_permissions (role_id, permission_id) VALUES ($1,$2)", [sistema, permiso]), { code: "42501" });
  assert.equal((await enOrg("DELETE FROM role_permissions WHERE role_id = $1", [sistema])).rowCount, 0);
  assert.ok((await enOrg("SELECT 1 FROM role_permissions WHERE role_id = $1", [sistema])).rowCount >= 7, "los permisos del rol de sistema se siguen viendo");
  const propio = (await enOrg("INSERT INTO roles (organization_id, key, name) VALUES ($1,'almacen','Almacén') RETURNING id", [org])).rows[0].id;
  await enOrg("INSERT INTO role_permissions (role_id, permission_id) VALUES ($1,$2)", [propio, permiso]);
  // Otra organización no ve ni toca ese rol propio.
  const otra = (await raiz.query("INSERT INTO organizations (name, slug) VALUES ('Ajena S. L.','ajena-sl') RETURNING id")).rows[0].id;
  const ajena = (sql, p) => conOrganizacion(conexion, { organizationId: otra }, (c) => c.query(sql, p));
  assert.equal((await ajena("SELECT 1 FROM role_permissions WHERE role_id = $1", [propio])).rowCount, 0);
  await assert.rejects(ajena("INSERT INTO role_permissions (role_id, permission_id) VALUES ($1,$2)", [propio, permiso]), { code: "42501" });
});

test("una invitación y una clave de la API se reconocen por su huella, solo mientras siguen vivas", async () => {
  const org = (await raiz.query("INSERT INTO organizations (name, slug) VALUES ('Invita S. L.','invita-sl') RETURNING id")).rows[0].id;
  const rol = (await raiz.query("SELECT id FROM roles WHERE key='lector' AND organization_id IS NULL")).rows[0].id;
  const enOrg = (sql, p) => conOrganizacion(conexion, { organizationId: org }, (c) => c.query(sql, p));
  await enOrg("INSERT INTO invitations (organization_id, email, role_id, token_hash, expires_at) VALUES ($1,'SARA@ejemplo.es',$2,'huella-invitacion', now() + interval '7 days')", [org, rol]);
  const inv = (await sin("SELECT * FROM acceso_invitacion('huella-invitacion')")).rows[0];
  assert.equal(inv.organization_name, "Invita S. L.");
  assert.equal(inv.role_name, "Solo lectura");
  assert.equal(inv.user_id, d.sara, "debe decir que ese correo ya tiene cuenta, escriba como se escriba");
  assert.equal((await sin("SELECT * FROM acceso_invitacion('otra-huella')")).rowCount, 0);
  // No puede haber dos invitaciones vivas para el mismo correo, ni la misma persona dos veces en la organización.
  await assert.rejects(enOrg("INSERT INTO invitations (organization_id, email, role_id, token_hash, expires_at) VALUES ($1,'sara@ejemplo.es',$2,'huella-2', now() + interval '7 days')", [org, rol]), { code: "23505" });
  await enOrg("INSERT INTO memberships (organization_id, user_id, role_id) VALUES ($1,$2,$3)", [org, d.sara, rol]);
  await assert.rejects(enOrg("INSERT INTO memberships (organization_id, user_id, role_id) VALUES ($1,$2,$3)", [org, d.sara, rol]), { code: "23505" });

  await enOrg("INSERT INTO api_keys (organization_id, name, key_prefix, key_hash, scopes) VALUES ($1,'Almacén','zoco_abcd','huella-clave','{productos.ver,pedidos.ver}')", [org]);
  const clave = (await sin("SELECT * FROM acceso_clave_de_api('huella-clave')")).rows[0];
  assert.equal(clave.organization_id, org);
  assert.deepEqual(clave.scopes, ["productos.ver", "pedidos.ver"]);
  assert.ok((await raiz.query("SELECT last_used_at FROM api_keys WHERE key_hash='huella-clave'")).rows[0].last_used_at, "debe apuntar cuándo se usó");
  await enOrg("UPDATE api_keys SET revoked_at = now() WHERE key_hash = 'huella-clave'");
  assert.equal((await sin("SELECT * FROM acceso_clave_de_api('huella-clave')")).rowCount, 0, "una clave anulada no vale");
  await enOrg("INSERT INTO api_keys (organization_id, name, key_prefix, key_hash, scopes, expires_at) VALUES ($1,'Caducada','zoco_efgh','huella-caducada','{}', now() - interval '1 day')", [org]);
  assert.equal((await sin("SELECT * FROM acceso_clave_de_api('huella-caducada')")).rowCount, 0, "una clave caducada no vale");
});
