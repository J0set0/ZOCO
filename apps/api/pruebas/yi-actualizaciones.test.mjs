// Actualizar el programa desde el panel: quién puede, qué ve, cómo se mira si hay versión nueva, cómo se pide la actualización
// y cómo se lee lo que el servidor apunta. Aquí el «GitHub» es un repositorio de mentira en una carpeta, y el servidor no actualiza
// nada: lo que hace «actualizar.sh» con el aviso se comprueba en el ensayo de la instalación (scripts/ensayo-servidor.sh).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Un «GitHub» (origen.git), la carpeta del programa instalada desde él (programa) y otra copia desde la que se publican novedades.
const D = mkdtempSync(join(tmpdir(), "zoco-actualizar-"));
const git = (carpeta, ...orden) => execFileSync("git", ["-C", carpeta, "-c", "user.name=Pruebas", "-c", "user.email=pruebas@ejemplo.es", ...orden], { encoding: "utf8" }).trim();
const ORIGEN = join(D, "origen.git"), PROGRAMA = join(D, "programa"), OTRA = join(D, "otra");
execFileSync("git", ["init", "-q", "--bare", "-b", "main", ORIGEN]);
execFileSync("git", ["clone", "-q", ORIGEN, OTRA], { stdio: "ignore" });
const publicar = (titulo, version) => {
  if (version) writeFileSync(join(OTRA, "package.json"), JSON.stringify({ name: "zoco", version }) + "\n");
  else writeFileSync(join(OTRA, "notas.txt"), titulo + "\n", { flag: "a" });
  git(OTRA, "add", "-A"); git(OTRA, "commit", "-q", "-m", titulo); git(OTRA, "push", "-q", "origin", "HEAD:main");
};
publicar("Primera versión", "1.0.0");
execFileSync("git", ["clone", "-q", ORIGEN, PROGRAMA], { stdio: "ignore" });
const SOLICITUD = join(D, "solicitudes", "actualizar"), ESTADO = join(D, "sistema", "actualizacion.json");
mkdirSync(join(D, "solicitudes")); mkdirSync(join(D, "sistema"));
process.env.ZOCO_ACTUALIZAR_RAIZ = PROGRAMA;
process.env.ZOCO_ACTUALIZAR_SOLICITUD = SOLICITUD;
process.env.ZOCO_ACTUALIZAR_ESTADO = ESTADO;
const { arrancar, entrarComo, Navegador, organizacionConPropietario, rolDeSistema } = await import("./_ayuda.mjs");

let e, a, cfg;
const R = "/system/update";
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const apuntar = (dato) => writeFileSync(ESTADO, JSON.stringify({ state: "running", step: 4, steps: 5, message: "Compilando la versión nueva (entre 5 y 15 minutos)", origin: "panel", from: null, to: null,
  versionBefore: "1.0.0 (abc1234 del 06/12/2026 20:00)", versionAfter: "1.1.0", startedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), finishedAt: null, ...dato }));

before(async () => {
  e = await arrancar();
  cfg = e.api.get((await import("../dist/configuracion.js")).CONFIGURACION);
  a = await organizacionConPropietario(e, "La primera");
  // La organización de la instalación es la primera que se creó. Las pruebas comparten base de datos: se le pone una fecha anterior a todas.
  await e.raiz.query("UPDATE organizations SET created_at = '2000-01-01' WHERE id = $1", [a.org]);
});
after(async () => { await e.cerrar(); rmSync(D, { recursive: true, force: true }); });

test("solo quien administra la instalación (la persona propietaria de la primera organización) lo ve y lo puede usar", async () => {
  assert.equal((await ok(a.nav.get("/auth/session"))).installationAdmin, true);
  assert.equal((await a.nav.get(R)).status, 200);

  // La propietaria de otra organización de la misma instalación, no.
  const b = await organizacionConPropietario(e, "La segunda");
  assert.equal((await ok(b.nav.get("/auth/session"))).installationAdmin, false);
  for (const [metodo, ruta, cuerpo] of [["get", R], ["post", R + "/check"], ["post", R + "/apply", { password: b.clave }]]) {
    const r = await b.nav[metodo](ruta, cuerpo);
    assert.equal(r.status, 403, ruta + " " + r.texto);
    assert.match(r.datos.detail, /Solo quien administra la instalación/);
  }

  // Quien administra la primera organización sin ser su propietaria, tampoco.
  const { cifrarClave } = await import("../dist/nucleo/criptografia.js");
  const correo = `administra-${Date.now().toString(36)}@ejemplo.es`;
  const usuario = (await e.raiz.query("INSERT INTO users (email, name, password_hash, email_verified_at) VALUES ($1,$2,$3, now()) RETURNING id", [correo, "Administra", await cifrarClave("otra frase larga para entrar")])).rows[0].id;
  await e.raiz.query("INSERT INTO memberships (organization_id, user_id, role_id) VALUES ($1,$2,$3)", [a.org, usuario, await rolDeSistema(e, "administrador")]);
  const c = await entrarComo(e, correo, "otra frase larga para entrar");
  assert.equal((await ok(c.get("/auth/session"))).installationAdmin, false);
  assert.equal((await c.get(R)).status, 403);
  assert.equal((await c.post(R + "/apply", { password: "otra frase larga para entrar" })).status, 403);

  // Sin entrar, nada. Y con una clave de la API tampoco: esto es de una persona con su sesión.
  assert.equal((await new Navegador(e.base).get(R)).status, 401);
  const clave = (await ok(a.nav.post("/api-keys", { name: "Programa del almacén", scopes: ["tiendas.ver"] }))).key;
  const r = await fetch(e.base + "/api/v1" + R, { headers: { authorization: "Bearer " + clave } });
  assert.equal(r.status, 403);
  assert.equal(existsSync(SOLICITUD), false);
});

test("dice la versión instalada; mientras no se mira en GitHub no sabe de novedades, y sin novedades no deja actualizar", async () => {
  let r = await ok(a.nav.get(R));
  assert.deepEqual([r.available, r.reason, r.installed.version, r.installed.commit, r.run, r.requestedAt], [true, null, "1.0.0", git(PROGRAMA, "rev-parse", "--short", "HEAD"), null, null]);
  assert.deepEqual(r.pending, { count: 0, version: null, changes: [] });

  publicar("Los pedidos se pueden buscar por teléfono");
  publicar("Versión 1.1.0: el botón de actualizar", "1.1.0");
  // Ver la pantalla no sale a internet: sigue sin saber nada.
  assert.equal((await ok(a.nav.get(R))).pending.count, 0);
  const pedir = await a.nav.post(R + "/apply", { password: a.clave });
  assert.equal(pedir.status, 409, pedir.texto);
  assert.equal(pedir.datos.title, "No hay nada que actualizar");
  assert.equal(existsSync(SOLICITUD), false);

  r = await ok(a.nav.post(R + "/check"));
  assert.equal(r.pending.count, 2);
  assert.equal(r.pending.version, "1.1.0");
  assert.deepEqual(r.pending.changes.map((c) => c.title), ["Versión 1.1.0: el botón de actualizar", "Los pedidos se pueden buscar por teléfono"]);
  assert.ok(r.pending.changes.every((c) => /^[0-9a-f]{7,}$/.test(c.id) && !Number.isNaN(Date.parse(c.date))));
  assert.ok(Date.now() - Date.parse(r.checkedAt) < 60_000, r.checkedAt);
  // Mirar no cambia lo instalado.
  assert.equal(r.installed.version, "1.0.0");
  assert.equal(JSON.parse(readFileSync(join(PROGRAMA, "package.json"), "utf8")).version, "1.0.0");
});

test("para actualizar vuelve a pedir la contraseña; deja al servidor un aviso vacío y queda apuntado quién lo pidió", async () => {
  let r = await a.nav.post(R + "/apply", {});
  assert.equal(r.status, 422);
  r = await a.nav.post(R + "/apply", { password: "no es mi contraseña" });
  assert.equal(r.status, 422, r.texto);
  assert.deepEqual(r.datos.errors, [{ field: "password", message: "La contraseña no es correcta" }]);
  // Una web ajena no puede pedirlo aunque la persona tenga la sesión abierta: le falta el sello.
  r = await a.nav.pedir("POST", R + "/apply", { password: a.clave }, { sinSello: true });
  assert.equal(r.status, 403);
  assert.equal(existsSync(SOLICITUD), false);

  r = await a.nav.post(R + "/apply", { password: a.clave });
  assert.equal(r.status, 202, r.texto);
  assert.ok(r.datos.requestedAt);
  // El aviso no lleva nada: ni qué versión, ni de dónde, ni quién. El servidor actualiza siempre desde el repositorio del programa.
  assert.equal(readFileSync(SOLICITUD, "utf8"), "");

  const apunte = (await e.raiz.query("SELECT actor_user_id, entity_type, data FROM audit_logs WHERE organization_id = $1 AND action = 'sistema.actualizar'", [a.org])).rows;
  assert.equal(apunte.length, 1);
  assert.deepEqual([apunte[0].actor_user_id, apunte[0].entity_type, apunte[0].data], [a.usuario, "sistema", { de: "1.0.0", a: "1.1.0", cambios: 2 }]);
  const suceso = (await e.raiz.query("SELECT severity FROM security_events WHERE type = 'sistema.actualizacion_pedida' AND user_id = $1", [a.usuario])).rows;
  assert.equal(suceso.length, 1);

  // Mientras el servidor no la recoja, no se pide otra.
  r = await a.nav.post(R + "/apply", { password: a.clave });
  assert.equal(r.status, 409);
  assert.equal(r.datos.title, "Ya hay una actualización en marcha");
  assert.equal((await e.raiz.query("SELECT count(*)::int AS n FROM audit_logs WHERE action = 'sistema.actualizar' AND organization_id = $1", [a.org])).rows[0].n, 1);

  // Si el servidor no recoge el aviso en un cuarto de hora, se retira: nada de actualizar por sorpresa horas después.
  const haceUnRato = new Date(Date.now() - 16 * 60_000);
  utimesSync(SOLICITUD, haceUnRato, haceUnRato);
  assert.equal((await ok(a.nav.get(R))).requestedAt, null);
  assert.equal(existsSync(SOLICITUD), false);
});

test("cuenta cómo va la actualización según lo que apunta el servidor, y mientras está en marcha no deja buscar ni pedir otra", async () => {
  apuntar({});
  let r = await ok(a.nav.get(R));
  assert.deepEqual([r.run.state, r.run.step, r.run.steps, r.run.message, r.run.origin, r.run.versionAfter, r.run.detail],
    ["running", 4, 5, "Compilando la versión nueva (entre 5 y 15 minutos)", "panel", "1.1.0", null]);
  assert.equal((await a.nav.post(R + "/check")).status, 409);
  assert.equal((await a.nav.post(R + "/apply", { password: a.clave })).status, 409);
  assert.equal(existsSync(SOLICITUD), false);

  // Si lleva más de una hora sin dar señales (el servidor se reinició a medias), no se queda «en marcha» para siempre.
  apuntar({ updatedAt: new Date(Date.now() - 2 * 3600_000).toISOString() });
  r = await ok(a.nav.get(R));
  assert.equal(r.run.state, "failed");
  assert.match(r.run.message, /se quedó a medias/);

  // Si falló, enseña el motivo y las últimas líneas de lo que salió al compilar (y solo las últimas).
  writeFileSync(join(D, "sistema", "actualizacion.log"), Array.from({ length: 200 }, (_, i) => "línea " + (i + 1)).join("\n") + "\nerror TS1005: ';' expected.\n");
  apuntar({ state: "failed", message: "La versión nueva no compila. ZOCO sigue con la versión anterior, funcionando y con sus datos como estaban.", finishedAt: new Date().toISOString() });
  r = await ok(a.nav.get(R));
  assert.equal(r.run.state, "failed");
  assert.match(r.run.message, /no compila/);
  assert.match(r.run.detail, /error TS1005/);
  assert.equal(r.run.detail.includes("línea 100\n"), false);
  assert.ok(r.run.detail.split("\n").length <= 40);
  // Si el servidor apartó las líneas de lo que falló, son esas las que se enseñan (el registro sigue después con la vuelta atrás).
  writeFileSync(join(D, "sistema", "actualizacion.motivo"), "src/main.ts(41,1): error TS1005: ';' expected.\n");
  assert.equal((await ok(a.nav.get(R))).run.detail, "src/main.ts(41,1): error TS1005: ';' expected.");

  apuntar({ state: "done", step: 5, message: "Actualizado. Versión 1.1.0.", finishedAt: new Date().toISOString() });
  r = await ok(a.nav.get(R));
  assert.deepEqual([r.run.state, r.run.message, r.run.detail], ["done", "Actualizado. Versión 1.1.0.", null]);

  // Un apunte que no se entiende no rompe la pantalla: es como si no hubiera.
  for (const basura of ["esto no es json", JSON.stringify({ state: "inventado", step: 99 }), "[]"]) {
    writeFileSync(ESTADO, basura);
    assert.equal((await ok(a.nav.get(R))).run, null);
  }
  rmSync(ESTADO);
});

test("donde ZOCO no se instaló con su instalador, o la carpeta no es una copia del repositorio, lo dice y no deja hacer nada", async () => {
  const de_verdad = { ...cfg.actualizaciones };
  try {
    cfg.actualizaciones.solicitud = null; cfg.actualizaciones.estado = null;
    let r = await ok(a.nav.get(R));
    assert.deepEqual([r.available, r.reason, r.installed.version, r.pending, r.run], [false, "sin_instalador", "1.0.0", null, null]);
    assert.equal((await a.nav.post(R + "/check")).status, 409);
    r = await a.nav.post(R + "/apply", { password: a.clave });
    assert.equal(r.status, 409);
    assert.equal(r.datos.title, "Aquí no se puede actualizar desde el panel");

    Object.assign(cfg.actualizaciones, de_verdad, { raiz: join(D, "sistema") });
    r = await ok(a.nav.get(R));
    assert.deepEqual([r.available, r.reason], [false, "sin_repositorio"]);
    assert.equal((await a.nav.post(R + "/apply", { password: a.clave })).status, 409);
  } finally { Object.assign(cfg.actualizaciones, de_verdad); }
  assert.equal(existsSync(SOLICITUD), false);
});

test("si el servidor apunta la versión instalada, la API no toca la carpeta del programa: compara en una copia aparte del repositorio", async () => {
  const de_verdad = { ...cfg.actualizaciones };
  const APUNTADA = join(D, "sistema", "version.json"), ESPEJO = join(D, "novedades.git");
  const apuntarVersion = (dato) => writeFileSync(APUNTADA, JSON.stringify({ version: "1.0.0", commit: git(PROGRAMA, "rev-parse", "HEAD"), date: git(PROGRAMA, "log", "-1", "--format=%cI"), branch: "main", origin: ORIGEN, ...dato }));
  try {
    // La carpeta del programa deja de valer (en el servidor es de otro usuario): si la API la necesitara, esto fallaría.
    cfg.actualizaciones.raiz = join(D, "sistema");
    apuntarVersion({});
    let r = await ok(a.nav.get(R));
    assert.deepEqual([r.available, r.reason, r.installed.version, r.installed.commit, r.checkedAt], [true, null, "1.0.0", git(PROGRAMA, "rev-parse", "--short=7", "HEAD"), null]);
    assert.equal(existsSync(ESPEJO), false, "ver la pantalla no baja nada");
    // Sin haber mirado nunca, no deja actualizar.
    assert.equal((await a.nav.post(R + "/apply", { password: a.clave })).status, 409);

    r = await ok(a.nav.post(R + "/check"));
    assert.equal(existsSync(join(ESPEJO, "HEAD")), true, "las novedades se bajan a una copia aparte, en los datos del programa");
    assert.deepEqual([r.pending.count, r.pending.version, r.pending.changes.map((c) => c.title)], [2, "1.1.0", ["Versión 1.1.0: el botón de actualizar", "Los pedidos se pueden buscar por teléfono"]]);
    assert.ok(Date.now() - Date.parse(r.checkedAt) < 60_000);
    // Otra novedad: la segunda vez la copia ya existe y solo baja lo nuevo.
    publicar("Las facturas salen con el logotipo");
    r = await ok(a.nav.post(R + "/check"));
    assert.deepEqual([r.pending.count, r.pending.changes[0].title], [3, "Las facturas salen con el logotipo"]);

    r = await a.nav.post(R + "/apply", { password: a.clave });
    assert.equal(r.status, 202, r.texto);
    assert.equal(readFileSync(SOLICITUD, "utf8"), "");
    rmSync(SOLICITUD);

    // Cuando el servidor actualiza, apunta la versión nueva: ya no queda nada pendiente.
    apuntarVersion({ version: "1.1.0", commit: git(OTRA, "rev-parse", "HEAD"), date: git(OTRA, "log", "-1", "--format=%cI") });
    r = await ok(a.nav.get(R));
    assert.deepEqual([r.installed.version, r.pending.count], ["1.1.0", 0]);

    // Lo que el servidor apunta va a una orden de git: si no es un repositorio por https o una carpeta, y una rama corriente,
    // no se usa (y como aquí la carpeta del programa tampoco vale, dice que no se puede).
    for (const malo of [{ origin: "--upload-pack=touch /tmp/zoco-colado" }, { origin: "ext::sh -c 'touch /tmp/zoco-colado'" }, { origin: "http://sin-cifrar.ejemplo.es/zoco.git" },
      { branch: "--output=/tmp/zoco-colado" }, { branch: "main; touch /tmp/zoco-colado" }, { commit: "HEAD" }, { version: "" }]) {
      apuntarVersion(malo);
      r = await ok(a.nav.get(R));
      assert.deepEqual([r.available, r.reason], [false, "sin_repositorio"], JSON.stringify(malo));
      assert.equal((await a.nav.post(R + "/check")).status, 409);
    }
    assert.equal(existsSync("/tmp/zoco-colado"), false);
  } finally { Object.assign(cfg.actualizaciones, de_verdad); rmSync(APUNTADA, { force: true }); rmSync(SOLICITUD, { force: true }); }
});

test("si no se llega a GitHub lo dice claro; y buscar tiene un tope para que nadie lo machaque", async () => {
  await e.olvidarTopes();
  const nav = await entrarComo(e, a.correo, a.clave);
  git(PROGRAMA, "remote", "set-url", "origin", join(D, "no-existe.git"));
  try {
    const r = await nav.post(R + "/check");
    assert.equal(r.status, 503, r.texto);
    assert.match(r.datos.detail, /No se ha podido mirar en GitHub/);
  } finally { git(PROGRAMA, "remote", "set-url", "origin", ORIGEN); }
  for (let i = 0; i < 11; i++) assert.equal((await nav.post(R + "/check")).status, 200);
  const r = await nav.post(R + "/check");
  assert.equal(r.status, 429, r.texto);
  await e.olvidarTopes();
});
