// Siembra una tienda de ejemplo completa y publicada («Casa Albar», piel hecha a mano; marca inventada) para recorrer la tienda pública.
// Uso: node pruebas/sembrar-tienda.mjs <dirección de la API> <carpeta con las fotos .png>
// Necesita ZOCO_PRUEBAS_ADMIN_URL apuntando a la base de datos que usa esa API (como superusuario). Escribe en la salida el número de la tienda.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { Navegador, organizacionConPropietario } from "./_ayuda.mjs";

const [base, fotos] = process.argv.slice(2);
const raiz = new pg.Client({ connectionString: process.env.ZOCO_PRUEBAS_ADMIN_URL });
await raiz.connect();
const e = { raiz, base, olvidarTopes: async () => {} };
const { nav, correo, clave } = await organizacionConPropietario(e, "Casa Albar");
const ok = async (peticion, que) => { const r = await peticion; if (r.status >= 300) throw new Error(`${que}: ${r.status} ${r.texto}`); return r.datos; };

const t = (await ok(nav.post("/stores", { name: "Casa Albar", kind: "physical", shipping: { price: "6,90", freeOver: 150, minDays: 2, maxDays: 4 } }), "tienda")).id;
const T = `/stores/${t}`;
await ok(nav.patch(T + "/settings", {
  branding: { displayName: "Casa Albar", supportEmail: "hola@casaalbar.es", supportPhone: "956 46 00 00" },
  seo: { title: "Piel que se queda contigo", description: "Bolsos, carteras y cinturones de piel curtida con extractos vegetales y cosidos a mano, pieza a pieza, en un taller de la sierra de Cádiz." },
}), "marca");
await ok(nav.patch("/organizations/current", { billing: { legalName: "Casa Albar Marroquinería, S. L.", taxId: "B12345674", line1: "Calle del Agua, 14", postalCode: "11600", city: "Ubrique", region: "Cádiz", country: "ES" } }), "datos fiscales");
const formas = (await ok(nav.get(T + "/payment-methods"), "formas de pago")).data;
await ok(nav.patch(`${T}/payment-methods/${formas.find((f) => f.provider === "transferencia").id}`, { isEnabled: true, config: { instructions: "Haz la transferencia a la cuenta ES12 3456 7890 1234 5678 9012 (Casa Albar Marroquinería) e indica el número de pedido en el concepto." } }), "transferencia");
await ok(nav.patch(`${T}/payment-methods/${formas.find((f) => f.provider === "contra_reembolso").id}`, { isEnabled: true, config: { surcharge: "3" } }), "contra reembolso");
// Con el simulador de pagos en marcha (ZOCO_SEMBRAR_PAGOS_EN_LINEA=1), también tarjeta con Stripe y con Redsys, y el pago desde el banco.
if (process.env.ZOCO_SEMBRAR_PAGOS_EN_LINEA === "1") {
  const { CLAVE_REDSYS, STRIPE_BUENA, GOCARDLESS_BUENO, SECRETO_STRIPE, SECRETO_GC } = await import("./_pasarelas-de-mentira.mjs");
  for (const [provider, displayName, credentials] of [["stripe", "Tarjeta", { secretKey: STRIPE_BUENA, webhookSecret: SECRETO_STRIPE }],
    ["redsys", "Tarjeta (Redsys)", { merchantCode: "999008881", terminal: "1", secretKey: CLAVE_REDSYS, environment: "pruebas" }],
    ["gocardless", "Pago desde tu banco", { accessToken: GOCARDLESS_BUENO, webhookSecret: SECRETO_GC }]]) {
    const f = await ok(nav.post(T + "/payment-methods", { provider, displayName }), provider);
    await ok(nav.put(`${T}/payment-methods/${f.id}/credentials`, { credentials }), "claves de " + provider);
    await ok(nav.patch(`${T}/payment-methods/${f.id}`, { isEnabled: true }), "activar " + provider);
  }
}

const color = await ok(nav.post(T + "/attributes", { name: "Color", values: ["Coñac", "Negro", "Arena", "Oliva", "Burdeos"] }), "color");
const talla = await ok(nav.post(T + "/attributes", { name: "Talla", values: ["85", "90", "95"] }), "talla");
const valor = (atributo, nombre) => atributo.values.find((v) => v.value === nombre).id;
const bolsos = (await ok(nav.post(T + "/categories", { name: "Bolsos", description: "Bolsos de mano, bandoleras y bolsos de diario, con asas cosidas a mano." }), "bolsos")).id;
const pequena = (await ok(nav.post(T + "/categories", { name: "Pequeña piel", description: "Carteras y tarjeteros para llevar siempre encima." }), "pequeña piel")).id;
const cinturones = (await ok(nav.post(T + "/categories", { name: "Cinturones" }), "cinturones")).id;
const almacen = (await ok(nav.get("/warehouses"), "almacenes")).data[0].id;

async function foto(producto, archivo, alt) {
  const bytes = readFileSync(join(fotos, archivo));
  const a = await ok(nav.post(T + "/assets", { name: archivo, kind: "image", byteSize: bytes.length }), "foto " + archivo);
  const r = await nav.subir(a.upload.url, bytes, "image/png");
  if (r.status !== 200) throw new Error("subir " + archivo + ": " + r.status);
  return (await ok(nav.post(`${T}/products/${producto}/images`, { assetId: a.id, alt }), "foto del producto")).images.find((f) => f.assetId === a.id).id;
}

/** Un producto con sus variantes: cada una con su precio, sus unidades y su foto. */
async function producto({ titulo, descripcion, categoria, tipo, variantes, atributo, anterior }) {
  const [primera, ...resto] = variantes;
  const p = await ok(nav.post(T + "/products", { title: titulo, description: descripcion, vendor: "Taller Casa Albar", categoryIds: [categoria],
    variant: { title: primera.nombre, sku: primera.ref, weightGrams: 900, attributeValueIds: [valor(atributo, primera.nombre)], price: { amount: primera.precio, ...(anterior ? { compareAtAmount: anterior } : {}), costAmount: "40" } } }), titulo);
  const ids = [p.variants[0].id];
  for (const v of resto) ids.push((await ok(nav.post(`${T}/products/${p.id}/variants`, { title: v.nombre, sku: v.ref, weightGrams: 900, attributeValueIds: [valor(atributo, v.nombre)], price: { amount: v.precio } }), v.ref)).id);
  for (const [i, v] of variantes.entries()) {
    await ok(nav.post(T + "/inventory/adjustments", { variantId: ids[i], warehouseId: almacen, onHand: v.unidades }), "unidades");
    if (v.foto) {
      const imagen = await foto(p.id, v.foto, `${titulo} en color ${v.nombre.toLowerCase()}`);
      if (atributo === color) await ok(nav.patch(`${T}/products/${p.id}/images/${imagen}`, { variantId: ids[i] }), "foto de la variante");
    }
  }
  await ok(nav.patch(`${T}/products/${p.id}`, { status: "active" }), "a la venta");
  return p.id;
}

await producto({ titulo: "Bolso Alba", categoria: bolsos, atributo: color, descripcion: "Un bolso de mano amplio y sencillo, con asas cosidas a mano y un bolsillo interior para lo pequeño. Cabe un portátil de 13 pulgadas.\n\nPiel de vacuno curtida con extractos vegetales, forro de algodón y herrajes de latón. 38 × 30 × 12 cm.",
  variantes: [{ nombre: "Coñac", ref: "ALBA-CO", precio: "245", unidades: 40, foto: "bolso-conac.png" }, { nombre: "Negro", ref: "ALBA-NE", precio: "245", unidades: 40, foto: "bolso-negro.png" }, { nombre: "Arena", ref: "ALBA-AR", precio: "245", unidades: 2, foto: "bolso-arena.png" }] });
await producto({ titulo: "Bandolera Vela", categoria: bolsos, atributo: color, descripcion: "Pequeña, ligera y con correa regulable. Para salir con lo justo.",
  variantes: [{ nombre: "Arena", ref: "VELA-AR", precio: "175", unidades: 30, foto: "bandolera-arena.png" }, { nombre: "Negro", ref: "VELA-NE", precio: "175", unidades: 0, foto: "bandolera-negro.png" }] });
await producto({ titulo: "Bolso Lienzo", categoria: bolsos, atributo: color, anterior: "260", descripcion: "Un bolso de hombro de líneas limpias, con cierre de imán.",
  variantes: [{ nombre: "Burdeos", ref: "LIEN-BU", precio: "210", unidades: 0, foto: "lienzo-burdeos.png" }] });
await producto({ titulo: "Cartera Duna", categoria: pequena, atributo: color, descripcion: "Ocho tarjetas, dos bolsillos para billetes y nada más.",
  variantes: [{ nombre: "Negro", ref: "DUNA-NE", precio: "89", unidades: 30, foto: "cartera-negro.png" }, { nombre: "Oliva", ref: "DUNA-OL", precio: "89", unidades: 30, foto: "cartera-oliva.png" }] });
await producto({ titulo: "Tarjetero Brisa", categoria: pequena, atributo: color, descripcion: "Cuatro tarjetas y un hueco para un billete doblado.",
  variantes: [{ nombre: "Arena", ref: "BRISA-AR", precio: "45", unidades: 30, foto: "tarjetero-arena.png" }] });
await producto({ titulo: "Cinturón Ronda", categoria: cinturones, atributo: talla, descripcion: "Cuero de cuatro milímetros y hebilla de latón macizo. La talla es la cintura en centímetros.",
  variantes: [{ nombre: "85", ref: "RONDA-85", precio: "69", unidades: 20, foto: "cinturon-conac.png" }, { nombre: "90", ref: "RONDA-90", precio: "69", unidades: 20 }, { nombre: "95", ref: "RONDA-95", precio: "69", unidades: 3 }] });

// Una página propia publicada, para el pie de la tienda.
const envios = await ok(nav.post(T + "/pages", { title: "Envíos y devoluciones", content: { sections: [
  { type: "texto", props: { titulo: "Plazos de entrega", texto: "Preparamos cada pedido en nuestro taller de Ubrique en uno o dos días laborables.\n\nDespués, la agencia tarda entre 24 y 72 horas en la península." } },
  { type: "texto", props: { titulo: "Devoluciones", texto: "Tienes 14 días naturales desde que lo recibes para devolverlo:\n- Escríbenos a hola@casaalbar.es\n- Te mandamos la etiqueta de vuelta" } },
] } }), "página");
await ok(nav.patch(`${T}/pages/${envios.id}`, { status: "published" }), "publicar la página");
// Un cupón de bienvenida del 10 %.
await ok(nav.post(T + "/discounts", { name: "Bienvenida", kind: "percentage", percent: "10", code: "BIENVENIDA10" }), "cupón");
// Un menú de arriba propio: las tres categorías y la página de envíos.
await ok(nav.put(T + "/menus/principal", { items: [
  { label: "Bolsos", kind: "category", categoryId: bolsos }, { label: "Pequeña piel", kind: "category", categoryId: pequena },
  { label: "Cinturones", kind: "category", categoryId: cinturones }, { label: "Envíos", kind: "page", pageId: envios.id },
] }), "menú de arriba");
await ok(nav.post(T + "/publish"), "publicar");
await raiz.end();
process.stdout.write(JSON.stringify({ tienda: t, correo, clave }) + "\n");
