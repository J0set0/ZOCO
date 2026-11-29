// ZOCO · Validador del formato propio de plantillas.
import { z } from "zod";
import { esquemaPlantilla, type Plantilla, type Valor, VERSION_FORMATO, NOMBRE_FORMATO } from "./esquema.js";

export { esquemaPlantilla, VERSION_FORMATO, NOMBRE_FORMATO };
export type { Plantilla };

export interface ErrorDePlantilla {
  /** Dónde está el fallo, por ejemplo: pages[1].sections[0].id */
  ruta: string;
  mensaje: string;
}

export type Resultado =
  | { valida: true; plantilla: Plantilla; errores: [] }
  | { valida: false; errores: ErrorDePlantilla[] };

const colores = ["fondo", "texto", "acento"] as const;
// Texto que no puede aparecer en ninguna propiedad: una plantilla no lleva código.
const PELIGROSO = /<\s*script|javascript\s*:|data\s*:\s*text\/html|\bon[a-z]+\s*=/i;
const REF_RECURSO = /^asset:([a-z0-9-]+)$/;

function rutaLegible(partes: PropertyKey[]): string {
  return partes.reduce<string>((t, p) => (typeof p === "number" ? `${t}[${p}]` : t ? `${t}.${String(p)}` : String(p)), "");
}

function recorrer(v: Valor, ruta: string, alVerTexto: (texto: string, ruta: string) => void): void {
  if (typeof v === "string") alVerTexto(v, ruta);
  else if (Array.isArray(v)) v.forEach((x, i) => recorrer(x, `${ruta}[${i}]`, alVerTexto));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) recorrer(x, `${ruta}.${k}`, alVerTexto);
}

function repetidos(valores: string[]): string[] {
  const vistos = new Set<string>();
  const dobles = new Set<string>();
  for (const v of valores) (vistos.has(v) ? dobles : vistos).add(v);
  return [...dobles];
}

/** Comprueba una plantilla. Devuelve la plantilla lista para usar o la lista de fallos, en español. */
export function validarPlantilla(dato: unknown): Resultado {
  const r = esquemaPlantilla.safeParse(dato);
  if (!r.success) {
    return {
      valida: false,
      errores: r.error.issues.map((i) => ({ ruta: rutaLegible(i.path) || "(raíz)", mensaje: i.message })),
    };
  }
  const p = r.data;
  const errores: ErrorDePlantilla[] = [];
  const error = (ruta: string, mensaje: string) => errores.push({ ruta, mensaje });

  for (const c of colores) {
    if (!(c in p.designTokens.colors)) error(`designTokens.colors.${c}`, `Falta el color obligatorio «${c}»`);
  }

  for (const id of repetidos(p.pages.map((x) => x.id))) error("pages", `Hay dos páginas con el identificador «${id}»`);
  for (const ruta of repetidos(p.pages.map((x) => x.path))) error("pages", `Hay dos páginas con la ruta «${ruta}»`);
  for (const id of repetidos(p.assets.map((x) => x.id))) error("assets", `Hay dos archivos con el identificador «${id}»`);

  const inicios = p.pages.filter((x) => x.type === "home").length;
  if (inicios !== 1) error("pages", `Tiene que haber exactamente una página de inicio y hay ${inicios}`);

  const rutas = new Set(p.pages.map((x) => x.path));
  const recursos = new Set(p.assets.map((x) => x.id));
  const comprobarEnlace = (to: string, ruta: string) => {
    if (to.startsWith("https://")) return;
    if (!rutas.has(to)) error(ruta, `El enlace «${to}» no lleva a ninguna página de la plantilla ni es una dirección https`);
  };
  p.navigation.main.forEach((e, i) => comprobarEnlace(e.to, `navigation.main[${i}].to`));
  p.navigation.footer.forEach((e, i) => comprobarEnlace(e.to, `navigation.footer[${i}].to`));

  const revisarTexto = (texto: string, ruta: string) => {
    if (PELIGROSO.test(texto)) error(ruta, "Una plantilla no puede llevar código (scripts ni manejadores de eventos)");
    const m = REF_RECURSO.exec(texto);
    if (m && !recursos.has(m[1]!)) error(ruta, `Se usa el archivo «${m[1]}», que no está en la lista de archivos`);
  };
  const revisarVinculo = (b: { mode: string; ref?: string | undefined } | undefined, ruta: string) => {
    if (b?.mode === "fixed" && !b.ref) error(`${ruta}.binding.ref`, "Un enlace de datos fijo necesita decir a qué elemento apunta");
  };

  recorrer(p.theme, "theme", revisarTexto);
  p.pages.forEach((pag, i) => {
    const base = `pages[${i}]`;
    const ids = [...pag.sections.map((s) => s.id), ...pag.sections.flatMap((s) => s.components.map((c) => c.id))];
    for (const id of repetidos(ids)) error(`${base}.sections`, `En la página «${pag.id}» se repite el identificador «${id}»`);
    pag.sections.forEach((s, j) => {
      const rs = `${base}.sections[${j}]`;
      recorrer(s.props, `${rs}.props`, revisarTexto);
      revisarVinculo(s.binding, rs);
      if (s.binding?.mode === "page" && s.binding.source === "product" && pag.type !== "product")
        error(`${rs}.binding`, "Esta sección pide «el producto de la página», pero la página no es de producto");
      if (s.binding?.mode === "page" && s.binding.source === "collection" && pag.type !== "collection")
        error(`${rs}.binding`, "Esta sección pide «la colección de la página», pero la página no es de colección");
      s.components.forEach((c, k) => {
        recorrer(c.props, `${rs}.components[${k}].props`, revisarTexto);
        revisarVinculo(c.binding, `${rs}.components[${k}]`);
      });
    });
  });

  return errores.length ? { valida: false, errores } : { valida: true, plantilla: p, errores: [] };
}

/** El formato como esquema JSON estándar, para documentación y para otras herramientas. */
export function esquemaJson(): unknown {
  return z.toJSONSchema(esquemaPlantilla, { io: "input" });
}
