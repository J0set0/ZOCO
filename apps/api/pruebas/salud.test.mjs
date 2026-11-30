// Arranca la API de verdad y comprueba el estado contra PostgreSQL y Redis reales.
import { test, after } from "node:test";
import assert from "node:assert/strict";

const admin = new URL(process.env.ZOCO_PRUEBAS_ADMIN_URL ?? "postgresql://zoco:zoco@localhost:5432/postgres");
admin.username = "zoco_app"; admin.password = "zoco_app_pruebas"; admin.pathname = "/zoco_api";
process.env.DATABASE_URL_APP = admin.toString();
process.env.REDIS_URL = process.env.ZOCO_PRUEBAS_REDIS_URL ?? "redis://localhost:6379";
process.env.ZOCO_SECRETO = "secreto-de-pruebas-con-mas-de-treinta-y-dos-caracteres";
const { crearApi } = await import("../dist/arranque.js");

const api = await crearApi();
await api.listen(0);
const base = await api.getUrl();
after(() => api.close());

test("la API dice que todo está bien cuando la base de datos y las colas responden", async () => {
  const r = await fetch(`${base}/api/v1/salud`);
  assert.equal(r.status, 200);
  const cuerpo = await r.json();
  assert.equal(cuerpo.estado, "bien");
  assert.deepEqual(cuerpo.servicios, { baseDeDatos: "bien", colas: "bien" });
  assert.match(cuerpo.hora, /^\d{4}-\d{2}-\d{2}T/);
});

test("la documentación de la API está publicada", async () => {
  const r = await fetch(`${base}/api/docs-json`);
  assert.equal(r.status, 200);
  const doc = await r.json();
  assert.ok(doc.paths["/api/v1/salud"]);
});

test("una dirección que no existe devuelve 404 y no un error del servidor", async () => {
  const r = await fetch(`${base}/api/v1/no-existe`);
  assert.equal(r.status, 404);
});
