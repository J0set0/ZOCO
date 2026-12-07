// La biblioteca de plantillas: guardar el aspecto de una tienda con nombre, sus versiones, duplicarla, ponerla en varias tiendas
// y verla en una tienda antes de activarla. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, entrarComo, Navegador, organizacionConPropietario, rolDeSistema } from "./_ayuda.mjs";

let e, a, anonimo;
const d = {};
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const png = (ancho, alto) => { const b = Buffer.alloc(2033, 7); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(b, 0); b.writeUInt32BE(ancho, 16); b.writeUInt32BE(alto, 20); return b; };
const subir = async (nav, T, nombre) => { const bytes = png(1200, 800); const x = await crear(nav, T + "/assets", { name: nombre, kind: "image", byteSize: bytes.length }); assert.equal((await nav.subir(x.upload.url, bytes, "image/png")).status, 200); return x.id; };
const B = "/library/templates";

async function tienda(nombre, publicar = true) {
  const id = (await crear(a.nav, "/stores", { name: nombre, kind: "physical", shipping: { price: "4,95" } })).id, T = "/stores/" + id;
  if (publicar) {
    const p = await crear(a.nav, T + "/products", { title: "Camisa de lino", variant: { sku: "CAM-" + nombre.length, trackInventory: false, price: { amount: "59" } } });
    await ok(a.nav.patch(`${T}/products/${p.id}`, { status: "active" }));
    const transferencia = (await a.nav.get(T + "/payment-methods")).datos.data.find((f) => f.provider === "transferencia");
    await ok(a.nav.patch(`${T}/payment-methods/${transferencia.id}`, { isEnabled: true }));
    await ok(a.nav.patch(T + "/settings", { branding: { supportEmail: "hola@ejemplo.es" } }));
    await ok(a.nav.post(T + "/publish"));
  }
  return { id, T };
}

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Lino Sur");
  anonimo = new Navegador(e.base);
  await ok(a.nav.patch("/organizations/current", { billing: { legalName: "Lino Sur, S. L.", taxId: "B12345674", line1: "Calle Real, 1", postalCode: "41001", city: "Sevilla", country: "ES" } }));
  d.una = await tienda("Lino Sur");
  d.otra = await tienda("Lino Norte");
  // La primera tienda tiene su tema hecho con el constructor: colores, letras, botones, una portada con secciones, su logotipo y sus fotos.
  d.categoria = (await crear(a.nav, d.una.T + "/categories", { name: "Camisas" })).slug;
  d.logo = await subir(a.nav, d.una.T, "logo.png"); d.foto = await subir(a.nav, d.una.T, "portada.png"); d.banner = await subir(a.nav, d.una.T, "banner.png");
  d.tema = (await crear(a.nav, d.una.T + "/themes", { templateKey: "moda-editorial" })).id;
  d.ajustes = {
    acento: "#7A2E1F", logo: d.logo, intro: "Lino lavado, hecho en Sevilla", colores: { fondo: "#FFFDF8", texto: "#1B1B1B" }, letras: { titulos: "Instrument Serif", texto: "Inter" },
    botones: { forma: "pildora", estilo: "relleno", fondo: "#1B1B1B", texto: "#FFFFFF", mayusculas: false }, animaciones: { botones: "elevar", secciones: "aparecer" },
    inicio: [
      { id: "portada", tipo: "heroe", visible: true, props: { titular: "El lino de siempre", boton: "Ver camisas", foto: d.foto } },
      { id: "novedades", tipo: "rejilla-productos", visible: true, props: { titulo: "Recién llegadas", cantidad: 4, categoria: d.categoria } },
      { id: "rebajas", tipo: "banner", visible: true, props: { titulo: "Rebajas de verano", foto: d.banner } },
      { id: "dudas", tipo: "preguntas", visible: true, props: { titulo: "Preguntas", lista: [{ pregunta: "¿Encoge?", respuesta: "No, viene lavado." }] } },
    ],
  };
  await ok(a.nav.patch(`${d.una.T}/themes/${d.tema}`, { designTokens: d.ajustes }));
  await ok(a.nav.post(`${d.una.T}/themes/${d.tema}/activate`));
});
after(() => e.cerrar());

test("la biblioteca empieza vacía; se guarda el aspecto de una tienda sin sus fotos, su logotipo ni sus categorías, y se dice lo que se ha quedado fuera", async () => {
  assert.deepEqual(await ok(a.nav.get(B)), { data: [], canManage: true });
  const p = await crear(a.nav, B, { name: "Lino de verano", description: "La de la tienda del sur", from: { storeId: d.una.id, themeId: d.tema } });
  d.plantilla = p.id;
  assert.deepEqual([p.name, p.description, p.baseKey, p.baseName, p.origin, p.version, p.usedIn], ["Lino de verano", "La de la tienda del sur", "moda-editorial", "Moda editorial", "own", 1, []]);
  // Fuera: el logotipo, la foto de la portada y la del banner (3 fotos), el banner entero (no existe sin su foto) y la categoría de la rejilla.
  assert.deepEqual(p.left, { photos: 3, sections: 1, categories: 1 });
  // Cómo se ve, en pequeño: lo de la plantilla de serie con lo cambiado encima.
  assert.deepEqual(p.style, { fondo: "#FFFDF8", texto: "#1B1B1B", acento: "#7A2E1F", titulos: "Instrument Serif", letra: "Inter",
    boton: { fondo: "#1B1B1B", texto: "#FFFFFF", borde: "#1B1B1B", forma: "pildora", estilo: "relleno", grosor: 1, mayusculas: false } });
  assert.deepEqual(p.sections, ["Portada con foto", "Productos", "Preguntas frecuentes"]);
  const entera = await ok(a.nav.get(`${B}/${p.id}`));
  assert.equal([d.logo, d.foto, d.banner].some((x) => JSON.stringify(entera.design).includes(x)), false, "ninguna foto de la tienda viaja en la plantilla");
  assert.deepEqual(entera.design.inicio[1].props, { titulo: "Recién llegadas", cantidad: 4 }, "ni la categoría a la que apuntaba");
  assert.deepEqual(entera.design.inicio.map((x) => [x.id, x.tipo]), [["portada", "heroe"], ["novedades", "rejilla-productos"], ["dudas", "preguntas"]]);
  assert.deepEqual([entera.design.inicio[0].props, entera.design.intro, entera.design.animaciones], [{ titular: "El lino de siempre", boton: "Ver camisas" }, "Lino lavado, hecho en Sevilla", { botones: "elevar", secciones: "aparecer" }]);
  assert.deepEqual(entera.versions.map((v) => [v.number, v.note, v.current, v.createdBy]), [[1, "Guardada desde una tienda", true, "Propietaria 1"]]);
  assert.deepEqual((await ok(a.nav.get(B))).data.map((x) => [x.name, x.version]), [["Lino de verano", 1]]);
  // La tienda de la que salió no cambia.
  assert.deepEqual((await ok(a.nav.get(`${d.una.T}/themes/${d.tema}`))).designTokens.logo, d.logo);
});

test("también se crea en blanco sobre una plantilla de serie; lo que no vale se dice", async () => {
  const p = await crear(a.nav, B, { name: "Barrio limpio", baseKey: "alegre-y-de-barrio" });
  d.enBlanco = p.id;
  assert.deepEqual([p.baseName, p.version, p.sections, p.left, p.style.acento], ["Alegre y de barrio", 1, [], { photos: 0, sections: 0, categories: 0 }, "#1F7A4D"]);
  for (const [cuerpo, campo] of [[{ name: "X" }, "baseKey"], [{ name: "X", baseKey: "lujo-sereno", from: { storeId: d.una.id, themeId: d.tema } }, "baseKey"], [{ name: "X", baseKey: "no-existe" }, "baseKey"],
    [{ name: "", baseKey: "lujo-sereno" }, "name"], [{ name: "X", from: { storeId: d.una.id, themeId: "00000000-0000-4000-8000-000000000000" } }, "from.themeId"], [{ name: "X", baseKey: "lujo-sereno", otra: 1 }, "(petición)"]]) {
    const r = await a.nav.post(B, cuerpo);
    assert.equal(r.status, 422, JSON.stringify(cuerpo) + " " + r.texto);
    assert.equal(r.datos.errors[0].field, campo, JSON.stringify(cuerpo));
  }
  assert.equal((await a.nav.post(B, { name: "X", from: { storeId: "00000000-0000-4000-8000-000000000000", themeId: d.tema } })).status, 404);
  assert.equal((await a.nav.get(`${B}/00000000-0000-4000-8000-000000000000`)).status, 404);
});

test("se pone en varias tiendas a la vez como tema guardado, sin cambiar lo que ve el público hasta que se activa", async () => {
  const antes = await ok(anonimo.get(`/storefront/${d.otra.id}`));
  assert.equal(antes.theme.template, "lujo-sereno");
  const r = await ok(a.nav.post(`${B}/${d.plantilla}/apply`, { storeIds: [d.una.id, d.otra.id] }));
  assert.deepEqual(r.data.map((x) => [x.storeName, x.version, x.isActive, x.created]), [["Lino Sur", 1, false, true], ["Lino Norte", 1, false, true]]);
  d.temaNorte = r.data[1].themeId;
  const tema = await ok(a.nav.get(`${d.otra.T}/themes/${d.temaNorte}`));
  assert.deepEqual([tema.name, tema.templateKey, tema.isActive, tema.libraryTemplateId, tema.libraryVersion, tema.designTokens.colores, tema.designTokens.logo ?? null], ["Lino de verano", "moda-editorial", false, d.plantilla, 1, { fondo: "#FFFDF8", texto: "#1B1B1B" }, null]);
  // En la tienda de la que salió, el tema nuevo lleva su logotipo (el del tema que ve el público), para que no se quede sin él.
  assert.equal((await ok(a.nav.get(`${d.una.T}/themes/${r.data[0].themeId}`))).designTokens.logo, d.logo);
  // El público sigue viendo lo de antes.
  assert.equal((await ok(anonimo.get(`/storefront/${d.otra.id}`))).theme.template, "lujo-sereno");
  // La biblioteca dice dónde se usa.
  assert.deepEqual((await ok(a.nav.get(`${B}/${d.plantilla}`))).usedIn.map((x) => [x.storeName, x.version, x.isActive]), [["Lino Sur", 1, false], ["Lino Norte", 1, false]]);
  // Repetirlo no crea otro tema: actualiza el que ya había. Y pidiéndolo, se activa.
  const otra = await ok(a.nav.post(`${B}/${d.plantilla}/apply`, { storeIds: [d.otra.id], activate: true }));
  assert.deepEqual(otra.data.map((x) => [x.themeId, x.isActive, x.created]), [[d.temaNorte, true, false]]);
  const ahora = await ok(anonimo.get(`/storefront/${d.otra.id}`));
  assert.deepEqual([ahora.theme.template, ahora.theme.tokens.acento, ahora.theme.tokens.inicio.length], ["moda-editorial", "#7A2E1F", 3]);
  assert.equal((await ok(a.nav.get(d.otra.T + "/themes"))).data.filter((t) => t.libraryTemplateId === d.plantilla).length, 1);
  // Lo que no vale: sin tiendas, una tienda que no existe (se dice cuál), una versión que no existe.
  for (const [cuerpo, estado, campo] of [[{ storeIds: [] }, 422, "storeIds"], [{ storeIds: [d.una.id, "00000000-0000-4000-8000-000000000000"] }, 422, "storeIds.1"], [{ storeIds: [d.una.id], version: 9 }, 404, null]]) {
    const x = await a.nav.post(`${B}/${d.plantilla}/apply`, cuerpo);
    assert.equal(x.status, estado, JSON.stringify(cuerpo) + " " + x.texto);
    if (campo) assert.equal(x.datos.errors[0].field, campo);
  }
});

test("un tema guardado se puede ver en la tienda antes de activarlo, con el enlace de vista previa; sin el enlace, no", async () => {
  const sur = (await ok(a.nav.get(d.una.T + "/themes"))).data.find((t) => t.libraryTemplateId === d.plantilla);
  assert.equal(sur.isActive, false);
  // El público, y cualquiera que mande la cabecera sin una clave que valga, ve el tema activo.
  const publico = await ok(anonimo.get(`/storefront/${d.una.id}`, { cabeceras: { "x-zoco-tema": sur.id } }));
  assert.deepEqual([publico.preview, publico.theme.tokens.logo, publico.theme.previewing], [false, d.logo, null]);
  const falsa = await ok(anonimo.get(`/storefront/${d.una.id}`, { cabeceras: { "x-zoco-tema": sur.id, "x-zoco-vista": "no-es-una-clave" } }));
  assert.equal(falsa.theme.previewing, null);
  // Con el enlace de vista previa: sin pedir tema se ve el activo; pidiéndolo, el guardado, y la tienda lo avisa por su nombre.
  const clave = (await ok(a.nav.post(d.una.T + "/preview-links"))).url.split("/vista/")[1];
  const normal = await ok(anonimo.get(`/storefront/${d.una.id}`, { cabeceras: { "x-zoco-vista": clave } }));
  assert.deepEqual([normal.preview, normal.theme.previewing, normal.theme.tokens.inicio.length], [true, null, 4]);
  const visto = await ok(anonimo.get(`/storefront/${d.una.id}`, { cabeceras: { "x-zoco-vista": clave, "x-zoco-tema": sur.id } }));
  assert.deepEqual([visto.preview, visto.theme.previewing, visto.theme.tokens.inicio.length, visto.theme.template], [true, "Lino de verano", 3, "moda-editorial"]);
  // Un tema de otra tienda (o inventado) no se enseña: sale el activo.
  for (const ajeno of [d.temaNorte, "00000000-0000-4000-8000-000000000000", "no-es-un-tema"]) {
    const x = await ok(anonimo.get(`/storefront/${d.una.id}`, { cabeceras: { "x-zoco-vista": clave, "x-zoco-tema": ajeno } }));
    assert.deepEqual([x.theme.previewing, x.theme.tokens.inicio.length], [null, 4], ajeno);
  }
});

test("cada vez que se guarda queda una versión nueva; se vuelve a una anterior sin perder ninguna, y las tiendas se actualizan cuando se quiere", async () => {
  // Se cambia el tema de la tienda del sur y se guarda como versión nueva de la plantilla.
  await ok(a.nav.patch(`${d.una.T}/themes/${d.tema}`, { designTokens: { ...d.ajustes, acento: "#1F4E79", intro: "Ahora en azul" } }));
  const v2 = await crear(a.nav, `${B}/${d.plantilla}/versions`, { from: { storeId: d.una.id, themeId: d.tema }, note: "Azul de invierno" });
  assert.deepEqual([v2.version, v2.style.acento, v2.left], [2, "#1F4E79", { photos: 3, sections: 1, categories: 1 }]);
  // Las tiendas siguen con la versión que tenían hasta que se les pone la nueva.
  assert.deepEqual((await ok(a.nav.get(`${B}/${d.plantilla}`))).usedIn.map((x) => [x.storeName, x.version]), [["Lino Sur", 1], ["Lino Norte", 1]]);
  assert.equal((await ok(anonimo.get(`/storefront/${d.otra.id}`))).theme.tokens.acento, "#7A2E1F");
  // La tienda del norte había puesto su logotipo y una foto en la portada: al actualizar se conservan.
  const logo = await subir(a.nav, d.otra.T, "logo-norte.png"), foto = await subir(a.nav, d.otra.T, "portada-norte.png");
  const suyo = (await ok(a.nav.get(`${d.otra.T}/themes/${d.temaNorte}`))).designTokens;
  await ok(a.nav.patch(`${d.otra.T}/themes/${d.temaNorte}`, { designTokens: { ...suyo, logo, inicio: suyo.inicio.map((x) => (x.id === "portada" ? { ...x, props: { ...x.props, foto } } : x)) } }));
  const puesto = await ok(a.nav.post(`${B}/${d.plantilla}/apply`, { storeIds: [d.otra.id] }));
  assert.deepEqual(puesto.data.map((x) => [x.version, x.isActive, x.created]), [[2, true, false]]);
  const norte = (await ok(anonimo.get(`/storefront/${d.otra.id}`))).theme.tokens;
  assert.deepEqual([norte.acento, norte.intro, norte.logo, norte.inicio[0].props.foto], ["#1F4E79", "Ahora en azul", logo, foto]);
  // Con cambios sin publicar en ese tema no se pisa: se dice.
  await ok(a.nav.put(`${d.otra.T}/themes/${d.temaNorte}/draft`, { ...norte, intro: "A medias" }));
  const choca = await a.nav.post(`${B}/${d.plantilla}/apply`, { storeIds: [d.otra.id] });
  assert.equal(choca.status, 409, choca.texto);
  assert.match(choca.datos.title, /«Lino Norte» tiene cambios sin publicar/);
  await ok(a.nav.borrar(`${d.otra.T}/themes/${d.temaNorte}/draft`));
  // Volver a la versión 1 es guardar una tercera igual que la primera.
  const v3 = await ok(a.nav.post(`${B}/${d.plantilla}/restore`, { version: 1 }));
  assert.deepEqual([v3.version, v3.style.acento], [3, "#7A2E1F"]);
  const entera = await ok(a.nav.get(`${B}/${d.plantilla}`));
  assert.deepEqual(entera.versions.map((v) => [v.number, v.note, v.current]), [[3, "Vuelta a la versión 1", true], [2, "Azul de invierno", false], [1, "Guardada desde una tienda", false]]);
  assert.equal((await a.nav.post(`${B}/${d.plantilla}/restore`, { version: 3 })).status, 409);
  assert.equal((await a.nav.post(`${B}/${d.plantilla}/restore`, { version: 8 })).status, 404);
  // Una versión concreta también se puede poner en una tienda.
  assert.deepEqual((await ok(a.nav.post(`${B}/${d.plantilla}/apply`, { storeIds: [d.una.id], version: 2 }))).data.map((x) => x.version), [2]);
  // Un tema que parte de otra plantilla de serie no sirve como versión de esta.
  const otro = await crear(a.nav, d.una.T + "/themes", { templateKey: "tecnologia" });
  const r = await a.nav.post(`${B}/${d.plantilla}/versions`, { from: { storeId: d.una.id, themeId: otro.id } });
  assert.equal(r.status, 409, r.texto);
  assert.match(r.datos.detail, /parte de «Moda editorial»/);
  // Solo se guardan las últimas versiones: las más antiguas se van.
  await e.raiz.query("INSERT INTO library_template_versions (organization_id, template_id, number, design) SELECT $1, $2, n, '{}' FROM generate_series(4, 52) n", [a.org, d.plantilla]);
  await e.raiz.query("UPDATE library_templates SET current_version = 52 WHERE id = $1", [d.plantilla]);
  await ok(a.nav.post(`${B}/${d.plantilla}/restore`, { version: 5 }));
  const numeros = (await ok(a.nav.get(`${B}/${d.plantilla}`))).versions.map((v) => v.number);
  assert.deepEqual([numeros.length, numeros[0], numeros.at(-1)], [50, 53, 4]);
});

test("se renombra, se duplica y se borra; borrarla no cambia ninguna tienda", async () => {
  const p = await ok(a.nav.patch(`${B}/${d.plantilla}`, { name: "Lino de invierno", description: "" }));
  assert.deepEqual([p.name, p.description], ["Lino de invierno", null]);
  assert.equal((await a.nav.patch(`${B}/${d.plantilla}`, {})).status, 422);
  const copia = await crear(a.nav, `${B}/${d.plantilla}/duplicate`);
  assert.deepEqual([copia.name, copia.version, copia.baseKey, copia.usedIn, copia.style.acento], ["Copia de Lino de invierno", 1, "moda-editorial", [], p.style.acento]);
  assert.deepEqual((await ok(a.nav.get(`${B}/${copia.id}`))).versions.map((v) => v.note), ["Copia de «Lino de invierno»"]);
  // Un doble toque en «Duplicar» (la misma petición con la misma clave) no deja dos copias.
  const conClave = { cabeceras: { "idempotency-key": "duplicar-una-sola-vez" } };
  const [una, otra] = [await a.nav.post(`${B}/${d.plantilla}/duplicate`, {}, conClave), await a.nav.post(`${B}/${d.plantilla}/duplicate`, {}, conClave)];
  assert.deepEqual([una.status, otra.status, una.datos.id === otra.datos.id], [201, 201, true]);
  assert.equal((await a.nav.borrar(`${B}/${una.datos.id}`)).status, 204);
  const antes = (await ok(anonimo.get(`/storefront/${d.otra.id}`))).theme;
  assert.equal((await a.nav.borrar(`${B}/${d.plantilla}`)).status, 204);
  assert.equal((await a.nav.get(`${B}/${d.plantilla}`)).status, 404);
  assert.deepEqual((await ok(a.nav.get(B))).data.map((x) => x.name).sort(), ["Barrio limpio", "Copia de Lino de invierno"]);
  // La tienda sigue viéndose igual, y su tema ya no apunta a ninguna plantilla.
  assert.deepEqual((await ok(anonimo.get(`/storefront/${d.otra.id}`))).theme, antes);
  const tema = await ok(a.nav.get(`${d.otra.T}/themes/${d.temaNorte}`));
  assert.deepEqual([tema.libraryTemplateId, tema.libraryVersion, tema.isActive], [null, null, true]);
  // Queda apuntado en la actividad.
  const acciones = (await e.raiz.query("SELECT action FROM audit_logs WHERE organization_id = $1 AND action LIKE 'plantilla.%' ORDER BY created_at", [a.org])).rows.map((x) => x.action);
  for (const accion of ["plantilla.crear", "plantilla.version", "plantilla.restaurar", "plantilla.cambiar", "plantilla.duplicar", "plantilla.borrar"]) assert.ok(acciones.includes(accion), accion);
});

test("cada organización tiene su biblioteca; la cambia quien llega a todas las tiendas, y quien lleva una sola la usa en la suya", async () => {
  assert.equal((await new Navegador(e.base).get(B)).status, 401);
  const b = await organizacionConPropietario(e, "Otra empresa");
  assert.deepEqual((await ok(b.nav.get(B))).data, []);
  assert.equal((await b.nav.get(`${B}/${d.enBlanco}`)).status, 404);
  assert.equal((await b.nav.post(`${B}/${d.enBlanco}/apply`, { storeIds: [d.una.id] })).status, 404);
  // Una tienda de otra organización no recibe plantillas de esta.
  const suya = (await crear(b.nav, "/stores", { name: "Ajena", kind: "physical", shipping: { price: "4,95" } })).id;
  const x = await a.nav.post(`${B}/${d.enBlanco}/apply`, { storeIds: [suya] });
  assert.equal(x.status, 422, x.texto);
  // Solo lectura: la ve, no la cambia ni la usa.
  const { cifrarClave } = await import("../dist/nucleo/criptografia.js");
  const alta = async (nombre, rol, tiendaId) => {
    const correo = `${nombre}-${Date.now().toString(36)}@ejemplo.es`;
    const usuario = (await e.raiz.query("INSERT INTO users (email, name, password_hash, email_verified_at) VALUES ($1,$2,$3, now()) RETURNING id", [correo, nombre, await cifrarClave("otra frase larga para entrar")])).rows[0].id;
    await e.raiz.query("INSERT INTO memberships (organization_id, user_id, role_id, store_id) VALUES ($1,$2,$3,$4)", [a.org, usuario, await rolDeSistema(e, rol), tiendaId]);
    return entrarComo(e, correo, "otra frase larga para entrar");
  };
  const lector = await alta("lector", "lector", null);
  assert.deepEqual([(await ok(lector.get(B))).canManage, (await lector.post(B, { name: "X", baseKey: "lujo-sereno" })).status, (await lector.post(`${B}/${d.enBlanco}/apply`, { storeIds: [d.una.id] })).status], [false, 403, 403]);
  // Quien administra una sola tienda: ve la biblioteca y la usa en la suya; no la cambia ni la pone en otra.
  const encargada = await alta("encargada", "administrador", d.otra.id);
  assert.equal((await ok(encargada.get(B))).canManage, false);
  for (const [metodo, ruta, cuerpo] of [["post", B, { name: "X", baseKey: "lujo-sereno" }], ["patch", `${B}/${d.enBlanco}`, { name: "Otra" }], ["post", `${B}/${d.enBlanco}/duplicate`, {}], ["borrar", `${B}/${d.enBlanco}`, undefined],
    ["post", `${B}/${d.enBlanco}/restore`, { version: 1 }], ["post", `${B}/${d.enBlanco}/versions`, { from: { storeId: d.otra.id, themeId: d.temaNorte } }]]) {
    const r = await encargada[metodo](ruta, cuerpo);
    assert.equal(r.status, 403, `${metodo} ${ruta} ${r.texto}`);
    assert.match(r.datos.detail, /quien llega a todas sus tiendas/);
  }
  const enLaSuya = await ok(encargada.post(`${B}/${d.enBlanco}/apply`, { storeIds: [d.otra.id] }));
  assert.deepEqual(enLaSuya.data.map((t) => [t.storeName, t.created, t.isActive]), [["Lino Norte", true, false]]);
  assert.equal((await encargada.post(`${B}/${d.enBlanco}/apply`, { storeIds: [d.una.id] })).status, 422);
  // Y solo ve los usos de su tienda.
  await ok(a.nav.post(`${B}/${d.enBlanco}/apply`, { storeIds: [d.una.id] }));
  assert.deepEqual((await ok(encargada.get(`${B}/${d.enBlanco}`))).usedIn.map((u) => u.storeName), ["Lino Norte"]);
  assert.deepEqual((await ok(a.nav.get(`${B}/${d.enBlanco}`))).usedIn.map((u) => u.storeName), ["Lino Sur", "Lino Norte"]);
  // Una tienda archivada no recibe plantillas.
  const vieja = await tienda("Lino Viejo", false);
  await ok(a.nav.post(vieja.T + "/archive"));
  assert.ok([409, 422].includes((await a.nav.post(`${B}/${d.enBlanco}/apply`, { storeIds: [vieja.id] })).status));
});
