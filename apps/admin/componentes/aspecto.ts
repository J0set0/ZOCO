// El aspecto de una tienda: su plantilla, lo que ajusta de ella y la portada que monta con el constructor visual.
// Aquí está lo que comparten el apartado «Aspecto» y el constructor: las formas de los datos, los tipos de sección y cómo se pasa
// de lo guardado a lo que se está cambiando en pantalla, y vuelta.

export interface Plantilla {
  key: string; name: string; description: string;
  /** La portada tal como la trae la plantilla: de aquí parte el constructor si la tienda aún no ha montado la suya. */
  home: { boton: string; destacados: string; cantidad: number; categorias: number };
  /** Sus colores y letras, para enseñarlos cuando la tienda no ha elegido otros. */
  style: { fondo: string; texto: string; acento: string; titulos: string; letra: string; boton: { fondo: string; texto: string; radio: number; mayusculas: boolean } };
}
export type FormaDeBoton = "rectas" | "redondeadas" | "pildora";
export type EstiloDeBoton = "relleno" | "borde";
/** Los botones tal como los guarda la API: lo que falta es «como en la plantilla». */
export interface BotonesGuardados { forma?: FormaDeBoton | null; estilo?: EstiloDeBoton | null; grosor?: 1 | 2 | 3 | null; fondo?: string | null; texto?: string | null; borde?: string | null; mayusculas?: boolean | null }
export type Lado = "izquierda" | "derecha";
export type Tipo = "heroe" | "intro" | "categorias" | "rejilla-productos" | "promesa" | "texto-y-foto" | "banner" | "preguntas" | "comparador" | "visor" | "test" | "cifras";
/** Las secciones que se tocan llegan con una plantilla importada: aquí se ordenan, se esconden y se quitan, pero su contenido no se cambia todavía. */
export const SOLO_DE_PLANTILLA: Tipo[] = ["comparador", "visor", "test", "cifras"];
export type Espaciado = "normal" | "amplio";
/** Una sección tal como la guarda la API. */
export interface SeccionGuardada { id: string; visible?: boolean; tipo: Tipo; props?: Record<string, unknown> }
export interface Ajustes {
  acento?: string | null; logo?: string | null; intro?: string | null; anuncio?: boolean;
  portada?: { titular?: string | null; boton?: string | null; foto?: string | null };
  inicio?: SeccionGuardada[]; colores?: { fondo?: string | null; texto?: string | null }; letras?: { titulos?: string | null; texto?: string | null };
  botones?: BotonesGuardados;
  animaciones?: { botones?: string | null; fotos?: string | null; secciones?: string | null; cesta?: string | null };
  espaciado?: Espaciado | null;
}
/** «libraryTemplateId» y «libraryVersion»: si el tema salió de una plantilla de la biblioteca, cuál y qué versión lleva puesta. */
export interface Tema { id: string; name: string; templateKey: string; templateName: string; isActive: boolean; designTokens: Ajustes; draftTokens: Ajustes | null; draftUpdatedAt: string | null; libraryTemplateId?: string | null; libraryVersion?: number | null }
export interface Temas { data: Tema[]; activeTemplate: string }

/** Las letras que sirve la aplicación de las tiendas (las mismas que acepta la API). */
export const LETRAS = ["Cormorant Garamond", "Jost", "Archivo", "Manrope", "Instrument Serif", "Inter Tight", "Anton", "Inter", "DM Serif Display", "DM Sans", "Space Grotesk", "Bricolage Grotesque"];

// ───────────── Lo que se está cambiando en pantalla ─────────────
export interface Pregunta { pregunta: string; respuesta: string }
/** Lo que se puede cambiar de una sección. Los textos vacíos son «lo que diga la plantilla» (o nada). */
export interface Props { titular: string; boton: string; foto: string | null; lado: Lado; texto: string; cantidad: number; titulo: string; categoria: string; enlace: string; lista: Pregunta[];
  /** En una rejilla de productos: cuál se recomienda (0 es ninguno) y con qué palabra. */
  recomendado: number; etiqueta: string;
  /** Lo guardado de una sección que llega con una plantilla (comparador, visor o test), para devolverlo igual al guardar. Del visor se cambian aquí las fotos de sus pestañas. */
  talCual: Record<string, unknown> }
export interface Seccion { id: string; tipo: Tipo; visible: boolean; props: Props }
export interface Pestana { nombre: string; titulo?: string | null; texto: string; foto?: string | null }
/** Las pestañas de un visor, tal como están guardadas. */
export const pestanasDe = (p: Props): Pestana[] => (Array.isArray(p.talCual.pestanas) ? (p.talCual.pestanas as Pestana[]) : []);
/** Los botones en pantalla. Vacío (o 0 en el grosor) es «como en la plantilla». */
export interface Botones { forma: FormaDeBoton | ""; estilo: EstiloDeBoton | ""; grosor: 0 | 1 | 2 | 3; fondo: string; texto: string; borde: string; mayusculas: "si" | "no" | "" }
export const BOTONES_DE_PLANTILLA: Botones = { forma: "", estilo: "", grosor: 0, fondo: "", texto: "", borde: "", mayusculas: "" };
/**
 * Lo que se mueve en la tienda, zona por zona, con las opciones de cada una (las mismas que acepta la API). La primera de cada
 * lista es la de costumbre: es la que hay si no se elige otra, y elegirla no guarda nada.
 */
export const ANIMACIONES = {
  botones: [{ valor: "ninguna", nombre: "Ninguna" }, { valor: "elevar", nombre: "Se eleva" }, { valor: "crecer", nombre: "Crece" }, { valor: "brillo", nombre: "Brillo" }],
  fotos: [{ valor: "acercar", nombre: "Se acercan" }, { valor: "ninguna", nombre: "Ninguna" }],
  secciones: [{ valor: "ninguna", nombre: "Ninguna" }, { valor: "aparecer", nombre: "Aparecen" }, { valor: "subir", nombre: "Suben" }],
  cesta: [{ valor: "las-dos", nombre: "Salta el icono y se abre la cesta" }, { valor: "salto", nombre: "Solo salta el icono" }, { valor: "deslizante", nombre: "Solo se abre la cesta" }, { valor: "ninguna", nombre: "Nada" }],
} as const;
export type Zona = keyof typeof ANIMACIONES;
export type Animaciones = Record<Zona, string>;
export const ANIMACIONES_DE_COSTUMBRE: Animaciones = { botones: ANIMACIONES.botones[0].valor, fotos: ANIMACIONES.fotos[0].valor, secciones: ANIMACIONES.secciones[0].valor, cesta: ANIMACIONES.cesta[0].valor };
export interface Estado { anuncio: boolean; logo: string | null; acento: string; fondo: string; texto: string; titulos: string; letra: string; botones: Botones; animaciones: Animaciones; espaciado: Espaciado; secciones: Seccion[] }
export const ESPACIADOS: { valor: Espaciado; nombre: string }[] = [{ valor: "normal", nombre: "Normal" }, { valor: "amplio", nombre: "Amplio" }];

/** Las esquinas que trae una plantilla, dichas como las tres formas que se pueden elegir. */
export const formaDe = (p: Plantilla): FormaDeBoton => (p.style.boton.radio === 0 ? "rectas" : p.style.boton.radio >= 40 ? "pildora" : "redondeadas");
function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
/** Cuánto se distinguen dos colores (de 1 a 21). Un texto se lee bien a partir de 4,5. */
export function contraste(a: string, b: string): number { const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m); return (x! + 0.05) / (y! + 0.05); }
/** La letra que mejor se lee sobre un color de botón: la que se propone si se lee; si no, blanca o casi negra. */
export const letraSobre = (fondo: string, propuesta: string): string =>
  (/^#[0-9a-fA-F]{6}$/.test(propuesta) && contraste(fondo, propuesta) >= 4.5 ? propuesta.toUpperCase() : contraste(fondo, "#FFFFFF") >= contraste(fondo, "#111111") ? "#FFFFFF" : "#111111");

export const TIPOS: Record<Tipo, { nombre: string; detalle: string; icono: string; unica: boolean }> = {
  heroe: { nombre: "Portada", detalle: "La foto grande con el titular y el botón.", icono: "foto", unica: true },
  intro: { nombre: "Presentación", detalle: "Una o dos frases sobre la tienda.", icono: "texto", unica: true },
  categorias: { nombre: "Categorías", detalle: "Las categorías principales, cada una con su foto.", icono: "capas", unica: true },
  "rejilla-productos": { nombre: "Productos", detalle: "Los destacados de la tienda o los de una categoría.", icono: "producto", unica: false },
  promesa: { nombre: "Promesas", detalle: "Cuándo llega el pedido, cómo se paga y cómo contactar.", icono: "escudo", unica: true },
  "texto-y-foto": { nombre: "Texto con foto", detalle: "Un apartado con título, texto y una foto al lado.", icono: "editar", unica: false },
  banner: { nombre: "Anuncio con foto", detalle: "Una foto a lo ancho con un título, para anunciar algo.", icono: "estrella", unica: false },
  preguntas: { nombre: "Preguntas frecuentes", detalle: "Las dudas de siempre, con su respuesta.", icono: "ayuda", unica: false },
  comparador: { nombre: "Comparador", detalle: "Una tabla que compara varias opciones; en el móvil se cambia de opción tocando.", icono: "capas", unica: false },
  visor: { nombre: "Visor por pestañas", detalle: "Al tocar una pestaña cambian la foto y su texto.", icono: "foto", unica: false },
  test: { nombre: "Test", detalle: "Unas preguntas tocables que recomiendan una opción.", icono: "ayuda", unica: false },
  cifras: { nombre: "Cifras", detalle: "Unos números grandes que cuentan desde cero al llegar a ellos.", icono: "estrella", unica: false },
};
export const ORDEN_DE_TIPOS: Tipo[] = ["texto-y-foto", "banner", "rejilla-productos", "preguntas", "heroe", "intro", "categorias", "promesa"];
export const TOPE_DE_SECCIONES = 20, TOPE_DE_PREGUNTAS = 20;

const VACIAS: Props = { titular: "", boton: "", foto: null, lado: "derecha", texto: "", cantidad: 0, titulo: "", categoria: "", enlace: "", lista: [], recomendado: 0, etiqueta: "", talCual: {} };
const cadena = (v: unknown): string => (typeof v === "string" ? v : "");
const cantidadPorDefecto = (tipo: Tipo, p: Plantilla) => (tipo === "categorias" ? p.home.categorias : tipo === "rejilla-productos" ? p.home.cantidad : 0);

/** Las propiedades de una sección guardada, listas para sus campos. */
function aProps(tipo: Tipo, guardadas: Record<string, unknown> | undefined, p: Plantilla): Props {
  const g = guardadas ?? {};
  return {
    titular: cadena(g.titular), boton: cadena(g.boton), foto: typeof g.foto === "string" ? g.foto : null, lado: g.lado === "izquierda" ? "izquierda" : "derecha",
    texto: cadena(g.texto), cantidad: typeof g.cantidad === "number" ? g.cantidad : cantidadPorDefecto(tipo, p), titulo: cadena(g.titulo), categoria: cadena(g.categoria), enlace: cadena(g.enlace),
    lista: Array.isArray(g.lista) ? g.lista.map((x) => ({ pregunta: cadena((x as Pregunta | null)?.pregunta), respuesta: cadena((x as Pregunta | null)?.respuesta) })) : [],
    recomendado: tipo === "rejilla-productos" && typeof g.recomendado === "number" ? g.recomendado : 0, etiqueta: tipo === "rejilla-productos" ? cadena(g.etiqueta) : "",
    talCual: SOLO_DE_PLANTILLA.includes(tipo) ? g : {},
  };
}

/** Una sección nueva de un tipo, con lo de la plantilla por delante. */
export function nueva(tipo: Tipo, id: string, p: Plantilla): Seccion {
  return { id, tipo, visible: true, props: { ...VACIAS, cantidad: cantidadPorDefecto(tipo, p), lista: tipo === "preguntas" ? [{ pregunta: "", respuesta: "" }] : [] } };
}

/**
 * De lo guardado (el borrador o lo publicado) a lo que se cambia en pantalla. Si la tienda aún no ha montado su portada, se parte
 * de la de la plantilla, con el titular, el botón, la foto y la presentación que tuviera puestos en «Aspecto»: así nada cambia de sitio.
 */
export function aEstado(a: Ajustes, p: Plantilla): Estado {
  const secciones: Seccion[] = Array.isArray(a.inicio)
    ? a.inicio.filter((x) => x && x.tipo in TIPOS && typeof x.id === "string").map((x) => ({ id: x.id, tipo: x.tipo, visible: x.visible !== false, props: aProps(x.tipo, x.props, p) }))
    : [
      { ...nueva("heroe", "portada", p), props: { ...VACIAS, titular: a.portada?.titular ?? "", boton: a.portada?.boton ?? p.home.boton, foto: a.portada?.foto ?? null } },
      { ...nueva("intro", "presentacion", p), props: { ...VACIAS, texto: a.intro ?? "" } },
      nueva("categorias", "categorias", p),
      { ...nueva("rejilla-productos", "destacados", p), props: { ...VACIAS, titulo: p.home.destacados, cantidad: p.home.cantidad } },
      nueva("promesa", "promesa", p),
    ];
  const zonas = Object.keys(ANIMACIONES) as Zona[];
  const animaciones = Object.fromEntries(zonas.map((z) => [z, ANIMACIONES[z].some((x) => x.valor === a.animaciones?.[z]) ? a.animaciones![z]! : ANIMACIONES_DE_COSTUMBRE[z]])) as Animaciones;
  const b = a.botones ?? {};
  const botones: Botones = { forma: b.forma ?? "", estilo: b.estilo ?? "", grosor: b.grosor ?? 0, fondo: b.fondo ?? "", texto: b.texto ?? "", borde: b.borde ?? "", mayusculas: b.mayusculas === true ? "si" : b.mayusculas === false ? "no" : "" };
  return { anuncio: a.anuncio !== false, logo: a.logo ?? null, acento: a.acento ?? "", fondo: a.colores?.fondo ?? "", texto: a.colores?.texto ?? "", titulos: a.letras?.titulos ?? "", letra: a.letras?.texto ?? "", botones, animaciones, espaciado: a.espaciado === "amplio" ? "amplio" : "normal", secciones };
}

const o = (v: string): string | null => v.trim() || null;
const boton = (p: Props) => (o(p.boton) ? { boton: o(p.boton), enlace: o(p.enlace) ?? "/coleccion" } : { boton: null, enlace: null });
const lado = (p: Props) => (p.lado === "izquierda" ? { lado: "izquierda" } : {});
export const preguntasCompletas = (p: Props): Pregunta[] => p.lista.map((x) => ({ pregunta: x.pregunta.trim(), respuesta: x.respuesta.trim() })).filter((x) => x.pregunta && x.respuesta);

/** Lo que le falta a una sección para poder guardarse y salir en la tienda. Vacío si no le falta nada. */
export function falta(s: Seccion): string[] {
  const p = s.props;
  if (s.tipo === "texto-y-foto") return [...(o(p.titulo) ? [] : ["el título"]), ...(o(p.texto) ? [] : ["el texto"])];
  if (s.tipo === "banner") return [...(o(p.titulo) ? [] : ["el título"]), ...(p.foto ? [] : ["la foto"])];
  if (s.tipo === "preguntas") return preguntasCompletas(p).length ? [] : ["al menos una pregunta con su respuesta"];
  return [];
}

function propsParaGuardar(s: Seccion): Record<string, unknown> {
  const p = s.props;
  switch (s.tipo) {
    case "heroe": return { titular: o(p.titular), boton: o(p.boton), foto: p.foto, ...lado(p) };
    case "intro": return { texto: o(p.texto) };
    case "categorias": return { cantidad: p.cantidad };
    case "rejilla-productos": return { titulo: o(p.titulo), cantidad: p.cantidad, categoria: o(p.categoria), recomendado: p.recomendado >= 1 && p.recomendado <= p.cantidad ? p.recomendado : null, etiqueta: p.recomendado ? o(p.etiqueta) : null };
    case "promesa": return {};
    case "texto-y-foto": return { titulo: p.titulo.trim(), texto: p.texto.trim(), foto: p.foto, ...lado(p), ...boton(p) };
    case "banner": return { titulo: p.titulo.trim(), texto: o(p.texto), foto: p.foto, ...boton(p) };
    case "preguntas": return { titulo: o(p.titulo), lista: preguntasCompletas(p) };
    // Las que llegan con una plantilla vuelven como vinieron.
    case "comparador": case "visor": case "test": case "cifras": return p.talCual;
  }
}

/**
 * De lo que hay en pantalla a lo que se manda a guardar. Las secciones sin terminar no se mandan (la API no las aceptaría):
 * se quedan en pantalla, avisando de lo que les falta. Lo de «Aspecto» que ya está dentro de las secciones (titular, foto y
 * presentación) no se repite fuera.
 */
export function aGuardar(e: Estado): { cuerpo: Ajustes; enviadas: string[] } {
  const completas = e.secciones.filter((s) => falta(s).length === 0);
  const cuerpo: Ajustes = {
    acento: o(e.acento), logo: e.logo, anuncio: e.anuncio,
    inicio: completas.map((s) => ({ id: s.id, tipo: s.tipo, visible: s.visible, props: propsParaGuardar(s) })),
    colores: { fondo: o(e.fondo), texto: o(e.texto) }, letras: { titulos: o(e.titulos), texto: o(e.letra) },
    botones: { forma: e.botones.forma || null, estilo: e.botones.estilo || null, grosor: e.botones.grosor || null, fondo: o(e.botones.fondo), texto: o(e.botones.texto), borde: o(e.botones.borde),
      mayusculas: e.botones.mayusculas === "si" ? true : e.botones.mayusculas === "no" ? false : null },
    animaciones: Object.fromEntries((Object.keys(ANIMACIONES) as Zona[]).map((z) => [z, e.animaciones[z] === ANIMACIONES_DE_COSTUMBRE[z] ? null : e.animaciones[z]])),
    espaciado: e.espaciado === "amplio" ? "amplio" : null,
  };
  return { cuerpo, enviadas: completas.map((s) => s.id) };
}

/** El nombre con el que se ve una sección en la lista: su título si lo tiene, y si no, el de su tipo. */
export const nombreDe = (s: Seccion): string => (s.tipo === "heroe" || s.tipo === "intro" ? "" : s.props.titulo.trim()) || TIPOS[s.tipo].nombre;

/** Un identificador nuevo para una sección de un tipo, que no choque con los que ya hay. */
export function idNuevo(tipo: Tipo, secciones: Seccion[]): string {
  const base = tipo === "rejilla-productos" ? "productos" : tipo;
  for (let n = 1; ; n++) { const id = n === 1 && TIPOS[tipo].unica ? base : `${base}-${n}`; if (!secciones.some((s) => s.id === id)) return id; }
}
