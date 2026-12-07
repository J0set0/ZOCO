// Importar productos y clientes desde CSV (el de ZOCO y el de Shopify). API real, PostgreSQL, Redis y el almacén en carpeta.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario, entrarComo, rolDeSistema } from "./_ayuda.mjs";

let e, a, b;
const d = {};
const CLAVE = "una frase larga para entrar";
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
/** Sube un CSV a una tienda para importarlo. */
async function subirCsv(nav, T, nombre, texto) {
  const bytes = Buffer.isBuffer(texto) ? texto : Buffer.from(texto, "utf8");
  const ap = await crear(nav, T + "/assets", { name: nombre, kind: "document", byteSize: bytes.length });
  const r = await nav.subir(ap.upload.url, bytes);
  assert.equal(r.status, 200, r.texto);
  return r.datos.id;
}
/** Importa y espera a que termine. */
async function importar(nav, T, assetId, entity) {
  const r = await nav.post(T + "/imports", { assetId, entity });
  assert.equal(r.status, 201, r.texto);
  for (let i = 0; i < 200; i++) {
    const v = (await nav.get(`${T}/imports/${r.datos.id}`)).datos;
    if (v.status !== "running") return v;
    await new Promise((x) => setTimeout(x, 100));
  }
  throw new Error("La importación no terminó a tiempo");
}
const productos = async (T) => (await a.nav.get(T + "/products?status=all&limit=100")).datos.data;
const ficha = async (T, slug) => { const p = (await productos(T)).find((x) => x.slug === slug); return p ? (await a.nav.get(`${T}/products/${p.id}`)).datos : null; };

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
  d.origen = "/stores/" + (await crear(a.nav, "/stores", { name: "Bici Sur", kind: "physical" })).id;
  d.destino = "/stores/" + (await crear(a.nav, "/stores", { name: "Bici Sur Portugal", kind: "physical" })).id;
  d.shopify = "/stores/" + (await crear(a.nav, "/stores", { name: "Desde Shopify", kind: "mixed" })).id;
  const talla = await crear(a.nav, d.origen + "/attributes", { name: "Talla", values: ["M", "L"] });
  const cat = await crear(a.nav, d.origen + "/categories", { name: "Ropa de ciclismo" });
  const p = await crear(a.nav, d.origen + "/products", { title: "Maillot Sierra Nevada", description: "Tejido ligero.\nTres bolsillos.", vendor: "Sierra", categoryIds: [cat.id],
    variant: { title: "M", sku: "MAI-M", weightGrams: 180, attributeValueIds: [talla.values[0].id], price: { amount: "59.90", compareAtAmount: "79.90", costAmount: "24" } } });
  await crear(a.nav, `${d.origen}/products/${p.id}/variants`, { title: "L", sku: "MAI-L", attributeValueIds: [talla.values[1].id], price: { amount: "62" } });
  await a.nav.patch(`${d.origen}/products/${p.id}`, { status: "active" });
  const almacen = (await a.nav.get(d.origen + "/inventory")).datos.warehouses[0].id;
  await a.nav.post(d.origen + "/inventory/adjustments", { variantId: p.variants[0].id, warehouseId: almacen, onHand: 12 });
  await crear(a.nav, d.origen + "/products", { title: "Guantes de invierno", variant: { sku: "GUA-1", price: { amount: "19.95" } } });
  const lucia = await crear(a.nav, d.origen + "/customers", { email: "lucia@ejemplo.es", firstName: "Lucía", lastName: "Ortega Ruiz", phone: "600 111 222", marketingEmail: true });
  await crear(a.nav, `${d.origen}/customers/${lucia.id}/addresses`, { name: "Lucía Ortega", line1: "Calle Real, 12", city: "La Solana", postalCode: "13240", country: "ES" });
  await crear(a.nav, d.origen + "/customers", { email: "pedro@ejemplo.es", firstName: "Pedro" });
});
after(() => e.cerrar());

test("lo que exporta una tienda se importa en otra: se comprueba antes, después se trae entero y repetirlo no duplica nada", async () => {
  const csv = (await a.nav.bytes(((await a.nav.post("/exports", { storeId: d.origen.slice(8), entity: "products" })).datos.url).replace("/api/v1", ""))).cuerpo;
  const archivo = await subirCsv(a.nav, d.destino, "productos-bici-sur.csv", csv);
  let r = await a.nav.post(d.destino + "/imports", { assetId: archivo, entity: "products", dryRun: true });
  assert.equal(r.status, 201, r.texto);
  assert.deepEqual([r.datos.check.source, r.datos.check.totalRows, r.datos.check.toCreate, r.datos.check.toUpdate, r.datos.check.errorCount], ["zoco", 3, 2, 0, 0]);
  assert.equal((await productos(d.destino)).length, 0, "comprobar no guarda nada");
  const hecha = await importar(a.nav, d.destino, archivo, "products");
  assert.deepEqual([hecha.status, hecha.totalRows, hecha.processedRows, hecha.createdRows, hecha.updatedRows, hecha.failedRows, hecha.fileName], ["done", 3, 3, 2, 0, 0, "productos-bici-sur.csv"]);
  const m = await ficha(d.destino, "maillot-sierra-nevada");
  assert.deepEqual([m.title, m.description, m.vendor, m.status], ["Maillot Sierra Nevada", "Tejido ligero.\nTres bolsillos.", "Sierra", "active"]);
  assert.deepEqual(m.variants.map((v) => [v.title, v.sku, v.weightGrams, v.options.map((o) => `${o.attribute}: ${o.value}`).join(), v.prices[0].amount, v.prices[0].compareAtAmount, v.prices[0].costAmount]),
    [["M", "MAI-M", 180, "Talla: M", "59.90", "79.90", "24.00"], ["L", "MAI-L", null, "Talla: L", "62.00", null, null]]);
  const categorias = (await a.nav.get(d.destino + "/categories")).datos.data;
  assert.deepEqual([categorias.map((c) => c.name), m.categoryIds], [["Ropa de ciclismo"], [categorias[0].id]], "la categoría que no había se crea");
  const unidades = (await a.nav.get(`${d.destino}/inventory?q=MAI-M`)).datos.data.find((x) => x.sku === "MAI-M");
  assert.ok(unidades, "la variante sale en las existencias");
  assert.equal(unidades.onHand, 12, "las unidades entran en el almacén principal");
  // Repetirla: todo se reconoce y nada se duplica.
  const otra = await importar(a.nav, d.destino, await subirCsv(a.nav, d.destino, "productos-bici-sur.csv", csv), "products");
  assert.deepEqual([otra.createdRows, otra.updatedRows, otra.failedRows], [0, 2, 0]);
  assert.equal((await productos(d.destino)).length, 2);
  assert.equal((await ficha(d.destino, "maillot-sierra-nevada")).variants.length, 2);
  const movimientos = (await a.nav.get(`${d.destino}/inventory/movements?variantId=${m.variants[0].id}`)).datos.data;
  assert.equal(movimientos.length, 1, "si las unidades no cambian, no se apunta otro ajuste");
  assert.equal(movimientos[0].note, "Importado de «productos-bici-sur.csv»");
});

test("un CSV de productos de Shopify: variantes, opciones heredadas, filas de solo foto, descripción en HTML y estado", async () => {
  const csv = [
    "Handle,Title,Body (HTML),Vendor,Type,Tags,Published,Option1 Name,Option1 Value,Option2 Name,Option2 Value,Variant SKU,Variant Grams,Variant Inventory Qty,Variant Price,Variant Compare At Price,Variant Barcode,Image Src,Cost per item,Status",
    'camiseta-tecnica,Camiseta técnica,"<p>Transpirable y <strong>ligera</strong>.</p><ul><li>Secado rápido</li><li>Costuras planas</li></ul>",Sierra,Camisetas,,true,Talla,S,Color,Rojo,CT-S-R,150,4,"24.90","29.90",8412345678901,https://ejemplo.es/a.jpg,9.50,active',
    "camiseta-tecnica,,,,,,,,M,,Rojo,CT-M-R,155,0,24.90,,,,,active",
    "camiseta-tecnica,,,,,,,,,,,,,,,,,https://ejemplo.es/b.jpg,,",
    "bidon-750,Bidón 750 ml,Sin BPA,Sierra,Accesorios,,true,Title,Default Title,,,BID-750,90,30,6.50,,,,2.10,draft",
    "malo,Producto malo,,,,,,Title,Default Title,,,MAL-1,,,doce euros,,,,,active",
  ].join("\n");
  const archivo = await subirCsv(a.nav, d.shopify, "products_export_1.csv", csv);
  const check = (await a.nav.post(d.shopify + "/imports", { assetId: archivo, entity: "products", dryRun: true })).datos.check;
  assert.deepEqual([check.source, check.totalRows, check.toCreate, check.errorCount, check.errors[0]], ["shopify", 5, 2, 1, { rowNumber: 6, message: "No se entiende el precio: escribe un importe, por ejemplo 19,90" }]);
  assert.deepEqual(check.ignoredColumns, ["Tags", "Published"]);   // la columna de las fotos ya se usa: se pueden traer
  const hecha = await importar(a.nav, d.shopify, archivo, "products");
  assert.deepEqual([hecha.status, hecha.source, hecha.createdRows, hecha.failedRows], ["done", "shopify_csv", 2, 1]);
  const c = await ficha(d.shopify, "camiseta-tecnica");
  assert.deepEqual([c.title, c.description, c.status, c.vendor], ["Camiseta técnica", "Transpirable y ligera.\n• Secado rápido\n• Costuras planas", "active", "Sierra"]);
  assert.deepEqual(c.variants.map((v) => [v.title, v.sku, v.barcode, v.weightGrams, v.options.map((o) => `${o.attribute}: ${o.value}`).join(" · "), v.prices[0].amount, v.prices[0].compareAtAmount, v.prices[0].costAmount]),
    [["S · Rojo", "CT-S-R", "8412345678901", 150, "Talla: S · Color: Rojo", "24.90", "29.90", "9.50"], ["M · Rojo", "CT-M-R", null, 155, "Talla: M · Color: Rojo", "24.90", null, null]]);
  const bidon = await ficha(d.shopify, "bidon-750");
  assert.deepEqual([bidon.status, bidon.variants.length, bidon.variants[0].title, bidon.variants[0].options.length], ["draft", 1, "Única", 0], "«Default Title» de Shopify es un producto sin opciones");
  assert.deepEqual((await a.nav.get(d.shopify + "/categories")).datos.data.map((x) => x.name).sort(), ["Accesorios", "Camisetas"], "el tipo de Shopify pasa a ser la categoría");
  const errores = (await a.nav.get(`${d.shopify}/imports/${hecha.id}/errors`)).datos.data;
  assert.deepEqual(errores.map((x) => [x.rowNumber, x.message]), [[6, "No se entiende el precio: escribe un importe, por ejemplo 19,90"]]);
});

test("lo que no se puede guardar queda apuntado con su fila y el motivo, y el resto sí se importa", async () => {
  const csv = "Identificador;Nombre;Referencia;Precio\nuno;Producto uno;REF-1;10\ndos;Producto dos;MAI-M;12\ntres;Producto tres;REF-3;-5\n";
  // MAI-M ya la usa el maillot de esta tienda (importado en la primera prueba).
  const hecha = await importar(a.nav, d.destino, await subirCsv(a.nav, d.destino, "con-errores.csv", csv), "products");
  assert.deepEqual([hecha.status, hecha.createdRows, hecha.failedRows], ["done", 1, 2]);
  const errores = (await a.nav.get(`${d.destino}/imports/${hecha.id}/errors`)).datos.data;
  assert.deepEqual(errores.map((x) => [x.rowNumber, x.message]), [[3, "La referencia «MAI-M» ya la usa otra variante de esta tienda"], [4, "No se entiende el precio: escribe un importe, por ejemplo 19,90"]]);
  assert.ok(await ficha(d.destino, "uno"));
  assert.equal(await ficha(d.destino, "dos"), null, "el producto con la referencia repetida no se crea a medias");
});

test("clientes: los de ZOCO y los de Shopify, con su permiso de correos apuntado como importado y sin repetir a nadie", async () => {
  const csv = (await a.nav.bytes(((await a.nav.post("/exports", { storeId: d.origen.slice(8), entity: "customers", format: "estandar" })).datos.url).replace("/api/v1", ""))).cuerpo;
  let hecha = await importar(a.nav, d.destino, await subirCsv(a.nav, d.destino, "clientes.csv", csv), "customers");
  assert.deepEqual([hecha.status, hecha.createdRows, hecha.failedRows], ["done", 2, 0]);
  const lista = (await a.nav.get(d.destino + "/customers")).datos.data;
  const lucia = (await a.nav.get(`${d.destino}/customers/${lista.find((c) => c.email === "lucia@ejemplo.es").id}`)).datos;
  assert.deepEqual([lucia.firstName, lucia.lastName, lucia.phone, lucia.addresses.length, lucia.addresses[0].line1, lucia.consents.marketing_email], ["Lucía", "Ortega Ruiz", "600 111 222", 1, "Calle Real, 12", true]);
  const origen = await e.raiz.query("SELECT source FROM customer_consents WHERE customer_id = $1", [lucia.id]);
  assert.deepEqual(origen.rows.map((x) => x.source), ["importacion"]);
  // Shopify: con «Accepts Email Marketing», una dirección completa y otra a medias.
  const shopify = ["First Name,Last Name,Email,Accepts Email Marketing,Default Address Company,Default Address Address1,Default Address Address2,Default Address City,Default Address Province Code,Default Address Country Code,Default Address Zip,Phone",
    "Ana,García,ana@ejemplo.es,yes,,Calle Mayor 3,2º B,Valdepeñas,CR,ES,13300,+34 611 222 333",
    "Lucía,,LUCIA@ejemplo.es,no,,Avenida del Sol 5,,Manzanares,CR,ES,13200,",
    "Luis,,luis@ejemplo.es,no,,Calle sin ciudad,,,,ES,,"].join("\n");
  hecha = await importar(a.nav, d.destino, await subirCsv(a.nav, d.destino, "customers_export.csv", shopify), "customers");
  assert.deepEqual([hecha.source, hecha.createdRows, hecha.updatedRows, hecha.failedRows], ["shopify_csv", 1, 1, 1]);
  const errores = (await a.nav.get(`${d.destino}/imports/${hecha.id}/errors`)).datos.data.map((x) => [x.rowNumber, x.message]);
  assert.deepEqual(errores, [[4, "La dirección está a medias: hacen falta la calle, el código postal y la localidad"]]);
  const otra = (await a.nav.get(`${d.destino}/customers/${lucia.id}`)).datos;
  assert.deepEqual([otra.addresses.length, otra.consents.marketing_email], [2, true], "a quien ya estaba se le añade la dirección nueva, y su permiso no se toca");
  assert.equal((await a.nav.get(d.destino + "/customers")).datos.data.length, 3);
});

test("archivos que no valen, permisos, otras organizaciones y parar una importación", async () => {
  const productosCsv = await subirCsv(a.nav, d.destino, "productos.csv", "Identificador;Nombre;Precio\nx;Equis;1\n");
  let r = await a.nav.post(d.destino + "/imports", { assetId: productosCsv, entity: "customers" });
  assert.deepEqual([r.status, r.datos.title, r.datos.errors[0].message], [422, "No se reconocen las columnas", "Al archivo le falta la columna con el correo («Correo» o «Email»). ¿Es un archivo de clientes?"]);
  const vacio = await subirCsv(a.nav, d.destino, "vacio.csv", "Correo\n");
  r = await a.nav.post(d.destino + "/imports", { assetId: vacio, entity: "customers" });
  assert.deepEqual([r.status, r.datos.title], [422, "El archivo está vacío"]);
  const pdf = Buffer.from("%PDF-1.4\n\x00\x00x", "latin1");
  const ap = await crear(a.nav, d.destino + "/assets", { name: "datos.csv", kind: "document", byteSize: pdf.length });
  r = await a.nav.subir(ap.upload.url, pdf);
  assert.deepEqual([r.status, r.datos.errors[0].field], [422, "file"], "un PDF con nombre de CSV no se acepta");
  const i = await a.nav.post("/invitations", { email: "marta-importar@ejemplo.es", roleId: await rolDeSistema(e, "lector") });
  await e.olvidarTopes();
  await new Navegador(e.base).post(`/auth/invitations/${i.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Marta Ruiz", password: CLAVE });
  const marta = await entrarComo(e, "marta-importar@ejemplo.es", CLAVE);
  assert.equal((await marta.post(d.destino + "/imports", { assetId: productosCsv, entity: "products" })).status, 403);
  assert.equal((await b.nav.post(d.destino + "/imports", { assetId: productosCsv, entity: "products" })).status, 404);
  assert.equal((await b.nav.get(d.destino + "/imports")).status, 404);
  // Parar: con muchos clientes, se para antes de acabar.
  const muchos = ["Correo;Nombre", ...Array.from({ length: 400 }, (_, n) => `cliente${n}@ejemplo.es;Cliente ${n}`)].join("\n");
  const empezada = (await a.nav.post(d.destino + "/imports", { assetId: await subirCsv(a.nav, d.destino, "muchos.csv", muchos), entity: "customers" })).datos;
  assert.equal((await a.nav.post(d.destino + "/imports", { assetId: productosCsv, entity: "products" })).status, 409, "no se empiezan dos a la vez en la misma tienda");
  const parada = (await a.nav.post(`${d.destino}/imports/${empezada.id}/cancel`)).datos;
  assert.equal(parada.status, "cancelled");
  await new Promise((x) => setTimeout(x, 2500));
  const despues = (await a.nav.get(`${d.destino}/imports/${empezada.id}`)).datos;
  assert.equal(despues.status, "cancelled");
  assert.ok(despues.processedRows < 400, "se paró antes de terminar: " + despues.processedRows);
  assert.equal((await a.nav.post(`${d.destino}/imports/${empezada.id}/cancel`)).status, 409);
  const lista = (await a.nav.get(d.destino + "/imports")).datos.data;
  assert.equal(lista[0].id, empezada.id);
});
