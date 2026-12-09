// Las plantillas de la tienda son válidas y el motor sabe pintar todas sus secciones. Sin base de datos ni navegador.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { validarPlantilla } from "@zoco/template-core";

const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), "utf8");
const archivos = readdirSync(new URL("../plantillas/", import.meta.url)).filter((f) => f.endsWith(".json")).sort();
const plantillas = archivos.map((f) => [f.replace(".json", ""), JSON.parse(leer("../plantillas/" + f))]);
const conocidos = [...leer("../componentes/secciones/index.tsx").matchAll(/^\s+"?([a-z-]+)"?: \(s, c/gm)].map((m) => m[1]);
// Las ocho que ofrece la API (apps/api/src/diseno/temas.servicio.ts) tienen que existir aquí, y ninguna más.
const deLaApi = [...leer("../../api/src/diseno/temas.servicio.ts").matchAll(/^\s+"?([a-z-]+)"?: \{ nombre:/gm)].map((m) => m[1]).sort();

test("hay una plantilla por cada una de las que ofrece el panel, con su estilo y cargada en la tienda", () => {
  assert.equal(deLaApi.length, 8);
  assert.deepEqual(plantillas.map(([clave]) => clave), deLaApi);
  const raiz = leer("../app/layout.tsx"), cargador = leer("../lib/plantilla.ts");
  for (const [clave] of plantillas) {
    assert.ok(raiz.includes(`./plantillas/${clave}.css`), `estilo de ${clave}`);
    assert.ok(cargador.includes(`../plantillas/${clave}.json`), `${clave} cargada`);
    const css = leer(`../app/plantillas/${clave}.css`).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const regla of [...css.matchAll(/^\s*([^@}{\s][^{]*)\{/gm)].map((m) => m[1]))
      for (const selector of regla.split(",")) assert.ok(selector.trim().startsWith(`.p-${clave}`), `en ${clave}.css, «${selector.trim()}» no va dentro de su plantilla`);
  }
});

for (const [clave, p] of plantillas) {
  test(`«${p.metadata.name}» pasa el validador, tiene todas las páginas y el motor pinta todas sus secciones`, () => {
    const r = validarPlantilla(p);
    assert.deepEqual(r.errores, []);
    assert.equal(p.metadata.id, clave);
    const paginas = new Set(p.pages.map((x) => x.id));
    for (const id of ["inicio", "coleccion", "categoria", "producto", "cesta", "pago", "pedido", "aviso-legal", "privacidad"]) assert.ok(paginas.has(id), id);
    assert.deepEqual(p.pages.flatMap((x) => x.sections.map((s) => s.type)).filter((t) => !conocidos.includes(t)), []);
  });

  test(`los colores de «${p.metadata.name}» se leen bien`, () => {
    const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const c = p.designTokens.colors, e = p.theme.estilo ?? {};
    for (const [texto, fondo] of [["texto", "fondo"], ["texto", "superficie"], ["apagado", "fondo"], ["apagado", "superficie"], ["aviso", "fondo"], ["acento", "fondo"]])
      assert.ok(contraste(c[texto], c[fondo]) >= 4.5, `${texto} sobre ${fondo}: ${contraste(c[texto], c[fondo]).toFixed(2)}`);
    if (e["boton-fondo"]) assert.ok(contraste(e["boton-texto"] ?? c.superficie, e["boton-fondo"]) >= 4.5, "el texto de los botones sobre su fondo");
  });
}

test("todas las secciones que deja poner el constructor visual las sabe pintar la tienda, y las letras que deja elegir las sirve", () => {
  const ajustes = leer("../../api/src/diseno/ajustes.ts");
  const tipos = [...ajustes.matchAll(/\{ tipo: "([a-z-]+)"/g)].map((m) => m[1]);
  assert.equal(tipos.length, 12);
  assert.deepEqual(tipos.filter((t) => !conocidos.includes(t)), []);
  const deLaApi = JSON.parse(ajustes.match(/export const LETRAS = (\[[^\]]+\])/)[1]).sort();
  const bloque = leer("../lib/plantilla.ts").match(/const LETRAS: Record<string, string> = \{([\s\S]*?)\n\};/)[1];
  const servidas = [...bloque.matchAll(/(?:"([^"]+)"|([A-Za-z]+)): '/g)].map((m) => m[1] ?? m[2]).sort();
  assert.deepEqual(deLaApi, servidas);
});

test("la portada, los colores y las letras que la API dice de cada plantilla (de ahí parte el constructor visual) son los de su archivo", () => {
  const api = leer("../../api/src/diseno/temas.servicio.ts");
  for (const [clave, p] of plantillas) {
    const linea = api.split("\n").find((l) => new RegExp(`^\\s+"?${clave}"?: \\{ nombre:`).test(l));
    const dato = (campo) => { const m = new RegExp(`\\b${campo}: (?:"([^"]*)"|(\\d+))`).exec(linea); return m[1] ?? Number(m[2]); };
    const inicio = p.pages.find((x) => x.id === "inicio").sections;
    assert.deepEqual(inicio.map((x) => [x.id, x.type]), [["portada", "heroe"], ["presentacion", "intro"], ["categorias", "categorias"], ["destacados", "rejilla-productos"], ["promesa", "promesa"]], `la portada de ${clave}`);
    assert.deepEqual({ boton: dato("boton"), destacados: dato("destacados"), cantidad: dato("cantidad"), categorias: dato("categorias") },
      { boton: inicio[0].props.boton, destacados: inicio[3].props.titulo, cantidad: inicio[3].props.cantidad, categorias: inicio[2].props.cantidad }, `los textos de la portada de ${clave}`);
    assert.deepEqual({ fondo: dato("fondo"), texto: dato("texto"), acento: dato("acento"), titulos: dato("titulos"), letra: dato("letra") },
      { fondo: p.designTokens.colors.fondo, texto: p.designTokens.colors.texto, acento: p.designTokens.colors.acento, titulos: p.designTokens.fonts.headings, letra: p.designTokens.fonts.body }, `los colores y letras de ${clave}`);
    // Los botones de la plantilla, como los pinta la tienda (base.css): su color es el del texto si no dice otro; su letra, la de las tarjetas; en mayúsculas si no dice que no.
    const estilo = p.theme.estilo ?? {};
    assert.deepEqual({ fondo: dato("botonFondo"), texto: dato("botonTexto"), radio: dato("botonRadio"), mayusculas: /botonMayus: true/.test(linea) },
      { fondo: estilo["boton-fondo"] ?? p.designTokens.colors.texto, texto: estilo["boton-texto"] ?? p.designTokens.colors.superficie, radio: p.designTokens.radius?.boton ?? 0, mayusculas: (estilo["boton-mayus"] ?? "uppercase") === "uppercase" },
      `los botones de ${clave}`);
  }
  // El panel parte de esa misma portada (apps/admin/componentes/aspecto.ts): los mismos nombres de sección.
  const panel = leer("../../admin/componentes/aspecto.ts");
  for (const id of ["portada", "presentacion", "categorias", "destacados", "promesa"]) assert.ok(panel.includes(`"${id}"`), `el panel conoce la sección «${id}»`);
  // Los botones del constructor: lo que acepta la API es lo que sabe pintar la tienda, y el CSS usa las variables que la tienda pone.
  const ajustesDeLaApi = leer("../../api/src/diseno/ajustes.ts"), pinta = leer("../lib/plantilla.ts"), css = leer("../app/base.css");
  for (const forma of JSON.parse(ajustesDeLaApi.match(/FORMAS_DE_BOTON = (\[[^\]]+\])/)[1])) assert.match(pinta.match(/const ESQUINAS[^\n]+/)[0], new RegExp(`\\b${forma}: "`), `la tienda sabe pintar las esquinas «${forma}»`);
  assert.deepEqual(JSON.parse(ajustesDeLaApi.match(/ESTILOS_DE_BOTON = (\[[^\]]+\])/)[1]), ["relleno", "borde"]);
  for (const variable of ["--radio-boton", "--boton-borde", "--boton-fondo", "--boton-texto", "--boton-linea", "--boton-mayus", "--boton-contorno"]) {
    assert.ok(pinta.includes(`v["${variable}"]`), `la tienda pone ${variable}`);
    assert.ok(css.includes(`var(${variable}`), `el CSS usa ${variable}`);
  }
  assert.match(css, /\[data-botones=borde\] \.boton:not\(\.claro\):not\(:disabled\)/, "los botones apagados no cambian con «solo borde»");
  assert.match(leer("../app/[tienda]/layout.tsx"), /data-botones=\{botonesConBorde\(/);
  // Las animaciones: la API, la tienda y el panel conocen las mismas, en el mismo orden (la primera de cada zona es la de costumbre),
  // y el CSS sabe hacer cada una. Todo lo que se mueve va dentro de «si no se ha pedido menos movimiento».
  const lista = (texto, zona) => [...texto.match(new RegExp(`\\b${zona}: \\[([^\\]]+)\\]`))[1].matchAll(/"([a-z-]+)"(?=[,\s]*(?:\{|"|$|,))|valor: "([a-z-]+)"/g)].map((m) => m[2] ?? m[1]);
  const bloque = (texto) => texto.slice(texto.indexOf("export const ANIMACIONES = {"), texto.indexOf("} as const;", texto.indexOf("export const ANIMACIONES = {")));
  const deApi = bloque(ajustesDeLaApi), deTienda = bloque(pinta), dePanel = bloque(panel);
  for (const zona of ["botones", "fotos", "secciones", "cesta"]) {
    const valores = lista(deApi, zona);
    assert.ok(valores.length >= 2, `la zona «${zona}» tiene opciones`);
    assert.deepEqual(lista(deTienda, zona), valores, `la tienda conoce las animaciones de «${zona}» que acepta la API`);
    assert.deepEqual(lista(dePanel, zona), valores, `el panel ofrece las animaciones de «${zona}» que acepta la API`);
    if (zona !== "cesta") for (const v of valores.filter((x) => x !== "ninguna")) assert.ok(css.includes(`[data-anim-${zona}=${v}]`), `el CSS sabe hacer «${v}» en «${zona}»`);
  }
  const quieto = css.replace(/@media \(prefers-reduced-motion:no-preference\)\{[\s\S]*?\n\}\n/g, "");
  assert.ok(!/animation:|transition:[^;}]*transform/.test(quieto.slice(quieto.indexOf("Lo que se mueve"), quieto.indexOf("Vista previa de una tienda sin publicar"))), "fuera de «sin menos movimiento» no queda ninguna animación de las elegibles");
  for (const pieza of ["data-anim-botones={anima.botones}", "data-anim-fotos={anima.fotos}", "data-anim-secciones={anima.secciones}", "<Movimiento ", "<CestaAlLado "]) assert.ok(leer("../app/[tienda]/layout.tsx").includes(pieza), `la página lleva ${pieza}`);
  const letrasDelPanel = JSON.parse(panel.match(/export const LETRAS = (\[[^\]]+\])/)[1]).sort();
  assert.deepEqual(letrasDelPanel, JSON.parse(leer("../../api/src/diseno/ajustes.ts").match(/export const LETRAS = (\[[^\]]+\])/)[1]).sort());
});

test("solo el panel puede meter la tienda en un marco, y solo por la dirección del constructor visual", () => {
  const proxy = leer("../proxy.ts"), config = leer("../next.config.mjs");
  assert.ok(!/X-Frame-Options/.test(config), "quién enmarca se decide en cada petición, no al compilar");
  assert.match(proxy, /frame-ancestors 'self' \$\{origen\}/);
  assert.match(proxy, /frame-ancestors 'self'"\); r\.headers\.set\("X-Frame-Options", "SAMEORIGIN"\)/);
  assert.match(proxy, /cabeceras\.delete\("x-zoco-constructor"\)/, "la cabecera del constructor no se acepta de fuera");
});

test("con el enlace de vista previa se puede ver un tema guardado; sin el enlace, el tema pedido no viaja a la API", () => {
  const ruta = leer("../app/[tienda]/vista/[clave]/route.ts"), api = leer("../lib/api.ts"), marco = leer("../app/[tienda]/layout.tsx");
  // El enlace guarda el tema pedido solo si tiene forma de identificador, y lo borra cuando se abre sin él.
  assert.match(ruta, /if \(tema && ES_UUID\.test\(tema\)\) r\.cookies\.set\(cookieDeTema, tema\.toLowerCase\(\), \{ httpOnly: true/);
  assert.match(ruta, /else r\.cookies\.set\(cookieDeTema, "", \{[^}]*maxAge: 0 \}\)/);
  // La vuelta a la portada no lleva servidor: detrás de Caddy, la dirección de la petición es la de dentro (localhost).
  assert.match(ruta, /headers: \{ Location: `\/\$\{tienda\}` \}/);
  assert.doesNotMatch(ruta, /NextResponse\.redirect|new URL\(`\/\$\{tienda\}`/, "el enlace de vista previa no puede redirigir a una dirección completa");
  // A la API solo se le pide otro tema cuando hay clave de vista previa: el público no puede pedirlo.
  assert.match(api, /const tema = vista && tienda \? await temaDeVista\(tienda\) : null;\s*if \(tema\) cabeceras\["x-zoco-tema"\] = tema;/);
  // Y la tienda avisa arriba de qué tema se está viendo.
  assert.match(marco, /t\.theme\?\.previewing\s*\? u\("Así se vería la tienda con el tema «\{tema\}»/);
});

// ───────────── Las visitas ─────────────
test("cada página avisa de que se ha visto, sin cookies ni nada guardado en el navegador, y la vista previa no cuenta", () => {
  const aviso = leer("../componentes/cliente/Visita.tsx"), ruta = leer("../app/[tienda]/visita/route.ts"), paginas = leer("../componentes/secciones/index.tsx"), ficha = leer("../componentes/secciones/Producto.tsx");
  // Todas las páginas pasan por «Pagina», que pone el aviso; la del producto lo pone ella, con su producto. En la vista previa, ninguna.
  assert.match(paginas, /\{c\.t\.preview \|\| id === "producto" \? null : <Visita base=\{c\.base\} clase=\{CLASE_DE_VISITA\[id\] \?\? "otra"\} \/>\}/);
  assert.match(ficha, /\{c\.t\.preview \? null : <Visita base=\{c\.base\} clase="producto" producto=\{p\.id\} \/>\}/);
  // El aviso no lee ni escribe nada del navegador: ni cookies ni almacenes. Y de dónde se viene solo cuenta si es otra web.
  for (const prohibido of ["document.cookie", "localStorage", "sessionStorage", "indexedDB"]) assert.ok(!aviso.includes(prohibido), "el aviso de visita no puede tocar " + prohibido);
  assert.match(aviso, /new URL\(document\.referrer\)\.host !== window\.location\.host/);
  // Las clases de página que manda la tienda son las que conoce la API, y la ruta responde siempre lo mismo.
  const deLaApi = JSON.parse(leer("../../api/src/analitica/visitas.servicio.ts").match(/export const CLASES_DE_PAGINA = (\[[^\]]+\])/)[1]);
  assert.deepEqual(JSON.parse(ruta.match(/const CLASES = new Set\((\[[^\]]+\])\)/)[1]).sort(), [...deLaApi].sort());
  for (const clase of Object.values(JSON.parse(paginas.match(/const CLASE_DE_VISITA: Record<string, string> = (\{[^}]+\})/)[1].replace(/([{,]\s*)([a-z]+):/g, '$1"$2":')))) assert.ok(deLaApi.includes(clase), clase);
  assert.equal(ruta.split("return nada()").length - 1, 4, "la ruta no dice si ha contado o no");
  // Lo que la API necesita para no contar dos veces (y que no guarda) viaja en cabeceras propias; la petición de no seguir, también.
  const api = leer("../lib/api.ts");
  for (const cabecera of ["x-zoco-navegador", "x-zoco-no-seguir"]) assert.ok(api.includes(cabecera), "falta pasar " + cabecera);
});

// ───────────── Los textos fijos y los idiomas ─────────────
test("la lista de textos fijos de la tienda está al día (se rehace con «node scripts/textos-fijos.mjs»)", async () => {
  const { execFileSync } = await import("node:child_process");
  assert.match(execFileSync("node", [new URL("../../../scripts/textos-fijos.mjs", import.meta.url).pathname, "--comprobar"], { encoding: "utf8" }), /está al día/);
});

test("ninguna pieza del navegador usa los textos del servidor, y todas las que traducen piden su traductor", () => {
  const { readdirSync: dir } = { readdirSync };
  const piezas = dir(new URL("../componentes/cliente/", import.meta.url)).filter((f) => f.endsWith(".tsx") && f !== "textos.tsx");
  for (const f of piezas) {
    const fuente = leer("../componentes/cliente/" + f);
    assert.doesNotMatch(fuente, /lib\/textos"/, `${f} se pinta en el navegador: tiene que usar useU() y useFormato(), no lib/textos`);
    if (/(?<![\w.])u\("/.test(fuente)) assert.match(fuente, /const u = useU\(\)/, `${f} traduce textos pero no pide su traductor con useU()`);
    assert.doesNotMatch(fuente, /lib\/formato"/, `${f} tiene que dar formato con useFormato(), que sabe en qué idioma se ve la tienda`);
  }
});

test("los idiomas de la dirección, los del cambio de idioma y los de los formatos son los mismos que conoce la API", () => {
  const deLaApi = [...leer("../../api/src/traducciones/textos.ts").matchAll(/^\s+"?([a-z]{2}(?:-[A-Z]{2})?)"?: \{ nombre:/gm)].map((m) => m[1]).sort();
  const deLaDireccion = /const IDIOMAS = "([^"]+)"/.exec(leer("../proxy.ts"))[1].split("|").sort();
  const delCambio = [.../export const IDIOMAS: Record<string, string> = \{([^}]+)\}/.exec(leer("../lib/marcar.ts"))[1].matchAll(/"?([a-z]{2}(?:-[A-Z]{2})?)"?: "/g)].map((m) => m[1]).sort();
  const deLosFormatos = [.../const REGION: Record<string, string> = \{([^}]+)\}/.exec(leer("../lib/formato.ts"))[1].matchAll(/"?([a-z]{2}(?:-[A-Z]{2})?)"?: "/g)].map((m) => m[1]).sort();
  assert.equal(deLaApi.length, 9);
  assert.deepEqual(deLaDireccion, deLaApi); assert.deepEqual(delCambio, deLaApi); assert.deepEqual(deLosFormatos, deLaApi);
  // Ningún código de idioma se confunde con una página de la tienda.
  const paginas = readdirSync(new URL("../app/[tienda]/", import.meta.url));
  for (const idioma of deLaApi) assert.ok(!paginas.includes(idioma), `«${idioma}» es también una página`);
});
