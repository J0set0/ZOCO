// Pruebas del DISEÑO de la API de las fases 1 a 3: que el contrato sea válido y cumpla las normas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Validator } from "@seriousme/openapi-schema-validator";

const aqui = new URL("../diseno/openapi-fases-1-3.json", import.meta.url);
const doc = JSON.parse(readFileSync(aqui, "utf8"));
const operaciones = Object.entries(doc.paths).flatMap(([camino, metodos]) =>
  Object.entries(metodos).map(([metodo, op]) => ({ camino, metodo: metodo.toUpperCase(), ...op })));
const datos = new URL("../../../packages/database/", import.meta.url);
const tiene = (op, nombre) => (op.parameters ?? []).some((p) => (p.$ref ?? "").endsWith("/" + nombre));

test("el contrato es un documento OpenAPI 3.1 válido", async () => {
  const r = await new Validator().validate(doc);
  assert.equal(r.valid, true, JSON.stringify(r.errors, null, 1));
  assert.equal(doc.openapi, "3.1.0");
  assert.ok(operaciones.length >= 250, "hay " + operaciones.length + " direcciones");
});

test("ninguna dirección está repetida y todas dicen quién puede usarlas y en qué fase llegan", () => {
  const nombres = operaciones.map((o) => o.operationId);
  assert.equal(new Set(nombres).size, nombres.length);
  for (const o of operaciones) {
    assert.ok(o["x-zoco-permiso"], o.camino);
    assert.ok([0, 1, 2, 3, 4, 5].includes(o["x-zoco-fase"]), o.camino);
    assert.ok(o.summary.length >= 4, o.camino);
  }
});

test("todo permiso que pide la API existe en la base de datos", () => {
  const migraciones = new URL("prisma/migrations/", datos);
  let sql = readFileSync(new URL("diseno/fases-1-3.reglas.sql", datos), "utf8");
  for (const carpeta of readdirSync(migraciones)) if (!carpeta.endsWith(".toml")) sql += readFileSync(new URL(carpeta + "/migration.sql", migraciones), "utf8");
  const existen = new Set([...sql.matchAll(/\('([a-z_]+\.[a-z_]+)',/g)].map((m) => m[1]));
  const pedidos = new Set(operaciones.map((o) => o["x-zoco-permiso"]).filter((p) => p.includes(".")));
  assert.ok(pedidos.size >= 20);
  for (const p of pedidos) assert.ok(existen.has(p), "no existe el permiso " + p);
});

test("solo es pública la tienda, la entrada, el estado y el aviso de pagos; el resto exige haber entrado", () => {
  for (const o of operaciones) {
    const publica = o.security.length === 0;
    const zonaPublica = /^\/(storefront\/|auth\/|salud$)/.test(o.camino);
    if (publica) assert.ok(zonaPublica, "es pública y no debería: " + o.metodo + " " + o.camino);
    if (o["x-zoco-permiso"].includes(".")) assert.deepEqual(o.security, [{ sesion: [] }, { claveDeApi: [] }], o.camino);
    if (!publica) for (const codigo of ["401", "403"]) assert.ok(o.responses[codigo], o.camino + " sin " + codigo);
  }
  const aviso = operaciones.find((o) => o.camino === "/payments/webhooks/{provider}");
  assert.deepEqual(aviso.security, [{ firmaDelProveedor: [] }]);
});

test("todo lo que mueve dinero o crea pedidos no se puede hacer dos veces por error", () => {
  const delicadas = operaciones.filter((o) => o.metodo === "POST" &&
    (/\/(payments|refunds|capture|checkout|invoices|rectify|gift-cards|adjustments|transfers|receive|duplicate|publish|imports|exports|anonymize|cancel|returns|shipments|run)$/.test(o.camino) || /\/orders$/.test(o.camino))
    && !o.camino.includes("/imports/") && !o.camino.includes("/webhooks/"));
  assert.ok(delicadas.length >= 20, "hay " + delicadas.length);
  for (const o of delicadas) assert.ok(tiene(o, "ClaveDeIdempotencia"), "falta Idempotency-Key en " + o.camino);
});

test("todas las listas van por páginas", () => {
  const listas = operaciones.filter((o) => o.responses["200"]?.content?.["application/json"]?.schema?.$ref?.endsWith("/Pagina"));
  assert.ok(listas.length >= 50);
  for (const o of listas) assert.ok(tiene(o, "Limite") && tiene(o, "Cursor"), o.camino);
});

test("lo que es de una tienda lleva la tienda en la dirección, y la organización nunca viaja en ella", () => {
  for (const o of operaciones) {
    assert.ok(!/organizationId|organization_id/.test(o.camino), o.camino);
    if (/\/(products|orders|customers|inventory|pages|themes|discounts|carts)(\/|$)/.test(o.camino))
      assert.ok(/^\/(stores|storefront)\/\{storeId\}/.test(o.camino), "sin tienda: " + o.camino);
  }
});

test("lo que ya está construido figura en el diseño", () => {
  assert.equal(doc.paths["/salud"].get["x-zoco-fase"], 0);
});
