// Las plantillas con las que se pintan las tiendas. Son archivos en el formato de plantillas de ZOCO: si alguno no pasa el
// validador, la aplicación no arranca. Una plantilla solo dice qué secciones van en cada página, con qué textos, colores y letras;
// cómo se pinta cada sección lo sabe esta aplicación (componentes/secciones), así que una plantilla nunca lleva código.
import { validarPlantilla, type Plantilla } from "@zoco/template-core";
import type { U } from "./marcar";
import alegre from "../plantillas/alegre-y-de-barrio.json";
import belleza from "../plantillas/belleza.json";
import catalogo from "../plantillas/gran-catalogo.json";
import imagen from "../plantillas/imagen-y-movimiento.json";
import lujo from "../plantillas/lujo-sereno.json";
import moda from "../plantillas/moda-editorial.json";
import tecnologia from "../plantillas/tecnologia.json";
import rapido from "../plantillas/vende-rapido.json";

const ARCHIVOS: Record<string, unknown> = {
  "lujo-sereno": lujo, "vende-rapido": rapido, "gran-catalogo": catalogo, "moda-editorial": moda,
  "imagen-y-movimiento": imagen, belleza, tecnologia, "alegre-y-de-barrio": alegre,
};
export const PLANTILLAS: Record<string, Plantilla> = Object.fromEntries(Object.entries(ARCHIVOS).map(([clave, dato]) => {
  const r = validarPlantilla(dato);
  if (!r.valida) throw new Error(`La plantilla «${clave}» no es válida: ${r.errores.map((e) => `${e.ruta}: ${e.mensaje}`).join("; ")}`);
  if (r.plantilla.metadata.id !== clave) throw new Error(`La plantilla «${clave}» dice llamarse «${r.plantilla.metadata.id}»`);
  return [clave, r.plantilla];
}));
export const DE_PARTIDA = "lujo-sereno";

/** La plantilla del tema activo de la tienda; si la tienda pide una que esta aplicación no tiene, la de partida. */
export const plantillaDe = (clave: string | undefined): Plantilla => PLANTILLAS[clave ?? DE_PARTIDA] ?? PLANTILLAS[DE_PARTIDA]!;

export type { Plantilla };

/** Las propiedades de una plantilla que son texto para quien compra (las demás son direcciones, medidas o nombres de piezas). */
export const CON_TEXTO = new Set(["boton", "enlace", "label", "texto", "title", "titulo", "subtitulo", "titular", "intro", "aviso", "pie", "pregunta", "respuesta"]);
/** La plantilla con sus textos de serie (los rótulos del menú, los títulos y botones de sus secciones) en el idioma de la visita. */
export function traducida(p: Plantilla, u: U): Plantilla {
  const pasa = (x: unknown): unknown => (Array.isArray(x) ? x.map(pasa) : x && typeof x === "object"
    ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === "string" && CON_TEXTO.has(k) && !v.startsWith("/") ? u(v) : pasa(v)])) : x);
  return { ...p, navigation: pasa(p.navigation) as Plantilla["navigation"], pages: pasa(p.pages) as Plantilla["pages"] };
}
export type Pagina = Plantilla["pages"][number];
export type Seccion = Pagina["sections"][number];
export type Pieza = Seccion["components"][number];

export function pagina(p: Plantilla, id: string): Pagina {
  const x = p.pages.find((y) => y.id === id);
  if (!x) throw new Error(`La plantilla «${p.metadata.id}» no tiene la página «${id}»`);
  return x;
}

/** Lee una propiedad de texto, número o sí/no, con su valor por defecto si la plantilla no la trae. */
export const texto = (props: Record<string, unknown>, clave: string, defecto = ""): string => (typeof props[clave] === "string" ? (props[clave] as string) : defecto);
export const numero = (props: Record<string, unknown>, clave: string, defecto: number): number => (typeof props[clave] === "number" ? (props[clave] as number) : defecto);
export const ajuste = (p: Plantilla, clave: string): unknown => (p.theme as Record<string, unknown>)[clave];

/** Cada letra de las plantillas con las de reserva, por si tarda en llegar. Todas van servidas por la propia tienda. */
const LETRAS: Record<string, string> = {
  "Cormorant Garamond": '"Cormorant Garamond",Georgia,serif', Jost: '"Jost Variable",Jost,system-ui,sans-serif',
  Archivo: '"Archivo Variable",Archivo,system-ui,sans-serif', Manrope: '"Manrope Variable",Manrope,system-ui,sans-serif',
  "Instrument Serif": '"Instrument Serif",Georgia,serif', "Inter Tight": '"Inter Tight Variable","Inter Tight",system-ui,sans-serif',
  Anton: 'Anton,Impact,"Arial Narrow",sans-serif', Inter: '"Inter Variable",Inter,system-ui,sans-serif',
  "DM Serif Display": '"DM Serif Display",Georgia,serif', "DM Sans": '"DM Sans Variable","DM Sans",system-ui,sans-serif',
  "Space Grotesk": '"Space Grotesk Variable","Space Grotesk",system-ui,sans-serif', "Bricolage Grotesque": '"Bricolage Grotesque Variable","Bricolage Grotesque",system-ui,sans-serif',
};
export const letra = (nombre: string): string => LETRAS[nombre] ?? "system-ui,sans-serif";

/** Los ajustes de estilo que una plantilla puede cambiar sin tocar el CSS, y la forma que puede tener su valor. */
const ESTILO = new Set(["boton-mayus", "boton-espaciado", "boton-letra", "boton-peso", "boton-fondo", "boton-texto", "marca-mayus", "marca-espaciado", "marca-peso", "marca-letra",
  "marca-letra-ancha", "marca-espaciado-ancho", "marca-letra-grande", "marca-espaciado-grande", "peso-titulos", "espaciado-titulos"]);
const VALOR_SEGURO = /^[#\w\s.,%()-]{1,60}$/;

/**
 * Los colores, las letras, las esquinas y los ajustes de estilo de la plantilla como variables de CSS. El color de la marca de la
 * tienda sustituye al acento solo si se lee bien con letra blanca encima y sobre el fondo (contraste de 4,5 a 1 o más).
 */
export function variables(p: Plantilla, acentoDeLaTienda: string | null, propios: { colores?: { fondo?: string; texto?: string }; letras?: { titulos?: string; texto?: string }; botones?: Botones } = {}): Record<string, string> {
  const v: Record<string, string> = {};
  for (const [nombre, valor] of Object.entries(p.designTokens.colors)) v[`--${nombre}`] = valor;
  v["--titulos"] = letra(p.designTokens.fonts.headings);
  v["--letra"] = letra(p.designTokens.fonts.body);
  // Las letras elegidas en el constructor, si son de las que sirve la tienda.
  if (propios.letras?.titulos && LETRAS[propios.letras.titulos]) v["--titulos"] = letra(propios.letras.titulos);
  if (propios.letras?.texto && LETRAS[propios.letras.texto]) v["--letra"] = letra(propios.letras.texto);
  // El fondo y el texto elegidos, solo si se leen bien juntos; los tonos de las tarjetas, las líneas y lo apagado salen de los dos.
  const { fondo, texto: tinta } = propios.colores ?? {};
  if (fondo && tinta && HEX.test(fondo) && HEX.test(tinta) && contraste(fondo, tinta) >= 4.5) {
    v["--fondo"] = fondo; v["--texto"] = tinta;
    v["--superficie"] = mezcla(fondo, tinta, 0.03); v["--linea"] = mezcla(fondo, tinta, 0.16); v["--apagado"] = mezcla(tinta, fondo, 0.32);
  }
  for (const [nombre, valor] of Object.entries(p.designTokens.radius ?? {})) v[`--radio-${nombre}`] = `${valor}px`;
  const estilo = ajuste(p, "estilo");
  if (estilo && typeof estilo === "object") for (const [clave, valor] of Object.entries(estilo)) if (ESTILO.has(clave) && typeof valor === "string" && VALOR_SEGURO.test(valor)) v[`--${clave}`] = valor;
  // Los botones elegidos en el constructor. Cada cosa se aplica solo si es de las que hay y se lee bien; si no, se queda la de la plantilla.
  const b = propios.botones ?? {};
  if (b.forma && b.forma in ESQUINAS) v["--radio-boton"] = ESQUINAS[b.forma]!;
  if (b.grosor === 1 || b.grosor === 2 || b.grosor === 3) v["--boton-borde"] = `${b.grosor}px`;
  if (b.fondo && b.texto && HEX.test(b.fondo) && HEX.test(b.texto) && contraste(b.fondo, b.texto) >= 4.5) { v["--boton-fondo"] = b.fondo; v["--boton-texto"] = b.texto; }
  if (b.borde && HEX.test(b.borde)) v["--boton-linea"] = b.borde;
  if (b.mayusculas === true && v["--boton-mayus"] === "none") { v["--boton-mayus"] = "uppercase"; v["--boton-espaciado"] = "0.08em"; v["--boton-letra"] = "14px"; }
  if (b.mayusculas === false && v["--boton-mayus"] !== "none") { v["--boton-mayus"] = "none"; v["--boton-espaciado"] = "0"; v["--boton-letra"] = "16px"; }
  if (b.estilo === "borde") {
    // Solo con borde, el botón se pinta con su color sobre el fondo de la página: si ahí no se lee, se pinta con el del texto.
    const color = v["--boton-fondo"] ?? v["--texto"] ?? "", pagina = v["--fondo"] ?? "";
    v["--boton-contorno"] = HEX.test(color) && HEX.test(pagina) && contraste(color, pagina) >= 4.5 ? color : v["--texto"] ?? color;
  }
  // Y también sobre el fondo de la plantilla: un verde oscuro no vale en una plantilla de fondo negro.
  if (acentoDeLaTienda && /^#[0-9a-fA-F]{6}$/.test(acentoDeLaTienda) && contraste(acentoDeLaTienda, "#FFFFFF") >= 4.5 && contraste(acentoDeLaTienda, v["--fondo"] ?? "#FFFFFF") >= 4.5) v["--acento"] = acentoDeLaTienda;
  return v;
}
const HEX = /^#[0-9a-fA-F]{6}$/;
type Botones = NonNullable<import("./api").AjustesDeTema["botones"]>;
const ESQUINAS: Record<string, string> = { rectas: "0px", redondeadas: "10px", pildora: "999px" };
/**
 * Las animaciones que sabe hacer la tienda en cada zona (las mismas que acepta la API). La primera de cada lista es la de costumbre.
 * Lo que la tienda haya elegido y no esté en la lista se queda en la de costumbre.
 */
export const ANIMACIONES = {
  botones: ["ninguna", "elevar", "crecer", "brillo"],
  fotos: ["acercar", "ninguna"],
  secciones: ["ninguna", "aparecer", "subir"],
  cesta: ["las-dos", "salto", "deslizante", "ninguna"],
} as const;
export type Animaciones = { [Z in keyof typeof ANIMACIONES]: (typeof ANIMACIONES)[Z][number] };
export function animacionesDe(elegidas: import("./api").AjustesDeTema["animaciones"] | undefined): Animaciones {
  const una = <Z extends keyof typeof ANIMACIONES>(zona: Z): Animaciones[Z] => ((ANIMACIONES[zona] as readonly string[]).includes(elegidas?.[zona] ?? "") ? elegidas![zona] : ANIMACIONES[zona][0]) as Animaciones[Z];
  return { botones: una("botones"), fotos: una("fotos"), secciones: una("secciones"), cesta: una("cesta") };
}
/** Si los botones de la tienda van solo con borde (lo dice la raíz de la página, y el CSS hace el resto). */
export const botonesConBorde = (botones: Botones | undefined): boolean => botones?.estilo === "borde";
/** Un color entre dos: «cuanto» es la parte del segundo (0 es el primero tal cual). */
function mezcla(a: string, b: string, cuanto: number): string {
  const canal = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map((i) => Math.round(canal(a, i) * (1 - cuanto) + canal(b, i) * cuanto).toString(16).padStart(2, "0")).join("").toUpperCase();
}
function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
export function contraste(a: string, b: string): number { const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m); return (x! + 0.05) / (y! + 0.05); }

/** Convierte una ruta de la plantilla («/coleccion») en la dirección real dentro de la tienda. */
export const enlace = (base: string, to: string): string => (to.startsWith("https://") ? to : `${base}${to === "/" ? "" : to}` || "/");
