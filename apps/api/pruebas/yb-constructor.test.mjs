// El constructor visual por dentro: las secciones de la portada, sus textos y fotos, colores y letras, guardados como borrador que
// ve la vista previa y no el público, y que luego se publica o se descarta. API real, PostgreSQL y Redis.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { arrancar, Navegador, organizacionConPropietario } from "./_ayuda.mjs";

let e, a, b, anonimo;
const d = {};
const crear = async (nav, ruta, cuerpo) => { const r = await nav.post(ruta, cuerpo); assert.equal(r.status, 201, ruta + " " + r.texto); return r.datos; };
const ok = async (peticion) => { const r = await peticion; assert.ok(r.status < 300, r.texto); return r.datos; };
const png = (ancho, alto) => { const x = Buffer.alloc(2033, 7); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(x, 0); x.writeUInt32BE(ancho, 16); x.writeUInt32BE(alto, 20); return x; };
const subir = async (nombre) => { const x = await crear(a.nav, d.T + "/assets", { name: nombre, kind: "image", byteSize: 2033 }); assert.equal((await a.nav.subir(x.upload.url, png(1600, 900), "image/png")).status, 200); return x.id; };
const publico = () => anonimo.get(`/storefront/${d.tienda}`).then((r) => r.datos.theme);

/** Una portada hecha con el constructor: la de siempre, reordenada, con un apartado de taller, un anuncio y preguntas. */
const portada = (taller, anuncio) => [
  { id: "portada", tipo: "heroe", visible: true, props: { titular: "Lino que respira", boton: "Ver camisas", lado: "izquierda" } },
  { id: "taller", tipo: "texto-y-foto", visible: true, props: { titulo: "Nuestro taller", texto: "Cosemos cada camisa en Sevilla.\n\nSin prisas.", foto: taller, lado: "derecha", boton: "Conócenos", enlace: "/pagina/sobre-nosotros" } },
  { id: "verano", tipo: "banner", visible: true, props: { titulo: "Colección de verano", foto: anuncio, boton: "Verla", enlace: "/coleccion/camisas" } },
  { id: "camisas", tipo: "rejilla-productos", visible: true, props: { titulo: "Camisas", cantidad: 8, categoria: "camisas" } },
  { id: "dudas", tipo: "preguntas", visible: true, props: { titulo: "Preguntas", lista: [{ pregunta: "¿Encoge al lavar?", respuesta: "Muy poco: lávala en frío." }] } },
  { id: "intro", tipo: "intro", visible: false, props: { texto: "" } },
];

before(async () => {
  e = await arrancar();
  a = await organizacionConPropietario(e, "Lino Sur");
  b = await organizacionConPropietario(e, "Otra");
  anonimo = new Navegador(e.base);
  d.tienda = (await crear(a.nav, "/stores", { name: "Lino Sur", kind: "physical", shipping: { price: "4,95" } })).id;
  d.T = `/stores/${d.tienda}`;
  const c = await crear(a.nav, d.T + "/categories", { name: "Camisas" });
  const p = await crear(a.nav, d.T + "/products", { title: "Camisa de lino", categoryIds: [c.id], variant: { sku: "CAM-1", trackInventory: false, price: { amount: "59" } } });
  await ok(a.nav.patch(`${d.T}/products/${p.id}`, { status: "active" }));
  const transferencia = (await a.nav.get(d.T + "/payment-methods")).datos.data.find((f) => f.provider === "transferencia");
  await ok(a.nav.patch(`${d.T}/payment-methods/${transferencia.id}`, { isEnabled: true }));
  await ok(a.nav.patch("/organizations/current", { billing: { legalName: "Lino Sur, S. L.", taxId: "B12345674", line1: "Calle Real, 1", postalCode: "41001", city: "Sevilla", country: "ES" } }));
  await ok(a.nav.patch(d.T + "/settings", { branding: { supportEmail: "hola@linosur.es" } }));
  await ok(a.nav.post(d.T + "/publish"));
  d.tema = await crear(a.nav, d.T + "/themes", { templateKey: "lujo-sereno" });
  await ok(a.nav.post(`${d.T}/themes/${d.tema.id}/activate`));
  d.taller = await subir("taller.png"); d.anuncio = await subir("verano.png");
});
after(() => e?.cerrar());

test("el borrador se comprueba entero: tipos, textos, botones, fotos, categorías, colores y letras", async () => {
  const B = `${d.T}/themes/${d.tema.id}/draft`;
  let r = await a.nav.put(B, { inicio: [{ id: "x", tipo: "carrusel", props: {} }] });
  assert.equal(r.status, 422);
  r = await a.nav.put(B, { inicio: [
    { id: "a", tipo: "texto-y-foto", props: { titulo: " ", texto: "Hola", boton: "Ver" } },
    { id: "b", tipo: "banner", props: { titulo: "Rebajas", foto: "00000000-0000-4000-8000-000000000000", boton: "Ver", enlace: "javascript:alert(1)" } },
    { id: "c", tipo: "preguntas", props: { lista: [] } },
    { id: "d", tipo: "rejilla-productos", props: { cantidad: 40 } },
  ] });
  assert.equal(r.status, 422);
  const errores = Object.fromEntries(r.datos.errors.map((x) => [x.field, x.message]));
  assert.equal(errores["inicio.0.props.titulo"], "Escribe el título");
  assert.equal(errores["inicio.0.props.enlace"], "El botón necesita su texto y adónde lleva");
  assert.equal(errores["inicio.1.props.enlace"], "Tiene que empezar por https:// o ser una dirección de la tienda que empiece por /");
  assert.equal(errores["inicio.2.props.lista"], "Escribe al menos una pregunta");
  assert.equal(errores["inicio.3.props.cantidad"], "Como mucho 12");
  r = await a.nav.put(B, { inicio: [{ id: "a", tipo: "intro", props: {} }, { id: "a", tipo: "promesa", props: {} }] });
  assert.equal(r.datos.errors[0].message, "Hay dos secciones con el mismo identificador");
  // Lo que se comprueba con la tienda: fotos suyas, categorías suyas, y colores que se lean.
  const ajena = (await crear(b.nav, "/stores", { name: "Otra", kind: "physical", shipping: { price: "1" } })).id;
  const fotoAjena = await (async () => { const x = await crear(b.nav, `/stores/${ajena}/assets`, { name: "x.png", kind: "image", byteSize: 2033 }); await b.nav.subir(x.upload.url, png(10, 10), "image/png"); return x.id; })();
  r = await a.nav.put(B, { inicio: [{ id: "a", tipo: "banner", props: { titulo: "Rebajas", foto: fotoAjena } }, { id: "b", tipo: "rejilla-productos", props: { categoria: "no-existe" } }],
    colores: { fondo: "#FFFFFF", texto: "#EEEEEE" }, letras: { titulos: "Comic Sans" } });
  assert.equal(r.status, 422);
  assert.deepEqual(r.datos.errors.map((x) => x.field).sort(), ["letras.titulos"]);
  r = await a.nav.put(B, { inicio: [{ id: "a", tipo: "banner", props: { titulo: "Rebajas", foto: fotoAjena } }, { id: "b", tipo: "rejilla-productos", props: { categoria: "no-existe" } }], colores: { fondo: "#FFFFFF", texto: "#EEEEEE" } });
  assert.deepEqual(Object.fromEntries(r.datos.errors.map((x) => [x.field, x.message])), {
    "colores.texto": "El texto no se lee bien sobre ese fondo: elige colores más distintos",
    "inicio.0.props.foto": "Esa foto no existe en esta tienda o todavía no ha terminado de subir",
    "inicio.1.props.categoria": "Esa categoría no existe en esta tienda",
  });
  r = await a.nav.put(B, { colores: { fondo: "#1B1B1B" } });
  assert.equal(r.datos.errors[0].message, "Elige el color del fondo y el del texto juntos, para que siempre se lea");
  assert.equal((await b.nav.put(B, { inicio: [] })).status, 404, "otra organización no lo ve");
});

test("los botones: esquinas, relleno o solo borde, grosor, colores y mayúsculas; lo que no se leería no se guarda", async () => {
  const B = `${d.T}/themes/${d.tema.id}/draft`, campos = (r) => Object.fromEntries(r.datos.errors.map((x) => [x.field, x.message]));
  // Lo que no tiene la forma debida se dice en su campo.
  let r = await a.nav.put(B, { botones: { forma: "estrella", estilo: "degradado", grosor: 7, fondo: "verde", borde: "#12", mayusculas: "si", sombra: true } });
  assert.equal(r.status, 422, r.texto);
  assert.deepEqual(Object.keys(campos(r)).sort(), ["botones", "botones.borde", "botones.estilo", "botones.fondo", "botones.forma", "botones.grosor", "botones.mayusculas"]);
  // El color del botón y el de su letra van juntos, y tienen que leerse.
  r = await a.nav.put(B, { botones: { fondo: "#1F5C4A" } });
  assert.deepEqual(campos(r), { "botones.texto": "Elige el color del botón y el de su letra juntos, para que siempre se lea" });
  r = await a.nav.put(B, { botones: { fondo: "#F2E9C8", texto: "#FFFFFF" } });
  assert.deepEqual(campos(r), { "botones.texto": "La letra no se lee bien sobre ese color de botón: elige colores más distintos" });
  // Solo con borde, el botón se pinta con su color sobre el fondo de la tienda: tiene que distinguirse. Vale para el color elegido…
  const noSeDistingue = { "botones.estilo": "Con solo borde, el botón no se distingue bien del fondo de la tienda: cambia su color o déjalo relleno" };
  r = await a.nav.put(B, { botones: { estilo: "borde", fondo: "#F2E9C8", texto: "#111111" } });
  assert.deepEqual(campos(r), noSeDistingue);
  // …y para el de la plantilla (casi negro en «Lujo sereno») cuando la tienda ha puesto un fondo oscuro.
  r = await a.nav.put(B, { botones: { estilo: "borde" }, colores: { fondo: "#1E1B18", texto: "#F4EFE8" } });
  assert.deepEqual(campos(r), noSeDistingue);
  assert.equal((await a.nav.put(B, { botones: { estilo: "borde" } })).status, 200, "con el fondo claro de la plantilla sí se distingue");
  assert.equal((await a.nav.put(B, { botones: { estilo: "borde", fondo: "#F2E9C8", texto: "#111111" }, colores: { fondo: "#1E1B18", texto: "#F4EFE8" } })).status, 200, "un botón claro sobre un fondo oscuro, también");

  // Lo bien puesto se guarda limpio: los colores en mayúsculas y sin lo que se deja «como en la plantilla».
  const tema = await ok(a.nav.put(B, { botones: { forma: "pildora", estilo: "borde", grosor: 2, fondo: "#1f5c4a", texto: "#ffffff", borde: "#8a5a3b", mayusculas: false } }));
  assert.deepEqual(tema.draftTokens.botones, { forma: "pildora", estilo: "borde", grosor: 2, fondo: "#1F5C4A", texto: "#FFFFFF", borde: "#8A5A3B", mayusculas: false });
  assert.deepEqual((await ok(a.nav.put(B, { botones: { forma: "redondeadas", estilo: null, grosor: null, fondo: null, texto: null, borde: null, mayusculas: null } }))).draftTokens.botones, { forma: "redondeadas" });
  assert.equal((await ok(a.nav.put(B, { botones: { forma: null, mayusculas: null } }))).draftTokens.botones, undefined, "todo como en la plantilla: no se guarda nada");
  // El panel sabe cómo son los botones de cada plantilla, para enseñarlos marcados.
  const plantillas = (await a.nav.get("/templates")).datos.data;
  assert.deepEqual(plantillas.find((x) => x.key === "lujo-sereno").style.boton, { fondo: "#221E1A", texto: "#FBF8F3", radio: 0, mayusculas: true });
  assert.deepEqual(plantillas.find((x) => x.key === "belleza").style.boton, { fondo: "#2B2420", texto: "#FFFFFF", radio: 64, mayusculas: false });
});

test("las animaciones se eligen zona por zona; solo se guarda lo que se sale de lo de costumbre", async () => {
  const B = `${d.T}/themes/${d.tema.id}/draft`;
  let r = await a.nav.put(B, { animaciones: { botones: "girar", fotos: "explotar", secciones: 3, cesta: "volar", cabecera: "subir" } });
  assert.equal(r.status, 422, r.texto);
  assert.deepEqual(r.datos.errors.map((x) => x.field).sort(), ["animaciones", "animaciones.botones", "animaciones.cesta", "animaciones.fotos", "animaciones.secciones"]);
  assert.equal(r.datos.errors.find((x) => x.field === "animaciones.botones").message, "Esa animación de los botones no existe");
  // Todo lo que se puede elegir en cada zona se acepta.
  for (const [zona, valores] of Object.entries({ botones: ["ninguna", "elevar", "crecer", "brillo"], fotos: ["acercar", "ninguna"], secciones: ["ninguna", "aparecer", "subir"], cesta: ["las-dos", "salto", "deslizante", "ninguna"] }))
    for (const [n, valor] of valores.entries()) {
      const guardado = (await ok(a.nav.put(B, { animaciones: { [zona]: valor } }))).draftTokens.animaciones;
      assert.deepEqual(guardado, n === 0 ? undefined : { [zona]: valor }, `${zona}: ${valor} (la primera es la de costumbre y no se guarda)`);
    }
  const tema = await ok(a.nav.put(B, { animaciones: { botones: "elevar", fotos: "acercar", secciones: "subir", cesta: null } }));
  assert.deepEqual(tema.draftTokens.animaciones, { botones: "elevar", secciones: "subir" });
});

test("el espaciado amplio, el producto recomendado y las secciones que se tocan (comparador, visor y test) se guardan y se comprueban", async () => {
  const B = `${d.T}/themes/${d.tema.id}/draft`;
  // El espaciado: solo «normal» o «amplio», y solo se guarda el que se sale de lo de costumbre.
  let r = await a.nav.put(B, { espaciado: "enorme" });
  assert.equal(r.status, 422, r.texto);
  assert.equal(r.datos.errors.find((x) => x.field === "espaciado").message, "Elige el espaciado normal o el amplio");
  assert.equal((await ok(a.nav.put(B, { espaciado: "normal" }))).draftTokens.espaciado, undefined);
  assert.equal((await ok(a.nav.put(B, { espaciado: "amplio" }))).draftTokens.espaciado, "amplio");

  const comparador = { id: "comparar", tipo: "comparador", visible: true, props: { titulo: "Compara", columnas: ["Básica", "Completa", "Total"], destacada: 2, etiqueta: "Recomendada",
    filas: [{ nombre: "Camisa", valores: [true, true, true] }, { nombre: "Arreglos", valores: [false, true, true] }], boton: "Elegir", enlace: "/coleccion" } };
  const visor = (foto) => ({ id: "por-dentro", tipo: "visor", visible: true, props: { titulo: "Por dentro", pestanas: [{ nombre: "Tela", texto: "Lino **lavado**.", foto }, { nombre: "Costura", titulo: "Cosida a mano", texto: "Sin prisas." }] } });
  const prueba = { id: "cual", tipo: "test", visible: true, props: { titulo: "¿Cuál te va?", preguntas: [{ pregunta: "¿Para diario?", respuestas: [{ texto: "Sí", resultado: 1 }, { texto: "No", resultado: 2 }] }],
    resultados: [{ nombre: "Básica", texto: "La de todos los días." }, { nombre: "Completa", texto: "Para ocasiones.", boton: "Verla", enlace: "/coleccion" }] } };
  const rejilla = { id: "tres", tipo: "rejilla-productos", visible: true, props: { titulo: "Tres", cantidad: 3, recomendado: 2, etiqueta: "Recomendada" } };

  // Lo que no vale, con su campo.
  const mal = async (seccion, campo) => { const x = await a.nav.put(B, { inicio: [seccion] }); assert.equal(x.status, 422, JSON.stringify(seccion.props).slice(0, 80)); assert.ok(x.datos.errors.some((y) => y.field.startsWith(campo)), `${campo}: ${x.texto}`); };
  await mal({ ...comparador, props: { ...comparador.props, columnas: ["Sola"] } }, "inicio.0.props");
  await mal({ ...comparador, props: { ...comparador.props, filas: [{ nombre: "Camisa", valores: [true, false] }] } }, "inicio.0.props.filas");
  await mal({ ...comparador, props: { ...comparador.props, destacada: 4 } }, "inicio.0.props.destacada");
  await mal({ ...comparador, props: { ...comparador.props, enlace: null } }, "inicio.0.props.enlace");
  await mal({ ...visor(null), props: { pestanas: [{ nombre: "Sola", texto: "Una." }] } }, "inicio.0.props.pestanas");
  await mal({ ...prueba, props: { ...prueba.props, preguntas: [{ pregunta: "¿Cuál?", respuestas: [{ texto: "Esta", resultado: 1 }, { texto: "La otra", resultado: 3 }] }] } }, "inicio.0.props.preguntas");
  await mal({ ...rejilla, props: { ...rejilla.props, recomendado: 13 } }, "inicio.0.props.recomendado");
  // La foto de una pestaña tiene que ser de esta tienda, como cualquier otra.
  r = await a.nav.put(B, { inicio: [visor("11111111-1111-4111-8111-111111111111")] });
  assert.equal(r.status, 422, r.texto);
  assert.equal(r.datos.errors[0].field, "inicio.0.props.pestanas.0.foto");

  // Lo que vale se guarda tal cual, y la vista previa lo enseña con la foto de la pestaña.
  // Las cifras: de dos a cuatro números enteros, cada uno con su rótulo.
  const cifras = { id: "cifras", tipo: "cifras", visible: true, props: { titulo: "En cifras", lista: [{ numero: 8, texto: "módulos" }, { numero: 1000, texto: "movimientos" }] } };
  await mal({ ...cifras, props: { lista: [{ numero: 8, texto: "módulos" }] } }, "inicio.0.props.lista");
  await mal({ ...cifras, props: { lista: [{ numero: 8.5, texto: "módulos" }, { numero: 2, texto: "ediciones" }] } }, "inicio.0.props.lista.0.numero");
  await mal({ ...cifras, props: { lista: [{ numero: 8, texto: "" }, { numero: 2, texto: "ediciones" }] } }, "inicio.0.props.lista.0.texto");
  const tema = await ok(a.nav.put(B, { espaciado: "amplio", inicio: [rejilla, comparador, visor(d.taller), prueba, cifras] }));
  assert.deepEqual(tema.draftTokens.inicio.map((x) => x.tipo), ["rejilla-productos", "comparador", "visor", "test", "cifras"]);
  assert.deepEqual(tema.draftTokens.inicio[0].props, { titulo: "Tres", cantidad: 3, recomendado: 2, etiqueta: "Recomendada" });
  assert.deepEqual(tema.draftTokens.inicio[1].props.filas[1], { nombre: "Arreglos", valores: [false, true, true] });
  assert.equal(tema.draftTokens.inicio[2].props.pestanas[0].foto, d.taller);
  assert.equal(tema.draftTokens.inicio[3].props.resultados[1].enlace, "/coleccion");
  const enlace = await crear(a.nav, d.T + "/preview-links", {});
  const vista = (await new Navegador(e.base).get(`/storefront/${d.tienda}`, { cabeceras: { "x-zoco-vista": enlace.url.split("/vista/")[1] } })).datos.theme;
  assert.equal(vista.tokens.espaciado, "amplio");
  assert.ok(vista.images.all[d.taller], "la foto de la pestaña del visor viaja con el tema");
});

test("guardar un borrador no cambia lo que ve el público; la vista previa sí lo enseña, con sus fotos", async () => {
  const antes = await publico();
  // Con un fondo oscuro, ningún color de acento se lee a la vez sobre el fondo y con letra blanca encima: se avisa.
  const oscuro = await a.nav.put(`${d.T}/themes/${d.tema.id}/draft`, { colores: { fondo: "#1E1B18", texto: "#F4EFE8" }, acento: "#2F6B4F" });
  assert.deepEqual(oscuro.datos.errors, [{ field: "acento", message: "Ese color no se lee bien sobre el fondo elegido" }]);
  const tema = await ok(a.nav.put(`${d.T}/themes/${d.tema.id}/draft`, { inicio: portada(d.taller, d.anuncio), colores: { fondo: "#FBF7F0", texto: "#1F1A15" }, letras: { titulos: "DM Serif Display", texto: "DM Sans" }, acento: "#2F6B4F" }));
  assert.ok(tema.draftUpdatedAt);
  assert.deepEqual(tema.draftTokens.inicio.map((x) => [x.id, x.tipo, x.visible]), [["portada", "heroe", true], ["taller", "texto-y-foto", true], ["verano", "banner", true], ["camisas", "rejilla-productos", true], ["dudas", "preguntas", true], ["intro", "intro", false]]);
  assert.deepEqual(tema.draftTokens.inicio[5].props, {}, "un texto en blanco no se guarda: la sección pone el suyo");
  assert.deepEqual(await publico(), antes, "el público sigue viendo lo publicado");
  assert.equal((await anonimo.get(`/storefront/${d.tienda}/images/${d.taller}`)).status, 404, "una foto del borrador no es pública");
  // La vista previa (el enlace que se comparte o el que usa el constructor) enseña el borrador y sus fotos.
  const enlace = await crear(a.nav, d.T + "/preview-links", {});
  const vista = new Navegador(e.base);
  const clave = enlace.url.split("/vista/")[1];
  const v = (await vista.get(`/storefront/${d.tienda}`, { cabeceras: { "x-zoco-vista": clave } })).datos.theme;
  assert.equal(v.draft, true);
  assert.equal(v.tokens.inicio.length, 6);
  assert.deepEqual(Object.keys(v.images.all).sort(), [d.anuncio, d.taller].sort());
  assert.equal((await vista.get(`/storefront/${d.tienda}/images/${d.taller}`, { cabeceras: { "x-zoco-vista": clave } })).status, 200);
  // Mientras una foto se usa en el borrador, no se puede borrar.
  const r = await a.nav.borrar(`${d.T}/assets/${d.taller}`);
  assert.deepEqual([r.status, r.datos.title], [409, "Esta foto se está usando"]);
});

test("publicar pasa el borrador al público y lo vacía; descartar lo tira sin tocar lo publicado", async () => {
  const P = `${d.T}/themes/${d.tema.id}/draft`;
  const publicado = await ok(a.nav.post(P + "/publish"));
  assert.deepEqual([publicado.draftTokens, publicado.draftUpdatedAt, publicado.designTokens.inicio.length], [null, null, 6]);
  const t = await publico();
  assert.deepEqual([t.tokens.colores, t.tokens.letras, t.tokens.acento, t.draft], [{ fondo: "#FBF7F0", texto: "#1F1A15" }, { titulos: "DM Serif Display", texto: "DM Sans" }, "#2F6B4F", false]);
  assert.equal((await anonimo.get(`/storefront/${d.tienda}/images/${d.taller}`)).status, 200, "ahora la foto del taller es pública");
  assert.equal((await a.nav.post(P + "/publish")).status, 409, "sin borrador no hay nada que publicar");
  // El formulario de siempre del apartado Aspecto devuelve lo del constructor tal cual: se puede volver a guardar.
  const vuelta = await ok(a.nav.patch(`${d.T}/themes/${d.tema.id}`, { designTokens: { ...publicado.designTokens, intro: "Camisas de lino cosidas en Sevilla." } }));
  assert.deepEqual([vuelta.designTokens.inicio.length, vuelta.designTokens.intro], [6, "Camisas de lino cosidas en Sevilla."]);
  const sucesos = await e.raiz.query("SELECT count(*)::int AS n FROM domain_events WHERE store_id = $1 AND type = 'theme.published'", [d.tienda]);
  assert.equal(sucesos.rows[0].n, 1);
  // Un borrador nuevo que se descarta: lo publicado sigue igual.
  await ok(a.nav.put(P, { inicio: [{ id: "solo", tipo: "promesa", visible: true, props: {} }] }));
  const tirado = await ok(a.nav.borrar(P));
  assert.deepEqual([tirado.draftTokens, (await publico()).tokens.inicio.length], [null, 6]);
  const registro = (await ok(a.nav.get("/audit-logs?limit=50"))).data.map((x) => x.action);
  assert.ok(registro.includes("tema.publicar") && registro.includes("tema.descartar_borrador"));
});

test("si entre guardar y publicar se borra la categoría de una sección, publicar lo dice y no publica nada", async () => {
  const c = await crear(a.nav, d.T + "/categories", { name: "Pantalones" });
  await ok(a.nav.put(`${d.T}/themes/${d.tema.id}/draft`, { inicio: [{ id: "p", tipo: "rejilla-productos", visible: true, props: { categoria: "pantalones" } }] }));
  assert.equal((await a.nav.borrar(`${d.T}/categories/${c.id}`)).status, 204);
  const r = await a.nav.post(`${d.T}/themes/${d.tema.id}/draft/publish`);
  assert.deepEqual([r.status, r.datos.errors?.[0]?.message], [422, "Esa categoría no existe en esta tienda"]);
  assert.equal((await publico()).tokens.inicio.length, 6);
  await ok(a.nav.borrar(`${d.T}/themes/${d.tema.id}/draft`));
});
