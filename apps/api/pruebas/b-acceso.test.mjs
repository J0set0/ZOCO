// La entrada al programa de principio a fin, contra la API arrancada de verdad, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, CODIGO } from "./_ayuda.mjs";
import { codigoDeDoblePaso, tramoActual } from "../dist/nucleo/criptografia.js";

let e; // el entorno arrancado
const d = {};
const CLAVE = "una frase larga para entrar", CLAVE2 = "otra frase distinta y larga", CLAVE3 = "tercera frase bien larga";
const JOSE = { code: CODIGO, name: "Jose Tomas", email: "jose@ejemplo.es", password: CLAVE, organization: "Mis Tiendas, S. L." };

before(async () => {
  e = await arrancar(); // la base de datos llega recién creada (pruebas/preparar.mjs): todavía no hay ninguna persona
});
after(() => e.cerrar());
const nav = () => new Navegador(e.base);
/** Entra con un navegador nuevo. Antes olvida los intentos contados, para que cada prueba empiece con todos los suyos. */
const entrar = async (password = CLAVE, email = "jose@ejemplo.es") => { await e.olvidarTopes(); const n = nav(); const r = await n.post("/auth/login", { email, password }); return { n, r }; };
const intento = (password) => nav().post("/auth/login", { email: "jose@ejemplo.es", password });

test("recién instalado, ZOCO dice que falta crear la primera cuenta", async () => {
  const r = await nav().get("/auth/setup");
  assert.equal(r.status, 200);
  assert.deepEqual(r.datos, { pending: true, codeConfigured: true, mailConfigured: false });
});

test("la instalación exige el código, un correo válido y una contraseña larga, y lo explica en español", async () => {
  const n = nav();
  let r = await n.post("/auth/setup", { ...JOSE, code: "otro-codigo" });
  assert.equal(r.status, 422);
  assert.match(r.tipo, /application\/problem\+json/);
  assert.deepEqual(r.datos.errors, [{ field: "code", message: "El código de instalación no es correcto" }]);
  r = await n.post("/auth/setup", { ...JOSE, email: "no-es-un-correo", password: "corta" });
  assert.equal(r.status, 422);
  assert.deepEqual(r.datos.errors.map((x) => x.field).sort(), ["email", "password"]);
  assert.match(r.datos.errors.find((x) => x.field === "password").message, /al menos 10 caracteres/);
  r = await n.post("/auth/setup", { ...JOSE, password: "1234567890" });
  assert.match(r.datos.errors[0].message, /más usadas/);
  r = await n.post("/auth/setup", {});
  assert.equal(r.status, 422);
  assert.equal((await nav().get("/auth/setup")).datos.pending, true, "un intento fallido no debe crear nada");
  await e.olvidarTopes();
});

test("la instalación crea la primera cuenta como propietaria de su organización y la deja dentro", async () => {
  const n = nav();
  const r = await n.post("/auth/setup", JOSE);
  assert.equal(r.status, 201, r.texto);
  const sesion = n.crudas.find((c) => c.startsWith("zoco_sesion="));
  const sello = n.crudas.find((c) => c.startsWith("zoco_csrf="));
  assert.match(sesion, /HttpOnly/i, "la clave de sesión no debe poder leerla ningún programa del navegador");
  assert.match(sesion, /SameSite=Lax/i);
  assert.doesNotMatch(sello, /HttpOnly/i);
  const s = await n.get("/auth/session");
  assert.equal(s.status, 200);
  assert.deepEqual(s.datos.user, { id: s.datos.user.id, name: "Jose Tomas", email: "jose@ejemplo.es", mfaEnabled: false });
  assert.equal(s.datos.organization.name, "Mis Tiendas, S. L.");
  assert.equal(s.datos.organization.slug, "mis-tiendas-s-l");
  assert.equal(s.datos.role, "propietario");
  assert.equal(s.datos.permissions.length, 27);
  assert.equal(s.datos.secondStepPending, false);
  d.jose = s.datos.user.id; d.org = s.datos.organization.id;
  const auditoria = await e.raiz.query("SELECT action, actor_user_id FROM audit_logs WHERE organization_id = $1", [d.org]);
  assert.deepEqual(auditoria.rows, [{ action: "organizacion.crear", actor_user_id: d.jose }]);
});

test("una vez instalado no se puede repetir la instalación, ni con el código bueno", async () => {
  assert.deepEqual((await nav().get("/auth/setup")).datos, { pending: false, codeConfigured: true, mailConfigured: false });
  const r = await nav().post("/auth/setup", { ...JOSE, email: "intruso@ejemplo.es" });
  assert.equal(r.status, 409);
  assert.equal(r.datos.title, "ZOCO ya está instalado");
  assert.equal((await e.raiz.query("SELECT count(*)::int AS n FROM users")).rows[0].n, 1);
  await e.olvidarTopes();
});

test("sin entrar no se ve nada, y con una clave de sesión inventada tampoco", async () => {
  let r = await nav().get("/auth/session");
  assert.equal(r.status, 401);
  assert.equal(r.datos.code, "acceso.requerido");
  const falso = nav(); falso.cookies.set("zoco_sesion", "clave-inventada");
  r = await falso.get("/auth/session");
  assert.equal(r.status, 401);
  assert.equal(r.datos.code, "acceso.sesion_caducada");
});

test("con la contraseña equivocada o un correo que no existe la respuesta es la misma", async () => {
  const mala = (await entrar("contraseña equivocada")).r;
  const nadie = (await entrar(CLAVE, "nadie@ejemplo.es")).r;
  assert.equal(mala.status, 401);
  assert.equal(mala.datos.code, "acceso.datos_incorrectos");
  for (const campo of ["status", "code", "title", "detail"]) assert.equal(mala.datos[campo], nadie.datos[campo]);
  const sucesos = await e.raiz.query("SELECT type, organization_id, data->>'correo' AS correo FROM security_events WHERE type = 'entrada.fallida' ORDER BY created_at");
  assert.deepEqual(sucesos.rows.map((f) => f.correo), ["jose@ejemplo.es", "nadie@ejemplo.es"]);
  await e.olvidarTopes();
});

test("con el correo y la contraseña correctos se entra, escriba como escriba el correo", async () => {
  const { n, r } = await entrar(CLAVE, "  JOSE@Ejemplo.ES ");
  assert.equal(r.status, 200);
  assert.deepEqual(r.datos, { secondStepRequired: false });
  assert.equal((await n.get("/auth/session")).datos.user.email, "jose@ejemplo.es");
});

test("al sexto intento fallido seguido hay que esperar, aunque después se acierte", async () => {
  await e.olvidarTopes();
  for (let i = 0; i < 5; i++) assert.equal((await intento("mala " + i)).status, 401);
  const r = await intento(CLAVE);
  assert.equal(r.status, 429);
  assert.equal(r.datos.code, "demasiadas_peticiones");
  assert.ok(Number(r.cabeceras.get("retry-after")) > 0);
  assert.match(r.datos.detail, /Espera \d+ segundos/);
  await e.olvidarTopes();
  assert.equal((await entrar(CLAVE)).r.status, 200);
  await e.olvidarTopes();
});

test("un cambio que no trae el sello del panel se rechaza: otra web no puede actuar en tu nombre", async () => {
  const { n } = await entrar();
  let r = await n.post("/auth/logout", {}, { sinSello: true });
  assert.equal(r.status, 403);
  r = await n.post("/auth/logout", {}, { sinSello: true, cabeceras: { "x-zoco-csrf": "sello-inventado" } });
  assert.equal(r.status, 403);
  assert.equal((await n.get("/auth/session")).status, 200, "la sesión sigue abierta");
  r = await n.post("/auth/logout");
  assert.equal(r.status, 200);
});

test("al salir, la clave de sesión deja de valer aunque alguien la hubiera copiado", async () => {
  const { n } = await entrar();
  const copia = nav(); copia.cookies = new Map(n.cookies);
  assert.equal((await n.post("/auth/logout")).status, 200);
  assert.equal(n.cookies.has("zoco_sesion"), false, "el navegador debe quedarse sin la cookie");
  assert.equal((await copia.get("/auth/session")).status, 401);
});

test("cada persona ve sus sesiones abiertas y puede cerrar las demás", async () => {
  const a = (await entrar()).n, b = (await entrar()).n;
  await e.olvidarTopes();
  const lista = (await a.get("/auth/sessions")).datos.data;
  assert.ok(lista.length >= 2);
  assert.equal(lista.filter((s) => s.current).length, 1);
  assert.ok(lista.every((s) => !("tokenHash" in s)), "nunca se devuelve la huella de la clave");
  const otra = lista.find((s) => !s.current);
  assert.equal((await a.borrar("/auth/sessions/" + otra.id)).status, 204);
  assert.equal((await a.borrar("/auth/sessions/" + otra.id)).status, 404);
  assert.equal((await a.borrar("/auth/sessions/no-es-un-identificador")).status, 422);
  const cerradas = await a.post("/auth/sessions/revoke-others");
  assert.equal(cerradas.status, 200);
  assert.equal((await b.get("/auth/session")).status, 401);
  assert.equal((await a.get("/auth/sessions")).datos.data.length, 1);
});

test("cambiar la contraseña exige la actual, cierra las demás sesiones y la antigua deja de valer", async () => {
  const a = (await entrar()).n, b = (await entrar()).n;
  let r = await a.post("/auth/password/change", { currentPassword: "no es esta", newPassword: CLAVE2 });
  assert.equal(r.status, 422);
  assert.deepEqual(r.datos.errors, [{ field: "currentPassword", message: "La contraseña no es correcta" }]);
  r = await a.post("/auth/password/change", { currentPassword: CLAVE, newPassword: "corta" });
  assert.equal(r.status, 422);
  r = await a.post("/auth/password/change", { currentPassword: CLAVE, newPassword: CLAVE2 });
  assert.equal(r.status, 200);
  assert.equal((await a.get("/auth/session")).status, 200, "quien la cambia sigue dentro");
  assert.equal((await b.get("/auth/session")).status, 401, "las demás sesiones se cierran");
  await e.olvidarTopes();
  assert.equal((await entrar(CLAVE)).r.status, 401);
  assert.equal((await entrar(CLAVE2)).r.status, 200);
  await e.olvidarTopes();
});

test("pedir el enlace de cambio de contraseña responde igual exista o no el correo, y solo escribe a quien existe", async () => {
  const antes = e.correos.length;
  const nadie = await nav().post("/auth/password/forgot", { email: "nadie@ejemplo.es" });
  const jose = await nav().post("/auth/password/forgot", { email: "jose@ejemplo.es" });
  assert.equal(nadie.status, 200);
  assert.deepEqual(nadie.datos, jose.datos);
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(e.correos.length, antes + 1);
  const correo = e.correos.at(-1);
  assert.equal(correo.para, "jose@ejemplo.es");
  assert.match(correo.asunto, /contraseña/);
  d.enlace = correo.texto.match(/restablecer\?clave=([\w-]+)/)[1];
  assert.match(correo.texto, /http:\/\/localhost:3000\/restablecer\?clave=/);
  const guardado = await e.raiz.query("SELECT token_hash FROM user_tokens");
  assert.ok(!guardado.rows.some((f) => f.token_hash === d.enlace), "en la base de datos solo queda la huella del enlace");
});

test("el enlace sirve una sola vez, cierra todas las sesiones y deja entrar con la contraseña nueva", async () => {
  const abierta = (await entrar(CLAVE2)).n;
  await e.olvidarTopes();
  let r = await nav().post("/auth/password/reset", { token: "enlace-inventado-de-mas-de-veinte", password: CLAVE3 });
  assert.equal(r.status, 422);
  assert.equal(r.datos.errors[0].field, "token");
  r = await nav().post("/auth/password/reset", { token: d.enlace, password: "corta" });
  assert.equal(r.status, 422, "una contraseña mala no debe gastar el enlace");
  r = await nav().post("/auth/password/reset", { token: d.enlace, password: CLAVE3 });
  assert.equal(r.status, 200);
  r = await nav().post("/auth/password/reset", { token: d.enlace, password: CLAVE });
  assert.equal(r.status, 422, "el enlace no vale dos veces");
  assert.equal((await abierta.get("/auth/session")).status, 401);
  await e.olvidarTopes();
  assert.equal((await entrar(CLAVE2)).r.status, 401);
  assert.equal((await entrar(CLAVE3)).r.status, 200);
  await e.olvidarTopes();
});

test("el doble paso se activa confirmando un código y entrega diez códigos de rescate", async () => {
  const { n } = await entrar(CLAVE3);
  let r = await n.post("/auth/mfa/setup");
  assert.equal(r.status, 200);
  assert.match(r.datos.secret, /^[A-Z2-7]{32}$/);
  assert.match(r.datos.uri, /^otpauth:\/\/totp\/ZOCO%3Ajose%40ejemplo\.es\?secret=/);
  d.secreto = r.datos.secret;
  assert.equal((await n.get("/auth/session")).datos.user.mfaEnabled, false, "hasta confirmar un código no está activado");
  r = await n.post("/auth/mfa/enable", { code: "000000" });
  assert.equal(r.status, 422);
  r = await n.post("/auth/mfa/enable", { code: codigoDeDoblePaso(d.secreto, tramoActual()) });
  assert.equal(r.status, 200, r.texto);
  assert.equal(r.datos.recoveryCodes.length, 10);
  d.rescate = r.datos.recoveryCodes;
  const s = (await n.get("/auth/session")).datos;
  assert.equal(s.user.mfaEnabled, true);
  assert.equal(s.secondStepPending, false, "quien lo acaba de activar no se queda fuera");
  const guardado = await e.raiz.query("SELECT mfa_secret FROM users WHERE id = $1", [d.jose]);
  assert.ok(!guardado.rows[0].mfa_secret.includes(d.secreto), "el secreto se guarda cifrado");
  assert.equal((await n.post("/auth/mfa/setup")).status, 409);
  await e.olvidarTopes();
});

test("con el doble paso activado, la contraseña sola no deja hacer nada hasta dar el código", async () => {
  const { n, r } = await entrar(CLAVE3);
  assert.deepEqual(r.datos, { secondStepRequired: true });
  const s = await n.get("/auth/session");
  assert.equal(s.datos.secondStepPending, true);
  const cerrado = await n.get("/auth/sessions");
  assert.equal(cerrado.status, 403);
  assert.equal(cerrado.datos.code, "acceso.doble_paso_requerido");
  assert.equal((await n.post("/auth/password/change", { currentPassword: CLAVE3, newPassword: CLAVE })).status, 403);
  let v = await n.post("/auth/mfa/verify", { code: "123456" });
  assert.equal(v.status, 401);
  // Se usa el código del tramo siguiente: también vale, y no choca con el que se gastó al activar.
  d.codigoUsado = codigoDeDoblePaso(d.secreto, tramoActual() + 1);
  v = await n.post("/auth/mfa/verify", { code: d.codigoUsado });
  assert.equal(v.status, 200, v.texto);
  assert.equal((await n.get("/auth/sessions")).status, 200);
  await e.olvidarTopes();
});

test("un código del doble paso ya usado no vale otra vez", async () => {
  const { n } = await entrar(CLAVE3);
  const v = await n.post("/auth/mfa/verify", { code: d.codigoUsado });
  assert.equal(v.status, 401);
  assert.equal((await n.get("/auth/sessions")).status, 403);
  await e.olvidarTopes();
});

test("un código de rescate deja entrar una sola vez", async () => {
  const a = (await entrar(CLAVE3)).n;
  assert.equal((await a.post("/auth/mfa/verify", { code: d.rescate[0].toLowerCase() })).status, 200);
  const b = (await entrar(CLAVE3)).n;
  assert.equal((await b.post("/auth/mfa/verify", { code: d.rescate[0] })).status, 401);
  assert.equal((await b.post("/auth/mfa/verify", { code: d.rescate[1] })).status, 200);
  const usados = await e.raiz.query("SELECT count(*)::int AS n FROM security_events WHERE type = 'doble_paso.codigo_de_rescate_usado'");
  assert.equal(usados.rows[0].n, 2);
  d.dentro = b;
  await e.olvidarTopes();
});

test("renovar los códigos de rescate y quitar el doble paso exigen la contraseña", async () => {
  let r = await d.dentro.post("/auth/mfa/recovery-codes", { password: "no es esta" });
  assert.equal(r.status, 422);
  r = await d.dentro.post("/auth/mfa/recovery-codes", { password: CLAVE3 });
  assert.equal(r.datos.recoveryCodes.length, 10);
  assert.ok(!r.datos.recoveryCodes.includes(d.rescate[2]));
  r = await d.dentro.post("/auth/mfa/disable", { password: "no es esta" });
  assert.equal(r.status, 422);
  r = await d.dentro.post("/auth/mfa/disable", { password: CLAVE3 });
  assert.equal(r.status, 200);
  await e.olvidarTopes();
  assert.deepEqual((await entrar(CLAVE3)).r.datos, { secondStepRequired: false });
  assert.equal((await e.raiz.query("SELECT count(*)::int AS n FROM mfa_recovery_codes")).rows[0].n, 0);
  await e.olvidarTopes();
});

test("los errores salen siempre con la misma forma, con un código para localizarlos y sin pistas del interior", async () => {
  let r = await nav().get("/esto/no/existe");
  assert.equal(r.status, 404);
  assert.match(r.tipo, /application\/problem\+json/);
  assert.equal(r.datos.code, "no_encontrado");
  assert.match(r.datos.requestId, /^[0-9a-f-]{36}$/);
  assert.equal(r.cabeceras.get("x-request-id"), r.datos.requestId);
  r = await nav().post("/auth/login", "{esto no es json", { cabeceras: { "content-type": "application/json" } });
  assert.equal(r.status, 400);
  assert.equal(r.datos.code, "peticion.invalida");
  r = await nav().post("/auth/login", { email: ["a"], password: { x: 1 } });
  assert.equal(r.status, 422);
  for (const prohibido of ["stack", "prisma", "postgres", "SELECT", "node_modules"]) assert.ok(!r.texto.includes(prohibido), "la respuesta enseña «" + prohibido + "»");
  assert.equal(r.cabeceras.get("x-content-type-options"), "nosniff");
  assert.equal(r.cabeceras.get("cache-control"), "no-store");
  assert.equal(r.cabeceras.get("x-powered-by"), null);
  await e.olvidarTopes();
});

test("ninguna respuesta de la entrada devuelve nunca una contraseña cifrada", async () => {
  const { n } = await entrar(CLAVE3);
  const hash = (await e.raiz.query("SELECT password_hash FROM users WHERE id = $1", [d.jose])).rows[0].password_hash;
  for (const ruta of ["/auth/session", "/auth/sessions", "/auth/setup"]) {
    const r = await n.get(ruta);
    assert.ok(!r.texto.includes(hash) && !r.texto.includes("scrypt$") && !/password_?hash/i.test(r.texto), ruta);
  }
});

test("si la memoria rápida no responde, no se puede entrar: sin límite de intentos no hay entrada", async () => {
  const { Memoria } = await import("../dist/nucleo/servicios.js");
  const memoria = e.api.get(Memoria);
  const buena = memoria.lista;
  memoria.lista = async () => { throw new Error("Redis caído"); };
  try {
    const r = (await entrar(CLAVE3)).r;
    assert.equal(r.status, 503);
    assert.equal(r.datos.code, "servicio_no_disponible");
    assert.equal((await nav().get("/auth/setup")).status, 200, "lo que no es delicado sigue funcionando");
  } finally { memoria.lista = buena; }
});
