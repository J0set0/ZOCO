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
  assert.equal(tipos.length, 8);
  assert.deepEqual(tipos.filter((t) => !conocidos.includes(t)), []);
  const deLaApi = JSON.parse(ajustes.match(/export const LETRAS = (\[[^\]]+\])/)[1]).sort();
  const bloque = leer("../lib/plantilla.ts").match(/const LETRAS: Record<string, string> = \{([\s\S]*?)\n\};/)[1];
  const servidas = [...bloque.matchAll(/(?:"([^"]+)"|([A-Za-z]+)): '/g)].map((m) => m[1] ?? m[2]).sort();
  assert.deepEqual(deLaApi, servidas);
});
