// Con los servicios apagados, la API debe seguir respondiendo y avisar con un 503.
import { test, after } from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL_APP = "postgresql://zoco_app@localhost:59999/no_existe";
process.env.REDIS_URL = "redis://localhost:59998";
process.env.ZOCO_SECRETO = "secreto-de-pruebas-con-mas-de-treinta-y-dos-caracteres";
const { crearApi } = await import("../dist/arranque.js");

const api = await crearApi();
await api.listen(0);
const base = await api.getUrl();
after(() => api.close());

test("si la base de datos y las colas no responden, la API avisa con un 503", async () => {
  const r = await fetch(`${base}/api/v1/salud`);
  assert.equal(r.status, 503);
  const cuerpo = await r.json();
  assert.equal(cuerpo.estado, "caido");
  assert.deepEqual(cuerpo.servicios, { baseDeDatos: "caido", colas: "caido" });
});
