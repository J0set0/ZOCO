// La plantilla de la tienda es válida y el motor sabe pintar todas sus secciones. Sin base de datos ni navegador.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validarPlantilla } from "@zoco/template-core";

const plantilla = JSON.parse(readFileSync(new URL("../plantillas/lujo-sereno.json", import.meta.url), "utf8"));
const catalogo = readFileSync(new URL("../componentes/secciones/index.tsx", import.meta.url), "utf8");
const conocidos = [...catalogo.matchAll(/^\s+"?([a-z-]+)"?: \(s, c/gm)].map((m) => m[1]);

test("la plantilla «Lujo sereno» pasa el validador de plantillas de ZOCO", () => {
  const r = validarPlantilla(plantilla);
  assert.deepEqual(r.errores, []);
  assert.equal(r.valida, true);
});

test("cada sección de la plantilla tiene quien la pinte en la tienda", () => {
  assert.ok(conocidos.length >= 10, "se leen los tipos del catálogo");
  const usados = plantilla.pages.flatMap((p) => p.sections.map((s) => s.type));
  assert.deepEqual(usados.filter((t) => !conocidos.includes(t)), []);
});

test("cada página que pide la tienda está en la plantilla", () => {
  const paginas = new Set(plantilla.pages.map((p) => p.id));
  const usadas = [...readFileSync(new URL("../componentes/secciones/index.tsx", import.meta.url), "utf8").matchAll(/pagina\(id\)/g)].length;
  assert.ok(usadas === 1);
  for (const id of ["inicio", "coleccion", "categoria", "producto", "cesta", "pago", "pedido", "aviso-legal", "privacidad"]) assert.ok(paginas.has(id), id);
});

test("los colores de la plantilla se leen bien: el texto sobre el fondo, el texto apagado y los avisos", () => {
  const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const c = plantilla.designTokens.colors;
  for (const [texto, fondo] of [["texto", "fondo"], ["apagado", "fondo"], ["apagado", "superficie"], ["aviso", "fondo"], ["acento", "fondo"]])
    assert.ok(contraste(c[texto], c[fondo]) >= 4.5, `${texto} sobre ${fondo}: ${contraste(c[texto], c[fondo]).toFixed(2)}`);
});
