// Enlace privado de vista previa: ver una tienda sin publicar tal como la verá el público, sin poder comprar, y anular los enlaces.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { arrancar, Navegador, organizacionConPropietario } from "./_ayuda.mjs";

let e, a, b, anonimo;
const d = {};
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const con = (clave) => ({ cabeceras: { "x-zoco-vista": clave } });
const claveDe = (url) => url.split("/vista/")[1];
const CASA = { name: "Lucía Pérez", line1: "Calle Feria, 3", postalCode: "41003", city: "Sevilla", country: "ES" };

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Lino Sur");
  b = await organizacionConPropietario(e, "Otra");
  anonimo = new Navegador(e.base);
  d.tienda = (await crear(a.nav, "/stores", { name: "Lino Sur", kind: "physical", shipping: { price: "4,95" } })).id;
  d.T = `/stores/${d.tienda}`; d.E = `/storefront/${d.tienda}`;
  d.producto = await crear(a.nav, d.T + "/products", { title: "Camisa de lino", variant: { sku: "CAM-1", trackInventory: false, price: { amount: "59" } } });
  await ok(a.nav.patch(`${d.T}/products/${d.producto.id}`, { status: "active" }));
});
after(() => e.cerrar());

test("con el enlace se ve la tienda sin publicar, sin guardarse en ninguna caché y sin poder comprar; sin él, no existe", async () => {
  assert.equal((await anonimo.get(d.E)).status, 404, "sin publicar no se ve");
  const enlace = await ok(a.nav.post(d.T + "/preview-links"));
  assert.match(enlace.url, new RegExp(`^http://localhost:3100/${d.tienda}/vista/[0-9a-f]{32}\\.[0-9a-z]+\\.[0-9a-z]+\\.[A-Za-z0-9_-]{43}$`));
  const dias = (new Date(enlace.expiresAt) - Date.now()) / 86_400_000;
  assert.ok(dias > 6.9 && dias <= 7, "vale siete días");
  const clave = claveDe(enlace.url);
  const r = await anonimo.get(d.E, con(clave));
  assert.deepEqual([r.status, r.datos.name, r.datos.preview, r.cabeceras.get("cache-control")], [200, "Lino Sur", true, "private, no-store"]);
  const productos = await anonimo.get(d.E + "/products", con(clave));
  assert.deepEqual([productos.status, productos.datos.data.map((p) => p.title), productos.cabeceras.get("cache-control")], [200, ["Camisa de lino"], "private, no-store"]);
  // Se puede probar la cesta, pero no comprar.
  const carrito = await anonimo.post(d.E + "/carts", undefined, con(clave));
  assert.equal(carrito.status, 201, carrito.texto);
  const pago = await anonimo.post(`${d.E}/carts/${carrito.datos.token}/checkout`, { email: "lucia@ejemplo.es", shippingAddress: CASA, shippingMethodId: randomUUID(), paymentMethodId: randomUUID() }, con(clave));
  assert.deepEqual([pago.status, pago.datos.title], [409, "En la vista previa no se puede comprar"]);
  // Claves que no valen: tocada, de otra tienda o inventada.
  const otra = (await crear(a.nav, "/stores", { name: "Segunda", kind: "physical" })).id;
  const deOtra = claveDe((await ok(a.nav.post(`/stores/${otra}/preview-links`))).url);
  const tocada = clave.slice(0, -2) + (clave.endsWith("AA") ? "BB" : "AA");
  for (const mala of [tocada, deOtra, "x".repeat(40), `${d.tienda.replace(/-/g, "")}.zz.zzzzzz.${"A".repeat(43)}`]) assert.equal((await anonimo.get(d.E, con(mala))).status, 404, mala);
  // La clave solo abre lo público: el resto de la API la ignora.
  assert.equal((await anonimo.get(d.T, con(clave))).status, 401);
  // Otra organización no puede sacar enlaces de esta tienda.
  assert.equal((await b.nav.post(d.T + "/preview-links")).status, 404);
});

test("anular deja sin valor todos los enlaces dados; uno nuevo vale al momento; archivada no se ve", async () => {
  const vieja = claveDe((await ok(a.nav.post(d.T + "/preview-links"))).url);
  assert.equal((await anonimo.get(d.E, con(vieja))).status, 200);
  await ok(a.nav.borrar(d.T + "/preview-links"));
  assert.equal((await anonimo.get(d.E, con(vieja))).status, 404, "anulada");
  const nueva = claveDe((await ok(a.nav.post(d.T + "/preview-links"))).url);
  assert.equal((await anonimo.get(d.E, con(nueva))).status, 200, "la dada después vale");
  // Una clave caducada no vale (se prueba fabricándola con el secreto de la instalación).
  const { claveDeVista } = await import("../dist/nucleo/vista-previa.js");
  const caducada = claveDeVista(process.env.ZOCO_SECRETO, d.tienda, new Date(Date.now() + 5000), new Date(Date.now() - 1000));
  assert.equal((await anonimo.get(d.E, con(caducada))).status, 404, "caducada");
  // Archivada no se ve ni con enlace.
  await ok(a.nav.post(d.T + "/archive"));
  assert.equal((await anonimo.get(d.E, con(nueva))).status, 404, "archivada");
  assert.equal((await a.nav.post(d.T + "/preview-links")).status, 409);
});
