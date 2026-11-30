// Exportar productos, clientes y pedidos a CSV, y leer CSV. API real, PostgreSQL, Redis y el almacén en carpeta.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario, entrarComo, rolDeSistema } from "./_ayuda.mjs";

let e, a, b;
const d = {};
const CLAVE = "una frase larga para entrar";
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
/** Pide una exportación y baja su archivo. */
async function exportar(nav, entity, format = "excel") {
  const r = await nav.post("/exports", { storeId: d.tienda, entity, format });
  assert.equal(r.status, 201, r.texto);
  const f = await nav.bytes(r.datos.url.replace("/api/v1", ""));
  assert.equal(f.status, 200);
  return { exp: r.datos, bytes: f.cuerpo, texto: f.cuerpo.toString("utf8"), cabeceras: f.cabeceras };
}
const lineas = (texto) => texto.replace(/^﻿/, "").trimEnd().split("\r\n");

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Bici Sur");
  b = await organizacionConPropietario(e, "Papelería Azahar");
  d.tienda = (await crear(a.nav, "/stores", { name: "Bici Sur Recambios", kind: "mixed" })).id;
  d.T = "/stores/" + d.tienda;
  const talla = await crear(a.nav, d.T + "/attributes", { name: "Talla", values: ["M", "L"] });
  const [M, L] = talla.values.map((v) => v.id);
  const maillot = await crear(a.nav, d.T + "/products", { title: "Maillot Sierra Nevada", description: "Tejido ligero; tres bolsillos.\nCremallera completa.", vendor: "Sierra",
    variant: { title: "M", sku: "MAI-M", attributeValueIds: [M], price: { amount: "59.90", compareAtAmount: "79.90", costAmount: "24" } } });
  const l = await crear(a.nav, `${d.T}/products/${maillot.id}/variants`, { title: "L", sku: "MAI-L", attributeValueIds: [L], price: { amount: "62" } });
  const almacen = (await a.nav.get(d.T + "/inventory")).datos.warehouses[0].id;
  await a.nav.post(d.T + "/inventory/adjustments", { variantId: maillot.variants[0].id, warehouseId: almacen, onHand: 12 });
  await a.nav.post(d.T + "/inventory/adjustments", { variantId: l.id, warehouseId: almacen, onHand: 5 });
  await crear(a.nav, d.T + "/products", { title: "=HIPERVINCULO(\"http://malo.example\";\"Pulsa\")", variant: { price: { amount: "1" } } });
  await crear(a.nav, d.T + "/products", { title: "Curso de mecánica", delivery: "download", variant: { price: { amount: "30" } } });
  d.lucia = (await crear(a.nav, d.T + "/customers", { email: "lucia@ejemplo.es", firstName: "Lucía", lastName: "Ortega Ruiz", phone: "600 111 222", marketingEmail: true })).id;
  await crear(a.nav, `${d.T}/customers/${d.lucia}/addresses`, { name: "Lucía Ortega", line1: "Calle Real, 12", city: "La Solana", postalCode: "13240", country: "ES" });
  const borrada = (await crear(a.nav, d.T + "/customers", { email: "borrame@ejemplo.es", firstName: "Pedro" })).id;
  assert.equal((await a.nav.post(`${d.T}/customers/${borrada}/anonymize`)).status, 200);
  await crear(a.nav, d.T + "/orders", { customerId: d.lucia, items: [{ variantId: maillot.variants[0].id, quantity: 2 }, { variantId: l.id, quantity: 1, unitPrice: "62" }],
    shippingAddress: { name: "Lucía Ortega", line1: "Calle Real, 12", city: "La Solana", postalCode: "13240", country: "ES" } });
});
after(() => e.cerrar());

test("los productos salen en un CSV para Excel en español: punto y coma, coma decimal, tildes bien y una fila por variante", async () => {
  const { exp, bytes, texto, cabeceras } = await exportar(a.nav, "products");
  const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
  assert.deepEqual([exp.status, exp.rows, exp.fileName, exp.entity, exp.format], ["done", 4, `productos-bici-sur-recambios-${hoy}.csv`, "products", "excel"]);
  assert.ok(Math.abs(new Date(exp.expiresAt) - (Date.now() + 7 * 86_400_000)) < 60_000, "se puede descargar durante 7 días");
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], "lleva la marca que hace que Excel lea bien las tildes");
  assert.equal(cabeceras.get("content-type"), "text/csv; charset=utf-8");
  assert.match(cabeceras.get("content-disposition"), /attachment; filename="productos-bici-sur-recambios-/);
  const f = lineas(texto);
  assert.equal(f[0].split(";").slice(0, 8).join(";"), "Identificador;Nombre;Descripción;Marca;Estado;Entrega;Categorías;Variante");
  const m = f.find((x) => x.includes("MAI-M")), lg = f.find((x) => x.includes("MAI-L"));
  assert.ok(m.startsWith('maillot-sierra-nevada;Maillot Sierra Nevada;"Tejido ligero; tres bolsillos.\nCremallera completa.";Sierra;Borrador;Se envía;;M;MAI-M;;;Talla;M;;;;;59,90;79,90;24,00;EUR;12;2'), m);
  assert.ok(lg.includes(";L;MAI-L;;;Talla;L;;;;;62,00;;;EUR;5;1"), lg);
  assert.ok(f.some((x) => x.startsWith(`"'=HIPERVINCULO(""http://malo.example"";""Pulsa"")"`) || x.includes(`;"'=HIPERVINCULO(`)), "una fórmula escrita en un nombre sale como texto, sin ejecutarse: " + f.find((x) => x.includes("HIPERVINCULO")));
  assert.ok(f.find((x) => x.includes("Curso de mecánica")).includes(";Se descarga;"), "lo digital dice que se descarga, sin unidades");
  // En formato estándar: comas y punto decimal.
  const est = lineas((await exportar(a.nav, "products", "estandar")).texto);
  assert.ok(est[0].startsWith("Identificador,Nombre,Descripción"));
  assert.ok(est.find((x) => x.includes("MAI-M")).includes(",59.90,79.90,24.00,EUR,12,2"));
});

test("los clientes salen con su permiso de correos y su dirección, sin los que pidieron borrar sus datos, y queda apuntado", async () => {
  const { exp, texto } = await exportar(a.nav, "customers");
  const f = lineas(texto);
  assert.equal(exp.rows, 1, "el cliente borrado no sale");
  assert.equal(f[0], "Correo;Nombre;Apellidos;Teléfono;Acepta correos de novedades;Grupos;Dirección;Código postal;Localidad;Provincia;País;Pedidos;Alta");
  assert.match(f[1], /^lucia@ejemplo\.es;Lucía;Ortega Ruiz;600 111 222;Sí;;Calle Real, 12;13240;La Solana;;ES;1;\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
  assert.doesNotMatch(texto, /borrame|Pedro/);
  const r = await e.raiz.query("SELECT action, data AS details FROM audit_logs WHERE organization_id=$1 AND action='datos.exportar' ORDER BY created_at DESC LIMIT 1", [a.org]);
  assert.deepEqual([r.rows[0].action, r.rows[0].details.entity, r.rows[0].details.rows], ["datos.exportar", "customers", 1]);
});

test("los pedidos salen uno por fila, con lo que llevan y sus importes", async () => {
  const f = lineas((await exportar(a.nav, "orders")).texto);
  assert.equal(f.length, 2);
  assert.match(f[1], /^#1001;\d{2}\/\d{2}\/\d{4} \d{2}:\d{2};Pendiente;Sin cobrar;Sin entregar;lucia@ejemplo\.es;Lucía Ortega;Calle Real, 12;13240;La Solana;ES;2 × Maillot Sierra Nevada · M \| 1 × Maillot Sierra Nevada · L;3;181,80;0,00;0,00;31,55;181,80;EUR;;;$/);
});

test("exportar: permisos, otras organizaciones, la misma petición repetida y la caducidad", async () => {
  const i = await a.nav.post("/invitations", { email: "marta-datos@ejemplo.es", roleId: await rolDeSistema(e, "lector") });
  await e.olvidarTopes();
  await new Navegador(e.base).post(`/auth/invitations/${i.datos.link.match(/clave=([\w-]+)/)[1]}/accept`, { name: "Marta Ruiz", password: CLAVE });
  const marta = await entrarComo(e, "marta-datos@ejemplo.es", CLAVE);
  assert.equal((await marta.post("/exports", { storeId: d.tienda, entity: "customers" })).status, 403, "quien solo lee no saca datos de clientes");
  assert.equal((await b.nav.post("/exports", { storeId: d.tienda, entity: "products" })).status, 404, "otra organización no exporta esta tienda");
  let r = await a.nav.post("/exports", { storeId: d.tienda, entity: "productos" });
  assert.deepEqual([r.status, r.datos.errors[0].message], [422, "Di qué quieres exportar: productos, clientes o pedidos"]);
  const clave = { cabeceras: { "idempotency-key": "exportar-una-vez" } };
  const uno = (await a.nav.post("/exports", { storeId: d.tienda, entity: "orders" }, clave)).datos, dos = (await a.nav.post("/exports", { storeId: d.tienda, entity: "orders" }, clave)).datos;
  assert.equal(uno.id, dos.id, "la misma petición repetida no hace dos archivos");
  assert.equal((await b.nav.get(`/exports/${uno.id}`)).status, 404);
  assert.equal((await b.nav.bytes(`/exports/${uno.id}/download`)).status, 404);
  const lista = (await a.nav.get(`/exports?storeId=${d.tienda}`)).datos.data;
  assert.ok(lista.length === 5 && lista.every((x) => x.status === "done" && x.url));
  await e.raiz.query("UPDATE export_jobs SET expires_at = now() - interval '1 minute' WHERE id = $1", [uno.id]);
  r = await a.nav.get(`/exports/${uno.id}`);
  assert.deepEqual([r.datos.status, r.datos.url], ["expired", null]);
  r = await a.nav.get(`/exports/${uno.id}/download`);
  assert.deepEqual([r.status, r.datos.title], [410, "Esta exportación ha caducado"]);
});

test("leer CSV: el separador se adivina, y se entienden comillas, saltos de línea dentro de una celda y archivos del Excel antiguo", async () => {
  const { leerCsv, EscritorCsv } = await import("../dist/datos/csv.js");
  for (const formato of ["excel", "estandar"]) {
    const w = new EscritorCsv(formato);
    w.fila(["Nombre", "Descripción", "Precio"]);
    w.fila(['Camiseta "Sierra"', "Línea 1\nLínea 2; con punto y coma, y coma", { importe: "19.90" }]);
    const { filas, separador } = leerCsv(w.contenido);
    assert.equal(separador, formato === "excel" ? ";" : ",");
    assert.deepEqual(filas, [["Nombre", "Descripción", "Precio"], ['Camiseta "Sierra"', "Línea 1\nLínea 2; con punto y coma, y coma", formato === "excel" ? "19,90" : "19.90"]]);
  }
  const antiguo = Buffer.from("Nombre\tPrecio\r\nCaf\xe9 con le\xf1a\t3,50\r\n\r\n", "latin1");
  assert.deepEqual(leerCsv(antiguo), { filas: [["Nombre", "Precio"], ["Café con leña", "3,50"]], separador: "\t" });
});
