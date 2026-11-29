// Encola trabajos de verdad en Redis y comprueba que el trabajador los procesa.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { QueueEvents } from "bullmq";
import { crearColaSistema, crearTrabajador, conexionDesde, COLA_SISTEMA } from "../dist/colas.js";

const url = process.env.ZOCO_PRUEBAS_REDIS_URL ?? "redis://localhost:6379";
const cola = crearColaSistema(url);
const trabajador = crearTrabajador(url);
const eventos = new QueueEvents(COLA_SISTEMA, { connection: conexionDesde(url) });
await eventos.waitUntilReady();
after(async () => { await trabajador.close(); await eventos.close(); await cola.obliterate({ force: true }); await cola.close(); });

test("un trabajo encolado se procesa y devuelve su resultado", async () => {
  const trabajo = await cola.add("latido", {});
  const resultado = await trabajo.waitUntilFinished(eventos, 10000);
  assert.equal(resultado.bien, true);
});

test("un trabajo desconocido se reintenta y acaba guardado como fallido", async () => {
  const trabajo = await cola.add("no-existe", {}, { attempts: 2, backoff: { type: "fixed", delay: 50 } });
  await assert.rejects(trabajo.waitUntilFinished(eventos, 10000), /Trabajo desconocido/);
  const guardado = await cola.getJob(trabajo.id);
  assert.equal(await guardado.getState(), "failed");
  assert.equal(guardado.attemptsMade, 2);
});
