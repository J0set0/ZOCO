// La plantilla con la que se pinta la tienda. Es un archivo en el formato de plantillas de ZOCO: si no pasa el validador, la
// aplicación no arranca. La plantilla solo dice qué secciones van en cada página y con qué textos; cómo se pinta cada sección
// lo sabe esta aplicación (componentes/secciones), así que una plantilla nunca lleva código.
import { validarPlantilla, type Plantilla } from "@zoco/template-core";
import lujo from "../plantillas/lujo-sereno.json";

const resultado = validarPlantilla(lujo);
if (!resultado.valida) throw new Error(`La plantilla «Lujo sereno» no es válida: ${resultado.errores.map((e) => `${e.ruta}: ${e.mensaje}`).join("; ")}`);
export const PLANTILLA: Plantilla = resultado.plantilla;

export type Pagina = Plantilla["pages"][number];
export type Seccion = Pagina["sections"][number];
export type Pieza = Seccion["components"][number];

export function pagina(id: string): Pagina {
  const p = PLANTILLA.pages.find((x) => x.id === id);
  if (!p) throw new Error(`La plantilla no tiene la página «${id}»`);
  return p;
}

/** Lee una propiedad de texto, número o sí/no, con su valor por defecto si la plantilla no la trae. */
export const texto = (props: Record<string, unknown>, clave: string, defecto = ""): string => (typeof props[clave] === "string" ? (props[clave] as string) : defecto);
export const numero = (props: Record<string, unknown>, clave: string, defecto: number): number => (typeof props[clave] === "number" ? (props[clave] as number) : defecto);

/** Los colores de la plantilla como variables de CSS, con el color de la marca de la tienda por encima del acento si lo tiene. */
export function variables(acentoDeLaTienda: string | null): Record<string, string> {
  const c = PLANTILLA.designTokens.colors;
  const v: Record<string, string> = {};
  for (const [nombre, valor] of Object.entries(c)) v[`--${nombre}`] = valor;
  // El color de la tienda solo se usa si se lee bien con letra blanca encima (contraste de 4,5 a 1 o más).
  if (acentoDeLaTienda && /^#[0-9a-fA-F]{6}$/.test(acentoDeLaTienda) && contraste(acentoDeLaTienda, "#FFFFFF") >= 4.5) v["--acento"] = acentoDeLaTienda;
  return v;
}
function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
export function contraste(a: string, b: string): number { const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m); return (x! + 0.05) / (y! + 0.05); }

/** Convierte una ruta de la plantilla («/coleccion») en la dirección real dentro de la tienda. */
export const enlace = (base: string, to: string): string => (to.startsWith("https://") ? to : `${base}${to === "/" ? "" : to}`);
