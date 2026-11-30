// Piezas internas de la API que se pueden probar solas: claves, códigos, cifrado y configuración.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  base32, cifrar, cifrarClave, codigoDeDoblePaso, codigoDeRescate, comprobarClave, deBase32, descifrar, huella, mismoTexto,
  normalizarRescate, nuevoSecretoDeDoblePaso, selloDeSesion, tramoActual, tramoDelCodigo,
} from "../dist/nucleo/criptografia.js";
import { leerConfiguracion } from "../dist/configuracion.js";
import { aTrozoDeDireccion } from "../dist/acceso/acceso.servicio.js";

const SECRETO = "un-secreto-de-pruebas-de-mas-de-32-caracteres";

test("una contraseña se guarda cifrada, con sal propia, y solo la correcta coincide", async () => {
  const a = await cifrarClave("correcta caballo batería grapa");
  const b = await cifrarClave("correcta caballo batería grapa");
  assert.match(a, /^scrypt\$32768\$8\$1\$/);
  assert.notEqual(a, b, "dos cifrados de la misma contraseña deben ser distintos");
  assert.ok(!a.includes("caballo"));
  assert.equal(await comprobarClave("correcta caballo batería grapa", a), true);
  assert.equal(await comprobarClave("correcta caballo batería grapa", b), true);
  assert.equal(await comprobarClave("correcta caballo bateria grapa", a), false);
  assert.equal(await comprobarClave("", a), false);
  assert.equal(await comprobarClave("x", "texto-que-no-es-un-cifrado"), false);
});

test("los códigos del doble paso coinciden con los ejemplos de la norma RFC 6238", () => {
  const secreto = base32(Buffer.from("12345678901234567890"));
  assert.equal(codigoDeDoblePaso(secreto, Math.floor(59 / 30)), "287082");
  assert.equal(codigoDeDoblePaso(secreto, Math.floor(1111111109 / 30)), "081804");
  assert.equal(codigoDeDoblePaso(secreto, Math.floor(1234567890 / 30)), "005924");
  assert.equal(codigoDeDoblePaso(secreto, Math.floor(2000000000 / 30)), "279037");
});

test("un código vale en su tramo, en el anterior y en el siguiente, y nada más", () => {
  const secreto = nuevoSecretoDeDoblePaso();
  assert.match(secreto, /^[A-Z2-7]{32}$/);
  const ahora = 1_800_000_000_000, tramo = tramoActual(ahora);
  assert.equal(tramoDelCodigo(secreto, codigoDeDoblePaso(secreto, tramo), ahora), tramo);
  assert.equal(tramoDelCodigo(secreto, codigoDeDoblePaso(secreto, tramo - 1), ahora), tramo - 1);
  assert.equal(tramoDelCodigo(secreto, " " + codigoDeDoblePaso(secreto, tramo + 1).replace(/(...)/, "$1 "), ahora), tramo + 1);
  assert.equal(tramoDelCodigo(secreto, codigoDeDoblePaso(secreto, tramo - 2), ahora), null);
  assert.equal(tramoDelCodigo(secreto, "12345", ahora), null);
  assert.equal(tramoDelCodigo(secreto, "abcdef", ahora), null);
  assert.deepEqual(deBase32(base32(Buffer.from("hola, mundo"))), Buffer.from("hola, mundo"));
});

test("lo cifrado se recupera, y si alguien lo toca o cambia el secreto, se nota", () => {
  const cifrado = cifrar(SECRETO, "JBSWY3DPEHPK3PXP");
  assert.ok(!cifrado.includes("JBSWY3DPEHPK3PXP"));
  assert.notEqual(cifrado, cifrar(SECRETO, "JBSWY3DPEHPK3PXP"));
  assert.equal(descifrar(SECRETO, cifrado), "JBSWY3DPEHPK3PXP");
  const trozos = cifrado.split(".");
  trozos[3] = trozos[3].slice(0, -2) + (trozos[3].endsWith("AA") ? "BB" : "AA");
  assert.throws(() => descifrar(SECRETO, trozos.join(".")));
  assert.throws(() => descifrar(SECRETO + "x", cifrado));
  assert.throws(() => descifrar(SECRETO, "cualquier cosa"));
});

test("el sello contra peticiones falsas depende de la sesión y del secreto", () => {
  const s = selloDeSesion(SECRETO, "clave-de-sesion-1");
  assert.equal(s, selloDeSesion(SECRETO, "clave-de-sesion-1"));
  assert.notEqual(s, selloDeSesion(SECRETO, "clave-de-sesion-2"));
  assert.notEqual(s, selloDeSesion(SECRETO + "x", "clave-de-sesion-1"));
  assert.equal(mismoTexto(s, s), true);
  assert.equal(mismoTexto(s, s + "a"), false);
  assert.equal(huella("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("los códigos de rescate son fáciles de copiar y no se repiten", () => {
  const codigos = new Set(Array.from({ length: 200 }, () => codigoDeRescate()));
  assert.equal(codigos.size, 200);
  for (const c of codigos) assert.match(c, /^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/);
  assert.equal(normalizarRescate(" abcde-fgh23 "), "ABCDEFGH23");
});

test("la API no arranca sin secreto, con uno corto, ni con el de ejemplo en una dirección pública", () => {
  const base = { DATABASE_URL_APP: "postgresql://x" };
  assert.throws(() => leerConfiguracion({ ...base }), /ZOCO_SECRETO/);
  assert.throws(() => leerConfiguracion({ ...base, ZOCO_SECRETO: "corto" }), /ZOCO_SECRETO/);
  assert.throws(() => leerConfiguracion({ ...base, ZOCO_SECRETO: "cambia-este-secreto-por-uno-largo-y-al-azar", ZOCO_URL_PANEL: "https://panel.ejemplo.es" }), /valor de ejemplo/);
  assert.throws(() => leerConfiguracion({ ZOCO_SECRETO: SECRETO }), /DATABASE_URL_APP/);
  const cfg = leerConfiguracion({ ...base, ZOCO_SECRETO: SECRETO, ZOCO_URL_PANEL: "https://panel.ejemplo.es/" });
  assert.equal(cfg.urlPanel, "https://panel.ejemplo.es");
  assert.equal(cfg.codigoDeInstalacion, null);
  assert.equal(cfg.smtp, null);
});

test("los nombres se convierten en trozos de dirección limpios", () => {
  assert.equal(aTrozoDeDireccion("Bici Sur, S. L."), "bici-sur-s-l");
  assert.equal(aTrozoDeDireccion("  Cañas & Ñoquis ¡Olé!  "), "canas-noquis-ole");
  assert.equal(aTrozoDeDireccion("———"), "");
});
