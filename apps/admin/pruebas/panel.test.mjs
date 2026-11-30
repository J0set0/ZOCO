// Arranca la API y el panel ya compilados y comprueba lo que ve una persona al abrirlo.
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const aqui = fileURLToPath(new URL("..", import.meta.url));
const api = fileURLToPath(new URL("../../api", import.meta.url));
const bd = new URL(process.env.ZOCO_PRUEBAS_ADMIN_URL ?? "postgresql://zoco:zoco@localhost:5432/postgres");
bd.username = "zoco_app"; bd.password = "zoco_app_pruebas"; bd.pathname = "/zoco_prueba";
const entorno = {
  ...process.env,
  DATABASE_URL_APP: bd.toString(),
  REDIS_URL: process.env.ZOCO_PRUEBAS_REDIS_URL ?? "redis://localhost:6379",
  PUERTO_API: "4101",
  API_URL: "http://localhost:4101",
};
const procesos = [];
const lanzar = (orden, args, cwd) => {
  const p = spawn(orden, args, { cwd, env: entorno, stdio: "ignore" });
  procesos.push(p);
  return p;
};
const esperar = async (url) => {
  for (let i = 0; i < 80; i++) {
    try { await fetch(url); return; } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  throw new Error("No arrancó a tiempo: " + url);
};
const veces = (texto, trozo) => texto.split(trozo).length - 1;
let fallos = 0;
const prueba = async (nombre, tarea) => {
  try { await tarea(); console.log("ok - " + nombre); } catch (e) { fallos++; console.log("not ok - " + nombre + "\n  " + e.message); }
};

try {
  const procesoApi = lanzar("node", ["dist/main.js"], api);
  lanzar("node", ["node_modules/next/dist/bin/next", "start", "-p", "3101"], aqui);
  await esperar("http://localhost:4101/api/v1/salud");
  await esperar("http://localhost:3101/");

  await prueba("con todo arrancado, el panel muestra los tres servicios funcionando", async () => {
    const r = await fetch("http://localhost:3101/");
    const html = await r.text();
    assert.equal(r.status, 200);
    assert.match(html, /Centro de mando/);
    assert.equal(veces(html, ">Funciona<"), 3);
    assert.equal(veces(html, ">No responde<"), 0);
    assert.match(html, /<html lang="es"/);
  });

  await prueba("el panel no se deja indexar por buscadores", async () => {
    const html = await (await fetch("http://localhost:3101/")).text();
    assert.match(html, /noindex/);
  });

  await prueba("cada sección del menú abre con su título y su estado vacío", async () => {
    const secciones = { tiendas: "Tiendas", productos: "Productos", pedidos: "Pedidos", clientes: "Clientes", marketing: "Marketing IA", automatizaciones: "Automatizaciones IA", analisis: "Analítica IA", plantillas: "Plantillas", apps: "Apps e integraciones", configuracion: "Configuración" };
    for (const [ruta, titulo] of Object.entries(secciones)) {
      const r = await fetch("http://localhost:3101/" + ruta);
      const html = await r.text();
      assert.equal(r.status, 200, ruta);
      assert.ok(html.includes(`<h1>${titulo}</h1>`), "falta el título en " + ruta);
      assert.ok(html.includes(`<title>${titulo} · ZOCO</title>`), "falta el título de pestaña en " + ruta);
      assert.match(html, /class="vacio"/, ruta);
      assert.match(html, /aria-current="page"/, ruta);
    }
  });

  await prueba("una dirección que no existe responde «no encontrado» y ofrece volver al inicio", async () => {
    const r = await fetch("http://localhost:3101/esto-no-existe");
    const html = await r.text();
    assert.equal(r.status, 404);
    assert.match(html, /Página no encontrada/);
    assert.match(html, /Volver al inicio/);
  });

  await prueba("la página de muestra enseña todas las piezas y las letras salen del propio panel", async () => {
    const r = await fetch("http://localhost:3101/muestra");
    const html = await r.text();
    assert.equal(r.status, 200);
    for (const pieza of ['class="tarjeta cifra"', 'class="graf"', 'role="switch"', 'role="tablist"', 'class="pildora bien"', 'class="btn principal"', 'class="campo"']) assert.ok(html.includes(pieza), "falta la pieza " + pieza);
    assert.doesNotMatch(html, /fonts\.googleapis|fonts\.gstatic/);
    const hojas = [...html.matchAll(/href="(\/_next\/static\/[^"]+\.css)"/g)].map((m) => m[1]);
    assert.ok(hojas.length > 0, "no hay hoja de estilos");
    let css = "";
    for (const h of hojas) css += await (await fetch("http://localhost:3101" + h)).text();
    assert.match(css, /Inter Variable/);
    assert.match(css, /Plus Jakarta Sans Variable/);
    assert.doesNotMatch(css, /fonts\.googleapis|fonts\.gstatic/);
  });

  await prueba("el menú no tiene enlaces muertos: todo lo que enlaza la portada existe", async () => {
    const html = await (await fetch("http://localhost:3101/")).text();
    const enlaces = [...new Set([...html.matchAll(/<a[^>]+href="(\/[^"]*)"/g)].map((m) => m[1]))];
    assert.ok(enlaces.length >= 11, "menos enlaces de los esperados: " + enlaces.length);
    for (const e of enlaces) assert.equal((await fetch("http://localhost:3101" + e)).status, 200, e);
  });

  procesoApi.kill();
  await new Promise((r) => setTimeout(r, 800));

  await prueba("si la API se cae, el panel sigue abriendo y lo dice claro", async () => {
    const r = await fetch("http://localhost:3101/");
    const html = await r.text();
    assert.equal(r.status, 200);
    assert.equal(veces(html, ">No responde<"), 3);
    assert.match(html, /La API no responde/);
  });
} finally {
  for (const p of procesos) p.kill();
}
console.log(`# pruebas 7 · fallos ${fallos}`);
process.exit(fallos ? 1 : 0);
