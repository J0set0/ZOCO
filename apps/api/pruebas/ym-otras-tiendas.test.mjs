// Traer una tienda de WooCommerce, PrestaShop o Shopify: sus archivos de productos y de clientes, y las fotos de los productos
// desde las direcciones que dice el archivo. API real, PostgreSQL, Redis, el almacén en carpeta y un servidor de fotos de mentira.
// Los archivos están escritos aquí con las columnas de los de verdad (en inglés y en español), no con su contenido.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { arrancar, organizacionConPropietario } from "./_ayuda.mjs";

let e, a, fotos;
const d = { pedidas: [] };
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const png = (ancho, alto, relleno = 7) => { const b = Buffer.alloc(2033, relleno); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(b, 0); b.writeUInt32BE(ancho, 16); b.writeUInt32BE(alto, 20); return b; };
async function subirCsv(T, nombre, texto) {
  const bytes = Buffer.from(texto, "utf8");
  const ap = await crear(a.nav, T + "/assets", { name: nombre, kind: "document", byteSize: bytes.length });
  const r = await a.nav.subir(ap.upload.url, bytes);
  assert.equal(r.status, 200, r.texto);
  return r.datos.id;
}
async function importar(T, assetId, entity, mas = {}) {
  const r = await a.nav.post(T + "/imports", { assetId, entity, ...mas });
  assert.equal(r.status, 201, r.texto);
  for (let i = 0; i < 300; i++) {
    const v = (await a.nav.get(`${T}/imports/${r.datos.id}`)).datos;
    if (v.status !== "running") return { ...v, errores: (await a.nav.get(`${T}/imports/${r.datos.id}/errors`)).datos.data.map((x) => [x.rowNumber, x.message]) };
    await new Promise((x) => setTimeout(x, 100));
  }
  throw new Error("La importación no terminó a tiempo");
}
const comprobar = async (T, assetId, entity) => { const r = await a.nav.post(T + "/imports", { assetId, entity, dryRun: true }); assert.equal(r.status, 201, r.texto); return r.datos.check; };
const productos = async (T) => (await a.nav.get(T + "/products?status=all&limit=100")).datos.data;
const ficha = async (T, slug) => { const p = (await productos(T)).find((x) => x.slug === slug); return p ? (await a.nav.get(`${T}/products/${p.id}`)).datos : null; };
const categoriasDe = async (T, p) => { const todas = (await a.nav.get(T + "/categories")).datos.data; return p.categoryIds.map((id) => todas.find((x) => x.id === id)?.name).sort(); };
const tienda = async (nombre, mas = {}) => "/stores/" + (await crear(a.nav, "/stores", { name: nombre, kind: "physical", ...mas })).id;

before(async () => {
  // El servidor de fotos de la «tienda de antes»: unas fotos buenas, una que no es una foto, una que ya no existe, una que manda a
  // otra dirección y una que manda a una dirección de dentro del servidor.
  fotos = http.createServer((peticion, respuesta) => {
    d.pedidas.push(peticion.url);
    const u = peticion.url.split("?")[0];
    if (/^\/fotos\/(maillot|culotte|casco|guantes)-\d\.png$/.test(u)) { respuesta.writeHead(200, { "content-type": "image/png" }); respuesta.end(png(1200, 900, u.length)); }
    else if (u === "/fotos/programa.png") { respuesta.writeHead(200, { "content-type": "image/png" }); respuesta.end(Buffer.concat([Buffer.from("MZ"), Buffer.alloc(3000)])); }
    else if (u === "/fotos/pagina.png") { respuesta.writeHead(200, { "content-type": "text/html" }); respuesta.end("<html><script>alert(1)</script></html>"); }
    else if (u === "/fotos/mudada.png") { respuesta.writeHead(302, { location: "/fotos/casco-1.png" }); respuesta.end(); }
    else if (u === "/fotos/hacia-dentro.png") { respuesta.writeHead(302, { location: "http://169.254.169.254/latest/meta-data/" }); respuesta.end(); }
    else if (u === "/fotos/sin-fin.png") { respuesta.writeHead(302, { location: "/fotos/sin-fin.png" }); respuesta.end(); }
    else { respuesta.writeHead(404); respuesta.end("no"); }
  });
  await new Promise((listo) => fotos.listen(0, "127.0.0.1", listo));
  d.F = `http://127.0.0.1:${fotos.address().port}/fotos`;
  // Solo en las pruebas se deja ir a ese servidor local; a cualquier otra dirección de dentro, no.
  process.env.ZOCO_FOTOS_DE_PRUEBA = `127.0.0.1:${fotos.address().port}`;
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
});
after(async () => { await e.cerrar(); await new Promise((listo) => fotos.close(listo)); });

test("WooCommerce: productos sencillos y con variantes, precios rebajados, peso en kilos, categorías con ramas y fotos; repetirlo no duplica", async () => {
  const T = await tienda("Desde WooCommerce", { kind: "mixed" });   // vende también cosas que se descargan
  // Como lo exporta una tienda en español: productos «variable» con sus «variation», que dicen de quién son con «id:…».
  const csv = [
    `ID,Tipo,SKU,Nombre,Publicado,"¿Está destacado?","Descripción corta",Descripción,"¿Existencias?",Inventario,"Peso (kg)","Precio rebajado","Precio normal",Categorías,Etiquetas,Imágenes,Superior,"Nombre del atributo 1","Valor(es) del atributo 1","Nombre del atributo 2","Valor(es) del atributo 2"`,
    `101,variable,MAI,Maillot Sierra,1,0,Ligero,"<p>Tejido <strong>ligero</strong>.</p><p>Tres bolsillos.</p>",1,,0.18,,,"Ropa > Maillots, Novedades",verano,"${d.F}/maillot-1.png, ${d.F}/maillot-2.png",,Talla,"M, L",Color,"Rojo, Azul"`,
    `102,variation,MAI-M-R,Maillot Sierra - M Rojo,1,0,,,1,6,,49.90,59.90,,,${d.F}/maillot-3.png,id:101,Talla,M,Color,Rojo`,
    `103,variation,MAI-L-A,Maillot Sierra - L Azul,1,0,,,1,3,0.19,,62,,,,id:101,Talla,L,Color,Azul`,
    `104,simple,CAS-1,Casco Aero,1,0,,Ventilado,1,10,0.3,,89,"Cascos",,${d.F}/casco-1.png,,,,,`,
    `105,"simple, downloadable, virtual",GUIA,Guía de rutas,0,0,,En PDF,1,,,,9.5,Guías,,,,,,,`,
    `106,grouped,PACK,Pack de verano,1,0,,,1,,,,,,,,,,,,`,
    `107,variation,HUERF,Variante sin producto,1,0,,,1,1,,,10,,,,id:999,Talla,S,,`,
    `108,simple,,,1,0,,,1,,,,5,,,,,,,,`,
    `109,simple,CAS-2,Casco Aero,1,0,,Otro casco que se llama igual,1,2,0.31,,95,Cascos,,,,,,,`,
  ].join("\n") + "\n";
  const archivo = await subirCsv(T, "wc-product-export.csv", csv);
  const c = await comprobar(T, archivo, "products");
  assert.deepEqual([c.source, c.totalRows, c.toCreate, c.toUpdate, c.photos, c.errorCount], ["woocommerce", 9, 4, 0, 4, 3]);
  assert.deepEqual(c.errors.map((x) => [x.rowNumber, x.message]), [
    [7, "Los productos agrupados no se traen: en ZOCO se hacen como packs, desde la ficha del producto"],
    [8, "No se encuentra en el archivo el producto al que pertenece esta variante"],
    [9, "Falta el nombre del producto"]]);
  assert.deepEqual(c.ignoredColumns, ["¿Está destacado?", "¿Existencias?", "Etiquetas"]);
  const r = await importar(T, archivo, "products", { photos: true });
  assert.deepEqual([r.status, r.source, r.createdRows, r.updatedRows, r.failedRows, r.withPhotos, r.photosImported], ["done", "woocommerce_csv", 4, 0, 3, true, 4], JSON.stringify(r.errores));
  // El producto con variantes: dos, cada una con su talla y su color, su precio (el rebajado y el de antes) y sus unidades.
  const maillot = await ficha(T, "maillot-sierra");
  assert.deepEqual([maillot.title, maillot.description, maillot.status, await categoriasDe(T, maillot)], ["Maillot Sierra", "Tejido ligero.\nTres bolsillos.", "active", ["Maillots", "Novedades"]]);
  assert.deepEqual(maillot.variants.map((v) => [v.sku, v.title, v.weightGrams, v.prices[0].amount, v.prices[0].compareAtAmount, v.options.map((o) => `${o.attribute}: ${o.value}`).sort()]),
    [["MAI-M-R", "M · Rojo", 180, "49.90", "59.90", ["Color: Rojo", "Talla: M"]], ["MAI-L-A", "L · Azul", 190, "62.00", null, ["Color: Azul", "Talla: L"]]]);
  // Sus fotos: las del producto y, detrás, la de la variante. Guardadas en ZOCO, no enlazadas a la tienda de antes.
  assert.equal(maillot.images.length, 3);
  assert.ok(maillot.images.every((f) => !/^https?:/.test(f.url) && !f.url.includes("127.0.0.1")), JSON.stringify(maillot.images.map((f) => f.url)));
  const existencias = (await a.nav.get(T + "/inventory")).datos.data;
  assert.deepEqual(existencias.filter((x) => x.sku?.startsWith("MAI")).map((x) => [x.sku, x.onHand]).sort(), [["MAI-L-A", 3], ["MAI-M-R", 6]]);
  // Los sencillos: el casco con su foto; la guía, que es una descarga y se queda en borrador; y el segundo «Casco Aero», que no pisa al primero.
  const casco = await ficha(T, "casco-aero"), guia = await ficha(T, "guia-de-rutas"), otro = await ficha(T, "casco-aero-109");
  assert.deepEqual([casco.variants[0].sku, casco.variants[0].weightGrams, casco.variants[0].prices[0].amount, casco.images.length, casco.status], ["CAS-1", 300, "89.00", 1, "active"]);
  assert.deepEqual([guia.delivery, guia.status, guia.variants[0].prices[0].amount, guia.images.length], ["download", "draft", "9.50", 0]);
  assert.deepEqual([otro.variants[0].sku, otro.description], ["CAS-2", "Otro casco que se llama igual"]);
  // Volver a importar el mismo archivo no duplica productos ni fotos, y no vuelve a pedirlas.
  const pedidas = d.pedidas.length;
  const otra = await importar(T, archivo, "products", { photos: true });
  assert.deepEqual([otra.createdRows, otra.updatedRows, otra.photosImported], [0, 4, 0]);
  assert.equal(d.pedidas.length, pedidas, "los productos que ya tienen fotos no las vuelven a pedir");
  assert.deepEqual([(await productos(T)).length, (await ficha(T, "maillot-sierra")).images.length], [4, 3]);
  // Sin pedirlo, las fotos no se traen.
  // Sin pedirlo, las fotos no se traen. Y en una tienda que solo vende productos físicos, lo que se descarga no entra, y se dice por qué.
  const T2 = await tienda("Sin fotos");
  const sin = await importar(T2, await subirCsv(T2, "wc.csv", csv), "products");
  assert.deepEqual([sin.createdRows, sin.failedRows, sin.withPhotos, sin.photosImported, (await ficha(T2, "casco-aero")).images.length], [3, 4, false, 0, 0]);
  assert.ok(sin.errores.some(([fila, m]) => fila === 6 && /Esta tienda no vende productos digitales/.test(m)));
});

test("WooCommerce en inglés, con el peso en libras y las variantes atadas por la referencia del producto", async () => {
  const T = await tienda("Woo en inglés");
  const csv = [
    `ID,Type,SKU,Name,Published,Short description,Description,Stock,Weight (lbs),Sale price,Regular price,Categories,Images,Parent,Attribute 1 name,Attribute 1 value(s)`,
    `1,variable,GLOVE,Winter gloves,1,,Warm,,0.5,,,Gloves,,,Size,"S, M"`,
    `2,variation,GLOVE-S,Winter gloves - S,1,,,4,,,19.95,,,GLOVE,Size,S`,
    `3,variation,GLOVE-M,Winter gloves - M,1,,,0,,15,19.95,,,GLOVE,Size,M`,
  ].join("\n") + "\n";
  const r = await importar(T, await subirCsv(T, "woo.csv", csv), "products");
  assert.deepEqual([r.source, r.createdRows, r.failedRows], ["woocommerce_csv", 1, 0]);
  const p = await ficha(T, "winter-gloves");
  assert.deepEqual(p.variants.map((v) => [v.sku, v.weightGrams, v.prices[0].amount, v.prices[0].compareAtAmount, v.options.map((o) => o.value)]), [["GLOVE-S", 227, "19.95", null, ["S"]], ["GLOVE-M", 227, "15.00", "19.95", ["M"]]]);
});

test("PrestaShop: una fila por producto, con punto y coma, en español y en inglés; el precio que se trae es el que usa la tienda", async () => {
  const T = await tienda("Desde PrestaShop");   // sus precios llevan el IVA dentro
  const csv = [
    `"ID";"Imagen";"Nombre";"Referencia";"Categoría";"Precio (imp. excl.)";"Precio (imp. incl.)";"Cantidad";"Estado";"Posición"`,
    `"7";"${d.F}/culotte-1.png";"Culotte Pro";"CUL-1";"Culottes";"73,55";"89,00";"12";"1";"1"`,
    `"8";"";"Bidón 750 ml";"BID";"Accesorios";"5,37";"6,50";"30";"0";"2"`,
    `"9";"";"";"X";"";"1";"1,21";"1";"1";"3"`,
  ].join("\r\n") + "\r\n";
  const archivo = await subirCsv(T, "product_2026-12-07.csv", csv);
  const c = await comprobar(T, archivo, "products");
  assert.deepEqual([c.source, c.totalRows, c.toCreate, c.photos, c.errors.map((x) => [x.rowNumber, x.message]), c.ignoredColumns], ["prestashop", 3, 2, 1, [[4, "Falta el nombre del producto"]], ["Posición"]]);
  const r = await importar(T, archivo, "products", { photos: true });
  assert.deepEqual([r.source, r.createdRows, r.failedRows, r.photosImported], ["prestashop_csv", 2, 1, 1]);
  const culotte = await ficha(T, "culotte-pro"), bidon = await ficha(T, "bidon-750-ml");
  assert.deepEqual([culotte.variants[0].sku, culotte.variants[0].prices[0].amount, culotte.status, await categoriasDe(T, culotte), culotte.images.length], ["CUL-1", "89.00", "active", ["Culottes"], 1]);
  assert.deepEqual([bidon.variants[0].prices[0].amount, bidon.status], ["6.50", "draft"]);
  // En una tienda cuyos precios no llevan el IVA dentro, se trae el precio sin impuestos. Y los títulos en inglés valen igual.
  const T2 = await tienda("PrestaShop sin IVA en el precio", { pricesIncludeTax: false });
  const ingles = csv.replace(`"ID";"Imagen";"Nombre";"Referencia";"Categoría";"Precio (imp. excl.)";"Precio (imp. incl.)";"Cantidad";"Estado";"Posición"`, `"Product ID";"Image";"Name";"Reference";"Category";"Price (tax excl.)";"Price (tax incl.)";"Quantity";"Status";"Position"`);
  const r2 = await importar(T2, await subirCsv(T2, "product.csv", ingles), "products");
  assert.deepEqual([r2.source, r2.createdRows, (await ficha(T2, "culotte-pro")).variants[0].prices[0].amount], ["prestashop_csv", 2, "73.55"]);
});

test("Shopify: las fotos de la primera fila y las de las filas de solo foto llegan al producto", async () => {
  const T = await tienda("Desde Shopify");
  const csv = [
    "Handle,Title,Body (HTML),Vendor,Type,Option1 Name,Option1 Value,Variant SKU,Variant Grams,Variant Inventory Qty,Variant Price,Image Src,Image Position,Status",
    `guantes,Guantes de invierno,<p>Calientes</p>,Sierra,Guantes,Talla,M,GUA-M,90,5,19.95,${d.F}/guantes-1.png,1,active`,
    `guantes,,,,,,L,GUA-L,95,2,19.95,,,active`,
    `guantes,,,,,,,,,,,${d.F}/guantes-2.png,2,`,
    `guantes,,,,,,,,,,,${d.F}/guantes-3.png,3,`,
  ].join("\n") + "\n";
  const archivo = await subirCsv(T, "products_export.csv", csv);
  assert.deepEqual([(await comprobar(T, archivo, "products")).source, (await comprobar(T, archivo, "products")).photos], ["shopify", 3]);
  const r = await importar(T, archivo, "products", { photos: true });
  assert.deepEqual([r.source, r.createdRows, r.failedRows, r.photosImported], ["shopify_csv", 1, 0, 3]);
  const p = await ficha(T, "guantes");
  assert.deepEqual([p.variants.map((v) => v.sku), p.images.length], [["GUA-M", "GUA-L"], 3]);
});

test("una foto que no se puede traer no estropea el producto: se dice cuál ha faltado y por qué, y nunca se va a una dirección de dentro del servidor", async () => {
  const T = await tienda("Fotos difíciles");
  const antes = d.pedidas.length;
  const direcciones = [`${d.F}/casco-2.png`, `${d.F}/programa.png`, `${d.F}/pagina.png`, `${d.F}/no-existe.png`, `${d.F}/mudada.png`, `${d.F}/hacia-dentro.png`, `${d.F}/sin-fin.png`,
    "http://127.0.0.1:1/x.png", "http://localhost/x.png", "http://169.254.169.254/latest/meta-data/", "http://10.0.0.5/foto.png", "http://[::1]/foto.png", "ftp://ejemplo.es/foto.png", "file:///etc/passwd", "javascript:alert(1)"];
  const csv = "Identificador;Nombre;Referencia;Precio;Fotos\n" + `casco;Casco de montaña;CM-1;59;${direcciones.join(" | ")}\n`;
  const archivo = await subirCsv(T, "con-fotos.csv", csv);
  // Lo que no es una dirección de una web (ftp, file, javascript) ni se cuenta; de las demás, como mucho ocho por producto.
  assert.equal((await comprobar(T, archivo, "products")).photos, 8);
  const r = await importar(T, archivo, "products", { photos: true });
  assert.deepEqual([r.status, r.createdRows, r.photosImported], ["done", 1, 2]);
  const p = await ficha(T, "casco");
  assert.deepEqual([p.variants[0].sku, p.images.length], ["CM-1", 2], "entran la buena y la que se había mudado a otra dirección");
  const motivos = r.errores.map(([fila, m]) => { assert.equal(fila, 2); return m; });
  assert.equal(motivos.length, 6);
  for (const [trozo, motivo] of [["programa.png", /sube una foto en jpeg, png, webp, avif o gif/], ["pagina.png", /sube una foto en jpeg, png, webp, avif o gif/], ["no-existe.png", /ya no existe en esa dirección/], ["hacia-dentro.png", /no es de internet/],
    ["sin-fin.png", /cambia de dirección demasiadas veces/], ["127.0.0.1:1/x.png", /no es de internet/]]) {
    const dicho = motivos.find((m) => m.includes(trozo));
    assert.ok(dicho, "falta el motivo de " + trozo + ": " + motivos.join(" / "));
    assert.match(dicho, /^No se ha traído una foto de «Casco de montaña» \(/);
    assert.match(dicho, motivo, dicho);
  }
  // Al servidor de fotos solo han llegado las peticiones que tenían que llegar: ninguna se ha colado a otra parte.
  assert.deepEqual(d.pedidas.slice(antes).map((u) => u.replace("/fotos/", "")).sort(), ["casco-1.png", "casco-2.png", "hacia-dentro.png", "mudada.png", "no-existe.png", "pagina.png", "programa.png", "sin-fin.png", "sin-fin.png", "sin-fin.png", "sin-fin.png"].sort());
  // Las direcciones reservadas se rechazan sin llegar a conectar, se escriban como se escriban.
  const { esPublica } = await import("../dist/datos/fotos-de-fuera.js");
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "::1", "::", "fe80::1", "fc00::1", "fd12::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "64:ff9b::10.0.0.1", "ff02::1", "no-es-ip"])
    assert.equal(esPublica(ip), false, ip);
  for (const ip of ["8.8.8.8", "217.71.207.235", "172.15.0.1", "172.32.0.1", "100.63.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) assert.equal(esPublica(ip), true, ip);
});

test("una foto se trae también cuando la dirección lleva un nombre de servidor y no un número; y en un servidor de verdad el permiso de las pruebas no vale", async () => {
  const { traerFoto, FotoNoTraida } = await import("../dist/datos/fotos-de-fuera.js");
  const puerto = fotos.address().port;
  const [permiso, modo] = [process.env.ZOCO_FOTOS_DE_PRUEBA, process.env.NODE_ENV];
  try {
    // Con nombre: se conecta a la dirección comprobada, y al servidor le llega el nombre tal cual lo escribió la tienda de antes.
    process.env.ZOCO_FOTOS_DE_PRUEBA = `localhost:${puerto}`;
    const antes = d.pedidas.length;
    const foto = await traerFoto(`http://localhost:${puerto}/fotos/casco-3.png`);
    assert.equal(foto.bytes.length, 2033);
    assert.deepEqual(d.pedidas.slice(antes), ["/fotos/casco-3.png"]);
    // En producción el permiso de las pruebas no se mira: una dirección de dentro se rechaza sin llegar a conectar.
    process.env.ZOCO_FOTOS_DE_PRUEBA = `127.0.0.1:${puerto}`;
    process.env.NODE_ENV = "production";
    await assert.rejects(() => traerFoto(`http://127.0.0.1:${puerto}/fotos/casco-1.png`), (x) => x instanceof FotoNoTraida && /no es de internet/.test(x.message));
    await assert.rejects(() => traerFoto(`http://localhost:${puerto}/fotos/casco-1.png`), (x) => x instanceof FotoNoTraida && /no es de internet/.test(x.message));
    assert.equal(d.pedidas.length, antes + 1, "en producción no ha llegado ninguna petición");
    // Y con usuario y contraseña dentro de la dirección, tampoco.
    await assert.rejects(() => traerFoto(`http://usuario:clave@ejemplo.es/foto.png`), (x) => x instanceof FotoNoTraida);
  } finally {
    process.env.ZOCO_FOTOS_DE_PRUEBA = permiso;
    if (modo === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = modo;
  }
});

test("clientes de WooCommerce y de PrestaShop: el nombre junto se separa, el boletín queda apuntado como permiso importado y la falta de calle no es un error", async () => {
  const T = await tienda("Clientes de fuera");
  const woo = [
    `Name,Username,Last active,Date registered,Email,Orders,Total spend,AOV,Country / Region,City,Region,Postal code`,
    `Lucía Ortega Ruiz,lucia,2026-11-30,2025-01-10,LUCIA@ejemplo.es,4,230.5,57.6,ES,La Solana,CR,13240`,
    `Pedro,pedro,2026-10-01,2025-03-02,pedro@ejemplo.es,1,19.95,19.95,ES,,,`,
    `Sin correo,nadie,,,,0,0,0,ES,,,`,
  ].join("\n") + "\n";
  const cw = await comprobar(T, await subirCsv(T, "wc-customers.csv", woo), "customers");
  assert.deepEqual([cw.source, cw.toCreate, cw.errors.map((x) => [x.rowNumber, x.message])], ["woocommerce", 2, [[4, "Falta el correo"]]]);
  const rw = await importar(T, await subirCsv(T, "wc-customers.csv", woo), "customers");
  assert.deepEqual([rw.source, rw.createdRows, rw.failedRows], ["woocommerce_csv", 2, 1]);
  const presta = [
    `"ID";"Tratamiento";"Nombre";"Apellidos";"Dirección de correo electrónico";"Empresa";"Ventas";"Activado";"Boletín de noticias";"Ofertas de asociados";"Fecha de registro";"Última visita"`,
    `"3";"Sra.";"Ana";"García López";"ana@ejemplo.es";"";"120,00 €";"1";"1";"0";"2025-02-01";"2026-12-01"`,
    `"4";"Sr.";"Luis";"Martín";"luis@ejemplo.es";"";"0,00 €";"1";"0";"0";"2025-02-02";""`,
    `"5";"Sra.";"Lucía";"Ortega";"lucia@ejemplo.es";"";"0,00 €";"1";"1";"0";"2025-02-02";""`,
  ].join("\n") + "\n";
  const rp = await importar(T, await subirCsv(T, "customer_2026-12-07.csv", presta), "customers");
  assert.deepEqual([rp.source, rp.createdRows, rp.updatedRows, rp.failedRows], ["prestashop_csv", 2, 1, 0]);
  const clientes = (await a.nav.get(T + "/customers?limit=50")).datos.data;
  const de = (correo) => clientes.find((c) => c.email === correo);
  assert.deepEqual([de("lucia@ejemplo.es").firstName, de("lucia@ejemplo.es").lastName, de("pedro@ejemplo.es").firstName, de("pedro@ejemplo.es").lastName ?? null], ["Lucía", "Ortega", "Pedro", null]);
  assert.deepEqual([de("ana@ejemplo.es").firstName, de("ana@ejemplo.es").lastName], ["Ana", "García López"]);
  // El permiso para mandarle correos: Ana lo dio en la otra tienda; Luis, no.
  const permisos = async (correo) => (await a.nav.get(`${T}/customers/${de(correo).id}`)).datos.consents;
  assert.deepEqual([(await permisos("ana@ejemplo.es")).marketing_email ?? false, (await permisos("luis@ejemplo.es")).marketing_email ?? false], [true, false]);
});
