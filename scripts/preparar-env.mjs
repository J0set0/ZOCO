#!/usr/bin/env node
// ZOCO · Prepara el archivo .env: lo crea a partir del ejemplo si no existe y rellena, solo la primera vez,
// el secreto de la instalación y el código que se pide para crear la primera cuenta.
// Uso: node scripts/preparar-env.mjs [carpeta]   (por defecto, la carpeta del proyecto)
import { randomBytes, randomInt } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const carpeta = process.argv[2] ?? new URL("..", import.meta.url).pathname;
const ruta = join(carpeta, ".env");
if (!existsSync(ruta)) {
  copyFileSync(join(carpeta, ".env.example"), ruta);
  console.log("Se ha creado el archivo .env a partir del ejemplo.");
}
let texto = readFileSync(ruta, "utf8");
const valor = (nombre) => texto.match(new RegExp(`^${nombre}=(.*)$`, "m"))?.[1]?.trim() ?? null;
const poner = (nombre, nuevo) => {
  texto = valor(nombre) === null ? texto.replace(/\n?$/, `\n${nombre}=${nuevo}\n`) : texto.replace(new RegExp(`^${nombre}=.*$`, "m"), `${nombre}=${nuevo}`);
};

const secreto = valor("ZOCO_SECRETO");
if (!secreto || secreto === "cambia-este-secreto-por-uno-largo-y-al-azar" || secreto.length < 32) {
  poner("ZOCO_SECRETO", randomBytes(48).toString("base64url"));
  console.log("Se ha generado el secreto de la instalación.");
}
if (!valor("ZOCO_CODIGO_INSTALACION")) {
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const codigo = Array.from({ length: 12 }, () => letras[randomInt(letras.length)]).join("").replace(/(.{4})(.{4})(.{4})/, "$1-$2-$3");
  poner("ZOCO_CODIGO_INSTALACION", codigo);
  console.log("Se ha generado el código de instalación.");
}
writeFileSync(ruta, texto);
console.log(`Código de instalación: ${valor("ZOCO_CODIGO_INSTALACION")}  (lo pide ZOCO una sola vez, al crear la primera cuenta)`);
