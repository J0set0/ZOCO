// Dominios propios: añadirlos, comprobarlos en el DNS (aquí con un DNS de pruebas: el de verdad necesita internet), el principal,
// de qué tienda es un dominio para la tienda pública y a qué dominios puede pedir certificado el servidor web.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario } from "./_ayuda.mjs";

process.env.ZOCO_TIENDAS_IP = "203.0.113.10";
process.env.ZOCO_TIENDAS_DESTINO = "tiendas.zoco.test";
let e, a, b, anonimo;
const d = {};
const dns = { txt: {}, ip: {}, alias: {} };
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };

before(async () => {
  e = await arrancar();
  const { Dns } = await import("../dist/tiendas/dominios.servicio.js");
  const falso = e.api.get(Dns);
  falso.txt = async (n) => dns.txt[n] ?? []; falso.ip = async (n) => dns.ip[n] ?? []; falso.alias = async (n) => dns.alias[n] ?? [];
  a = await organizacionConPropietario(e, "Lino Sur");
  b = await organizacionConPropietario(e, "Otra");
  anonimo = new Navegador(e.base);
  d.tienda = (await crear(a.nav, "/stores", { name: "Lino Sur", kind: "physical", shipping: { price: "4,95" } })).id;
  d.T = `/stores/${d.tienda}`;
  const p = await crear(a.nav, d.T + "/products", { title: "Camisa", variant: { sku: "C-1", trackInventory: false, price: { amount: "59" } } });
  await ok(a.nav.patch(`${d.T}/products/${p.id}`, { status: "active" }));
  const transferencia = (await a.nav.get(d.T + "/payment-methods")).datos.data.find((f) => f.provider === "transferencia");
  await ok(a.nav.patch(`${d.T}/payment-methods/${transferencia.id}`, { isEnabled: true }));
  await ok(a.nav.patch("/organizations/current", { billing: { legalName: "Lino Sur, S. L.", taxId: "B12345674", line1: "Calle Real, 1", postalCode: "41001", city: "Sevilla", country: "ES" } }));
  await ok(a.nav.patch(d.T + "/settings", { branding: { supportEmail: "hola@linosur.es" } }));
});
after(() => e.cerrar());

test("añadir un dominio: se limpia lo escrito, se rechaza lo que no es un dominio o es de ZOCO, y no puede estar en dos tiendas", async () => {
  const mal = async (hostname, mensaje, nav = a.nav, tienda = d.T) => {
    const r = await nav.post(tienda + "/domains", { hostname });
    assert.deepEqual([r.status, r.datos.errors?.[0]?.message], [422, mensaje], hostname);
  };
  for (const x of ["", "sin-punto", "192.168.1.1", "mal_guion.es", "-a.es", "a.123"]) await mal(x, x ? "Escribe un dominio válido, por ejemplo mitienda.es o www.mitienda.es" : "Escribe el dominio");
  await mal("localhost", "Escribe un dominio válido, por ejemplo mitienda.es o www.mitienda.es");
  await mal("tienda.localhost", "Ese dominio es de ZOCO: escribe uno tuyo");
  const x = await crear(a.nav, d.T + "/domains", { hostname: "https://WWW.LinoSur.es/tienda?x=1" });
  assert.equal(x.hostname, "www.linosur.es");
  assert.equal(x.verified, false);
  assert.deepEqual(x.records.map((r) => [r.type, r.name, r.type === "TXT" ? r.value.startsWith("zoco-") : r.value]), [["TXT", "_zoco.www.linosur.es", true], ["CNAME", "www.linosur.es", "tiendas.zoco.test"]]);
  d.www = x;
  const raiz = await crear(a.nav, d.T + "/domains", { hostname: "linosur.es" });
  assert.deepEqual(raiz.records[1], { type: "A", name: "linosur.es", value: "203.0.113.10", purpose: "Lleva el dominio a tu tienda" }, "un dominio sin «www» va con un registro A");
  d.raiz = raiz;
  const ñ = await crear(a.nav, d.T + "/domains", { hostname: "camisería.es" });
  assert.equal(ñ.hostname, "xn--camisera-i2a.es", "con tildes se guarda como lo entiende el DNS");
  await ok(a.nav.borrar(`${d.T}/domains/${ñ.id}`));
  await mal("www.linosur.es", "Ese dominio ya está en otra tienda. Si es tuyo, quítalo de allí antes.");
  const ajena = (await crear(b.nav, "/stores", { name: "Ajena", kind: "physical" })).id;
  await mal("WWW.linosur.es", "Ese dominio ya está en otra tienda. Si es tuyo, quítalo de allí antes.", b.nav, `/stores/${ajena}`);
  assert.equal((await b.nav.get(d.T + "/domains")).status, 404, "otra organización no los ve");
});

test("comprobar en el DNS: dice qué falta; con el TXT y el destino bien, queda comprobado y principal", async () => {
  let r = await a.nav.post(`${d.T}/domains/${d.www.id}/verify`);
  assert.deepEqual([r.status, r.datos.errors.map((x) => x.field)], [422, ["TXT", "destino"]]);
  dns.txt["_zoco.www.linosur.es"] = ["otra-cosa", d.www.records[0].value];
  r = await a.nav.post(`${d.T}/domains/${d.www.id}/verify`);
  assert.deepEqual([r.status, r.datos.errors.map((x) => x.field)], [422, ["destino"]]);
  dns.alias["www.linosur.es"] = ["tiendas.zoco.test"];
  const v = await ok(a.nav.post(`${d.T}/domains/${d.www.id}/verify`));
  assert.deepEqual([v.verified, v.isPrimary], [true, true], "el primero comprobado queda de principal");
  dns.txt["_zoco.linosur.es"] = [d.raiz.records[0].value]; dns.ip["linosur.es"] = ["203.0.113.10"];
  const w = await ok(a.nav.post(`${d.T}/domains/${d.raiz.id}/verify`));
  assert.deepEqual([w.verified, w.isPrimary], [true, false]);
  assert.equal((await a.nav.post(`${d.T}/domains/${d.raiz.id}/primary`)).status, 200);
  assert.deepEqual((await ok(a.nav.get(d.T + "/domains"))).data.map((x) => [x.hostname, x.isPrimary]), [["linosur.es", true], ["www.linosur.es", false]]);
});

test("la tienda pública sabe de qué tienda es un dominio solo si está comprobado y la tienda publicada; el servidor web, a cuáles pedir certificado", async () => {
  assert.equal((await anonimo.get("/storefront/domains/lookup?host=www.linosur.es")).status, 404, "sin publicar no se ve");
  assert.equal((await anonimo.get("/storefront/domains/tls-allowed?domain=www.linosur.es")).status, 404);
  await ok(a.nav.post(d.T + "/publish"));
  let r = await anonimo.get("/storefront/domains/lookup?host=WWW.LinoSur.es");
  assert.deepEqual([r.status, r.datos], [200, { storeId: d.tienda, primary: "linosur.es" }]);
  assert.equal((await anonimo.get("/storefront/domains/tls-allowed?domain=linosur.es")).status, 200);
  const sin = await crear(a.nav, d.T + "/domains", { hostname: "tienda.linosur.es" });
  assert.equal((await anonimo.get("/storefront/domains/lookup?host=tienda.linosur.es")).status, 404, "uno sin comprobar no lleva a la tienda");
  assert.equal((await anonimo.get("/storefront/domains/tls-allowed?domain=tienda.linosur.es")).status, 404, "ni se le pide certificado");
  assert.equal((await anonimo.get("/storefront/domains/tls-allowed?domain=cualquiera.com")).status, 404);
  // Borrar el principal pasa el principal al otro comprobado.
  assert.equal((await a.nav.borrar(`${d.T}/domains/${d.raiz.id}`)).status, 204);
  r = await anonimo.get("/storefront/domains/lookup?host=www.linosur.es");
  assert.deepEqual(r.datos, { storeId: d.tienda, primary: "www.linosur.es" });
  assert.equal((await a.nav.post(`${d.T}/domains/${sin.id}/primary`)).status, 409, "uno sin comprobar no puede ser principal");
  // La base de datos no admite nombres raros aunque alguien se salte la API.
  await assert.rejects(e.raiz.query(`INSERT INTO store_domains (organization_id, store_id, hostname) SELECT organization_id, id, 'Con Espacios.es' FROM stores WHERE id = '${d.tienda}'`), /store_domains_hostname_check/);
});
