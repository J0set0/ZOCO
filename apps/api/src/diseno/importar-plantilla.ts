// ZOCO · Convertir un archivo de fuera en una plantilla de la biblioteca. Entiende tres cosas:
//   · una plantilla de ZOCO exportada (un .json, o un ZIP con «plantilla.json» dentro);
//   · un tema de Shopify en ZIP: se leen sus ajustes (config/settings_data.json) y su portada (templates/index.json);
//   · una web o un proyecto (HTML, React, Next.js) en ZIP: se leen los colores y las letras de sus hojas de estilo.
// De esos archivos solo se LEEN datos y texto. Nada de lo que traen se ejecuta, se guarda ni se sirve: ni Liquid, ni JavaScript,
// ni HTML. Lo que sale es siempre un aspecto en el formato de ZOCO (colores, letras, botones y secciones de la portada) sobre una
// de las plantillas de serie. Las fotos no se traen.
import { unzipSync, strFromU8 } from "fflate";
import { noValido } from "../nucleo/errores.js";
import { LETRAS, type AjustesDeBotones, type AjustesDeTema, type SeccionDeInicio } from "./ajustes.js";
import { contraste, luminancia, PLANTILLAS, type ClaveDePlantilla } from "./temas.servicio.js";

export const MAX_BYTES_DE_PLANTILLA = 20 * 1024 * 1024;
const MAX_ENTRADAS = 8000, MAX_DESCOMPRIMIDO = 150 * 1024 * 1024, MAX_TEXTO = 1024 * 1024, MAX_HOJAS = 40, MAX_PAGINAS = 10;

export type ClaseDeOrigen = "zoco" | "shopify" | "web" | "react" | "next";
export const NOMBRE_DE_ORIGEN: Record<ClaseDeOrigen, string> = { zoco: "Plantilla de ZOCO", shopify: "Tema de Shopify", web: "Web en HTML", react: "Proyecto React", next: "Proyecto Next.js" };
export interface Informe { kind: ClaseDeOrigen; file: string; understood: string[]; skipped: string[] }
export interface Convertida { base: ClaveDePlantilla; diseno: unknown; informe: Informe; nombre: string | null; descripcion: string | null }
/** Una plantilla de ZOCO en un archivo: lo que se exporta y lo que se vuelve a importar. */
export interface ArchivoDePlantilla { zoco: "plantilla"; formato: 1; nombre: string; descripcion: string | null; base: string; diseno: AjustesDeTema; origen?: string; licencia?: string | null; version?: number; exportada?: string }

const mal = (mensaje: string) => noValido([{ field: "file", message: mensaje }], "Ese archivo no se puede importar");

// ───────────── Colores ─────────────
const hex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0").toUpperCase();
/** Un color escrito como #RGB, #RRGGBB, rgb(…) o hsl(…) (como lo guardan los temas y las hojas de estilo), pasado a #RRGGBB. Los transparentes no valen. */
export function aHex(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const v = valor.trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(v);
  if (m) return "#" + m[1]!.split("").map((c) => c + c).join("").toUpperCase();
  m = /^#([0-9a-f]{6})(?:ff)?$/.exec(v);
  if (m) return "#" + m[1]!.toUpperCase();
  m = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(v);
  if (m) { if (m[4] !== undefined && parseFloat(m[4]) < (m[4].endsWith("%") ? 100 : 1)) return null; return "#" + hex2(+m[1]!) + hex2(+m[2]!) + hex2(+m[3]!); }
  m = /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(v);
  if (m) {
    if (m[4] !== undefined && parseFloat(m[4]) < (m[4].endsWith("%") ? 100 : 1)) return null;
    const h = (((+m[1]!) % 360) + 360) % 360 / 360, s = Math.min(1, +m[2]! / 100), l = Math.min(1, +m[3]! / 100);
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const c = (t: number) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return "#" + hex2(c(h + 1 / 3) * 255) + hex2(c(h) * 255) + hex2(c(h - 1 / 3) * 255);
  }
  return null;
}
const mezcla = (a: string, b: string, parte: number) => "#" + [1, 3, 5].map((i) => hex2(parseInt(a.slice(i, i + 2), 16) * (1 - parte) + parseInt(b.slice(i, i + 2), 16) * parte)).join("");
const saturacion = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const mx = Math.max(r!, g!, b!), mn = Math.min(r!, g!, b!); return mx === 0 ? 0 : (mx - mn) / mx; };
const legible = (fondo: string) => (contraste(fondo, "#FFFFFF") >= contraste(fondo, "#111111") ? "#FFFFFF" : "#111111");
/** Oscurece (o aclara) un color hasta que se lea sobre los fondos dados; si no hay manera, null. */
function hastaQueSeLea(color: string, sobre: string[]): string | null {
  for (const hacia of ["#000000", "#FFFFFF"]) for (let p = 0; p <= 0.9; p += 0.05) { const c = mezcla(color, hacia, p); if (sobre.every((f) => contraste(c, f) >= 4.5)) return c; }
  return null;
}

// ───────────── Letras ─────────────
const sinAdornos = (s: string) => s.toLowerCase().replace(/["']/g, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
const CON_REMATE = /playfair|cormorant|garamond|lora|merriweather|baskerville|bodoni|didot|times|georgia|libre caslon|caslon|crimson|spectral|fraunces|dm serif|instrument serif|noto serif|source serif|old standard|cardo|prata|cinzel|\bserif\b/;
const DE_CARTEL = /anton|oswald|bebas|impact|league gothic|archivo black|alfa slab|fjalla|barlow condensed|staatliches|teko|condensed/;
const GEOMETRICA = /jost|futura|poppins|montserrat|raleway|josefin|outfit|urbanist|quicksand|nunito|century gothic|avenir|proxima|lexend|sora|plus jakarta/;
const GROTESCA = /space grotesk|grotesk|grotesque|archivo|work sans|ibm plex|roboto mono|mono\b|chivo|rubik|karla|familjen|bricolage|syne/;
/** La letra de ZOCO que más se parece a una de fuera. Si es una de las de ZOCO, esa misma. */
export function letraParecida(familia: string, paraTitulos: boolean): (typeof LETRAS)[number] | null {
  const f = sinAdornos(familia).replace(/ n\d$| i\d$/, "");
  if (!f || /^(inherit|initial|unset|system ui|sans serif|ui sans serif|var\(.*)$/.test(f)) return null;
  const exacta = LETRAS.find((l) => l.toLowerCase() === f);
  if (exacta) return exacta;
  if (/cormorant|garamond/.test(f)) return "Cormorant Garamond";
  if (/dm serif|bodoni|didot|playfair|prata/.test(f)) return "DM Serif Display";
  if (CON_REMATE.test(f)) return paraTitulos ? "Instrument Serif" : "Cormorant Garamond";
  if (DE_CARTEL.test(f)) return paraTitulos ? "Anton" : "Archivo";
  if (/bricolage|syne|familjen/.test(f)) return "Bricolage Grotesque";
  if (/space grotesk|mono\b|ibm plex/.test(f)) return "Space Grotesk";
  if (/archivo|chivo|rubik|work sans|karla/.test(f)) return "Archivo";
  if (GEOMETRICA.test(f)) return /jost|futura|josefin|century gothic|avenir/.test(f) ? "Jost" : "Manrope";
  if (GROTESCA.test(f)) return "Space Grotesk";
  if (/dm sans|manrope|inter tight/.test(f)) return LETRAS.find((l) => f.includes(l.toLowerCase())) ?? "Inter";
  return "Inter";
}
const primeraFamilia = (valor: string) => valor.split(",")[0]!.replace(/!important/i, "").trim().replace(/^["']|["']$/g, "");

// ───────────── Textos ─────────────
const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", uuml: "ü", iexcl: "¡", iquest: "¿", euro: "€" };
/** Texto limpio a partir de HTML: sin etiquetas, sin código y con los espacios en su sitio. Es solo texto: nunca se vuelve a pintar como HTML. */
export function soloTexto(html: unknown, max: number): string {
  if (typeof html !== "string") return "";
  return html.replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, " ").replace(/<[^>]*>/g, " ").replace(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g, " ")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Math.min(0x10ffff, +n))).replace(/&([a-z]+);/gi, (t, n: string) => ENTIDADES[n.toLowerCase()] ?? t)
    .replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
}
const lista = (cosas: string[]) => (cosas.length > 1 ? cosas.slice(0, -1).join(", ") + " y " + cosas.at(-1) : cosas[0] ?? "");
const idDe = (texto: string, n: number) => (sinAdornos(texto).normalize("NFD").replace(/[^a-z0-9 ]/g, "").trim().replace(/\s+/g, "-").slice(0, 40).replace(/^-+|-+$/g, "") || "seccion") + "-" + (n + 1);

// ───────────── Lo que se saca de cualquier origen, antes de darle forma ─────────────
interface Crudo {
  fondo?: string | null; texto?: string | null; acento?: string | null; botonFondo?: string | null; botonTexto?: string | null; radio?: number | null; mayusculas?: boolean | null;
  titulos?: string | null; letra?: string | null; inicio?: SeccionDeInicio[]; titular?: string | null; boton?: string | null;
}

/** De lo que se ha podido leer a un aspecto de ZOCO que se lea bien, diciendo qué se ha entendido y qué no. */
function darForma(c: Crudo, informe: Informe, pedida?: ClaveDePlantilla): { base: ClaveDePlantilla; diseno: AjustesDeTema } {
  const d: AjustesDeTema = {};
  // Letras.
  const titulos = c.titulos ? letraParecida(c.titulos, true) : null, letra = c.letra ? letraParecida(c.letra, false) : null;
  if (titulos || letra) {
    d.letras = { ...(titulos ? { titulos } : {}), ...(letra ? { texto: letra } : {}) };
    const conMayusculas = (nombre: string) => nombre.replace(/_/g, " ").replace(/ [ni]\d$/, "").replace(/(^|\s)([a-zñ])/g, (_, hueco: string, letra: string) => hueco + letra.toUpperCase()).slice(0, 60);
    const dicho = (de: string, a: string) => (sinAdornos(de).replace(/ n\d$| i\d$/, "") === a.toLowerCase() ? a : `${conMayusculas(primeraFamilia(de))} → ${a}`);
    informe.understood.push(`Letras: ${lista([titulos ? `títulos en ${dicho(c.titulos!, titulos)}` : "", letra ? `texto en ${dicho(c.letra!, letra)}` : ""].filter(Boolean))}. ZOCO pone la más parecida de las suyas.`);
  }
  // La plantilla de serie de la que parte: la que más se parece por el fondo y por la letra de los títulos.
  const oscuro = c.fondo ? luminancia(c.fondo) < 0.18 : false;
  const base: ClaveDePlantilla = pedida ?? (oscuro ? "imagen-y-movimiento" : titulos && /Cormorant|DM Serif/.test(titulos) ? "lujo-sereno" : titulos === "Instrument Serif" ? "moda-editorial" : titulos === "Anton" || titulos === "Archivo" ? "vende-rapido"
    : titulos === "Space Grotesk" ? "tecnologia" : titulos === "Bricolage Grotesque" ? "alegre-y-de-barrio" : "gran-catalogo");
  const p = PLANTILLAS[base];
  // Colores: el fondo y el texto van juntos y tienen que leerse.
  if (c.fondo) {
    let texto = c.texto ?? legible(c.fondo);
    if (contraste(c.fondo, texto) < 4.5) { texto = hastaQueSeLea(texto, [c.fondo]) ?? legible(c.fondo); informe.skipped.push("El color del texto no se leía bien sobre el fondo: se ha oscurecido o aclarado lo justo."); }
    d.colores = { fondo: c.fondo, texto };
    informe.understood.push(`Colores: fondo ${c.fondo} y texto ${texto}.`);
  }
  const fondo = d.colores?.fondo ?? p.fondo;
  // El color de marca tiene que leerse con letra blanca encima y sobre el fondo. Si no hay manera, se queda el de la plantilla.
  const marca = c.acento ?? (c.botonFondo && saturacion(c.botonFondo) > 0.25 ? c.botonFondo : null);
  if (marca) {
    const bueno = hastaQueSeLea(marca, ["#FFFFFF", fondo]);
    if (bueno) { d.acento = bueno; informe.understood.push(`Color de marca: ${bueno}${bueno !== marca ? ` (era ${marca}; se ha ajustado para que se lea)` : ""}.`); }
    else informe.skipped.push(`El color de marca (${marca}) no se leería bien en esta tienda: se queda el de la plantilla de serie.`);
  }
  // Botones.
  const b: AjustesDeBotones = {};
  if (typeof c.radio === "number") b.forma = c.radio <= 1 ? "rectas" : c.radio >= 20 ? "pildora" : "redondeadas";
  if (typeof c.mayusculas === "boolean") b.mayusculas = c.mayusculas;
  if (c.botonFondo) {
    const bf = contraste(c.botonFondo, fondo) >= 1.3 ? c.botonFondo : null;   // un botón del color del fondo no se ve
    if (bf) { b.fondo = bf; b.texto = c.botonTexto && contraste(bf, c.botonTexto) >= 4.5 ? c.botonTexto : legible(bf); if (contraste(b.fondo, b.texto) < 4.5) { delete b.fondo; delete b.texto; } }
  }
  if (Object.keys(b).length) {
    d.botones = b;
    informe.understood.push(`Botones: ${lista([b.forma ? { rectas: "esquinas rectas", redondeadas: "esquinas redondeadas", pildora: "en píldora" }[b.forma] : "", b.fondo ? `color ${b.fondo} con letra ${b.texto}` : "", b.mayusculas ? "en mayúsculas" : ""].filter(Boolean))}.`);
  }
  // La portada.
  if (c.inicio?.length) {
    d.inicio = c.inicio.slice(0, 20);
    const NOMBRES: Record<string, string> = { heroe: "portada con foto", intro: "presentación", categorias: "categorías", "rejilla-productos": "productos", promesa: "garantías", "texto-y-foto": "texto con foto", preguntas: "preguntas frecuentes" };
    informe.understood.push(`Portada: ${d.inicio.length === 1 ? "una sección" : `${d.inicio.length} secciones`} (${lista(d.inicio.map((x) => NOMBRES[x.tipo] ?? x.tipo))}).`);
  } else if (c.titular || c.boton) {
    d.portada = { ...(c.titular ? { titular: c.titular } : {}), ...(c.boton ? { boton: c.boton } : {}) };
    informe.understood.push(`Portada: ${lista([c.titular ? `el titular «${c.titular}»` : "", c.boton ? `el botón «${c.boton}»` : ""].filter(Boolean))}.`);
  }
  informe.understood.unshift(`Parte de la plantilla de serie «${p.nombre}»${pedida ? ", la que has elegido" : ", la que más se le parece"}.`);
  return { base, diseno: d };
}

// ───────────── Tema de Shopify ─────────────
type Objeto = Record<string, unknown>;
const esObjeto = (x: unknown): x is Objeto => typeof x === "object" && x !== null && !Array.isArray(x);
const json = (texto: string | undefined): unknown => { if (!texto) return null; try { return JSON.parse(texto.replace(/^﻿/, "").replace(/^\s*\/\*[\s\S]*?\*\/\s*/, "")); } catch { return null; } };
const texto = (x: unknown, max: number) => soloTexto(typeof x === "string" ? x : "", max);

function deShopify(ajustes: unknown, portada: unknown, informe: Informe): Crudo {
  const c: Crudo = {};
  const raiz = esObjeto(ajustes) ? ajustes : {};
  const actual = typeof raiz.current === "string" && esObjeto(raiz.presets) ? (raiz.presets as Objeto)[raiz.current] : raiz.current;
  const s: Objeto = esObjeto(actual) ? { ...actual } : {};
  // Los temas recientes guardan los colores en «esquemas»: se toma el primero, que es el de la tienda en general.
  const esquemas = esObjeto(s.color_schemes) ? Object.values(s.color_schemes) : [];
  const esquema = esObjeto(esquemas[0]) && esObjeto((esquemas[0] as Objeto).settings) ? ((esquemas[0] as Objeto).settings as Objeto) : {};
  const colores = new Map<string, string>();
  for (const [k, v] of [...Object.entries(esquema), ...Object.entries(s)]) { const h = aHex(v); if (h && !colores.has(k)) colores.set(k, h); }
  const busca = (...patrones: RegExp[]) => { for (const p of patrones) for (const [k, v] of colores) if (p.test(k)) return v; return null; };
  c.fondo = busca(/^background$/, /^colors?_background(_1)?$/, /^colou?r_body_bg$/, /^colou?r_(page_)?bg$/, /body.*(bg|background)|background.*body|^bg_colou?r$|page_background/);
  c.texto = busca(/^text$/, /^colors?_text$/, /^colou?r_body_text$/, /^colou?r_text$/, /body.*text|text.*body|^text_colou?r$/);
  c.botonFondo = busca(/^button$/, /^colors?_accent_1$/, /^colou?r_button$/, /^colou?r_(primary_)?button(_bg|_background)?$/, /button.*(bg|background)|^button_colou?r$/);
  c.botonTexto = busca(/^button_label$/, /^colors?_solid_button_labels$/, /^colou?r_button_text$/, /button.*(label|text)/);
  c.acento = busca(/^colors?_accent_2$/, /accent/, /^colou?r_(primary|link|sale)$/, /primary|link|highlight/) ?? c.botonFondo;
  const fuente = (...patrones: RegExp[]) => { for (const p of patrones) for (const [k, v] of Object.entries(s)) if (p.test(k) && typeof v === "string" && v.trim()) return v.replace(/_[ni]\d$/, "").replace(/_/g, " "); return null; };
  c.titulos = fuente(/^type_header_font$/, /head(er|ing).*font|font.*head(er|ing)/);
  c.letra = fuente(/^type_body_font$/, /(body|base|text).*font|font.*(body|base|text)/);
  const radio = [s.buttons_radius, s.button_border_radius, s.button_radius, s.button_corner_radius].find((x) => typeof x === "number" || (typeof x === "string" && /^\d+/.test(x)));
  if (radio !== undefined) c.radio = parseFloat(String(radio));
  const mayus = [s.button_uppercase, s.buttons_uppercase, s.uppercase_buttons].find((x) => typeof x === "boolean");
  if (typeof mayus === "boolean") c.mayusculas = mayus;

  // La portada: las secciones de templates/index.json, en su orden. De cada una solo se leen sus ajustes (textos y números).
  const p = esObjeto(portada) ? portada : {}, secciones = esObjeto(p.sections) ? p.sections : {};
  const orden = Array.isArray(p.order) ? p.order.filter((x): x is string => typeof x === "string") : Object.keys(secciones);
  const inicio: SeccionDeInicio[] = [], sinSitio: string[] = [];
  let hayHeroe = false, hayPromesa = false, hayCategorias = false;
  for (const clave of orden.slice(0, 60)) {
    const sec = secciones[clave];
    if (!esObjeto(sec) || sec.disabled === true || typeof sec.type !== "string") continue;
    const tipo = sec.type.toLowerCase(), a = esObjeto(sec.settings) ? sec.settings : {};
    const bloques = (esObjeto(sec.blocks) ? (Array.isArray(sec.block_order) ? sec.block_order.map((k) => (sec.blocks as Objeto)[String(k)]) : Object.values(sec.blocks)) : []).filter(esObjeto)
      .filter((b) => b.disabled !== true).map((b) => ({ tipo: String(b.type ?? "").toLowerCase(), a: esObjeto(b.settings) ? b.settings : {} }));
    const titulo = texto(a.heading ?? a.title ?? bloques.find((b) => /heading|title/.test(b.tipo))?.a.heading ?? bloques.find((b) => /heading|title/.test(b.tipo))?.a.title, 80);
    const parrafo = texto(a.text ?? a.subheading ?? a.description ?? bloques.find((b) => /^(text|caption|subheading|richtext)$/.test(b.tipo))?.a.text ?? bloques.find((b) => /^(text|caption|subheading)$/.test(b.tipo))?.a.caption, 1500);
    const deBoton = bloques.find((b) => /button/.test(b.tipo))?.a ?? {};
    const boton = texto(deBoton.button_label_1 ?? deBoton.button_label ?? a.button_label ?? a.button_label_1 ?? a.link_label, 30);
    const n = inicio.length;
    if (/image-banner|^banner|slideshow|hero|image-with-text-overlay|video-hero/.test(tipo) && !hayHeroe) { hayHeroe = true; inicio.push({ id: idDe("portada", n), tipo: "heroe", visible: true, props: { ...(titulo ? { titular: titulo } : {}), ...(boton ? { boton } : {}) } }); }
    else if (/featured-collection|featured-product|product-grid|product-list|products|collection$|main-collection/.test(tipo) && !/collection-list|collections/.test(tipo)) {
      const cuantos = Number(a.products_to_show ?? a.limit ?? a.products_limit ?? 4);
      inicio.push({ id: idDe(titulo || "productos", n), tipo: "rejilla-productos", visible: true, props: { ...(titulo ? { titulo: titulo.slice(0, 60) } : {}), cantidad: Math.max(2, Math.min(12, Number.isFinite(cuantos) ? Math.round(cuantos) : 4)) } });
    } else if (/collection-list|collections|category/.test(tipo) && !hayCategorias) { hayCategorias = true; inicio.push({ id: idDe("categorias", n), tipo: "categorias", visible: true, props: { cantidad: Math.max(2, Math.min(6, bloques.length || 3)) } }); }
    else if (/image-with-text|text-with-image|media-with-text|image-text/.test(tipo)) { if (titulo && parrafo) inicio.push({ id: idDe(titulo, n), tipo: "texto-y-foto", visible: true, props: { titulo, texto: parrafo } }); else sinSitio.push(sec.type + " (sin título o sin texto)"); }
    else if (/collapsible|faq|accordion/.test(tipo)) {
      const preguntas = bloques.map((b) => ({ pregunta: texto(b.a.heading ?? b.a.title ?? b.a.question, 160), respuesta: texto(b.a.row_content ?? b.a.content ?? b.a.text ?? b.a.answer, 1000) })).filter((q) => q.pregunta && q.respuesta).slice(0, 20);
      if (preguntas.length) inicio.push({ id: idDe(titulo || "preguntas", n), tipo: "preguntas", visible: true, props: { ...(titulo ? { titulo } : {}), lista: preguntas } }); else sinSitio.push(sec.type + " (sin preguntas)");
    } else if (/rich-text|richtext|^text$|text-block|announcement|brand-story/.test(tipo)) {
      const escrito = [titulo, parrafo].filter(Boolean).join(". ").slice(0, 300).trim();
      if (escrito) inicio.push({ id: idDe(titulo || "presentacion", n), tipo: "intro", visible: true, props: { texto: escrito } }); else sinSitio.push(sec.type + " (sin texto)");
    } else if (/multicolumn|icons|text-columns|guarantee|trust|features|usp/.test(tipo) && !hayPromesa) { hayPromesa = true; inicio.push({ id: idDe("garantias", n), tipo: "promesa", visible: true, props: {} }); }
    else sinSitio.push(sec.type);
  }
  if (inicio.length) c.inicio = inicio;
  if (sinSitio.length) informe.skipped.push(`${sinSitio.length === 1 ? "Una sección que ZOCO no tiene" : `${sinSitio.length} secciones que ZOCO no tiene`}: ${lista([...new Set(sinSitio)].slice(0, 12))}.`);
  return c;
}

// ───────────── Web o proyecto: colores y letras de sus hojas de estilo ─────────────
function deUnaWeb(hojas: string[], paginas: string[], tailwind: string | undefined): Crudo {
  const c: Crudo = {};
  const css = hojas.join("\n").replace(/\/\*[\s\S]*?\*\//g, " ").slice(0, 6 * MAX_TEXTO);
  // Las variables (--fondo: #fff) y, bloque a bloque, lo que se dice de la página, de los títulos y de los botones.
  const variables = new Map<string, string>();
  for (const m of css.matchAll(/(--[a-z0-9_-]+)\s*:\s*([^;{}]+)[;}]/gi)) if (!variables.has(m[1]!.toLowerCase())) variables.set(m[1]!.toLowerCase(), m[2]!.trim());
  const valor = (v: string | undefined, vueltas = 0): string | undefined => { if (!v) return v; const m = /^var\(\s*(--[a-z0-9_-]+)\s*(?:,\s*([^)]+))?\)$/i.exec(v.trim()); return m && vueltas < 5 ? valor(variables.get(m[1]!.toLowerCase()) ?? m[2], vueltas + 1) : v; };
  const bloques: { selector: string; reglas: Map<string, string> }[] = [];
  for (const m of css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    const reglas = new Map<string, string>();
    for (const r of m[2]!.split(";")) { const i = r.indexOf(":"); if (i > 0) reglas.set(r.slice(0, i).trim().toLowerCase(), r.slice(i + 1).replace(/!important/i, "").trim()); }
    bloques.push({ selector: " " + m[1]!.trim().toLowerCase().replace(/\s+/g, " ") + " ", reglas });
    if (bloques.length > 20000) break;
  }
  const de = (selector: RegExp, ...propiedades: string[]) => { for (const b of bloques) if (selector.test(b.selector)) for (const p of propiedades) { const v = valor(b.reglas.get(p)); if (v) return v; } return undefined; };
  const variable = (...patrones: RegExp[]) => { for (const p of patrones) for (const [k, v] of variables) if (p.test(k)) { const h = aHex(valor(v)); if (h) return h; } return null; };
  const color = (v: string | undefined) => aHex(v?.split(/\s+(?![^(]*\))/).find((x) => aHex(x)) ?? v);
  const PAGINA = /[ ,](body|html|:root)[ ,]/, TITULOS = /[ ,](h1|h2|\.h1|\.title|\.heading|\.hero[a-z_-]*title)[ ,]/, BOTON = /[ ,](button|\.btn|\.button|\.btn-primary|\.button--primary|\.cta|input\[type=["']?submit["']?\])[ ,]/;
  c.fondo = color(de(PAGINA, "background-color", "background")) ?? variable(/^--(color-)?(background|bg|fondo|page-bg|body-bg|surface)(-color)?$/, /background|-bg$/);
  c.texto = color(de(PAGINA, "color")) ?? variable(/^--(color-)?(text|foreground|texto|body-color|ink)(-color)?$/, /foreground|text/);
  c.botonFondo = color(de(BOTON, "background-color", "background")) ?? variable(/^--(color-)?(button|btn)(-bg|-background)?$/);
  c.botonTexto = color(de(BOTON, "color"));
  c.acento = variable(/^--(color-)?(primary|accent|brand|marca|acento|theme)(-color|-500|-600)?$/, /primary|accent|brand/) ?? color(de(/[ ,]a[ ,:]/, "color"));
  // Tailwind: los colores con nombre de su configuración (primary: "#…").
  if (tailwind && !c.acento) { const m = /(?:primary|brand|accent)['"]?\s*:\s*(?:\{[^}]*?(?:DEFAULT|500|600)['"]?\s*:\s*)?['"](#[0-9a-fA-F]{3,8}|rgb[^'"]+|hsl[^'"]+)['"]/.exec(tailwind); if (m) c.acento = aHex(m[1]); }
  const radio = de(BOTON, "border-radius");
  if (radio) { const n = parseFloat(valor(radio) ?? ""); if (Number.isFinite(n)) c.radio = /%|em/.test(radio) ? (n >= 40 || /em/.test(radio) && n >= 1.2 ? 999 : 6) : n; }
  const caja = de(BOTON, "text-transform");
  if (caja) c.mayusculas = caja === "uppercase";
  const familia = (v: string | undefined) => (v ? primeraFamilia(valor(v) ?? v) : null);
  c.letra = familia(de(PAGINA, "font-family")) ?? familia(variables.get("--font-body") ?? variables.get("--font-sans") ?? variables.get("--font-family"));
  c.titulos = familia(de(TITULOS, "font-family")) ?? familia(variables.get("--font-heading") ?? variables.get("--font-display") ?? variables.get("--font-title"));
  // De la primera página, su titular y el texto de su primer botón.
  for (const html of paginas) {
    const sinCodigo = html.replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, " ");
    const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(sinCodigo);
    if (h1 && !c.titular) c.titular = soloTexto(h1[1], 80) || null;
    const b = /<(?:a|button)\b[^>]*class=["'][^"']*(?:btn|button|cta)[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|button)>/i.exec(sinCodigo);
    if (b && !c.boton) c.boton = soloTexto(b[1], 30) || null;
    if (c.titular) break;
  }
  return c;
}

// ───────────── El archivo ─────────────
/** Abre el ZIP leyendo solo lo que hace falta y sin fiarse de lo que dice de sí mismo: ni muchas entradas, ni archivos enormes. */
function abrir(bytes: Uint8Array): Map<string, string> {
  let entradas = 0, total = 0, hojas = 0, paginas = 0;
  const quiero = (nombre: string, peso: number): boolean => {
    const n = nombre.toLowerCase();
    if (n.endsWith("/") || /(^|\/)(node_modules|\.git|\.next|dist|build|vendor)\//.test(n) || /(^|\/)\.\.(\/|$)/.test(n) || peso > MAX_TEXTO) return false;
    if (/(^|\/)(plantilla\.json|package\.json)$/.test(n) || /(^|\/)config\/settings_data\.json$/.test(n) || /(^|\/)templates\/index\.json$/.test(n) || /(^|\/)tailwind\.config\.(js|cjs|mjs|ts)$/.test(n)) return true;
    if (n.endsWith(".css") || n.endsWith(".scss")) return ++hojas <= MAX_HOJAS;
    if (n.endsWith(".html") || n.endsWith(".htm")) return ++paginas <= MAX_PAGINAS;
    return false;
  };
  let archivos: Record<string, Uint8Array>;
  try {
    archivos = unzipSync(bytes, { filter: (f) => {
      if (++entradas > MAX_ENTRADAS) throw mal("El ZIP tiene demasiados archivos");
      total += f.originalSize;
      if (total > MAX_DESCOMPRIMIDO) throw mal("El ZIP es demasiado grande una vez abierto");
      return quiero(f.name, f.originalSize);
    } });
  } catch (e) { throw e instanceof Error && "status" in e ? e : mal("El ZIP está dañado o no se puede abrir"); }
  const leidos = new Map<string, string>();
  for (const [nombre, contenido] of Object.entries(archivos)) if (contenido.length <= MAX_TEXTO) leidos.set(nombre.replace(/\\/g, "/"), strFromU8(contenido));
  return leidos;
}

/** Comprueba la forma de una plantilla de ZOCO en un archivo. El diseño lo comprueba después quien llama, con las reglas de siempre. */
function deZoco(dato: unknown, informe: Informe): Convertida {
  if (!esObjeto(dato) || dato.zoco !== "plantilla") throw mal("Ese archivo no es una plantilla de ZOCO");
  if (dato.formato !== 1) throw mal("Esa plantilla es de una versión de ZOCO más nueva: actualiza ZOCO para importarla");
  if (typeof dato.base !== "string" || !(dato.base in PLANTILLAS)) throw mal("La plantilla parte de una plantilla de serie que esta versión de ZOCO no tiene");
  informe.understood.push(`Plantilla de ZOCO que parte de «${PLANTILLAS[dato.base as ClaveDePlantilla].nombre}»: se trae tal cual, con sus colores, letras, botones, animaciones y portada.`);
  return { base: dato.base as ClaveDePlantilla, diseno: esObjeto(dato.diseno) ? dato.diseno : {}, informe, nombre: texto(dato.nombre, 80) || null, descripcion: texto(dato.descripcion, 300) || null };
}

/**
 * Convierte el archivo. Devuelve la plantilla de serie de la que parte, el aspecto (todavía sin comprobar con las reglas de los temas:
 * eso lo hace quien llama, igual que con cualquier otro) y el informe de lo que se ha entendido y lo que se ha quedado fuera.
 */
export function convertirPlantilla(nombreDeArchivo: string, bytes: Uint8Array, pedida?: ClaveDePlantilla): Convertida {
  if (bytes.length === 0) throw mal("El archivo está vacío");
  if (bytes.length > MAX_BYTES_DE_PLANTILLA) throw mal("El archivo pesa demasiado: como mucho 20 MB");
  const informe: Informe = { kind: "zoco", file: soloTexto(nombreDeArchivo, 120) || "archivo", understood: [], skipped: [] };
  const esZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!esZip) {
    const dato = bytes.length <= MAX_TEXTO ? json(strFromU8(bytes)) : null;
    if (dato === null) throw mal("Tiene que ser un ZIP o una plantilla de ZOCO (.json)");
    return deZoco(dato, informe);
  }
  const archivos = abrir(bytes);
  // Muchos ZIP llevan todo dentro de una carpeta: se busca cada archivo esté donde esté, prefiriendo el menos hondo.
  const uno = (patron: RegExp) => [...archivos.keys()].filter((n) => patron.test(n.toLowerCase())).sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b))[0];
  const propia = uno(/(^|\/)plantilla\.json$/);
  if (propia && esObjeto(json(archivos.get(propia))) && (json(archivos.get(propia)) as Objeto).zoco === "plantilla") return deZoco(json(archivos.get(propia)), informe);
  const ajustes = uno(/(^|\/)config\/settings_data\.json$/), portada = uno(/(^|\/)templates\/index\.json$/);
  let crudo: Crudo;
  if (ajustes || portada) {
    informe.kind = "shopify";
    crudo = deShopify(json(ajustes ? archivos.get(ajustes) : undefined), json(portada ? archivos.get(portada) : undefined), informe);
    if (!portada) informe.skipped.push("La portada: este tema no la guarda en «templates/index.json» (los temas antiguos la llevan en su código), así que queda la de la plantilla de serie.");
    informe.skipped.push("El código del tema (Liquid, JavaScript y hojas de estilo): no se ejecuta ni se convierte. ZOCO pinta la tienda con sus propias piezas.");
  } else {
    const hojas = [...archivos.entries()].filter(([n]) => /\.s?css$/i.test(n)).map(([, t]) => t), paginas = [...archivos.entries()].filter(([n]) => /\.html?$/i.test(n)).sort(([a], [b]) => Number(/index\.html?$/i.test(b)) - Number(/index\.html?$/i.test(a)) || a.length - b.length).map(([, t]) => t);
    // Los estilos escritos dentro de las páginas también cuentan.
    for (const html of paginas) for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)) hojas.push(m[1]!);
    if (hojas.length === 0) throw mal("En ese ZIP no hay nada que ZOCO sepa leer: ni una plantilla de ZOCO, ni un tema de Shopify, ni hojas de estilo");
    const paquete = json(archivos.get(uno(/(^|\/)package\.json$/) ?? "")), dependencias = esObjeto(paquete) ? { ...(esObjeto(paquete.dependencies) ? paquete.dependencies : {}), ...(esObjeto(paquete.devDependencies) ? paquete.devDependencies : {}) } : {};
    informe.kind = "next" in dependencias ? "next" : "react" in dependencias ? "react" : "web";
    crudo = deUnaWeb(hojas, paginas, archivos.get(uno(/(^|\/)tailwind\.config\.(js|cjs|mjs|ts)$/) ?? ""));
    informe.skipped.push(informe.kind === "web" ? "Las páginas y su código (HTML y JavaScript): no se copian ni se ejecutan. De la web se toman sus colores, sus letras y el titular."
      : `El código del proyecto (${informe.kind === "next" ? "Next.js" : "React"}): no se ejecuta ni se convierte. De él se toman los colores y las letras de sus hojas de estilo.`);
  }
  const { base, diseno } = darForma(crudo, informe, pedida);
  if (informe.understood.length <= 1) throw mal("No se ha podido sacar de ese archivo ni colores, ni letras, ni secciones: no hay nada que guardar");
  informe.skipped.push("Las fotos, los vídeos y el logotipo: no van en las plantillas. Cada tienda sube los suyos.");
  return { base, diseno, informe, nombre: null, descripcion: null };
}
