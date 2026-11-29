import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { validarPlantilla, esquemaJson, VERSION_FORMATO } from "../src/index.js";

const base = () => JSON.parse(readFileSync(new URL("../ejemplos/plantilla-minima.json", import.meta.url), "utf8"));
const fallos = (dato: unknown) => {
  const r = validarPlantilla(dato);
  return r.valida ? [] : r.errores.map((e) => `${e.ruta}: ${e.mensaje}`);
};

describe("formato propio de plantillas v" + VERSION_FORMATO, () => {
  it("acepta la plantilla de ejemplo", () => {
    const r = validarPlantilla(base());
    expect(r.errores).toEqual([]);
    expect(r.valida).toBe(true);
  });

  it("rellena los valores por defecto", () => {
    const p = base();
    delete p.metadata.tags;
    delete p.navigation.footer;
    const r = validarPlantilla(p);
    expect(r.valida && r.plantilla.metadata.tags).toEqual([]);
    expect(r.valida && r.plantilla.navigation.footer).toEqual([]);
  });

  it("rechaza lo que no es una plantilla de ZOCO", () => {
    expect(validarPlantilla({}).valida).toBe(false);
    expect(validarPlantilla(null).valida).toBe(false);
    expect(validarPlantilla("hola").valida).toBe(false);
  });

  it("rechaza una versión de formato que no entiende", () => {
    const p = base(); p.formatVersion = "2.0";
    expect(fallos(p).join()).toContain("formato 1.x");
  });

  it("rechaza campos desconocidos en lugar de ignorarlos", () => {
    const p = base(); p.pages[0].sections[0].codigo = "x";
    expect(validarPlantilla(p).valida).toBe(false);
  });

  it("exige exactamente una página de inicio", () => {
    const p = base(); p.pages[0].type = "content";
    expect(fallos(p).join()).toContain("exactamente una página de inicio y hay 0");
  });

  it("detecta identificadores y rutas repetidos", () => {
    const p = base(); p.pages[2].id = "producto"; p.pages[2].path = "/producto/:slug";
    const f = fallos(p).join(" | ");
    expect(f).toContain("dos páginas con el identificador «producto»");
    expect(f).toContain("dos páginas con la ruta «/producto/:slug»");
  });

  it("detecta identificadores repetidos dentro de una página", () => {
    const p = base(); p.pages[1].sections[0].components[1].id = "galeria";
    expect(fallos(p).join()).toContain("se repite el identificador «galeria»");
  });

  it("detecta enlaces de menú que no llevan a ningún sitio, y acepta los https", () => {
    const p = base();
    p.navigation.main.push({ label: "Blog", to: "/blog" });
    p.navigation.footer.push({ label: "Instagram", to: "https://instagram.com/ejemplo" });
    const f = fallos(p);
    expect(f).toHaveLength(1);
    expect(f[0]).toContain("navigation.main[2].to");
  });

  it("detecta archivos usados que no están en la lista", () => {
    const p = base(); p.pages[0].sections[0].props.imagen = "asset:no-existe";
    expect(fallos(p).join()).toContain("«no-existe», que no está en la lista");
  });

  it("no deja pasar código dentro de las propiedades", () => {
    for (const malo of ["<script>alert(1)</script>", "javascript:alert(1)", "<img src=x onerror=alert(1)>", "data:text/html,<b>x</b>"]) {
      const p = base(); p.pages[0].sections[0].props.titular = malo;
      expect(fallos(p).join(), malo).toContain("no puede llevar código");
    }
  });

  it("revisa también el código escondido en listas y objetos anidados", () => {
    const p = base(); p.pages[0].sections[1].props.elementos = [{ nota: ["bien", { x: "<SCRIPT src=//malo>" }] }];
    expect(fallos(p)[0]).toContain("pages[0].sections[1].props.elementos[0].nota[1].x");
  });

  it("exige los colores obligatorios", () => {
    const p = base(); delete p.designTokens.colors.acento;
    expect(fallos(p).join()).toContain("Falta el color obligatorio «acento»");
  });

  it("rechaza colores mal escritos y archivos fuera de assets/", () => {
    const p = base(); p.designTokens.colors.fondo = "rojo"; p.assets[0].path = "../secreto.txt";
    const f = fallos(p).join(" | ");
    expect(f).toContain("#RRGGBB");
    expect(f).toContain("assets/");
  });

  it("un enlace de datos fijo necesita referencia", () => {
    const p = base(); delete p.pages[0].sections[1].binding.ref;
    expect(fallos(p).join()).toContain("necesita decir a qué elemento apunta");
  });

  it("no deja pedir «el producto de la página» fuera de una página de producto", () => {
    const p = base(); p.pages[0].sections[0].binding = { source: "product", mode: "page" };
    expect(fallos(p).join()).toContain("la página no es de producto");
  });

  it("publica el formato como esquema JSON", () => {
    const e = esquemaJson() as { type: string; properties: Record<string, unknown> };
    expect(e.type).toBe("object");
    expect(Object.keys(e.properties)).toContain("pages");
  });
});
