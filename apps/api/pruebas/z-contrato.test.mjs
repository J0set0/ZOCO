// Lo construido tiene que estar en el diseño: ninguna dirección de la API existe sin haberse diseñado antes.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arrancar } from "./_ayuda.mjs";

const e = await arrancar();
after(() => e.cerrar());
const forma = (camino) => camino.replace(/\{[^}]+\}/g, "{}");

test("todas las direcciones construidas están en el diseño, con el mismo método", async () => {
  const construido = await (await fetch(e.base + "/api/docs-json")).json();
  const diseno = JSON.parse(readFileSync(new URL("../diseno/openapi-fases-1-3.json", import.meta.url), "utf8"));
  const disenadas = new Set(Object.entries(diseno.paths).flatMap(([c, m]) => Object.keys(m).map((metodo) => metodo.toUpperCase() + " " + forma(c))));
  const hechas = Object.entries(construido.paths).flatMap(([c, m]) => Object.keys(m).map((metodo) => metodo.toUpperCase() + " " + forma(c.replace(/^\/api\/v1/, ""))));
  assert.ok(hechas.length >= 18, "hay " + hechas.length);
  const sinDisenar = hechas.filter((h) => !disenadas.has(h));
  assert.deepEqual(sinDisenar, []);
});
