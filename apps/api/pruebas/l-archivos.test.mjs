// Fotos de producto, archivos que se venden para descargar y sus enlaces. API real, PostgreSQL, Redis y el almacén en carpeta;
// al final, el almacén compatible con S3 contra un servidor S3 de pruebas.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { arrancar, Navegador, organizacionConPropietario, CARPETA_DE_ARCHIVOS } from "./_ayuda.mjs";

let e, a, b;
const d = {};
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };

/** Una foto PNG de mentira con el ancho y el alto que se le diga (la cabecera es de verdad; el resto, relleno). */
const png = (ancho, alto, relleno = 2000) => {
  const b = Buffer.alloc(33 + relleno, 7);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(b, 0);
  b.writeUInt32BE(ancho, 16); b.writeUInt32BE(alto, 20);
  return b;
};
/** Una foto JPEG de mentira con su marca de tamaño (SOF0). */
const jpeg = (ancho, alto) => {
  const b = Buffer.alloc(3000, 0);
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]).copy(b, 0);
  Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, alto >> 8, alto & 255, ancho >> 8, ancho & 255]).copy(b, 20);
  return b;
};
const pdf = (texto = "Plan de entrenamiento") => Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.from(texto.repeat(200))]);

/** Apunta y sube un archivo de una vez. */
async function subir(nav, T, nombre, bytes, clase = "image") {
  const ap = await crear(nav, T + "/assets", { name: nombre, kind: clase, byteSize: bytes.length });
  const r = await nav.subir(ap.upload.url, bytes);
  assert.equal(r.status, 200, nombre + " " + r.texto);
  return r.datos;
}

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
  d.tienda = (await crear(a.nav, "/stores", { name: "Bici Sur Recambios", kind: "mixed" })).id;
  d.T = "/stores/" + d.tienda;
  d.otra = "/stores/" + (await crear(b.nav, "/stores", { name: "Papelería Azahar", kind: "physical" })).id;
  const p = await crear(a.nav, d.T + "/products", { title: "Maillot Sierra Nevada", variant: { title: "M", price: { amount: "59.90" } } });
  d.maillot = p.id; d.M = p.variants[0].id;
  d.L = (await crear(a.nav, `${d.T}/products/${p.id}/variants`, { title: "L", price: { amount: "59.90" } })).id;
  d.guantes = (await crear(a.nav, d.T + "/products", { title: "Guantes", variant: { price: { amount: "19.95" } } })).id;
});
after(() => e.cerrar());

test("una foto se apunta, se sube y se comprueba mirando su contenido; después se ve tal cual y el navegador la puede guardar", async () => {
  const foto = png(1200, 800);
  const ap = await crear(a.nav, d.T + "/assets", { name: "maillot frontal.png", kind: "image", byteSize: foto.length });
  assert.deepEqual([ap.status, ap.upload.method, ap.upload.url], ["pending", "PUT", `${d.T}/assets/${ap.id}/content`]);
  assert.equal((await a.nav.get(d.T + "/assets")).datos.data.length, 0, "lo pendiente no sale en la lista");
  const r = await a.nav.subir(ap.upload.url, foto, "image/png");
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.status, r.datos.mimeType, r.datos.width, r.datos.height, r.datos.byteSize, r.datos.name], ["ready", "image/png", 1200, 800, foto.length, "maillot frontal.png"]);
  d.foto1 = r.datos.id;
  const v = await a.nav.bytes(`${d.T}/assets/${d.foto1}/content`);
  assert.equal(v.status, 200);
  assert.ok(v.cuerpo.equals(foto), "se devuelve exactamente lo que se subió");
  assert.deepEqual([v.cabeceras.get("content-type"), v.cabeceras.get("x-content-type-options"), v.cabeceras.get("cache-control")], ["image/png", "nosniff", "private, max-age=31536000, immutable"]);
  assert.match(v.cabeceras.get("content-disposition"), /^inline;/);
  assert.match(v.cabeceras.get("content-security-policy"), /sandbox/);
  assert.equal((await a.nav.bytes(`${d.T}/assets/${d.foto1}/content`, { "if-none-match": v.cabeceras.get("etag") })).status, 304, "si ya la tiene, no se vuelve a mandar");
  // Se guarda en su carpeta, fuera de lo público y solo legible por el programa.
  const ruta = join(CARPETA_DE_ARCHIVOS, "org", a.org, "store", d.tienda, d.foto1);
  assert.ok(existsSync(ruta));
  assert.equal(statSync(ruta).mode & 0o777, 0o600);
  const j = await subir(a.nav, d.T, "detalle", jpeg(640, 480));
  assert.deepEqual([j.mimeType, j.width, j.height, j.name], ["image/jpeg", 640, 480, "detalle.jpg"], "la extensión se pone según lo que es de verdad");
  d.foto2 = j.id;
  d.foto3 = (await subir(a.nav, d.T, "espalda.png", png(800, 800))).id;
  const lista = (await a.nav.get(d.T + "/assets?kind=image")).datos.data;
  assert.deepEqual(lista.map((x) => [x.id, x.uses]), [[d.foto3, 0], [d.foto2, 0], [d.foto1, 0]]);
});

test("no se cuela nada que no sea lo que dice ser, ni más grande de lo dicho, ni a medias", async () => {
  const apuntar = async (nombre, bytes, clase = "image", byteSize = bytes.length) => (await crear(a.nav, d.T + "/assets", { name: nombre, kind: clase, byteSize })).upload.url;
  const programa = Buffer.concat([Buffer.from("MZ"), Buffer.alloc(5000, 1)]);
  for (const [nombre, bytes, clase] of [["foto.png", programa, "image"], ["programa.zip", programa, "download"], ["dibujo.svg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), "image"],
    ["guion.txt", Buffer.from("#!/bin/sh\nrm -rf /\n"), "download"], ["manual.pdf", pdf(), "image"], ["pagina.html", Buffer.from("<html><script>alert(1)</script></html>"), "download"]]) {
    const r = await a.nav.subir(await apuntar(nombre, bytes, clase), bytes);
    assert.deepEqual([r.status, r.datos.errors?.[0]?.field], [422, "file"], nombre + " " + r.texto);
  }
  let url = await apuntar("pequeña.png", png(10, 10), "image", 100);
  let r = await a.nav.subir(url, png(10, 10));
  assert.deepEqual([r.status, r.datos.title], [413, "El archivo pesa más de lo que dijiste"]);
  url = await apuntar("cortada.png", png(10, 10), "image", 99999);
  r = await a.nav.subir(url, png(10, 10));
  assert.deepEqual([r.status, r.datos.title], [422, "El archivo no ha llegado entero"]);
  r = await a.nav.post(d.T + "/assets", { name: "enorme.png", kind: "image", byteSize: 16 * 1024 * 1024 });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Pesa demasiado: como mucho 15 MB"]);
  assert.equal((await a.nav.post(d.T + "/assets", { name: "curso.zip", kind: "download", byteSize: 400 * 1024 * 1024 })).status, 201, "lo que se descarga puede pesar hasta 500 MB");
  r = await a.nav.pedir("PUT", `${d.T}/assets/${d.foto1}/content`, { trampa: true });
  assert.equal(r.status, 415);
  r = await a.nav.subir(`${d.T}/assets/${d.foto1}/content`, png(1, 1));
  assert.deepEqual([r.status, r.datos.title], [409, "Este archivo ya se ha subido"]);
  assert.equal((await a.nav.get(d.T + "/assets?kind=image")).datos.data.length, 3, "lo rechazado no aparece en la lista");
});

test("cada organización ve y usa solo sus archivos", async () => {
  assert.equal((await b.nav.bytes(`${d.T}/assets/${d.foto1}/content`)).status, 404);
  assert.equal((await b.nav.bytes(`${d.otra}/assets/${d.foto1}/content`)).status, 404);
  assert.equal((await new Navegador(e.base).bytes(`${d.T}/assets/${d.foto1}/content`)).status, 401, "sin entrar no se ve nada");
  const suya = await subir(b.nav, d.otra, "libreta.png", png(300, 300));
  const r = await a.nav.post(`${d.T}/products/${d.maillot}/images`, { assetId: suya.id });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Esa foto no existe en esta tienda"]);
  assert.equal((await b.nav.borrar(`${d.T}/assets/${d.foto1}`)).status, 404);
});

test("las fotos de un producto: añadir, poner en orden, describir, enseñar por variante y quitar", async () => {
  const F = `${d.T}/products/${d.maillot}/images`;
  for (const f of [d.foto1, d.foto2, d.foto3]) assert.equal((await a.nav.post(F, { assetId: f, alt: f === d.foto1 ? "Maillot visto de frente" : undefined })).status, 201);
  let r = await a.nav.post(F, { assetId: d.foto1 });
  assert.deepEqual([r.status, r.datos.title], [409, "Esa foto ya está en este producto"]);
  const pdfSubido = await subir(a.nav, d.T, "manual.pdf", pdf(), "download");
  r = await a.nav.post(F, { assetId: pdfSubido.id });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Ese archivo no es una foto"]);
  let p = (await a.nav.get(`${d.T}/products/${d.maillot}`)).datos;
  assert.deepEqual(p.images.map((f) => [f.assetId, f.position, f.alt]), [[d.foto1, 0, "Maillot visto de frente"], [d.foto2, 1, null], [d.foto3, 2, null]]);
  assert.equal(p.images[0].url, `/api/v1${d.T}/assets/${d.foto1}/content`);
  const [uno, dos, tres] = p.images.map((f) => f.id);
  r = await a.nav.put(F + "/order", { imageIds: [tres, uno, dos] });
  assert.deepEqual(r.datos.images.map((f) => f.id), [tres, uno, dos]);
  r = await a.nav.put(F + "/order", { imageIds: [tres, uno] });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Pon todas las fotos del producto, cada una una vez"]);
  r = await a.nav.patch(`${F}/${dos}`, { alt: "Detalle del tejido", variantId: d.L });
  assert.deepEqual(r.datos.images.find((f) => f.id === dos).alt, "Detalle del tejido");
  assert.equal(r.datos.images.find((f) => f.id === dos).variantId, d.L);
  const deOtro = (await a.nav.get(`${d.T}/products/${d.guantes}`)).datos.variants[0].id;
  r = await a.nav.patch(`${F}/${dos}`, { variantId: deOtro });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Esa variante no es de este producto"]);
  // La primera foto es la portada del producto en las listas.
  const lista = (await a.nav.get(d.T + "/products")).datos.data;
  assert.deepEqual([lista.find((x) => x.id === d.maillot).image.url, lista.find((x) => x.id === d.guantes).image], [`/api/v1${d.T}/assets/${d.foto3}/content`, null]);
  // Una foto en uso no se puede borrar; quitada del producto, sí.
  r = await a.nav.borrar(`${d.T}/assets/${d.foto3}`);
  assert.deepEqual([r.status, r.datos.title], [409, "Esta foto se está usando"]);
  r = await a.nav.borrar(`${F}/${tres}`);
  assert.deepEqual(r.datos.images.map((f) => f.id), [uno, dos]);
  assert.equal((await a.nav.borrar(`${d.T}/assets/${d.foto3}`)).status, 204);
  assert.equal((await a.nav.bytes(`${d.T}/assets/${d.foto3}/content`)).status, 404);
  assert.ok(!existsSync(join(CARPETA_DE_ARCHIVOS, "org", a.org, "store", d.tienda, d.foto3)), "y desaparece del almacén");
  // Una copia del producto lleva sus mismas fotos, con la de la variante apuntando a la variante de la copia.
  const copia = (await a.nav.post(`${d.T}/products/${d.maillot}/duplicate`, {})).datos;
  assert.deepEqual(copia.images.map((f) => f.assetId), [d.foto1, d.foto2]);
  assert.equal(copia.images[1].variantId, copia.variants.find((v) => v.title === "L").id);
  // Al borrar la copia, sus fotos dejan de contar como usadas por ella.
  assert.equal((await a.nav.borrar(`${d.T}/products/${copia.id}`)).status, 204);
  assert.deepEqual((await a.nav.get(d.T + "/assets?kind=image")).datos.data.map((x) => x.uses), [1, 1]);
});

test("lo que se descarga: un archivo por variante, enlace al cobrar, descargas contadas, caducidad y anulación", async () => {
  const curso = await crear(a.nav, d.T + "/products", { title: "Plan de entrenamiento de 12 semanas", delivery: "download", variant: { price: { amount: "29.00" } } });
  const V = `${d.T}/products/${curso.id}/variants/${curso.variants[0].id}/digital-file`;
  assert.equal(curso.variants[0].digitalFile, null);
  const libro = pdf("Semana 1: rodar suave. ");
  const archivo = await subir(a.nav, d.T, "plan 12 semanas.pdf", libro, "download");
  assert.deepEqual([archivo.mimeType, archivo.name], ["application/pdf", "plan 12 semanas.pdf"]);
  let r = await a.nav.put(V, { assetId: d.foto1 });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Ese archivo es una foto: sube el archivo que se descarga"]);
  r = await a.nav.put(`${d.T}/products/${d.maillot}/variants/${d.M}/digital-file`, { assetId: archivo.id });
  assert.deepEqual([r.status, r.datos.title], [409, "Este producto se envía, no se descarga"]);
  r = await a.nav.put(V, { assetId: archivo.id, name: "Plan de entrenamiento", downloadLimit: 2 });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual([r.datos.digitalFile.name, r.datos.digitalFile.downloadLimit, r.datos.digitalFile.expiresDays], ["Plan de entrenamiento.pdf", 2, 30], "el nombre lleva su extensión y caduca a los 30 días si no se dice otra cosa");
  r = await a.nav.put(V, { assetId: archivo.id, downloadLimit: 0 });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Como poco 1"]);
  assert.equal((await a.nav.get(`${d.T}/products/${curso.id}`)).datos.variants[0].digitalFile.asset.id, archivo.id);
  assert.equal((await a.nav.borrar(`${d.T}/assets/${archivo.id}`)).status, 409, "el archivo que se vende no se puede borrar");

  // Al cobrar, sale el enlace.
  const prueba = (await a.nav.get(d.T + "/payment-methods")).datos.data.find((f) => f.provider === "prueba").id;
  const pedido = await crear(a.nav, d.T + "/orders", { email: "lucia@ejemplo.es", items: [{ variantId: curso.variants[0].id, quantity: 1 }] });
  assert.deepEqual(pedido.downloads, []);
  await crear(a.nav, `${d.T}/orders/${pedido.id}/payments`, { paymentMethodId: prueba });
  let p = (await a.nav.get(`${d.T}/orders/${pedido.id}`)).datos;
  assert.deepEqual(p.downloads.map((x) => [x.title, x.fileName, x.downloads, x.downloadLimit, x.status]), [["Plan de entrenamiento de 12 semanas", "Plan de entrenamiento.pdf", 0, 2, "active"]]);
  assert.ok(Math.abs(new Date(p.downloads[0].expiresAt) - (Date.now() + 30 * 86_400_000)) < 60_000);
  const G = `${d.T}/orders/${pedido.id}/downloads/${p.downloads[0].id}`;
  r = await a.nav.post(G + "/link");
  assert.equal(r.status, 201, r.texto);
  assert.match(r.datos.url, new RegExp(`^http://localhost:3000/api/v1/storefront/${d.tienda}/downloads/[A-Za-z0-9_-]{43}$`));
  const enlace = r.datos.url.replace("http://localhost:3000", "");
  const cliente = new Navegador(e.base);
  let bajada = await cliente.bytes(enlace.replace("/api/v1", ""));
  assert.equal(bajada.status, 200);
  assert.ok(bajada.cuerpo.equals(libro));
  assert.deepEqual([bajada.cabeceras.get("content-type"), bajada.cabeceras.get("cache-control")], ["application/pdf", "no-store"]);
  assert.match(bajada.cabeceras.get("content-disposition"), /^attachment; filename="Plan de entrenamiento.pdf"/);
  assert.equal((await cliente.bytes(enlace.replace("/api/v1", ""))).status, 200);
  bajada = await cliente.get(enlace.replace("/api/v1", ""));
  assert.deepEqual([bajada.status, bajada.datos.title], [410, "Ya has usado todas las descargas de este enlace"]);
  const pagina = await cliente.bytes(enlace.replace("/api/v1", ""), { accept: "text/html" });
  assert.equal(pagina.status, 410);
  assert.match(pagina.cuerpo.toString(), /<h1[^>]*>Ya has usado todas las descargas de este enlace<\/h1>/, "a una persona se le enseña una página que se entiende");
  assert.equal((await a.nav.get(`${d.T}/orders/${pedido.id}`)).datos.downloads[0].status, "used_up");
  // Se le pueden dar más, y un enlace nuevo deja sin valor el anterior.
  r = await a.nav.post(G + "/extend", { extraDownloads: 3 });
  assert.deepEqual([r.status, r.datos.downloads[0].downloadLimit, r.datos.downloads[0].status], [200, 5, "active"]);
  const nuevo = (await a.nav.post(G + "/link")).datos.url.replace("http://localhost:3000/api/v1", "");
  assert.deepEqual((await cliente.get(enlace.replace("/api/v1", ""))).datos.title, "Este enlace no existe");
  assert.equal((await cliente.bytes(nuevo)).status, 200);
  assert.equal((await a.nav.get(`${d.T}/orders/${pedido.id}`)).datos.downloads[0].downloads, 3, "las descargas se siguen contando");
  assert.equal((await cliente.bytes(nuevo.replace(d.tienda, curso.id))).status, 404, "el enlace solo vale en su tienda");
  assert.equal((await b.nav.post(G + "/link")).status, 404, "otra organización no puede sacar enlaces");
  // Quien ya compró se lleva la versión nueva si se cambia el archivo; quitarlo, no se puede.
  const v2 = await subir(a.nav, d.T, "plan v2.pdf", pdf("Versión 2. "), "download");
  assert.equal((await a.nav.put(V, { assetId: v2.id })).status, 200);
  assert.ok((await cliente.bytes(nuevo)).cuerpo.equals(pdf("Versión 2. ")));
  r = await a.nav.put(V, { assetId: null });
  assert.deepEqual([r.status, r.datos.title], [409, "Ya hay clientes que lo han comprado"]);
  // Al devolver el dinero, el enlace deja de valer.
  const cobro = (await a.nav.get(`${d.T}/orders/${pedido.id}`)).datos.payments[0].id;
  assert.equal((await a.nav.post(`${d.T}/payments/${cobro}/refunds`, { reason: "No era lo que buscaba" })).status, 201);
  assert.equal((await a.nav.get(`${d.T}/orders/${pedido.id}`)).datos.downloads[0].status, "revoked");
  assert.deepEqual((await cliente.get(nuevo)).datos.title, "Este enlace ya no vale");
  assert.equal((await a.nav.post(G + "/link")).status, 409);
});

test("el almacén compatible con S3 guarda, lee y borra (contra un servidor S3 de pruebas)", async () => {
  const { default: S3rver } = await import("s3rver");
  const servidor = new S3rver({ port: 0, address: "127.0.0.1", silent: true, directory: mkdtempSync(join(tmpdir(), "zoco-s3-")) });
  const { port } = await servidor.run();
  try {
    const { crearAlmacen } = await import("../dist/archivos/almacen.js");
    const { Readable } = await import("node:stream");
    const almacen = crearAlmacen({ tipo: "s3", direccion: `http://127.0.0.1:${port}`, region: "us-east-1", cubo: "zoco-pruebas", clave: "S3RVER", secreto: "S3RVER" });
    const clave = `org/${a.org}/store/${d.tienda.slice(0)}/00000000-0000-4000-8000-000000000001`;
    const datos = png(50, 50, 10000);
    await almacen.guardar(clave, Readable.from([datos]), "application/octet-stream", datos.length);
    const leido = [];
    for await (const trozo of await almacen.leer(clave)) leido.push(trozo);
    assert.ok(Buffer.concat(leido).equals(datos));
    await almacen.borrar(clave);
    await assert.rejects(almacen.leer(clave));
    await assert.rejects(almacen.guardar("org/../../etc/passwd", Readable.from([datos]), "x", datos.length), /no válida/);
  } finally { await servidor.close(); }
});
