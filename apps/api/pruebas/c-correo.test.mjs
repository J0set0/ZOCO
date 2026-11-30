// El envío de correo de verdad: se levanta un servidor de correo local y se comprueba lo que le llega.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { SMTPServer } from "smtp-server";
import { Correo } from "../dist/nucleo/servicios.js";

const recibidos = [];
const servidor = new SMTPServer({
  authOptional: true, disabledCommands: ["STARTTLS"],
  onData(flujo, sesion, hecho) {
    let texto = "";
    flujo.on("data", (t) => { texto += t; });
    flujo.on("end", () => { recibidos.push({ de: sesion.envelope.mailFrom.address, para: sesion.envelope.rcptTo.map((r) => r.address), texto }); hecho(); });
  },
});
await new Promise((bien) => servidor.listen(0, "127.0.0.1", bien));
after(() => new Promise((bien) => servidor.close(bien)));
const puerto = servidor.server.address().port;

test("con el servidor de correo configurado, el mensaje llega con su remitente, su destinatario, su asunto y sus tildes", async () => {
  const correo = new Correo({ smtp: `smtp://127.0.0.1:${puerto}`, remitente: "ZOCO <avisos@ejemplo.es>", bandejaDePruebas: null });
  assert.equal(correo.configurado, true);
  await correo.enviar({ para: "jose@ejemplo.es", asunto: "Cambia tu contraseña de ZOCO", texto: "Hola:\n\nAbre este enlace. Vale una hora.\n¿Dudas? Escríbenos.\n" });
  assert.equal(recibidos.length, 1);
  assert.equal(recibidos[0].de, "avisos@ejemplo.es");
  assert.deepEqual(recibidos[0].para, ["jose@ejemplo.es"]);
  assert.match(recibidos[0].texto, /^From: ZOCO <avisos@ejemplo\.es>/m);
  assert.match(recibidos[0].texto, /^Subject: =\?UTF-8\?/m, "el asunto con tildes debe ir codificado");
  const cuerpo = Buffer.from(recibidos[0].texto.split(/\r?\n\r?\n/).slice(1).join("\n\n").replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), "latin1").toString("utf8");
  assert.match(cuerpo, /¿Dudas\? Escríbenos\./);
  assert.equal(correo.bandejaDePruebas.length, 0, "si se envía de verdad no se guarda en la bandeja de pruebas");
});

test("sin servidor de correo no se finge el envío: el mensaje se queda en la bandeja de pruebas y se avisa", async () => {
  const correo = new Correo({ smtp: null, remitente: "ZOCO <avisos@ejemplo.es>", bandejaDePruebas: null });
  assert.equal(correo.configurado, false);
  await correo.enviar({ para: "ana@ejemplo.es", asunto: "Prueba", texto: "Hola" });
  assert.equal(recibidos.length, 1, "no debe salir nada hacia el servidor");
  assert.deepEqual(correo.bandejaDePruebas, [{ para: "ana@ejemplo.es", asunto: "Prueba", texto: "Hola" }]);
});

test("si el servidor de correo no responde, el envío falla en vez de darse por hecho", async () => {
  const correo = new Correo({ smtp: "smtp://127.0.0.1:1", remitente: "ZOCO <avisos@ejemplo.es>", bandejaDePruebas: null });
  await assert.rejects(correo.enviar({ para: "ana@ejemplo.es", asunto: "Prueba", texto: "Hola" }));
});
