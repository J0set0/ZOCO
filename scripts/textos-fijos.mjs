#!/usr/bin/env node
// Los textos fijos de la tienda pública (botones, avisos, rótulos) están escritos en español dentro del código, envueltos en u("…")
// o marcados con n("…"), y en las plantillas. Este guion los busca y deja la lista donde la necesitan:
//   apps/api/src/traducciones/fijos.ts        → todos, para que el panel los enseñe en «Traducciones» y la IA proponga su traducción;
//                                               y, aparte, los de los correos que la API manda a quien compra (también con u("…"))
//   apps/tienda/lib/textos-de-cliente.json    → los que usan las piezas que se pintan en el navegador
// Se pasa después de tocar textos de la tienda:  node scripts/textos-fijos.mjs      (con --comprobar no escribe: dice si falta pasarlo)
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), ".."), tienda = join(raiz, "apps/tienda");
const archivos = (dir, salida = []) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "node_modules" && e.name !== ".next") archivos(ruta, salida); }
    else if (/\.tsx?$/.test(e.name)) salida.push(ruta);
  }
  return salida;
};
const todos = new Set(), deCliente = new Set();
const LLAMADA = /(?<![\w.])[un]\(\s*("(?:[^"\\\n]|\\.)*")/g;
for (const archivo of ["app", "componentes", "lib"].flatMap((d) => archivos(join(tienda, d)))) {
  const fuente = readFileSync(archivo, "utf8");
  // Lo que se pinta en el navegador: las piezas «use client» y lo de lib/ que usan ellas (lo que no es solo del servidor).
  const enNavegador = /^\s*"use client"/.test(fuente) || (relative(tienda, archivo).startsWith("lib/") && !/import "server-only"/.test(fuente));
  for (const m of fuente.matchAll(LLAMADA)) { const texto = JSON.parse(m[1]); todos.add(texto); if (enNavegador) deCliente.add(texto); }
}
// Los textos de serie de las plantillas: los rótulos del menú y los títulos y botones de sus secciones (lib/plantilla.ts, CON_TEXTO).
const CON_TEXTO = new Set(/CON_TEXTO = new Set\(\[([^\]]+)\]\)/.exec(readFileSync(join(tienda, "lib/plantilla.ts"), "utf8"))[1].split(",").map((x) => JSON.parse(x.trim())));
const anda = (x) => {
  if (Array.isArray(x)) x.forEach(anda);
  else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) { if (typeof v === "string" && CON_TEXTO.has(k) && !v.startsWith("/") && /\p{L}/u.test(v)) todos.add(v); else anda(v); }
};
for (const e of readdirSync(join(tienda, "plantillas"))) if (e.endsWith(".json")) { const p = JSON.parse(readFileSync(join(tienda, "plantillas", e), "utf8")); anda(p.navigation); anda(p.pages); }

// Los correos a quien compra (el pedido, el pago, el paquete, el código para entrar) se escriben en la API, en estos archivos.
const correos = new Set();
for (const archivo of archivos(join(raiz, "apps/api/src/escaparate"))) for (const m of readFileSync(archivo, "utf8").matchAll(LLAMADA)) correos.add(JSON.parse(m[1]));

const orden = (a, b) => a.localeCompare(b, "es");
const lista = [...todos].sort(orden);
const salidas = {
  "apps/api/src/traducciones/fijos.ts": `// Hecho por scripts/textos-fijos.mjs: no se toca a mano. Los textos fijos de la tienda pública, en español, tal como están en su código.\nexport const TEXTOS_DE_LA_TIENDA: readonly string[] = ${JSON.stringify(lista, null, 2)};\n\n/** Los textos de los correos que la API manda a quien compra. */\nexport const TEXTOS_DE_LOS_CORREOS: readonly string[] = ${JSON.stringify([...correos].sort(orden), null, 2)};\n`,
  "apps/tienda/lib/textos-de-cliente.json": JSON.stringify([...deCliente].sort(orden), null, 2) + "\n",
};
let cambia = false;
for (const [ruta, contenido] of Object.entries(salidas)) {
  let actual = null;
  try { actual = readFileSync(join(raiz, ruta), "utf8"); } catch { /* aún no existe */ }
  if (actual === contenido) continue;
  cambia = true;
  if (!process.argv.includes("--comprobar")) writeFileSync(join(raiz, ruta), contenido);
}
if (process.argv.includes("--comprobar")) {
  if (cambia) { console.error("La lista de textos fijos de la tienda no está al día. Pasa: node scripts/textos-fijos.mjs"); process.exit(1); }
  console.log(`La lista de textos fijos está al día: ${lista.length} de la tienda (${deCliente.size} para el navegador) y ${correos.size} de los correos.`);
} else console.log(`${lista.length} textos fijos de la tienda (${deCliente.size} para el navegador) y ${correos.size} de los correos${cambia ? "" : ": nada ha cambiado"}.`);
