// Arranca la API y el panel ya compilados y comprueba lo que ve una persona al abrirlo, entre o no.
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const aqui = fileURLToPath(new URL("..", import.meta.url));
const api = fileURLToPath(new URL("../../api", import.meta.url));
const bd = new URL(process.env.ZOCO_PRUEBAS_ADMIN_URL ?? "postgresql://zoco:zoco@localhost:5432/postgres");
bd.username = "zoco_app"; bd.password = "zoco_app_pruebas"; bd.pathname = "/zoco_panel";
const redis = new URL(process.env.ZOCO_PRUEBAS_REDIS_URL ?? "redis://localhost:6379"); redis.pathname = "/4";
const CODIGO = "codigo-de-pruebas-del-panel";
const entorno = {
  ...process.env,
  DATABASE_URL_APP: bd.toString(), REDIS_URL: redis.toString(), PUERTO_API: "4101", API_URL: "http://localhost:4101",
  ZOCO_SECRETO: "secreto-de-pruebas-del-panel-de-mas-de-32-caracteres", ZOCO_CODIGO_INSTALACION: CODIGO, ZOCO_URL_PANEL: "http://localhost:3101",
  // Las fotos y archivos de las pruebas, en una carpeta temporal nueva: nunca dentro del proyecto.
  ZOCO_ALMACEN: "local", ZOCO_CARPETA_DE_ARCHIVOS: mkdtempSync(join(tmpdir(), "zoco-panel-archivos-")), S3_ENDPOINT: "",
};
const PANEL = "http://localhost:3101";
const procesos = [];
const lanzar = (orden, args, cwd) => { const p = spawn(orden, args, { cwd, env: entorno, stdio: "ignore" }); procesos.push(p); return p; };
const esperar = async (url) => {
  for (let i = 0; i < 80; i++) { try { await fetch(url); return; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  throw new Error("No arrancó a tiempo: " + url);
};
const veces = (texto, trozo) => texto.split(trozo).length - 1;
/** Solo el contenido de la pantalla, sin el menú ni el armazón. */
const pantalla = (html) => html.slice(html.indexOf("<main"), html.indexOf("</main>")).replaceAll("<!-- -->", ""); // React parte los textos con esos comentarios

/** Un navegador de mentira: guarda cookies, no sigue redirecciones y añade el sello en los cambios. */
class Navegador {
  cookies = new Map();
  async pedir(metodo, ruta, cuerpo) {
    const cabeceras = {};
    if (this.cookies.size) cabeceras.cookie = [...this.cookies].map(([n, v]) => `${n}=${v}`).join("; ");
    if (cuerpo !== undefined) cabeceras["content-type"] = "application/json";
    if (metodo !== "GET" && this.cookies.has("zoco_csrf")) cabeceras["x-zoco-csrf"] = decodeURIComponent(this.cookies.get("zoco_csrf"));
    const r = await fetch(PANEL + ruta, { method: metodo, headers: cabeceras, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), redirect: "manual" });
    for (const linea of r.headers.getSetCookie()) {
      const [par] = linea.split(";"); const i = par.indexOf("=");
      if (par.slice(i + 1) === "" || /expires=Thu, 01 Jan 1970/i.test(linea)) this.cookies.delete(par.slice(0, i)); else this.cookies.set(par.slice(0, i), par.slice(i + 1));
    }
    return { status: r.status, html: await r.text(), destino: r.headers.get("location"), tipo: r.headers.get("content-type") ?? "" };
  }
  get(ruta) { return this.pedir("GET", ruta); }
  post(ruta, cuerpo = {}) { return this.pedir("POST", ruta, cuerpo); }
}

let fallos = 0, hechas = 0;
const prueba = async (nombre, tarea) => {
  hechas++;
  try { await tarea(); console.log("ok - " + nombre); } catch (e) { fallos++; console.log("not ok - " + nombre + "\n  " + String(e.message).split("\n").slice(0, 6).join("\n  ")); }
};
const jose = new Navegador(), nadie = new Navegador();
const d = {};

try {
  // La base de datos se crea de cero en cada pasada; la zona de Redis de estas pruebas también debe empezar vacía,
  // o los intentos contados en la pasada anterior dejan a esta sin poder entrar.
  const { Redis } = createRequire(api + "/package.json")("ioredis");
  const memoria = new Redis(redis.toString(), { lazyConnect: true, maxRetriesPerRequest: 1 });
  await memoria.connect(); await memoria.flushdb(); memoria.disconnect();
  // Estas pruebas abren en un minuto más pantallas que nadie en una hora: el tope de peticiones por persona se pone a cero entre las más largas.
  const olvidarTopes = async () => { const m = new Redis(redis.toString(), { lazyConnect: true, maxRetriesPerRequest: 1 }); await m.connect(); const claves = await m.keys("zoco:tope:*"); if (claves.length) await m.del(claves); m.disconnect(); };
  const procesoApi = lanzar("node", ["dist/main.js"], api);
  lanzar("node", ["node_modules/next/dist/bin/next", "start", "-p", "3101"], aqui);
  await esperar("http://localhost:4101/api/v1/salud");
  await esperar(PANEL + "/entrar");

  await prueba("la primera vez, cualquier página lleva a crear la cuenta de administrador", async () => {
    const r = await nadie.get("/");
    assert.equal(r.status, 307);
    assert.equal(r.destino, "/instalar");
    assert.equal((await nadie.get("/entrar")).destino, "/instalar");
    const p = await nadie.get("/instalar");
    assert.equal(p.status, 200);
    assert.match(p.html, /<html lang="es"/);
    assert.match(p.html, /noindex/);
    assert.match(p.html, /Crea tu cuenta/);
    for (const campo of ["code", "name", "email", "password", "organization"]) assert.ok(p.html.includes(`<label for="${campo}"`), "falta la etiqueta de " + campo);
    assert.doesNotMatch(p.html, /class="lateral"/, "antes de entrar no se enseña el menú");
  });

  await prueba("el panel pasa las peticiones a la API y devuelve sus errores tal cual, en español", async () => {
    const r = await nadie.post("/api/v1/auth/setup", { code: "malo", name: "x", email: "x@ejemplo.es", password: "una frase larga", organization: "x" });
    assert.equal(r.status, 422);
    assert.match(r.tipo, /application\/problem\+json/);
    assert.match(r.html, /El código de instalación no es correcto/);
  });

  await prueba("tras crear la cuenta se entra directamente y el panel enseña quién eres y que todo funciona", async () => {
    const r = await jose.post("/api/v1/auth/setup", { code: CODIGO, name: "Jose Tomas", email: "jose@ejemplo.es", password: "una frase larga para entrar", organization: "Mis Tiendas" });
    assert.equal(r.status, 201, r.html);
    const p = await jose.get("/");
    assert.equal(p.status, 200);
    assert.match(p.html, /Centro de mando/);
    assert.equal(veces(p.html, ">Funciona<"), 3);
    assert.equal(veces(p.html, ">No responde<"), 0);
    assert.match(p.html, /Mis Tiendas/);
    assert.match(p.html, /Jose Tomas/);
    assert.match(p.html, />Salir</);
  });

  await prueba("las pantallas del panel llevan sus cabeceras de seguridad: nadie lo enmarca y nada se carga de otras webs", async () => {
    for (const ruta of ["/entrar", "/", "/esto-no-existe"]) {
      const c = (await fetch(PANEL + ruta, { redirect: "manual" })).headers, csp = c.get("content-security-policy") ?? "";
      for (const trozo of ["default-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "connect-src 'self'"]) assert.ok(csp.includes(trozo), `en ${ruta} falta «${trozo}»: ${csp}`);
      // La única web de fuera que el panel enseña dentro de su pantalla es la de las tiendas (el constructor visual).
      assert.match(csp, /frame-src 'self' http:\/\/localhost:\d+(;|$)/, ruta);
      assert.doesNotMatch(csp, /unsafe-eval|\*/, ruta);
      assert.equal(c.get("x-frame-options"), "DENY", ruta);
      assert.equal(c.get("x-content-type-options"), "nosniff", ruta);
      assert.equal(c.get("referrer-policy"), "strict-origin-when-cross-origin", ruta);
    }
    // Lo que viene de la API a través del panel lleva las cabeceras de la API, no las de una pantalla.
    assert.equal((await fetch(PANEL + "/api/v1/salud")).headers.get("content-security-policy"), null);
  });

  await prueba("sin haber entrado no se ve ninguna pantalla del panel: todas mandan a entrar", async () => {
    for (const ruta of ["/", "/tiendas", "/productos", "/configuracion", "/muestra"]) {
      const r = await nadie.get(ruta);
      assert.equal(r.status, 307, ruta);
      assert.equal(r.destino, "/entrar", ruta);
      assert.doesNotMatch(r.html, /Mis Tiendas|jose@ejemplo\.es/, ruta);
    }
    const p = await nadie.get("/entrar");
    assert.equal(p.status, 200);
    assert.match(p.html, /<h1>Entrar<\/h1>/);
    assert.match(p.html, /He olvidado mi contraseña/);
    assert.equal((await nadie.get("/instalar")).destino, "/entrar", "con la cuenta creada, la instalación ya no se ofrece");
  });

  await prueba("quien ya ha entrado no vuelve a ver la pantalla de entrar", async () => {
    const r = await jose.get("/entrar");
    assert.equal(r.status, 307);
    assert.equal(r.destino, "/");
  });

  await prueba("cada sección del menú abre con su título y su estado vacío", async () => {
    const secciones = { marketing: "Marketing IA", automatizaciones: "Automatizaciones IA", apps: "Apps e integraciones" };
    for (const [ruta, titulo] of Object.entries(secciones)) {
      const r = await jose.get("/" + ruta);
      assert.equal(r.status, 200, ruta);
      assert.ok(r.html.includes(`<h1>${titulo}</h1>`), "falta el título en " + ruta);
      assert.ok(r.html.includes(`<title>${titulo} · ZOCO</title>`), "falta el título de pestaña en " + ruta);
      assert.match(r.html, /class="vacio"/, ruta);
      assert.match(r.html, /aria-current="page"/, ruta);
    }
  });

  await prueba("sin tiendas, Análisis no enseña cifras a cero: dice que primero hace falta una tienda", async () => {
    const r = await jose.get("/analisis");
    assert.equal(r.status, 200);
    for (const t of ["<h1>Análisis</h1>", "<title>Análisis · ZOCO</title>", "Primero necesitas una tienda", 'href="/tiendas"']) assert.ok(r.html.includes(t), "falta «" + t + "»");
    for (const t of ["Pedidos cobrados", "Visitantes por día", "se conecta en la fase"]) assert.ok(!r.html.includes(t), "sobra «" + t + "»");
    assert.match(r.html, /aria-current="page"/, "Análisis va marcado en el menú");
  });

  await prueba("sin tiendas, la pantalla de tiendas invita a crear la primera", async () => {
    const r = await jose.get("/tiendas");
    assert.equal(r.status, 200);
    for (const t of ["<h1>Tiendas</h1>", "<title>Tiendas · ZOCO</title>", "Aún no tienes tiendas", 'href="/tiendas/nueva"', "Crear tienda"]) assert.ok(r.html.includes(t), "falta «" + t + "»");
    assert.match((await jose.get("/")).html, /Mis tiendas \(0\)/);
  });

  await prueba("la configuración enseña la cuenta, la contraseña, el doble paso y las sesiones abiertas", async () => {
    const r = await jose.get("/configuracion");
    assert.equal(r.status, 200);
    for (const trozo of ["<h1>Configuración</h1>", "jose@ejemplo.es", "Propietario", "Contraseña actual", "Activar el doble paso", "Sin activar", "Sesiones abiertas", "Esta sesión"]) assert.ok(r.html.includes(trozo), "falta «" + trozo + "»");
    assert.doesNotMatch(r.html, /scrypt\$|password_?hash|tokenHash/i);
  });

  await prueba("una dirección que no existe responde «no encontrado» y ofrece volver al inicio", async () => {
    const r = await jose.get("/esto-no-existe");
    assert.equal(r.status, 404);
    assert.match(r.html, /Página no encontrada/);
    assert.match(r.html, /Volver al inicio/);
    assert.equal((await jose.get("/esto/tampoco/existe")).status, 404);
  });

  await prueba("la página de muestra enseña todas las piezas y las letras salen del propio panel", async () => {
    const r = await jose.get("/muestra");
    assert.equal(r.status, 200);
    for (const pieza of ['class="tarjeta cifra"', 'class="graf"', 'role="switch"', 'role="tablist"', 'class="pildora bien"', 'class="btn principal"', 'class="campo"']) assert.ok(r.html.includes(pieza), "falta la pieza " + pieza);
    assert.doesNotMatch(r.html, /fonts\.googleapis|fonts\.gstatic/);
    const hojas = [...r.html.matchAll(/href="(\/_next\/static\/[^"]+\.css)"/g)].map((m) => m[1]);
    assert.ok(hojas.length > 0, "no hay hoja de estilos");
    let css = "";
    for (const h of hojas) css += await (await fetch(PANEL + h)).text();
    assert.match(css, /Inter Variable/);
    assert.match(css, /Plus Jakarta Sans Variable/);
    assert.doesNotMatch(css, /fonts\.googleapis|fonts\.gstatic/);
  });

  await prueba("el menú no tiene enlaces muertos: todo lo que enlaza la portada existe", async () => {
    const p = await jose.get("/");
    const enlaces = [...new Set([...p.html.matchAll(/<a[^>]+href="(\/[^"]*)"/g)].map((m) => m[1]))];
    assert.ok(enlaces.length >= 11, "menos enlaces de los esperados: " + enlaces.length);
    for (const e of enlaces) assert.equal((await jose.get(e)).status, 200, e);
  });

  await prueba("recuperar la contraseña avisa de que falta configurar el correo, en vez de prometer un envío", async () => {
    const r = await nadie.get("/recuperar");
    assert.equal(r.status, 200);
    assert.match(r.html, /no tiene el correo configurado/);
    assert.match(r.html, /Volver a entrar/);
    const sinEnlace = await nadie.get("/restablecer");
    assert.match(sinEnlace.html, /Este enlace no está completo/);
    const conEnlace = await nadie.get("/restablecer?clave=un-enlace-cualquiera-de-prueba");
    assert.match(conEnlace.html, /Contraseña nueva/);
  });

  await prueba("personas, roles, claves y actividad abren con sus datos y su apartado marcado", async () => {
    const vistas = {
      "/configuracion/personas": ["Personas (1)", "Invitar", "jose@ejemplo.es", "Invitaciones pendientes (0)", "No hay invitaciones pendientes"],
      "/configuracion/roles": ["Roles (3)", "Crear rol", "Propietario", "Administrador", "Solo lectura", "De sistema"],
      "/configuracion/claves": ["Claves de la API (0)", "Crear clave", "Aún no hay claves"],
      "/configuracion/actividad": ["Registro de actividad", "Toda la actividad", "Creó la organización"],
    };
    for (const [ruta, trozos] of Object.entries(vistas)) {
      const r = await jose.get(ruta);
      assert.equal(r.status, 200, ruta);
      for (const t of trozos) assert.ok(r.html.includes(t), `falta «${t}» en ${ruta}`);
      assert.match(r.html, new RegExp(`aria-current="page"[^>]*href="${ruta}"|href="${ruta}"[^>]*aria-current="page"`), "el apartado no está marcado en " + ruta);
      assert.doesNotMatch(r.html, /scrypt\$|password_?hash|tokenHash|keyHash/i, ruta);
    }
    const filtrada = await jose.get("/configuracion/actividad?accion=rol.");
    assert.match(filtrada.html, /No hay actividad que enseñar/);
    assert.match(filtrada.html, /Prueba con otro filtro/);
  });

  await prueba("la organización se puede renombrar, se crea otra y se pasa de una a otra sin mezclar nada", async () => {
    let r = await jose.get("/configuracion/organizacion");
    assert.equal(r.status, 200);
    for (const t of ["Esta organización", "Guardar el nombre", "Tus organizaciones (1)", "Estás aquí", "Crear otra"]) assert.ok(r.html.includes(t), "falta «" + t + "»");
    const vacio = await jose.pedir("PATCH", "/api/v1/organizations/current", { name: "  " });
    assert.equal(vacio.status, 422, vacio.html);
    assert.equal(JSON.parse(vacio.html).errors[0].field, "name");
    const antes = JSON.parse((await jose.get("/api/v1/organizations/current")).html);
    assert.equal((await jose.pedir("PATCH", "/api/v1/organizations/current", { name: "Tiendas de Jose" })).status, 200);
    r = await jose.get("/configuracion/organizacion");
    assert.match(r.html, /value="Tiendas de Jose"/);
    const otra = await jose.post("/api/v1/organizations", { name: "Taller de pruebas" });
    assert.equal(otra.status, 201, otra.html);
    const idDeLaOtra = JSON.parse(otra.html).id;
    r = await jose.get("/configuracion/organizacion");
    assert.match(r.html, /Tus organizaciones \(2\)/);
    assert.equal(veces(r.html, "Estás aquí"), 1);
    assert.equal((await jose.post("/api/v1/auth/switch-organization", { organizationId: idDeLaOtra })).status, 200);
    r = await jose.get("/configuracion/organizacion");
    assert.match(r.html, /value="Taller de pruebas"/);
    const actividad = await jose.get("/configuracion/actividad");
    assert.doesNotMatch(actividad.html, /Cambió los datos de la organización/, "la otra organización no ve la actividad de la primera");
    assert.equal((await jose.post("/api/v1/auth/switch-organization", { organizationId: "00000000-0000-4000-8000-000000000000" })).status, 404);
    assert.equal((await jose.post("/api/v1/auth/switch-organization", { organizationId: antes.id })).status, 200);
    assert.equal((await jose.pedir("PATCH", "/api/v1/organizations/current", { name: antes.name })).status, 200);
    assert.match((await jose.get("/configuracion/actividad")).html, /Cambió los datos de la organización/);
  });

  const marta = new Navegador();
  await prueba("una invitación se abre con su enlace, crea la cuenta y deja dentro; un enlace inventado no revela nada", async () => {
    const roles = JSON.parse((await jose.get("/api/v1/roles")).html).data;
    const lector = roles.find((r) => r.name === "Solo lectura");
    const creada = await jose.post("/api/v1/invitations", { email: "marta@ejemplo.es", roleId: lector.id });
    assert.equal(creada.status, 201, creada.html);
    const enlace = new URL(JSON.parse(creada.html).link);
    assert.equal(enlace.origin + enlace.pathname, PANEL + "/invitacion");
    const pagina = await marta.get(enlace.pathname + enlace.search);
    assert.equal(pagina.status, 200);
    for (const t of ["Te han invitado", "marta@ejemplo.es", "Solo lectura", "Tu nombre"]) assert.ok(pagina.html.includes(t), "falta «" + t + "»");
    for (const mala of ["/invitacion", "/invitacion?clave=corta", "/invitacion?clave=un-enlace-inventado-que-no-existe-en-ninguna-parte"]) {
      const r = await nadie.get(mala);
      assert.equal(r.status, 200, mala);
      assert.match(r.html, /Esta invitación ya no vale/, mala);
      assert.doesNotMatch(r.html, /marta@ejemplo\.es/, mala);
    }
    const pendientes = await jose.get("/configuracion/personas");
    assert.match(pendientes.html, /Invitaciones pendientes \(1\)/);
    const dentro = await marta.post(`/api/v1/auth/invitations/${enlace.searchParams.get("clave")}/accept`, { name: "Marta Ruiz Ocaña", password: "otra frase larga para Marta" });
    assert.equal(dentro.status, 200, dentro.html);
    const portada = await marta.get("/");
    assert.equal(portada.status, 200);
    assert.match(portada.html, /Marta Ruiz Ocaña/);
    const usada = await nadie.get(enlace.pathname + enlace.search);
    assert.match(usada.html, /Esta invitación ya no vale/);
  });

  await prueba("quien no tiene permiso no ve ni los apartados ni sus datos, aunque escriba la dirección", async () => {
    const cuenta = await marta.get("/configuracion");
    assert.equal(cuenta.status, 200);
    assert.match(cuenta.html, /marta@ejemplo\.es/);
    for (const oculto of ["/configuracion/personas", "/configuracion/roles", "/configuracion/claves"]) {
      assert.ok(!cuenta.html.includes(`href="${oculto}"`), "enlaza " + oculto);
      const r = await marta.get(oculto);
      assert.equal(r.status, 200, oculto);
      assert.match(r.html, /No tienes permiso para ver esto/, oculto);
      assert.doesNotMatch(r.html, /jose@ejemplo\.es|Crear rol|Crear clave|Invitar/, oculto);
    }
    assert.equal((await marta.get("/api/v1/members")).status, 403);
    assert.equal((await marta.post("/api/v1/invitations", { email: "x@ejemplo.es", roleId: "00000000-0000-4000-8000-000000000000" })).status, 403);
  });

  await prueba("las tiendas: lista, asistente, y cada apartado de una tienda con sus datos de partida", async () => {
    assert.match((await jose.get("/tiendas/nueva")).html, /Tu negocio/);
    const fisica = await jose.post("/api/v1/stores", { name: "Bici Sur", kind: "physical", shipping: { price: "4.95", freeOver: "60", minDays: 2, maxDays: 4 } });
    assert.equal(fisica.status, 201, fisica.html);
    const id = JSON.parse(fisica.html).id;
    const digital = JSON.parse((await jose.post("/api/v1/stores", { name: "Plantillas Cuadra", kind: "digital" })).html).id;
    d.digital = digital;
    const lista = await jose.get("/tiendas");
    for (const t of ["Bici Sur", "bici-sur", "Productos físicos", "Plantillas Cuadra", "Productos digitales", "Borrador", "Crear tienda", `href="/tiendas/${id}"`]) assert.ok(lista.html.includes(t), "falta «" + t + "» en la lista");
    const vistas = {
      "": ["<h1>Bici Sur</h1>", "<title>Bici Sur · ZOCO</title>", "Datos de la tienda", 'value="bici-sur"', "Idiomas y monedas", "Guardar los datos", "Duplicar", "Archivar"],
      "/impuestos": ["Tipos de impuesto (3)", "IVA general", "21 %", "IVA reducido", "10 %", "IVA superreducido", "4 %", "con impuestos incluidos"],
      "/pagos": ["Formas de pago (3)", "Pago de prueba", "Solo pruebas", "Transferencia bancaria", "Contra reembolso", "Sin activar"],
      "/envios": ["Zonas de envío (1)", "España", "Envío estándar", "4,95", "gratis desde 60,00", "2 a 4 días"],
    };
    for (const [apartado, trozos] of Object.entries(vistas)) {
      const r = await jose.get(`/tiendas/${id}${apartado}`);
      assert.equal(r.status, 200, apartado);
      for (const t of trozos) assert.ok(r.html.includes(t), `falta «${t}» en ${apartado || "General"}`);
      assert.doesNotMatch(r.html, /credentialsRef/, apartado);
    }
    const sinEnvios = await jose.get(`/tiendas/${digital}/envios`);
    assert.match(sinEnvios.html, /Esta tienda no envía paquetes/);
    assert.doesNotMatch(sinEnvios.html, /Crear zona/);
    assert.doesNotMatch((await jose.get(`/tiendas/${digital}/pagos`)).html, /Contra reembolso/);
    for (const mala of ["/tiendas/00000000-0000-4000-8000-000000000000", "/tiendas/no-es-una-tienda", `/tiendas/${id}/no-existe`]) assert.equal((await jose.get(mala)).status, 404, mala);
    const portada = await jose.get("/");
    assert.match(portada.html, /Mis tiendas \(2\)/);
    // Con tiendas y sin ventas todavía, el inicio enseña las cifras a cero y dice que todo está al día: nada de «próximamente».
    for (const t of ["Ventas de hoy", "Todavía ningún cobro", "Ventas del mes", "Pedidos del mes", "Todo al día", "Aún no hay pedidos", "Aún no hay ventas que enseñar", "Ventas del mes por tienda"]) assert.ok(portada.html.includes(t), "falta «" + t + "» en el inicio");
    assert.doesNotMatch(portada.html, /Llegará con la analítica|Tasa de conversión/);
    d.tienda = id;
  });

  await prueba("una tienda archivada se consulta pero no se cambia, y quien solo puede leer no encuentra botones para cambiar nada", async () => {
    const copia = await jose.pedir("POST", `/api/v1/stores/${d.tienda}/duplicate`, { name: "Bici Sur Outlet" });
    assert.equal(copia.status, 201, copia.html);
    const id = JSON.parse(copia.html).id;
    assert.equal((await jose.post(`/api/v1/stores/${id}/archive`)).status, 200);
    const general = await jose.get("/tiendas/" + id);
    assert.match(general.html, /Esta tienda está archivada/);
    assert.match(general.html, /Recuperar la tienda/);
    assert.doesNotMatch(general.html, /Guardar los datos|>Archivar<|>Duplicar</);
    assert.match(general.html, /<fieldset[^>]*disabled/);
    for (const apartado of ["/impuestos", "/pagos", "/envios"]) assert.doesNotMatch(pantalla((await jose.get(`/tiendas/${id}${apartado}`)).html), /<button/, "quedan botones en " + apartado);
    assert.match((await jose.get("/tiendas")).html, /Archivadas \(1\)/);
    // El constructor visual: se abre desde «Aspecto», ocupa toda la pantalla (sin el menú del panel) y solo para quien puede editar el diseño.
    const aspecto = await jose.get(`/tiendas/${d.tienda}/aspecto`);
    for (const t of ["Plantilla de la tienda", "Portada, colores y letras", `href="/tiendas/${d.tienda}/constructor"`, "Abrir el constructor"]) assert.ok(aspecto.html.includes(t), `falta «${t}» en Aspecto`);
    const constructor = await jose.get(`/tiendas/${d.tienda}/constructor`);
    assert.equal(constructor.status, 200);
    for (const t of ["<title>Constructor visual · ZOCO</title>", "Añadir sección", "Estilo", "Aviso de envíos", "Portada", "Publicar"]) assert.ok(constructor.html.includes(t), `falta «${t}» en el constructor`);
    assert.doesNotMatch(constructor.html, /class="lateral"/, "el constructor no lleva el menú del panel");
    assert.equal((await jose.get("/tiendas/00000000-0000-4000-8000-000000000000/constructor")).status, 404);
    assert.equal((await nadie.get(`/tiendas/${d.tienda}/constructor`)).destino, "/entrar", "sin entrar, el constructor no se ve");
    assert.equal((await marta.get(`/tiendas/${d.tienda}/constructor`)).destino, `/tiendas/${d.tienda}/aspecto`, "quien solo lee no entra al constructor");
    assert.doesNotMatch((await marta.get(`/tiendas/${d.tienda}/aspecto`)).html, /Abrir el constructor/);
    // Una tienda archivada no ofrece el constructor, y si se va a su dirección devuelve a «Aspecto».
    assert.doesNotMatch((await jose.get(`/tiendas/${id}/aspecto`)).html, /Abrir el constructor/);
    assert.equal((await jose.get(`/tiendas/${id}/constructor`)).destino, `/tiendas/${id}/aspecto`);
    // Marta solo puede leer: ve las tiendas, pero ni crea ni encuentra con qué cambiar.
    const lista = await marta.get("/tiendas");
    assert.match(lista.html, /Bici Sur/);
    assert.doesNotMatch(lista.html, /Crear tienda/);
    assert.match((await marta.get("/tiendas/nueva")).html, /No tienes permiso para ver esto/);
    const suya = await marta.get("/tiendas/" + d.tienda);
    assert.match(suya.html, /value="bici-sur"/);
    assert.doesNotMatch(suya.html, /Guardar los datos|>Archivar<|>Duplicar</);
    for (const apartado of ["/impuestos", "/pagos", "/envios"]) assert.doesNotMatch(pantalla((await marta.get(`/tiendas/${d.tienda}${apartado}`)).html), /<button/, "Marta ve botones en " + apartado);
    assert.equal((await marta.pedir("PATCH", "/api/v1/stores/" + d.tienda, { name: "Truco" })).status, 403);
  });

  await prueba("el catálogo: lista de productos, ficha con variantes y precios, categorías y características", async () => {
    const T = "/api/v1/stores/" + d.tienda;
    const vacia = await jose.get("/productos?tienda=" + d.tienda);
    for (const t of ["<h1>Productos</h1>", "<title>Productos · ZOCO</title>", "Aún no hay productos", "Crear producto", 'id="tienda"', "Categorías", "Características"]) assert.ok(vacia.html.includes(t), "falta «" + t + "»");
    const talla = JSON.parse((await jose.post(T + "/attributes", { name: "Talla", values: ["M", "L"] })).html);
    const ropa = JSON.parse((await jose.post(T + "/categories", { name: "Ropa de ciclismo" })).html).id;
    const creado = await jose.post(T + "/products", { title: "Maillot Sierra Nevada", categoryIds: [ropa], variant: { title: "M", sku: "MAI-M", weightGrams: 180, attributeValueIds: [talla.values[0].id], price: { amount: "59.90", compareAtAmount: "79.90" } } });
    assert.equal(creado.status, 201, creado.html);
    const id = JSON.parse(creado.html).id;
    assert.equal((await jose.post(`${T}/products/${id}/variants`, { title: "L", sku: "MAI-L", attributeValueIds: [talla.values[1].id], price: { amount: "64.50" } })).status, 201);
    const lista = pantalla((await jose.get("/productos?tienda=" + d.tienda)).html);
    for (const t of ["Maillot Sierra Nevada", "MAI-M", "Borrador", "Se envía", "59,90\u00a0€ – 64,50\u00a0€", `href="/productos/${d.tienda}/${id}"`]) assert.ok(lista.includes(t), "falta «" + t + "» en la lista");
    assert.match(pantalla((await jose.get(`/productos?tienda=${d.tienda}&q=mai-l`)).html), /Maillot Sierra Nevada/);
    assert.match(pantalla((await jose.get(`/productos?tienda=${d.tienda}&q=nada-de-esto`)).html), /Ningún producto coincide/);
    assert.match(pantalla((await jose.get(`/productos?tienda=${d.tienda}&estado=archivados`)).html), /No hay productos archivados/);
    const ficha = await jose.get(`/productos/${d.tienda}/${id}`);
    assert.equal(ficha.status, 200);
    for (const t of ["<h1>Maillot Sierra Nevada</h1>", "<title>Maillot Sierra Nevada · ZOCO</title>", 'value="maillot-sierra-nevada"', "Variantes y precios (2)", "Ref. MAI-M", "180 g", "Talla: M", "Principal", "79,90\u00a0€", "Poner a la venta", "Borrar el producto", "Ropa de ciclismo"])
      assert.ok(ficha.html.includes(t), "falta «" + t + "» en la ficha");
    assert.match(pantalla((await jose.get("/productos/categorias?tienda=" + d.tienda)).html), /Categorías \(1\)[\s\S]*Ropa de ciclismo[\s\S]*1 producto/);
    assert.match(pantalla((await jose.get("/productos/caracteristicas?tienda=" + d.tienda)).html), /Características \(1\)[\s\S]*Talla/);
    assert.match((await jose.get("/productos/nuevo?tienda=" + d.tienda)).html, /Qué vendes/);
    for (const mala of [`/productos/${d.tienda}/00000000-0000-4000-8000-000000000000`, `/productos/${d.tienda}/no-es-un-producto`, "/productos/" + d.tienda]) assert.equal((await jose.get(mala)).status, 404, mala);
    // Marta solo puede leer: ve el catálogo, pero sin botones para cambiarlo.
    const deMarta = pantalla((await marta.get(`/productos/${d.tienda}/${id}`)).html);
    assert.match(deMarta, /Variantes y precios \(2\)/);
    assert.doesNotMatch(deMarta, /<button/, "Marta ve botones en la ficha");
    assert.doesNotMatch(pantalla((await marta.get("/productos?tienda=" + d.tienda)).html), /Crear producto/);
    assert.match((await marta.get("/productos/nuevo?tienda=" + d.tienda)).html, /No tienes permiso para ver esto/);
    for (const apartado of ["categorias", "caracteristicas"]) assert.doesNotMatch(pantalla((await marta.get(`/productos/${apartado}?tienda=${d.tienda}`)).html), /<button/, "Marta ve botones en " + apartado);
  });

  await prueba("las existencias: lo que hay de cada variante, sus almacenes y las últimas entradas y salidas", async () => {
    const T = "/api/v1/stores/" + d.tienda;
    const almacen = JSON.parse((await jose.get("/api/v1/warehouses")).html).data[0];
    const linea = JSON.parse((await jose.get(T + "/inventory")).html).data.find((x) => x.sku === "MAI-M");
    assert.equal((await jose.post(T + "/inventory/adjustments", { variantId: linea.id, warehouseId: almacen.id, onHand: 12, note: "Recuento inicial" })).status, 201);
    assert.equal((await jose.pedir("PATCH", `${T}/inventory/${linea.id}/threshold`, { lowStockThreshold: 15 })).status, 200);
    const vista = pantalla((await jose.get("/productos/existencias?tienda=" + d.tienda)).html);
    for (const t of ["Maillot Sierra Nevada · M · ", "12 unidades", "Ref. MAI-M", "aviso con 15", "Quedan pocas", "Agotado", "Almacenes (1)", "Almacén principal", "Últimas entradas y salidas", "+12", "Ajuste a mano", "«Recuento inicial»", "Ajustar", "Crear almacén"])
      assert.ok(vista.includes(t), "falta «" + t + "» en existencias");
    const pocas = pantalla((await jose.get(`/productos/existencias?tienda=${d.tienda}&ver=pocas`)).html);
    assert.match(pocas, /Maillot Sierra Nevada · M/);
    assert.doesNotMatch(pocas, /Maillot Sierra Nevada · L/, "la L no tiene aviso puesto");
    assert.match(pantalla((await jose.get(`/productos/existencias?tienda=${d.tienda}&q=nada-de-esto`)).html), /Nada coincide/);
    const deMarta = pantalla((await marta.get("/productos/existencias?tienda=" + d.tienda)).html);
    assert.match(deMarta, /12 unidades/);
    assert.doesNotMatch(deMarta, /<button type="button"/, "Marta ve botones para cambiar existencias");
  });

  await prueba("las compras: proveedores, pedidos por llegar, su ficha y lo que entra en el almacén al recibir", async () => {
    const C = "/productos/compras", nada = "00000000-0000-4000-8000-000000000000";
    const vacia = pantalla((await jose.get(`${C}?tienda=${d.tienda}`)).html);
    for (const t of ["Pedidos de compra", "No hay nada por llegar", "Proveedores (0)", "Aún no hay proveedores", "Da de alta abajo a tu primer proveedor", "Añadir proveedor"]) assert.ok(vacia.includes(t), "falta «" + t + "» en compras");
    assert.match(vacia, /<a [^>]*aria-current="page"[^>]*>Compras<\/a>/, "el apartado Compras no sale marcado");
    assert.doesNotMatch(vacia, /Nuevo pedido de compra/, "sin proveedores no se ofrece pedir");
    assert.equal((await jose.get(`${C}/nuevo?tienda=${d.tienda}`)).destino, `${C}?tienda=${d.tienda}`, "sin proveedores, el formulario devuelve a la lista, que dice qué falta");
    const proveedor = JSON.parse((await jose.post("/api/v1/suppliers", { name: "Textiles Manchegos, S. L.", email: "pedidos@textilesmanchegos.es", country: "ES", leadTimeDays: 10 })).html);
    const almacen = JSON.parse((await jose.get("/api/v1/warehouses")).html).data[0];
    const M = JSON.parse((await jose.get(`/api/v1/stores/${d.tienda}/inventory`)).html).data.find((x) => x.sku === "MAI-M");
    const creada = await jose.post("/api/v1/purchase-orders", { supplierId: proveedor.id, warehouseId: almacen.id, expectedAt: "2026-12-15", items: [{ variantId: M.id, quantity: 30, unitCost: "24.50" }] });
    assert.equal(creada.status, 201, creada.html);
    const compra = JSON.parse(creada.html), ficha = `${C}/${compra.id}?tienda=${d.tienda}`;
    const lista = pantalla((await jose.get(`${C}?tienda=${d.tienda}`)).html);
    for (const t of ["OC-000001 · Textiles Manchegos, S. L.", "1 línea · 735,00\u00a0€ · llega a Almacén principal · previsto para el 15 dic 2026", "Borrador", "Nuevo pedido de compra", `href="${ficha}"`, "Proveedores (1)", "pedidos@textilesmanchegos.es · España · tarda 10 días"])
      assert.ok(lista.includes(t), "falta «" + t + "» en la lista de compras");
    const borrador = await jose.get(ficha);
    for (const t of ["<h1>Pedido de compra OC-000001</h1>", "<title>Pedido de compra OC-000001 · ZOCO</title>", "A Textiles Manchegos, S. L.", "Es un borrador", "Maillot Sierra Nevada · M", "Ref. MAI-M · 30 × 24,50\u00a0€", "0 de 30", "Dar por enviado", "Borrar el borrador", `href="${C}/${compra.id}/cambiar?tienda=${d.tienda}"`])
      assert.ok(borrador.html.includes(t), "falta «" + t + "» en el borrador");
    const formulario = pantalla((await jose.get(`${C}/nuevo?tienda=${d.tienda}`)).html);
    for (const t of ["A quién y adónde", "Qué pides (0)", "Maillot Sierra Nevada · M (MAI-M)", "Añadir a la lista", "Guardar el borrador", "Fecha prevista de llegada"]) assert.ok(formulario.includes(t), "falta «" + t + "» en el formulario");
    const cambio = pantalla((await jose.get(`${C}/${compra.id}/cambiar?tienda=${d.tienda}`)).html);
    for (const t of ["Qué pides (1)", "30 × 24,50\u00a0€", "Total del pedido", "Guardar los cambios", 'value="2026-12-15"']) assert.ok(cambio.includes(t), "falta «" + t + "» al cambiar el borrador");
    assert.equal((await jose.post(`/api/v1/purchase-orders/${compra.id}/send`)).status, 200);
    assert.equal((await jose.post(`/api/v1/purchase-orders/${compra.id}/receive`, { items: [{ itemId: compra.items[0].id, quantity: 25 }] })).status, 200);
    const parte = pantalla((await jose.get(ficha)).html);
    for (const t of ["25 recibidas", "Faltan 5", "25 de 30", "Apuntar lo recibido", "Cancelar el pedido", "Enviado al proveedor el"]) assert.ok(parte.includes(t), "falta «" + t + "» con el pedido a medias");
    assert.doesNotMatch(parte, /Dar por enviado|Borrar el borrador|Es un borrador/);
    assert.equal((await jose.get(`${C}/${compra.id}/cambiar?tienda=${d.tienda}`)).destino, ficha, "un pedido enviado ya no se cambia: se vuelve a su ficha");
    const existencias = pantalla((await jose.get("/productos/existencias?tienda=" + d.tienda)).html);
    for (const t of ["37 unidades", "+25", "Compra a proveedor", "OC-000001"]) assert.ok(existencias.includes(t), "falta «" + t + "» en existencias tras recibir");
    assert.equal((await jose.get(`${C}/${nada}`)).status, 404);
    assert.equal((await jose.get(`${C}/no-es-un-pedido`)).status, 404);
    // Marta solo lee: ve los pedidos y los proveedores, sin nada que tocar.
    const deMarta = pantalla((await marta.get(`${C}?tienda=${d.tienda}`)).html);
    assert.match(deMarta, /OC-000001 · Textiles Manchegos/);
    assert.match(deMarta, /Recibido en parte/);
    assert.doesNotMatch(deMarta, /<button type="button"|Nuevo pedido de compra/, "Marta ve botones para comprar");
    assert.doesNotMatch(pantalla((await marta.get(ficha)).html), /<button/, "Marta ve botones en la ficha del pedido");
    for (const ruta of [`${C}/nuevo?tienda=${d.tienda}`, `${C}/${compra.id}/cambiar?tienda=${d.tienda}`]) assert.match((await marta.get(ruta)).html, /No tienes permiso para ver esto/, ruta);
    // Quien lleva una sola tienda no lleva las compras, que son de toda la organización.
    const administrador = JSON.parse((await jose.get("/api/v1/roles")).html).data.find((r) => r.name === "Administrador");
    const invitada = await jose.post("/api/v1/invitations", { email: "lucia@ejemplo.es", roleId: administrador.id, storeId: d.tienda });
    assert.equal(invitada.status, 201, invitada.html);
    const lucia = new Navegador();
    assert.equal((await lucia.post(`/api/v1/auth/invitations/${new URL(JSON.parse(invitada.html).link).searchParams.get("clave")}/accept`, { name: "Lucía Campos", password: "otra frase larga para Lucía" })).status, 200);
    const deLucia = pantalla((await lucia.get(`${C}?tienda=${d.tienda}`)).html);
    assert.match(deLucia, /Las compras las lleva la organización/);
    assert.doesNotMatch(deLucia, /OC-000001|Textiles Manchegos/);
    assert.equal((await lucia.get(ficha)).status, 404);
    assert.equal((await lucia.get(`${C}/nuevo?tienda=${d.tienda}`)).destino, `${C}?tienda=${d.tienda}`);
  });

  await prueba("los pedidos: lista, formulario, ficha con cobro e historial, y lo que cambia al cobrar y al cancelar", async () => {
    const T = "/api/v1/stores/" + d.tienda, nada = "00000000-0000-4000-8000-000000000000";
    const vacia = await jose.get("/pedidos?tienda=" + d.tienda);
    for (const t of ["<h1>Pedidos</h1>", "<title>Pedidos · ZOCO</title>", "No hay pedidos en marcha", "Crear pedido", "Buscar por número o por correo", "En marcha", "Cancelados"]) assert.ok(vacia.html.includes(t), "falta «" + t + "» en pedidos");
    const formulario = pantalla((await jose.get("/pedidos/nuevo?tienda=" + d.tienda)).html);
    for (const t of ["Quién compra", "Sin ficha de cliente: escribo su correo", "Correo de quien compra", "Qué lleva (0)", "Añadir un producto", "Maillot Sierra Nevada (MAI-M)", "Guardar el pedido"]) assert.ok(formulario.includes(t), "falta «" + t + "» en el formulario");
    const M = JSON.parse((await jose.get(T + "/inventory")).html).data.find((x) => x.sku === "MAI-M");
    const creado = await jose.post(T + "/orders", { email: "mostrador@ejemplo.es", items: [{ variantId: M.id, quantity: 2 }], customerNote: "Lo recoge el sábado" });
    assert.equal(creado.status, 201, creado.html);
    const pedido = JSON.parse(creado.html), ficha = `/pedidos/${d.tienda}/${pedido.id}`;
    d.pedido = pedido.id;
    const lista = pantalla((await jose.get("/pedidos?tienda=" + d.tienda)).html);
    for (const t of ["#1001 · mostrador@ejemplo.es", "Apuntado a mano", "Sin cobrar", "119,80\u00a0€", `href="${ficha}"`]) assert.ok(lista.includes(t), "falta «" + t + "» en la lista de pedidos");
    const abierta = await jose.get(ficha);
    for (const t of ["<h1>Pedido #1001</h1>", "<title>Pedido #1001 · ZOCO</title>", "De mostrador@ejemplo.es", "Pendiente", "Sin cobrar", "Maillot Sierra Nevada · M", "Ref. MAI-M · 2 × 59,90\u00a0€ · impuesto del 21 %", "Apartadas en Almacén principal",
      "De todo ello, impuestos", "20,79\u00a0€", "Cobrar 119,80\u00a0€", "Todavía no se ha cobrado", "Cancelar el pedido", "Pedido creado", "Lo recoge el sábado", "Sin dirección de envío"]) assert.ok(abierta.html.includes(t), "falta «" + t + "» en la ficha del pedido");
    const existencias = pantalla((await jose.get("/productos/existencias?tienda=" + d.tienda)).html);
    for (const t of ["35 unidades", "2 unidades apartadas para pedidos"]) assert.ok(existencias.includes(t), "falta «" + t + "» en existencias con un pedido abierto");
    const formas = JSON.parse((await jose.get(T + "/payment-methods")).html).data, transferencia = formas.find((f) => f.provider === "transferencia");
    assert.equal((await jose.pedir("PATCH", `${T}/payment-methods/${transferencia.id}`, { isEnabled: true })).status, 200);
    const cobro = await jose.post(`${T}/orders/${pedido.id}/payments`, { paymentMethodId: transferencia.id });
    assert.equal(cobro.status, 201, cobro.html);
    const esperando = pantalla((await jose.get(ficha)).html);
    for (const t of ["Transferencia bancaria · ", "Apuntado el", "A la espera", "Confirmar que ha llegado el dinero"]) assert.ok(esperando.includes(t), "falta «" + t + "» con el cobro a la espera");
    assert.doesNotMatch(esperando, /Cobrar 119,80/, "con un cobro a la espera no se ofrece empezar otro");
    // El inicio lo cuenta como algo por hacer (no como venta), y la lista de pedidos tiene su vista «Por cobrar».
    let inicio = pantalla((await jose.get("/")).html);
    for (const t of ["Ventas de hoy", "Todavía ningún cobro", "Ventas del mes", "Pedidos del mes", "Compra media del mes", "Por hacer", "1 transferencia por confirmar", `href="/pedidos?tienda=${d.tienda}&amp;ver=por-cobrar"`, "Últimos pedidos", `href="/pedidos/${d.tienda}/${pedido.id}"`, "Correo saliente"])
      assert.ok(inicio.includes(t), "falta «" + t + "» en el inicio con una transferencia a la espera");
    assert.doesNotMatch(inicio, /Llegará con la analítica|por preparar/);
    assert.match(pantalla((await jose.get(`/pedidos?tienda=${d.tienda}&ver=por-cobrar`)).html), /#1001 · /);
    assert.match(pantalla((await jose.get(`/pedidos?tienda=${d.tienda}&ver=por-preparar`)).html), /Nada por preparar/);
    assert.equal((await jose.post(`${T}/payments/${JSON.parse(cobro.html).id}/capture`)).status, 200);
    const cobrada = pantalla((await jose.get(ficha)).html);
    for (const t of ["Confirmado", "Cobrado", "Pedido confirmado", "«Cobrado: Transferencia bancaria»", "Este pedido está cobrado. Para cancelarlo, devuelve antes el dinero", "Devolver el dinero"]) assert.ok(cobrada.includes(t), "falta «" + t + "» con el pedido cobrado");
    assert.doesNotMatch(cobrada, /Cobrar 119,80|Cancelar el pedido|Confirmar que ha llegado/, "un pedido cobrado no ofrece ni cobrar ni cancelar");
    // Cobrado, el inicio lo cuenta como venta de hoy y lo pasa a «por preparar».
    inicio = pantalla((await jose.get("/")).html);
    for (const t of ["119,80\u00a0€", "1 pedido cobrado", "1 pedido por preparar", `href="/pedidos?tienda=${d.tienda}&amp;ver=por-preparar"`, "Ventas de los últimos 30 días"]) assert.ok(inicio.includes(t), "falta «" + t + "» en el inicio con un pedido cobrado");
    assert.doesNotMatch(inicio, /por confirmar/);
    assert.match(pantalla((await jose.get(`/pedidos?tienda=${d.tienda}&ver=por-preparar`)).html), /#1001 · /);
    assert.match(pantalla((await jose.get(`/pedidos?tienda=${d.tienda}&ver=por-cobrar`)).html), /Nada por cobrar/);
    for (const t of ["Entrega", "Todavía no ha salido", "Dar salida al pedido"]) assert.ok(cobrada.includes(t), "falta «" + t + "» antes de dar salida");
    // Sale en dos paquetes: primero una unidad, después la otra.
    assert.equal((await jose.post(`${T}/orders/${pedido.id}/shipments`, { carrier: "Correos", trackingNumber: "PK1", items: [{ orderItemId: pedido.items[0].id, quantity: 1 }] })).status, 201);
    const enParte = pantalla((await jose.get(ficha)).html);
    for (const t of ["Salido en parte", "Han salido 1 de 2", "Falta por salir: 1 × Maillot Sierra Nevada · M", "Dar salida a lo que falta", "Salida de una parte", "«1 unidad de 2 · Correos · seguimiento PK1»",
      "Una parte de este pedido ya ha salido", "Ha salido", "Actualizar"]) assert.ok(enParte.includes(t), "falta «" + t + "» con el pedido salido en parte");
    assert.equal((await jose.post(`${T}/orders/${pedido.id}/shipments`, { carrier: "Correos", trackingNumber: "PK123456", trackingUrl: "https://www.correos.es/seguimiento" })).status, 201);
    const completada = await jose.get(ficha);
    for (const t of ["Completado", "Entrega (2 paquetes)", "Paquete 1: salió el", "Paquete 2: salió el", "Correos · seguimiento PK123456 · desde Almacén principal", 'href="https://www.correos.es/seguimiento"', 'rel="noopener noreferrer"', "Ha salido del almacén", "Salida del género", "Pedido completado", "Este pedido ya ha salido", "Devoluciones (0)", "Apuntar una devolución"])
      assert.ok(completada.html.includes(t), "falta «" + t + "» en el pedido completado");
    assert.doesNotMatch(pantalla(completada.html), /Cobrar 119|Cancelar el pedido|Dar salida|Apartadas en|Falta por salir|Salido en parte/, "un pedido completado solo ofrece apuntar una devolución y no tiene género apartado");
    const linea = pedido.items[0].id;
    assert.equal((await jose.post(`${T}/orders/${pedido.id}/returns`, { items: [{ orderItemId: linea, quantity: 1 }], reason: "Talla equivocada", refund: true })).status, 201);
    const conDevolucion = pantalla((await jose.get(ficha)).html);
    for (const t of ["Dinero devuelto en parte", "Devoluciones (1)", "1 × Maillot Sierra Nevada · M · «Talla equivocada» · dinero devuelto: 59,90\u00a0€", "Devueltas 1 de 2", "Devolución de género"]) assert.ok(conDevolucion.includes(t), "falta «" + t + "» tras la devolución");
    const trasLaSalida = pantalla((await jose.get("/productos/existencias?tienda=" + d.tienda)).html);
    for (const t of ["36 unidades", "Venta", "«Pedido #1001»", "Devolución", "«Devolución del pedido #1001»"]) assert.ok(trasLaSalida.includes(t), "falta «" + t + "» en existencias tras la salida y la devolución");
    assert.doesNotMatch(trasLaSalida, /apartadas para pedidos/, "tras la salida ya no queda nada apartado");
    const otro = JSON.parse((await jose.post(T + "/orders", { email: "taller@ejemplo.es", items: [{ variantId: M.id, quantity: 1, unitPrice: "50" }] })).html);
    assert.equal((await jose.post(`${T}/orders/${otro.id}/cancel`, { reason: "Se equivocó de talla" })).status, 200);
    const cancelada = pantalla((await jose.get(`/pedidos/${d.tienda}/${otro.id}`)).html);
    for (const t of ["Cancelado", "«Se equivocó de talla»", "El género que tenía apartado ha vuelto a estar disponible", "No llegó a cobrarse", "Pedido cancelado"]) assert.ok(cancelada.includes(t), "falta «" + t + "» en el pedido cancelado");
    assert.doesNotMatch(cancelada, /<button|Apartadas en/, "un pedido cancelado no ofrece nada ni tiene género apartado");
    const estandar = JSON.parse((await jose.get(T + "/shipping-methods")).html).data.find((f) => f.name === "Envío estándar");
    const conEnvio = await jose.post(T + "/orders", { email: "envios@ejemplo.es", items: [{ variantId: M.id, quantity: 1, unitPrice: "50" }], shippingMethodId: estandar.id,
      shippingAddress: { name: "Lucía Ortega", line1: "Calle Ancha, 12", city: "Valdepeñas", postalCode: "13300", country: "ES" } });
    assert.equal(conEnvio.status, 201, conEnvio.html);
    const enviada = pantalla((await jose.get(`/pedidos/${d.tienda}/${JSON.parse(conEnvio.html).id}`)).html);
    for (const t of ["Envío: Envío estándar", "4,95\u00a0€", "Cobrar 54,95\u00a0€", "13300 Valdepeñas"]) assert.ok(enviada.includes(t), "falta «" + t + "» en el pedido con gastos de envío");
    assert.equal((await jose.post(`${T}/orders/${JSON.parse(conEnvio.html).id}/cancel`, {})).status, 200);
    const vistas = { "": [], "&ver=todos": ["#1002", "#1001"], "&ver=cancelados": ["#1002"], "&q=1002": ["#1002"], "&q=MOSTRADOR": ["#1001"] };
    for (const [consulta, esperados] of Object.entries(vistas)) {
      const html = pantalla((await jose.get(`/pedidos?tienda=${d.tienda}${consulta}`)).html);
      for (const n of ["#1001", "#1002"]) assert.equal(html.includes(n + " · "), esperados.includes(n), `${n} en la vista «${consulta}»`);
    }
    assert.match(pantalla((await jose.get(`/pedidos?tienda=${d.tienda}&q=nadie`)).html), /Ningún pedido coincide/);
    assert.equal((await jose.get(`/pedidos/${d.tienda}/${nada}`)).status, 404);
    assert.equal((await jose.get(`/pedidos/${d.tienda}/no-es-un-pedido`)).status, 404);
    // Marta solo lee: ve los pedidos, sin nada que tocar.
    const deMarta = pantalla((await marta.get(`/pedidos?tienda=${d.tienda}&ver=todos`)).html);
    assert.match(deMarta, /#1001 · mostrador@ejemplo\.es/);
    assert.doesNotMatch(deMarta, /Crear pedido/);
    assert.doesNotMatch(pantalla((await marta.get(`/pedidos/${d.tienda}/${otro.id}`)).html), /<button/);
    assert.match((await marta.get("/pedidos/nuevo?tienda=" + d.tienda)).html, /No tienes permiso para ver esto/);
  });

  await prueba("las facturas: qué falta para facturar, la factura que sale sola al cobrar, su lista y su documento imprimible", async () => {
    const T = "/api/v1/stores/" + d.tienda, anio = new Date().getFullYear(), ficha = `/pedidos/${d.tienda}/${d.pedido}`;
    let vista = pantalla((await jose.get(ficha)).html);
    for (const t of ["Factura", "no se ha emitido su factura: falta la razón social, el NIF", "de la organización", "Poner los datos fiscales", 'href="/configuracion/organizacion"']) assert.ok(vista.includes(t), "falta «" + t + "» en el pedido sin datos fiscales");
    const org = pantalla((await jose.get("/configuracion/organizacion")).html);
    for (const t of ["Datos para las facturas", "Sin estos datos, los pedidos se cobran pero no se emite su factura", "Razón social o nombre completo", "Guardar los datos fiscales"]) assert.ok(org.includes(t), "falta «" + t + "» en la organización");
    assert.equal((await jose.pedir("PATCH", "/api/v1/organizations/current", { billing: { legalName: "Mis Tiendas Online, S. L.", taxId: "B12345674", line1: "Calle Real, 1", postalCode: "13240", city: "La Solana", country: "ES" } })).status, 200);
    vista = pantalla((await jose.get(ficha)).html);
    for (const t of ["Está cobrado y todavía no tiene factura", "Emitir la factura"]) assert.ok(vista.includes(t), "falta «" + t + "» con los datos fiscales puestos");
    const M = JSON.parse((await jose.get(T + "/inventory")).html).data.find((x) => x.sku === "MAI-M");
    const prueba = JSON.parse((await jose.get(T + "/payment-methods")).html).data.find((f) => f.provider === "prueba");
    const nuevo = JSON.parse((await jose.post(T + "/orders", { email: "factura@ejemplo.es", items: [{ variantId: M.id, quantity: 1, unitPrice: "59.90" }] })).html);
    assert.equal((await jose.post(`${T}/orders/${nuevo.id}/payments`, { paymentMethodId: prueba.id })).status, 201);
    const facturas = JSON.parse((await jose.get(`${T}/orders/${nuevo.id}/invoices`)).html).data;
    assert.equal(facturas.length, 1, "la factura sale sola al cobrar");
    const f = facturas[0], numero = `BS-${anio}-0001`;
    assert.equal(f.name, numero);
    vista = pantalla((await jose.get(`/pedidos/${d.tienda}/${nuevo.id}`)).html);
    for (const t of [`${numero} · <span class="num">59,90\u00a0€</span>`, "Factura · ", `href="/pedidos/facturas/${d.tienda}/${f.id}"`]) assert.ok(vista.includes(t), "falta «" + t + "» en el pedido facturado");
    const lista = await jose.get("/pedidos/facturas?tienda=" + d.tienda);
    for (const t of ["<title>Facturas · ZOCO</title>", numero, "factura@ejemplo.es", "59,90\u00a0€", "Rectificativas"]) assert.ok(lista.html.includes(t), "falta «" + t + "» en la lista de facturas");
    assert.match(pantalla(lista.html), /<a [^>]*aria-current="page"[^>]*>Facturas<\/a>/);
    const documento = await jose.get(`/pedidos/facturas/${d.tienda}/${f.id}`);
    for (const t of [`<title>Factura ${numero} · ZOCO</title>`, "Imprimir o guardar en PDF", "Mis Tiendas Online, S. L.", "NIF B12345674", "13240 La Solana", "Bici Sur", "factura@ejemplo.es", "Maillot Sierra Nevada · M", "Ref. MAI-M", "Base imponible", "49,50\u00a0€", "10,40\u00a0€", "21 %", "Desglose por tipo de impuesto", "59,90\u00a0€"])
      assert.ok(documento.html.includes(t), "falta «" + t + "» en el documento de la factura");
    assert.equal((await jose.get(`/pedidos/facturas/${d.tienda}/00000000-0000-4000-8000-000000000000`)).status, 404);
    const tienda = pantalla((await jose.get("/tiendas/" + d.tienda)).html);
    for (const t of ["Facturas de esta tienda", "Ya ha emitido 1 factura: el prefijo ya no cambia", `BS-${anio}-0001`, "La organización: Mis Tiendas Online, S. L."]) assert.ok(tienda.includes(t), "falta «" + t + "» en la tienda");
    // Marta solo lee: ve las facturas, sin poder emitir ni cambiar los datos fiscales.
    assert.match((await marta.get(`/pedidos/facturas/${d.tienda}/${f.id}`)).html, /Mis Tiendas Online, S\. L\./);
    assert.doesNotMatch(pantalla((await marta.get(ficha)).html), /Emitir la factura/);
    assert.doesNotMatch(pantalla((await marta.get("/configuracion/organizacion")).html), /Guardar los datos fiscales/);
  });

  await prueba("las fotos de un producto y lo que se descarga: subir a través del panel, ver, portada en la lista y enlace de descarga", async () => {
    const T = "/api/v1/stores/" + d.tienda;
    /** Sube un archivo tal cual a través del panel, como hace el navegador. */
    const subir = async (nav, tienda, nombre, bytes, clase) => {
      const ap = JSON.parse((await nav.post(`/api/v1/stores/${tienda}/assets`, { name: nombre, kind: clase, byteSize: bytes.length })).html);
      const r = await fetch(PANEL + "/api/v1" + ap.upload.url, { method: "PUT", body: bytes, headers: { "content-type": "application/octet-stream", cookie: [...nav.cookies].map(([n, v]) => `${n}=${v}`).join("; "), "x-zoco-csrf": decodeURIComponent(nav.cookies.get("zoco_csrf")) } });
      assert.equal(r.status, 200, nombre + " " + (await r.clone().text()));
      return r.json();
    };
    const png = Buffer.alloc(5000, 9);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 4, 0, 0, 0, 3, 0]).copy(png, 0);
    const maillot = JSON.parse((await jose.get(T + "/products?q=Maillot")).html).data[0];
    const ficha = `/productos/${d.tienda}/${maillot.id}`;
    let vista = pantalla((await jose.get(ficha)).html);
    for (const t of ["Fotos (0)", "Todavía no tiene fotos", "La primera será la portada del producto", "Subir fotos"]) assert.ok(vista.includes(t), "falta «" + t + "» sin fotos");
    const foto = await subir(jose, d.tienda, "maillot frontal.png", png, "image");
    assert.deepEqual([foto.status, foto.width, foto.height], ["ready", 1024, 768]);
    assert.equal((await jose.post(`${T}/products/${maillot.id}/images`, { assetId: foto.id, alt: "Maillot visto de frente" })).status, 201);
    vista = pantalla((await jose.get(ficha)).html);
    for (const t of ["Fotos (1)", "Portada", `src="/api/v1/stores/${d.tienda}/assets/${foto.id}/content"`, 'alt="Maillot visto de frente"', "Editar</button>", 'aria-label="Poner después"']) assert.ok(vista.includes(t), "falta «" + t + "» con una foto");
    assert.ok(pantalla((await jose.get("/productos?tienda=" + d.tienda)).html).includes(`<img class="miniatura" src="/api/v1/stores/${d.tienda}/assets/${foto.id}/content"`), "la foto es la portada en la lista");
    const r = await fetch(PANEL + `/api/v1/stores/${d.tienda}/assets/${foto.id}/content`, { headers: { cookie: [...jose.cookies].map(([n, v]) => `${n}=${v}`).join("; ") } });
    assert.deepEqual([r.status, r.headers.get("content-type"), r.headers.get("x-content-type-options")], [200, "image/png", "nosniff"]);
    assert.ok(Buffer.from(await r.arrayBuffer()).equals(png), "el panel devuelve la foto tal cual");
    const otra = await fetch(PANEL + `/api/v1/stores/${d.tienda}/assets/${foto.id}/content`, { headers: { cookie: [...jose.cookies].map(([n, v]) => `${n}=${v}`).join("; "), "if-none-match": r.headers.get("etag") } });
    assert.equal(otra.status, 304, "el navegador no la vuelve a bajar si ya la tiene");
    assert.equal((await nadie.get(`/api/v1/stores/${d.tienda}/assets/${foto.id}/content`)).status, 401);
    // Lo que se descarga, en la tienda digital.
    const D = "/api/v1/stores/" + d.digital;
    const plan = JSON.parse((await jose.post(D + "/products", { title: "Control de gastos 2027", variant: { price: { amount: "12.00" } } })).html);
    const fichaPlan = `/productos/${d.digital}/${plan.id}`;
    vista = pantalla((await jose.get(fichaPlan)).html);
    for (const t of ["Falta el archivo que se descarga", ">Archivo</button>"]) assert.ok(vista.includes(t), "falta «" + t + "» sin archivo");
    const pdf = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(9000, 65)]);
    const archivo = await subir(jose, d.digital, "control-gastos-2027.pdf", pdf, "download");
    assert.equal((await jose.pedir("PUT", `${D}/products/${plan.id}/variants/${plan.variants[0].id}/digital-file`, { assetId: archivo.id })).status, 200);
    vista = pantalla((await jose.get(fichaPlan)).html);
    for (const t of ["Se descarga", "Archivo: control-gastos-2027.pdf", "5 descargas · 30 días"]) assert.ok(vista.includes(t), "falta «" + t + "» con el archivo puesto");
    const prueba = JSON.parse((await jose.get(D + "/payment-methods")).html).data.find((f) => f.provider === "prueba");
    const venta = JSON.parse((await jose.post(D + "/orders", { email: "compradora@ejemplo.es", items: [{ variantId: plan.variants[0].id, quantity: 1 }] })).html);
    let pedido = pantalla((await jose.get(`/pedidos/${d.digital}/${venta.id}`)).html);
    assert.ok(pedido.includes("Los enlaces de descarga salen solos en cuanto el pedido quede cobrado"), "antes de cobrar no hay enlace");
    assert.equal((await jose.post(`${D}/orders/${venta.id}/payments`, { paymentMethodId: prueba.id })).status, 201);
    pedido = pantalla((await jose.get(`/pedidos/${d.digital}/${venta.id}`)).html);
    for (const t of ["Descarga", "control-gastos-2027.pdf", "Descargado 0 de 5 veces", "Vale hasta el", "Activo", ">Enlace</button>", ">Dar más</button>", "el enlace no se guarda"]) assert.ok(pedido.includes(t), "falta «" + t + "» en el pedido cobrado");
    const grant = JSON.parse((await jose.get(`${D}/orders/${venta.id}`)).html).downloads[0];
    const { url } = JSON.parse((await jose.post(`${D}/orders/${venta.id}/downloads/${grant.id}/link`)).html);
    assert.ok(url.startsWith(`${PANEL}/api/v1/storefront/${d.digital}/downloads/`), url);
    const bajada = await fetch(url);
    assert.deepEqual([bajada.status, bajada.headers.get("content-type")], [200, "application/pdf"]);
    assert.match(bajada.headers.get("content-disposition"), /attachment; filename="control-gastos-2027.pdf"/);
    assert.ok(Buffer.from(await bajada.arrayBuffer()).equals(pdf), "quien compra se lleva el archivo tal cual, a través del panel y sin entrar");
    assert.ok(pantalla((await jose.get(`/pedidos/${d.digital}/${venta.id}`)).html).includes("Descargado 1 de 5 veces"));
    // Marta solo lee: ve las fotos y las descargas, sin botones para cambiarlas.
    assert.doesNotMatch(pantalla((await marta.get(ficha)).html), /Subir fotos|btn mini describir|Poner después/);
    assert.doesNotMatch(pantalla((await marta.get(`/pedidos/${d.digital}/${venta.id}`)).html), />Enlace<\/button>|>Dar más<\/button>/);
  });

  await prueba("exportar e importar CSV: los botones en productos, clientes y pedidos, y el archivo que se descarga a través del panel", async () => {
    for (const [ruta, que] of [["/productos", "products"], ["/clientes", "customers"], ["/pedidos", "orders"]]) {
      const vista = pantalla((await jose.get(`${ruta}?tienda=${d.tienda}`)).html);
      assert.ok(vista.includes(">Exportar</button>"), "falta «Exportar» en " + ruta);
      if (que !== "orders") assert.ok(vista.includes(">Importar</button>"), "falta «Importar» en " + ruta);
      assert.doesNotMatch(pantalla((await marta.get(`${ruta}?tienda=${d.tienda}`)).html), />Exportar<\/button>|>Importar<\/button>/, "quien solo lee no ve «Exportar» ni «Importar» en " + ruta);
      const r = await jose.pedir("POST", "/api/v1/exports", { storeId: d.tienda, entity: que });
      assert.equal(r.status, 201, r.html);
      const exp = JSON.parse(r.html);
      const f = await fetch(PANEL + exp.url, { headers: { cookie: [...jose.cookies].map(([n, v]) => `${n}=${v}`).join("; ") } });
      assert.deepEqual([f.status, f.headers.get("content-type")], [200, "text/csv; charset=utf-8"], ruta);
      assert.match(f.headers.get("content-disposition"), new RegExp(`attachment; filename="${exp.fileName}"`));
      const texto = await f.text();
      assert.ok(texto.startsWith(que === "products" ? "Identificador;Nombre" : que === "customers" ? "Correo;Nombre" : "Número;Fecha"), texto.slice(0, 40));
    }
  });

  await prueba("los clientes: lista, ficha con direcciones y permisos, grupos, y lo que queda al borrar sus datos", async () => {
    const T = "/api/v1/stores/" + d.tienda;
    const vacia = await jose.get("/clientes?tienda=" + d.tienda);
    for (const t of ["<h1>Clientes</h1>", "<title>Clientes · ZOCO</title>", "Aún no hay clientes", "Añadir cliente", "Grupos"]) assert.ok(vacia.html.includes(t), "falta «" + t + "»");
    const grupo = JSON.parse((await jose.post(T + "/segments", { name: "Clientes del club" })).html).id;
    const alta = await jose.post(T + "/customers", { email: "lucia.ortega@ejemplo.es", firstName: "Lucía", lastName: "Ortega Ruiz", phone: "600 111 222", marketingEmail: true, segmentIds: [grupo] });
    assert.equal(alta.status, 201, alta.html);
    const id = JSON.parse(alta.html).id;
    assert.equal((await jose.post(`${T}/customers/${id}/addresses`, { name: "Lucía Ortega Ruiz", line1: "Calle Real, 12", city: "La Solana", postalCode: "13240", country: "ES" })).status, 201);
    const lista = pantalla((await jose.get("/clientes?tienda=" + d.tienda)).html);
    for (const t of ["Lucía Ortega Ruiz", "lucia.ortega@ejemplo.es", "600 111 222", `href="/clientes/${d.tienda}/${id}"`, "Clientes del club"]) assert.ok(lista.includes(t), "falta «" + t + "» en la lista");
    assert.match(pantalla((await jose.get(`/clientes?tienda=${d.tienda}&q=nadie`)).html), /Ningún cliente coincide/);
    assert.match(pantalla((await jose.get(`/clientes?tienda=${d.tienda}&grupo=${grupo}`)).html), /Lucía Ortega Ruiz/);
    const ficha = await jose.get(`/clientes/${d.tienda}/${id}`);
    assert.equal(ficha.status, 200);
    for (const t of ["<h1>Lucía Ortega Ruiz</h1>", "<title>Lucía Ortega Ruiz · ZOCO</title>", 'value="lucia.ortega@ejemplo.es"', "Lo ha dado", "Dio el permiso: correos con novedades y ofertas", "Direcciones (1)", "13240 La Solana", "Envío habitual", "Facturación habitual", "Descargar todos sus datos", "Borrar sus datos personales"])
      assert.ok(ficha.html.includes(t), "falta «" + t + "» en la ficha");
    assert.doesNotMatch(ficha.html, /password/i);
    assert.match(pantalla((await jose.get("/clientes/grupos?tienda=" + d.tienda)).html), /Grupos \(1\)[\s\S]*Clientes del club[\s\S]*1 cliente/);
    // Marta solo puede leer: ve al cliente, pero no puede cambiarlo, ni sacar sus datos, ni borrarlos.
    const deMarta = pantalla((await marta.get(`/clientes/${d.tienda}/${id}`)).html);
    assert.match(deMarta, /Lucía Ortega Ruiz/);
    assert.doesNotMatch(deMarta, /<button|Descargar todos sus datos|Borrar sus datos personales/);
    assert.doesNotMatch(pantalla((await marta.get("/clientes?tienda=" + d.tienda)).html), /Añadir cliente/);
    // Tras el derecho al olvido, ni la ficha ni la lista enseñan nada suyo.
    assert.equal((await jose.post(`${T}/customers/${id}/anonymize`)).status, 200);
    const borrada = await jose.get(`/clientes/${d.tienda}/${id}`);
    assert.match(borrada.html, /<h1>Cliente sin datos<\/h1>/);
    assert.match(borrada.html, /Este cliente pidió que se borraran sus datos personales/);
    assert.doesNotMatch(pantalla(borrada.html), /Ortega|600 111 222|La Solana|<button/);
    assert.match(pantalla((await jose.get("/clientes?tienda=" + d.tienda)).html), /Aún no hay clientes/);
    for (const mala of [`/clientes/${d.tienda}/00000000-0000-4000-8000-000000000000`, `/clientes/${d.tienda}/no-es-un-cliente`]) assert.equal((await jose.get(mala)).status, 404, mala);
  });

  await prueba("las tarjetas regalo: la lista, la ficha con sus movimientos, y que el código no vuelve a salir", async () => {
    const T = "/api/v1/stores/" + d.tienda;
    const vacia = await jose.get("/productos/tarjetas?tienda=" + d.tienda);
    for (const t of ["<title>Tarjetas regalo · ZOCO</title>", "Aún no hay tarjetas regalo", "Dar una tarjeta", "Venderlas en la tienda"]) assert.ok(vacia.html.includes(t), "falta «" + t + "»");
    const alta = await jose.post(T + "/gift-cards", { amount: "50", note: "Para Lucía, por su cumpleaños" });
    assert.equal(alta.status, 201, alta.html);
    const tarjeta = JSON.parse(alta.html);
    assert.match(tarjeta.code, /^[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){3}$/);
    const lista = await jose.get("/productos/tarjetas?tienda=" + d.tienda);
    for (const t of ["····" + tarjeta.code.slice(-4), "Para Lucía, por su cumpleaños", "Con saldo", `href="/productos/tarjetas/${tarjeta.id}?tienda=${d.tienda}"`]) assert.ok(pantalla(lista.html).includes(t), "falta «" + t + "» en la lista");
    const ficha = await jose.get(`/productos/tarjetas/${tarjeta.id}?tienda=${d.tienda}`);
    assert.equal(ficha.status, 200);
    for (const t of ["<title>Tarjeta regalo · ZOCO</title>", "Saldo inicial", "No caduca", "Movimientos", "El código entero no se guarda", "Anular la tarjeta"]) assert.ok(ficha.html.includes(t), "falta «" + t + "» en la ficha");
    // El código solo se dio al crearla: ni la lista ni la ficha lo llevan, ni entero ni sin guiones.
    for (const html of [lista.html, ficha.html]) { assert.ok(!html.includes(tarjeta.code)); assert.ok(!html.includes(tarjeta.code.replaceAll("-", ""))); }
    // Marta solo puede leer: no da tarjetas ni las anula.
    for (const ruta of ["/productos/tarjetas?tienda=" + d.tienda, `/productos/tarjetas/${tarjeta.id}?tienda=${d.tienda}`]) assert.doesNotMatch(pantalla((await marta.get(ruta)).html), /Dar una tarjeta|Anular la tarjeta/, ruta);
    assert.equal((await jose.post(`${T}/gift-cards/${tarjeta.id}/disable`)).status, 200);
    const anulada = pantalla((await jose.get(`/productos/tarjetas/${tarjeta.id}?tienda=${d.tienda}`)).html);
    assert.match(anulada, /Anulada/); assert.doesNotMatch(anulada, /Anular la tarjeta/);
    // Venderlas: el formulario de la tarjeta regalo no pregunta por impuestos ni por cómo se entrega.
    const vender = await jose.get(`/productos/nuevo?tienda=${d.tienda}&tarjeta=1`);
    for (const t of ["Crear tarjeta regalo", "Se vende sin IVA"]) assert.ok(vender.html.includes(t), "falta «" + t + "» al crear la tarjeta regalo");
    assert.doesNotMatch(vender.html, /id="taxClassId"/);
    for (const mala of [`/productos/tarjetas/00000000-0000-4000-8000-000000000000?tienda=${d.tienda}`, `/productos/tarjetas/no-es-una-tarjeta?tienda=${d.tienda}`]) assert.equal((await jose.get(mala)).status, 404, mala);
  });

  await prueba("el logotipo: sale en la entrada y en el menú, y el panel sirve su icono y lo necesario para instalarlo como aplicación", async () => {
    const nadie = new Navegador();
    const entrada = (await nadie.get("/entrar")).html;
    assert.match(entrada, /<img[^>]+src="\/marca\/zoco\.png"[^>]+alt="ZOCO"/, "en la entrada, el logotipo para fondo claro");
    for (const t of ['rel="manifest" href="/manifest.webmanifest"', 'rel="apple-touch-icon"', 'href="/favicon.ico']) assert.ok(entrada.includes(t), "falta " + t);
    const inicio = (await jose.get("/")).html;
    assert.match(inicio, /<aside class="lateral"[^>]*>\s*<div class="marca"><img[^>]+src="\/marca\/zoco-sobre-oscuro\.png"/, "en el menú lateral, el de letras blancas");
    assert.doesNotMatch(inicio, /<i>Z<\/i>ZOCO/, "ya no queda la marca antigua");
    assert.match(inicio, /<h1>Hola, [^<]+<\/h1>/, "el saludo, sin emoticono");
    // Sin haber entrado se sirven el logotipo y los iconos, cada uno como lo que es.
    for (const [ruta, tipo] of [["/marca/zoco.png", "image/png"], ["/marca/zoco-sobre-oscuro.png", "image/png"], ["/favicon.ico", "image/x-icon"], ["/icon.png", "image/png"], ["/apple-icon.png", "image/png"]]) {
      const r = await nadie.get(ruta);
      assert.deepEqual([r.status, r.tipo.split(";")[0]], [200, tipo], ruta);
    }
    const m = await nadie.get("/manifest.webmanifest"), manifiesto = JSON.parse(m.html);
    assert.deepEqual([m.status, manifiesto.short_name, manifiesto.display, manifiesto.icons.map((i) => i.purpose)], [200, "ZOCO", "standalone", ["any", "any", "maskable"]]);
    for (const i of manifiesto.icons) assert.equal((await nadie.get(i.src)).status, 200, i.src);
  });

  await prueba("actualizaciones: solo las ve quien administra la instalación; fuera de un servidor dice la versión y que ahí no se puede actualizar", async () => {
    // Jose hizo la instalación: es el propietario de la primera organización.
    assert.equal(JSON.parse((await jose.get("/api/v1/auth/session")).html).installationAdmin, true);
    const menu = (await jose.get("/configuracion")).html;
    assert.equal(veces(menu, 'href="/configuracion/actualizaciones"'), 1, "el apartado sale una vez en la configuración");
    const html = pantalla((await jose.get("/configuracion/actualizaciones")).html);
    const version = JSON.parse((await import("node:fs")).readFileSync(new URL("../../../package.json", import.meta.url), "utf8")).version;
    for (const t of ["Versión instalada", "ZOCO " + version, "Aquí no se puede actualizar desde el panel", "instalador de servidor"]) assert.ok(html.includes(t), "falta «" + t + "»");
    for (const t of ["Actualizar ahora", "Buscar actualizaciones", "Al día", "Hay versión nueva"]) assert.ok(!html.includes(t), "sobra «" + t + "»: aquí no se puede actualizar");
    // Marta es de la organización, pero no administra la instalación: ni lo ve en el menú ni lo abre por su dirección.
    assert.doesNotMatch((await marta.get("/configuracion")).html, /configuracion\/actualizaciones/);
    const ajena = pantalla((await marta.get("/configuracion/actualizaciones")).html);
    assert.match(ajena, /No tienes permiso para ver esto/);
    assert.doesNotMatch(ajena, /Versión instalada/);
    assert.equal((await marta.get("/api/v1/system/update")).status, 403);
  });

  await prueba("análisis: las cifras del periodo salen de los pedidos cobrados, se elige el periodo y la tienda, y sin visitas lo dice en vez de pintar ceros", async () => {
    await olvidarTopes();
    const datos = JSON.parse((await jose.get("/api/v1/analytics")).html);
    assert.ok(datos.totals.orders > 0 && datos.counting === false, "hay pedidos cobrados y ninguna visita contada");
    const html = pantalla((await jose.get("/analisis")).html);
    for (const t of ["Análisis", "comparado con los 30 días anteriores", "Todavía no ha entrado nadie que contar", "sin cookies", "Visitantes", "Pedidos cobrados", "Conversión", "Ventas", "Compra media", "Margen", "Unidades vendidas",
      "Páginas vistas", "Visitantes por día", "Sin visitas en estos días", "Ventas por día", "De entrar a comprar", "De dónde vienen", "Productos", "Todas las tiendas"]) assert.ok(html.includes(t), "falta «" + t + "»");
    assert.ok(!html.includes("Aún no hay nada que analizar"), "con pedidos cobrados no sale el vacío general");
    const cruda = (await jose.get("/analisis")).html;
    assert.match(cruda, /<a[^>]*aria-current="page"[^>]*href="\/analisis"[^>]*>30 días<\/a>|<a[^>]*href="\/analisis"[^>]*aria-current="page"[^>]*>30 días<\/a>/, "el periodo de partida son 30 días");
    assert.ok(cruda.includes(`>${datos.totals.orders}<`), "sale el número de pedidos cobrados");
    // Otro periodo y una sola tienda: los enlaces del periodo conservan la tienda.
    const siete = (await jose.get("/analisis?periodo=7&tienda=" + d.tienda)).html;
    assert.ok(pantalla(siete).includes("comparado con los 7 días anteriores"));
    assert.match(siete, /href="\/analisis\?periodo=7&amp;tienda=[0-9a-f-]{36}"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/analisis\?periodo=7&amp;tienda=[0-9a-f-]{36}"/);
    assert.ok(siete.includes(`href="/analisis?periodo=90&amp;tienda=${d.tienda}"`) && siete.includes(`href="/analisis?tienda=${d.tienda}"`), "los periodos conservan la tienda");
    assert.ok(!pantalla(siete).includes("Tienda por tienda"), "con una sola tienda elegida no hay reparto por tienda");
    assert.ok(pantalla((await jose.get("/analisis?periodo=mes")).html).includes("Este mes"));
    // Lo que no vale no rompe la pantalla: un periodo inventado son 30 días y una tienda que no existe se dice.
    assert.ok(pantalla((await jose.get("/analisis?periodo=siempre&tienda=no")).html).includes("comparado con los 30 días anteriores"));
    const ajena = pantalla((await jose.get("/analisis?tienda=00000000-0000-4000-8000-000000000000")).html);
    assert.ok(ajena.includes("No se han podido leer las cifras") && !ajena.includes("Pedidos cobrados"));
    // Marta solo puede leer: ve las cifras, que es leer.
    assert.ok(pantalla((await marta.get("/analisis")).html).includes("Pedidos cobrados"));
  });

  await prueba("plantillas: la biblioteca vacía lo explica; una plantilla se ve en la lista y en su ficha, con dónde se usa, sus versiones y lo que puede hacer cada cual", async () => {
    await olvidarTopes();
    const api = async (metodo, ruta, cuerpo) => { const r = await jose.pedir(metodo, "/api/v1" + ruta, cuerpo); assert.ok(r.status < 300, `${metodo} ${ruta}: ${r.html}`); return JSON.parse(r.html || "null"); };
    const vacia = (await jose.get("/plantillas")).html;
    for (const t of ["<h1>Plantillas</h1>", "<title>Plantillas · ZOCO</title>", "Tu biblioteca está vacía", "Nueva plantilla", "Importar", "De serie", "Lujo sereno", "Alegre y de barrio"]) assert.ok(vacia.includes(t), "falta «" + t + "»");
    assert.equal(veces(vacia, 'src="/plantillas/'), 8, "las ocho de serie, con su miniatura");
    assert.ok(!vacia.includes("se conecta en la fase"));
    // Una plantilla sobre una de serie, y puesta en la tienda sin activarla.
    const p = await api("POST", "/library/templates", { name: "Sierra clara", description: "Para las tiendas de montaña", baseKey: "imagen-y-movimiento" });
    const lista = pantalla((await jose.get("/plantillas")).html);
    for (const t of ["Tus plantillas", "1 plantilla", "Sierra clara", "Parte de «Imagen y movimiento» · versión 1", "Abrir"]) assert.ok(lista.includes(t), "falta «" + t + "» en la lista");
    assert.ok(!lista.includes("Tu biblioteca está vacía"));
    const F = "/plantillas/" + p.id;
    let ficha = pantalla((await jose.get(F)).html);
    for (const t of ["Sierra clara", "Parte de «Imagen y movimiento» · versión 1", "Usar en tiendas", "Cómo es", "Para las tiendas de montaña", "Fondo #0E0F0F", "Marca #D9F24B", "Anton en los títulos y Inter en el texto", "La de «Imagen y movimiento», sin cambios",
      "Las fotos y el logotipo no van en la plantilla", "Dónde se usa", "Todavía no está en ninguna tienda", "Versiones", "Versión 1", "Vigente", "Descargar", "Duplicar", "Borrar la plantilla"]) assert.ok(ficha.includes(t), "falta «" + t + "» en la ficha");
    assert.ok((await jose.get(F)).html.includes("<title>Sierra clara · ZOCO</title>"));
    await api("POST", `/library/templates/${p.id}/apply`, { storeIds: [d.tienda] });
    ficha = pantalla((await jose.get(F)).html);
    for (const t of ["Guardada", "Ver cómo queda", "Activar", "Guardar versión"]) assert.ok(ficha.includes(t), "falta «" + t + "» tras ponerla en una tienda");
    assert.ok(!ficha.includes("Todavía no está en ninguna tienda"));
    // En el aspecto de la tienda sale aparte, con su nombre, y se ofrece guardar el aspecto de la tienda en la biblioteca.
    const aspecto = pantalla((await jose.get(`/tiendas/${d.tienda}/aspecto`)).html);
    for (const t of ["De tu biblioteca", "Sierra clara", "Versión 1 · parte de «Imagen y movimiento»", "Ver cómo queda", "Guardar como plantilla"]) assert.ok(aspecto.includes(t), "falta «" + t + "» en el aspecto");
    // Se descarga a través del panel, como archivo.
    const bajada = await jose.get(`/api/v1/library/templates/${p.id}/export`);
    assert.equal(bajada.status, 200);
    assert.deepEqual([JSON.parse(bajada.html).zoco, JSON.parse(bajada.html).nombre], ["plantilla", "Sierra clara"]);
    // Marta solo puede leer: la ve y la descarga, pero no encuentra con qué cambiarla ni ponerla en una tienda.
    const suya = pantalla((await marta.get("/plantillas")).html);
    assert.ok(suya.includes("Sierra clara") && !suya.includes("Nueva plantilla") && !suya.includes("Importar"));
    const suFicha = pantalla((await marta.get(F)).html);
    assert.ok(suFicha.includes("Descargar"));
    for (const t of ["Usar en tiendas", "Cambiar nombre", "Duplicar", "Borrar la plantilla", "Ver cómo queda", "Guardar versión"]) assert.ok(!suFicha.includes(t), "a Marta le sobra «" + t + "»");
    assert.ok(!pantalla((await marta.get(`/tiendas/${d.tienda}/aspecto`)).html).includes("Guardar como plantilla"));
    // Una plantilla que no existe, o una dirección que no lo es: «no encontrado».
    for (const mala of ["/plantillas/00000000-0000-4000-8000-000000000000", "/plantillas/no-es-una-plantilla"]) assert.equal((await jose.get(mala)).status, 404, mala);
    // Se borra y el tema de la tienda se queda, ya sin relación con la biblioteca.
    assert.equal((await jose.pedir("DELETE", `/api/v1/library/templates/${p.id}`)).status, 204);
    assert.equal((await jose.get(F)).status, 404);
    assert.ok(!pantalla((await jose.get(`/tiendas/${d.tienda}/aspecto`)).html).includes("Sierra clara"));
  });

  await prueba("traer de otra tienda: la guía con sus pasos y sus botones de importar; quien solo puede leer la ve sin botones", async () => {
    const R = `/tiendas/${d.tienda}/traer`;
    const cruda = (await jose.get(R)).html, html = pantalla(cruda);
    assert.match(cruda, new RegExp(`href="${R}"[^>]*aria-current="page"|aria-current="page"[^>]*href="${R}"`), "el apartado va marcado");
    for (const t of ["Traer de otra tienda", "¿De dónde viene tu tienda?", "Shopify", "WooCommerce", "PrestaShop", "1. Los productos", "Ve a «Productos» y pulsa «Exportar»", "Importar productos", "2. Los clientes", "Importar clientes",
      "Las contraseñas no se traen", "3. El aspecto", "Descargar archivo del tema", "Lo que no se trae", "Los pedidos antiguos y sus facturas"]) assert.ok(cruda.includes(t) || html.includes(t), "falta «" + t + "»");
    assert.equal(veces(html, 'role="radio"'), 3, "tres plataformas entre las que elegir");
    const suya = pantalla((await marta.get(R)).html);
    assert.ok(suya.includes("1. Los productos") && suya.includes("Importar lo hace quien tiene permiso para importar datos") && !suya.includes("Importar productos") && !suya.includes("Importar clientes"));
  });

  await prueba("la IA: sin clave en el servidor, Configuración › IA explica cómo conectarla y enseña el agente; el asistente está en el armazón de quien puede usarla y en el de nadie más", async () => {
    const R = "/configuracion/ia";
    const cruda = (await jose.get(R)).html, html = pantalla(cruda);
    assert.match(cruda, new RegExp(`href="${R}"[^>]*aria-current="page"|aria-current="page"[^>]*href="${R}"`), "el apartado va marcado");
    for (const t of ["La IA no está conectada", "console.anthropic.com", "ajustar.sh ZOCO_IA_CLAVE", "ZOCO funciona entero sin IA", "Pendiente de aprobar", "No hay nada pendiente", "Agentes", "Director", "De qué se ocupa", "Lo que puede hacer",
      "Ver las cifras de Análisis", "Dejar preparados textos nuevos para un producto", "Encargar un trabajo a un agente especialista", "Diseño", "Dejar preparado un aspecto nuevo para una tienda", "Hasta dónde llega", "Prepara cambios",
      "Ningún agente cambia nada por su cuenta", "Instrucciones propias", "Memoria", "Todavía no tiene nada apuntado", "Apuntar una nota", "La IA todavía no ha trabajado"]) assert.ok(cruda.includes(t) || html.includes(t), "falta «" + t + "»");
    // Sin IA conectada y sin nada gastado no se enseñan el gasto ni el botón de parar: no hay nada que parar.
    assert.ok(!html.includes("Gasto y parada") && !html.includes("Parar la IA"));
    assert.equal(veces(cruda, 'role="radio"'), 6, "dos agentes, con tres niveles cada uno entre los que elegir");
    // El botón del asistente está en todas las pantallas de quien puede usar la IA: en el menú y, para el móvil, flotando.
    for (const ruta of ["/", "/pedidos", R]) { const p = (await jose.get(ruta)).html; assert.ok(p.includes('class="asis-lat"') && p.includes("Abrir el asistente de IA"), "falta el asistente en " + ruta); }
    // Quien no puede usar la IA no tiene ni el apartado ni el botón.
    const suya = (await marta.get(R)).html, inicio = (await marta.get("/configuracion")).html;
    assert.ok(pantalla(suya).includes("No tienes permiso") && !pantalla(suya).includes("Director"));
    for (const p of [suya, inicio, (await marta.get("/")).html]) assert.ok(!p.includes("asis-lat") && !p.includes("Abrir el asistente de IA") && !p.includes(`href="${R}"`));
  });

  await prueba("traducciones: con un solo idioma se explica; con más, cada idioma con sus grupos, sus textos, lo que falta y el inglés de serie", async () => {
    const api = async (metodo, ruta, cuerpo) => { const r = await jose.pedir(metodo, "/api/v1" + ruta, cuerpo); assert.ok(r.status < 300, `${metodo} ${ruta}: ${r.html}`); return JSON.parse(r.html || "null"); };
    const T = `/stores/${d.tienda}`, P = `/tiendas/${d.tienda}/traducciones`;
    const antes = (await api("GET", T)).languages;
    await api("PUT", T + "/languages", { languages: ["es"], default: "es" });
    let html = pantalla((await jose.get(P)).html);
    for (const t of ["La tienda está en un solo idioma", "Añadir idiomas", "la IA propone y tú revisas"]) assert.ok(html.includes(t), "falta «" + t + "» con un solo idioma");
    await api("PUT", T + "/languages", { languages: ["es", "en", "fr"], default: "es" });
    const r = await jose.get(P);
    assert.equal(r.status, 200);
    assert.match(r.html, /aria-current="page"[^>]*>Traducciones</, "el apartado sale marcado en el menú de la tienda");
    html = pantalla(r.html);
    for (const t of ["La IA no está conectada", ">Inglés<", ">Francés<", "Qué traducir", "Productos", "Botones y avisos de la tienda", "Correos a quien compra", "Todo traducido", "sin traducir"]) assert.ok(html.includes(t), "falta «" + t + "» en las traducciones");
    // En francés no hay nada de serie; en inglés, los botones y avisos vienen traducidos y se dice de dónde salen.
    html = pantalla((await jose.get(`${P}?idioma=fr&grupo=fijos&q=${encodeURIComponent("Añadir a la cesta")}`)).html);
    for (const t of ["Añadir a la cesta", "Sin traducir todavía", "Escribir", "Todos los grupos", "Sin traducir ("]) assert.ok(html.includes(t), "falta «" + t + "» en los textos fijos en francés");
    assert.doesNotMatch(html, /Traducir con IA/, "sin IA conectada no se ofrece");
    html = pantalla((await jose.get(`${P}?idioma=en&grupo=fijos&q=${encodeURIComponent("Añadir a la cesta")}`)).html);
    for (const t of ["Add to basket", "Es el inglés que trae ZOCO de serie", "Revisado", "Corregir"]) assert.ok(html.includes(t), "falta «" + t + "» en los textos fijos en inglés");
    // Lo que se escribe a mano queda revisado y sale en la lista.
    const x = (await api("GET", `${T}/translations/fr?group=fijos&q=${encodeURIComponent("Añadir a la cesta")}`)).data.find((y) => y.source === "Añadir a la cesta");
    await api("PUT", `${T}/translations/fr`, { key: x.key, value: "Ajouter au panier" });
    html = pantalla((await jose.get(`${P}?idioma=fr&grupo=fijos&estado=reviewed`)).html);
    for (const t of ["Ajouter au panier", "Revisado", "Quitar", "Revisados (1)"]) assert.ok(html.includes(t), "falta «" + t + "» tras traducir a mano");
    // Un idioma o un grupo que no existen no rompen nada: se enseña el primero y la lista de grupos.
    assert.ok(pantalla((await jose.get(`${P}?idioma=xx&grupo=nada`)).html).includes("Qué traducir"));
    await api("POST", `${T}/translations/fr/remove`, { keys: [x.key] });
    await api("PUT", T + "/languages", { languages: antes, default: "es" });
  });

  await prueba("al salir, el panel vuelve a pedir la entrada", async () => {
    const r = await jose.post("/api/v1/auth/logout");
    assert.equal(r.status, 200);
    const p = await jose.get("/");
    assert.equal(p.status, 307);
    assert.equal(p.destino, "/entrar");
    const dentro = await jose.post("/api/v1/auth/login", { email: "jose@ejemplo.es", password: "una frase larga para entrar" });
    assert.equal(dentro.status, 200);
    assert.equal((await jose.get("/")).status, 200);
  });

  procesoApi.kill();
  await new Promise((r) => setTimeout(r, 800));

  await prueba("si la API se cae, el panel sigue abriendo y lo dice claro", async () => {
    const r = await jose.get("/");
    assert.equal(r.status, 200);
    assert.equal(veces(r.html, ">No responde<"), 3);
    assert.match(r.html, /La API no responde/);
    assert.doesNotMatch(r.html, /class="lateral"/, "sin poder comprobar la sesión no se enseña el panel");
    const e = await nadie.get("/entrar");
    assert.equal(e.status, 200);
    assert.match(e.html, /ZOCO no responde ahora mismo/);
    const intento = await nadie.post("/api/v1/auth/login", { email: "jose@ejemplo.es", password: "una frase larga para entrar" });
    assert.equal(intento.status, 503);
    assert.match(intento.tipo, /application\/problem\+json/);
    assert.match(intento.html, /ZOCO no responde/);
  });
} finally {
  for (const p of procesos) p.kill();
}
console.log(`# pruebas ${hechas} · fallos ${fallos}`);
process.exit(fallos ? 1 : 0);
