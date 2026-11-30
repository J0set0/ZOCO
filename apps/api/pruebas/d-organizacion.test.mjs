// La organización: personas, invitaciones, roles, claves de la API y registro de actividad. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario, entrarComo, rolDeSistema } from "./_ayuda.mjs";

let e, a, b; // el entorno y dos organizaciones con su propietaria
const d = {};
const CLAVE = "una frase larga para entrar";
const enlaceDe = (link) => link.match(/clave=([\w-]+)/)[1];

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
  d.lector = await rolDeSistema(e, "lector"); d.admin = await rolDeSistema(e, "administrador"); d.propietario = await rolDeSistema(e, "propietario");
});
after(() => e.cerrar());

test("cada persona ve sus organizaciones, puede crear otra y cambiar entre ellas", async () => {
  let r = await a.nav.get("/organizations");
  assert.deepEqual(r.datos.data.map((o) => [o.name, o.role.key, o.current]), [["Bici Sur", "propietario", true]]);
  r = await a.nav.post("/organizations", { name: "Bici Sur Portugal" });
  assert.equal(r.status, 201);
  assert.equal(r.datos.slug, "bici-sur-portugal");
  d.segunda = r.datos.id;
  r = await a.nav.get("/organizations");
  assert.equal(r.datos.data.length, 2);
  assert.equal((await a.nav.get("/organizations/current")).datos.name, "Bici Sur");
  assert.equal((await a.nav.post("/auth/switch-organization", { organizationId: d.segunda })).status, 200);
  assert.equal((await a.nav.get("/organizations/current")).datos.name, "Bici Sur Portugal");
  assert.equal((await a.nav.post("/auth/switch-organization", { organizationId: b.org })).status, 404, "no se puede entrar en una organización ajena");
  assert.equal((await a.nav.post("/auth/switch-organization", { organizationId: a.org })).status, 200);
  r = await a.nav.patch("/organizations/current", { name: "Bici Sur, S. L." });
  assert.equal(r.datos.name, "Bici Sur, S. L.");
  assert.equal((await a.nav.patch("/organizations/current", { name: "" })).status, 422);
});

test("la lista de personas dice quién es cada una, y nunca devuelve contraseñas", async () => {
  const r = await a.nav.get("/members");
  assert.equal(r.status, 200);
  assert.equal(r.datos.data.length, 1);
  const yo = r.datos.data[0];
  assert.equal(yo.you, true);
  assert.equal(yo.role.key, "propietario");
  assert.equal(yo.user.email, a.correo);
  assert.doesNotMatch(r.texto, /password|scrypt|mfaSecret/i);
  d.pertenenciaDeA = yo.id;
});

test("la organización no puede quedarse sin propietario", async () => {
  let r = await a.nav.patch("/members/" + d.pertenenciaDeA, { roleId: d.lector });
  assert.equal(r.status, 409);
  assert.match(r.datos.title, /sin propietario/);
  r = await a.nav.borrar("/members/" + d.pertenenciaDeA);
  assert.equal(r.status, 409);
  assert.equal((await a.nav.get("/members")).datos.data.length, 1);
});

test("invitar devuelve el enlace una vez y dice con claridad si el correo ha salido o no", async () => {
  let r = await a.nav.post("/invitations", { email: "no-es-correo", roleId: d.lector });
  assert.equal(r.status, 422);
  r = await a.nav.post("/invitations", { email: "Marta@Ejemplo.es", roleId: d.lector });
  assert.equal(r.status, 201, r.texto);
  assert.equal(r.datos.email, "marta@ejemplo.es");
  assert.equal(r.datos.emailed, false, "sin servidor de correo no se puede decir que se ha enviado");
  assert.match(r.datos.link, /^http:\/\/localhost:3000\/invitacion\?clave=[\w-]{40,}$/);
  d.invitacionMarta = r.datos.id; d.enlaceMarta = enlaceDe(r.datos.link);
  r = await a.nav.post("/invitations", { email: "marta@ejemplo.es", roleId: d.admin });
  assert.equal(r.status, 409, "no puede haber dos invitaciones pendientes para el mismo correo");
  const lista = await a.nav.get("/invitations");
  assert.deepEqual(lista.datos.data.map((i) => [i.email, i.role.key, i.expired]), [["marta@ejemplo.es", "lector", false]]);
  assert.ok(!lista.texto.includes(d.enlaceMarta), "el enlace no se vuelve a enseñar");
  const guardado = await e.raiz.query("SELECT token_hash FROM invitations WHERE id = $1", [d.invitacionMarta]);
  assert.notEqual(guardado.rows[0].token_hash, d.enlaceMarta, "en la base de datos solo queda la huella");
});

test("quien recibe la invitación ve a qué le invitan y, al aceptar con una contraseña buena, entra con ese rol", async () => {
  const marta = new Navegador(e.base);
  let r = await marta.get("/auth/invitations/" + d.enlaceMarta);
  assert.deepEqual({ ...r.datos, expiresAt: undefined }, { organizationName: "Bici Sur, S. L.", email: "marta@ejemplo.es", roleName: "Solo lectura", accountExists: false, expiresAt: undefined });
  assert.equal((await marta.get("/auth/invitations/un-enlace-inventado-que-no-existe")).status, 422);
  r = await marta.post(`/auth/invitations/${d.enlaceMarta}/accept`, { name: "Marta Ruiz", password: "corta" });
  assert.equal(r.status, 422);
  r = await marta.post(`/auth/invitations/${d.enlaceMarta}/accept`, { password: CLAVE });
  assert.equal(r.status, 422, "una cuenta nueva necesita nombre");
  await e.olvidarTopes();
  r = await marta.post(`/auth/invitations/${d.enlaceMarta}/accept`, { name: "Marta Ruiz", password: CLAVE });
  assert.equal(r.status, 200, r.texto);
  const s = (await marta.get("/auth/session")).datos;
  assert.equal(s.user.name, "Marta Ruiz");
  assert.equal(s.organization.name, "Bici Sur, S. L.");
  assert.equal(s.role, "lector");
  assert.equal(s.permissions.length, 7);
  d.marta = marta; d.martaId = s.user.id;
  await e.olvidarTopes();
  r = await new Navegador(e.base).post(`/auth/invitations/${d.enlaceMarta}/accept`, { name: "Otra", password: CLAVE });
  assert.equal(r.status, 422, "una invitación no vale dos veces");
  assert.equal((await a.nav.get("/invitations")).datos.data.length, 0);
  assert.equal((await a.nav.get("/members")).datos.data.length, 2);
  await e.olvidarTopes();
});

test("quien solo puede leer no gestiona personas, ni invitaciones, ni claves, ni ve el registro de actividad", async () => {
  for (const [metodo, ruta, cuerpo] of [["GET", "/members"], ["GET", "/invitations"], ["POST", "/invitations", { email: "x@ejemplo.es", roleId: d.lector }], ["GET", "/roles"],
    ["POST", "/roles", { name: "Truco", permissions: [] }], ["GET", "/api-keys"], ["GET", "/audit-logs"], ["PATCH", "/organizations/current", { name: "Mía" }]]) {
    const r = await d.marta.pedir(metodo, ruta, cuerpo);
    assert.equal(r.status, 403, metodo + " " + ruta);
    assert.equal(r.datos.code, "acceso.sin_permiso");
  }
  assert.equal((await d.marta.get("/permissions")).status, 200);
  assert.equal((await d.marta.get("/organizations/current")).status, 200);
});

test("quien ya tiene cuenta acepta la invitación con su contraseña y pasa a estar en dos organizaciones", async () => {
  let r = await a.nav.post("/invitations", { email: b.correo, roleId: d.admin });
  assert.equal(r.status, 201);
  const enlace = enlaceDe(r.datos.link);
  const invitada = new Navegador(e.base);
  assert.equal((await invitada.get("/auth/invitations/" + enlace)).datos.accountExists, true);
  r = await invitada.post(`/auth/invitations/${enlace}/accept`, { password: "no es su contraseña" });
  assert.equal(r.status, 422);
  assert.deepEqual(r.datos.errors, [{ field: "password", message: "La contraseña no es correcta" }]);
  await e.olvidarTopes();
  r = await invitada.post(`/auth/invitations/${enlace}/accept`, { password: b.clave });
  assert.equal(r.status, 200, r.texto);
  const s = (await invitada.get("/auth/session")).datos;
  assert.equal(s.organization.name, "Bici Sur, S. L.");
  assert.equal(s.role, "administrador");
  assert.deepEqual((await invitada.get("/organizations")).datos.data.map((o) => o.name).sort(), ["Bici Sur, S. L.", "Papelería Azahar"]);
  d.adminEnA = invitada;
  await e.olvidarTopes();
});

test("nadie puede dar más permisos de los que tiene", async () => {
  // La administradora no tiene «organizacion.administrar»: no puede hacer propietario a nadie ni tocar a la propietaria.
  let r = await d.adminEnA.post("/invitations", { email: "trepa@ejemplo.es", roleId: d.propietario });
  assert.equal(r.status, 403);
  assert.match(r.datos.detail, /organizacion\.administrar/);
  r = await d.adminEnA.patch("/members/" + d.pertenenciaDeA, { roleId: d.lector });
  assert.equal(r.status, 403);
  r = await d.adminEnA.borrar("/members/" + d.pertenenciaDeA);
  assert.equal(r.status, 403);
  const miembros = (await d.adminEnA.get("/members")).datos.data;
  const yo = miembros.find((m) => m.you);
  r = await d.adminEnA.patch("/members/" + yo.id, { roleId: d.propietario });
  assert.equal(r.status, 403, "tampoco puede hacerse propietaria a sí misma");
  // Sí puede gestionar a quien tiene menos permisos que ella.
  const marta = miembros.find((m) => m.user.id === d.martaId);
  r = await d.adminEnA.patch("/members/" + marta.id, { roleId: d.admin });
  assert.equal(r.status, 200);
  assert.equal(r.datos.role.key, "administrador");
  r = await a.nav.patch("/members/" + marta.id, { roleId: d.lector });
  assert.equal(r.status, 200);
});

test("se pueden crear roles propios, pero los de sistema no se tocan", async () => {
  let r = await a.nav.post("/roles", { name: "Almacén", permissions: ["existencias.ver", "existencias.gestionar", "productos.ver", "no.existe"] });
  assert.equal(r.status, 422);
  assert.match(r.datos.errors[0].message, /no\.existe/);
  r = await a.nav.post("/roles", { name: "Almacén", permissions: ["existencias.ver", "existencias.gestionar", "productos.ver"] });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.key, r.datos.system, r.datos.permissions], ["almacen", false, ["existencias.gestionar", "existencias.ver", "productos.ver"]]);
  d.rolAlmacen = r.datos.id;
  assert.equal((await a.nav.post("/roles", { name: "almacén", permissions: [] })).status, 409);
  assert.equal((await a.nav.post("/roles", { name: "Propietario", permissions: [] })).status, 409, "no se puede suplantar un rol de sistema");
  r = await a.nav.patch("/roles/" + d.rolAlmacen, { permissions: ["existencias.ver"] });
  assert.deepEqual(r.datos.permissions, ["existencias.ver"]);
  r = await a.nav.patch("/roles/" + d.lector, { permissions: ["pagos.reembolsar"] });
  assert.equal(r.status, 403);
  assert.equal((await a.nav.borrar("/roles/" + d.propietario)).status, 403);
  const lista = (await a.nav.get("/roles")).datos.data;
  assert.deepEqual(lista.map((x) => [x.key, x.system]), [["propietario", true], ["administrador", true], ["lector", true], ["almacen", false]]);
  assert.equal(lista.find((x) => x.key === "lector").permissions.length, 7, "el rol de sistema sigue intacto");
});

test("un rol en uso no se puede borrar; libre, sí", async () => {
  const miembros = (await a.nav.get("/members")).datos.data;
  const marta = miembros.find((m) => m.user.id === d.martaId);
  assert.equal((await a.nav.patch("/members/" + marta.id, { roleId: d.rolAlmacen })).status, 200);
  let r = await a.nav.borrar("/roles/" + d.rolAlmacen);
  assert.equal(r.status, 409);
  assert.equal((await a.nav.patch("/members/" + marta.id, { roleId: d.lector })).status, 200);
  r = await a.nav.borrar("/roles/" + d.rolAlmacen);
  assert.equal(r.status, 204);
  assert.equal((await a.nav.get("/roles/" + d.rolAlmacen)).status, 404);
});

test("otra organización no ve ni toca las personas, invitaciones ni roles de esta", async () => {
  const rol = (await a.nav.post("/roles", { name: "Tienda", permissions: ["tiendas.ver"] })).datos;
  const inv = (await a.nav.post("/invitations", { email: "pendiente@ejemplo.es", roleId: d.lector })).datos;
  assert.deepEqual((await b.nav.get("/members")).datos.data.map((m) => m.user.email), [b.correo]);
  assert.equal((await b.nav.get("/invitations")).datos.data.length, 0);
  assert.ok(!(await b.nav.get("/roles")).datos.data.some((x) => x.key === "tienda"));
  assert.equal((await b.nav.patch("/members/" + d.pertenenciaDeA, { roleId: d.lector })).status, 404);
  assert.equal((await b.nav.borrar("/members/" + d.pertenenciaDeA)).status, 404);
  assert.equal((await b.nav.borrar("/invitations/" + inv.id)).status, 404);
  assert.equal((await b.nav.patch("/roles/" + rol.id, { name: "Robado" })).status, 404);
  assert.equal((await b.nav.post("/invitations", { email: "x@ejemplo.es", roleId: rol.id })).status, 422, "no puede usar un rol propio de otra organización");
  assert.equal((await a.nav.borrar("/invitations/" + inv.id)).status, 204);
  assert.equal((await a.nav.borrar("/invitations/" + inv.id)).status, 404);
  d.enlaceAnulado = enlaceDe(inv.link);
});

test("una invitación anulada o caducada ya no se puede aceptar", async () => {
  assert.equal((await new Navegador(e.base).get("/auth/invitations/" + d.enlaceAnulado)).status, 422);
  const inv = (await a.nav.post("/invitations", { email: "tarde@ejemplo.es", roleId: d.lector })).datos;
  await e.raiz.query("UPDATE invitations SET expires_at = now() - interval '1 minute' WHERE id = $1", [inv.id]);
  const r = await new Navegador(e.base).post(`/auth/invitations/${enlaceDe(inv.link)}/accept`, { name: "Tarde", password: CLAVE });
  assert.equal(r.status, 422);
  assert.equal((await a.nav.get("/invitations")).datos.data[0].expired, true);
  // Caducada, deja sitio a una invitación nueva para el mismo correo.
  assert.equal((await a.nav.post("/invitations", { email: "tarde@ejemplo.es", roleId: d.lector })).status, 201);
  await e.olvidarTopes();
});

test("una clave de la API se enseña una sola vez y solo sirve para los permisos que se le dieron", async () => {
  let r = await a.nav.post("/api-keys", { name: "Programa del almacén", scopes: [] });
  assert.equal(r.status, 422);
  r = await a.nav.post("/api-keys", { name: "Programa del almacén", scopes: ["usuarios.gestionar"], expiresAt: "2020-01-01" });
  assert.equal(r.status, 422);
  // Para poder invitar como «Solo lectura», la clave necesita también los permisos de ese rol: nadie da más de lo que tiene.
  const LECTURA = ["tiendas.ver", "productos.ver", "existencias.ver", "clientes.ver", "pedidos.ver", "pagos.ver", "analitica.ver"];
  r = await a.nav.post("/api-keys", { name: "Programa del almacén", scopes: ["usuarios.gestionar", ...LECTURA] });
  assert.equal(r.status, 201, r.texto);
  assert.match(r.datos.key, /^zoco_[\w-]{8}_[\w-]{43}$/);
  assert.equal(r.datos.keyPrefix, r.datos.key.slice(0, 13));
  d.clave = r.datos.key; d.claveId = r.datos.id;
  const lista = await a.nav.get("/api-keys");
  assert.equal(lista.datos.data[0].name, "Programa del almacén");
  assert.ok(!lista.texto.includes(d.clave) && !/keyHash/i.test(lista.texto), "la clave no se vuelve a enseñar");

  const programa = (metodo, ruta, cuerpo) => new Navegador(e.base).pedir(metodo, ruta, cuerpo, { cabeceras: { authorization: "Bearer " + d.clave } });
  r = await programa("GET", "/members");
  assert.equal(r.status, 200);
  assert.equal(r.datos.data.length, 3);
  r = await programa("POST", "/invitations", { email: "desde-programa@ejemplo.es", roleId: d.lector });
  assert.equal(r.status, 201, "un programa no necesita el sello del panel");
  r = await programa("POST", "/invitations", { email: "otro-desde-programa@ejemplo.es", roleId: d.admin });
  assert.equal(r.status, 403, "un programa tampoco puede dar más permisos de los que tiene");
  assert.equal((await programa("GET", "/audit-logs")).status, 403, "no tiene ese permiso");
  assert.equal((await programa("GET", "/auth/session")).status, 403, "una clave no es una persona");
  assert.equal((await programa("POST", "/auth/password/change", { currentPassword: "x", newPassword: CLAVE })).status, 403);
  assert.equal((await new Navegador(e.base).pedir("GET", "/members", undefined, { cabeceras: { authorization: "Bearer zoco_inventada_del_todo" } })).status, 401);
  // La administradora no puede crear una clave con más permisos de los suyos.
  assert.equal((await d.adminEnA.post("/api-keys", { name: "Trepa", scopes: ["organizacion.administrar"] })).status, 403);
});

test("una clave anulada deja de valer al momento", async () => {
  assert.equal((await a.nav.borrar("/api-keys/" + d.claveId)).status, 204);
  const r = await new Navegador(e.base).pedir("GET", "/members", undefined, { cabeceras: { authorization: "Bearer " + d.clave } });
  assert.equal(r.status, 401);
  assert.equal((await a.nav.borrar("/api-keys/" + d.claveId)).status, 404);
  assert.ok((await a.nav.get("/api-keys")).datos.data[0].revokedAt);
});

test("el registro de actividad dice quién hizo qué, del más reciente al más antiguo, y se puede filtrar y paginar", async () => {
  let r = await a.nav.get("/audit-logs?limit=100");
  assert.equal(r.status, 200);
  const acciones = r.datos.data.map((x) => x.action);
  for (const esperada of ["organizacion.cambiar", "invitacion.crear", "invitacion.aceptar", "persona.cambiar", "rol.crear", "rol.borrar", "invitacion.anular", "clave_api.crear", "clave_api.anular"])
    assert.ok(acciones.includes(esperada), "falta " + esperada);
  const fechas = r.datos.data.map((x) => x.createdAt);
  assert.deepEqual(fechas, [...fechas].sort().reverse());
  assert.equal(r.datos.data.find((x) => x.action === "invitacion.aceptar" && x.data.correo === "marta@ejemplo.es").actor.name, "Marta Ruiz");
  const porPrograma = r.datos.data.find((x) => x.action === "invitacion.crear" && x.actorType === "system");
  assert.equal(porPrograma.data.claveDeApi, d.claveId, "lo que hace un programa queda apuntado con su clave");
  assert.equal(porPrograma.actor, null);

  r = await a.nav.get("/audit-logs?action=rol.");
  assert.ok(r.datos.data.length >= 3 && r.datos.data.every((x) => x.action.startsWith("rol.")));
  const p1 = await a.nav.get("/audit-logs?limit=3");
  assert.equal(p1.datos.data.length, 3);
  assert.ok(p1.datos.nextCursor);
  const p2 = await a.nav.get("/audit-logs?limit=3&cursor=" + p1.datos.nextCursor);
  assert.equal(p2.datos.data.length, 3);
  assert.equal(new Set([...p1.datos.data, ...p2.datos.data].map((x) => x.id)).size, 6, "las páginas no repiten filas");
  assert.equal((await a.nav.get("/audit-logs?limit=1000")).status, 422);
  assert.equal((await a.nav.get("/audit-logs?cursor=no-es-un-cursor")).status, 422);
  // La otra organización tiene su propio registro.
  const ajeno = await b.nav.get("/audit-logs?limit=100");
  assert.ok(!ajeno.texto.includes("Bici Sur") && !ajeno.texto.includes(d.claveId));
});

test("a quien se quita de la organización se le acaba el acceso en el acto", async () => {
  assert.equal((await d.marta.get("/organizations/current")).status, 200);
  const marta = (await a.nav.get("/members")).datos.data.find((m) => m.user.id === d.martaId);
  assert.equal((await a.nav.borrar("/members/" + marta.id)).status, 204);
  const s = await d.marta.get("/auth/session");
  assert.equal(s.datos.organization, null);
  assert.deepEqual(s.datos.permissions, []);
  assert.equal((await d.marta.get("/organizations/current")).status, 404);
  assert.deepEqual((await d.marta.get("/organizations")).datos.data, []);
});
