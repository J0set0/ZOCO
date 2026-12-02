// El aspecto de una tienda: su plantilla, lo que ajusta de ella y la portada que monta con el constructor visual.
// Aquí está lo que comparten el apartado «Aspecto» y el constructor: las formas de los datos, los tipos de sección y cómo se pasa
// de lo guardado a lo que se está cambiando en pantalla, y vuelta.

export interface Plantilla {
  key: string; name: string; description: string;
  /** La portada tal como la trae la plantilla: de aquí parte el constructor si la tienda aún no ha montado la suya. */
  home: { boton: string; destacados: string; cantidad: number; categorias: number };
  /** Sus colores y letras, para enseñarlos cuando la tienda no ha elegido otros. */
  style: { fondo: string; texto: string; acento: string; titulos: string; letra: string };
}
export type Lado = "izquierda" | "derecha";
export type Tipo = "heroe" | "intro" | "categorias" | "rejilla-productos" | "promesa" | "texto-y-foto" | "banner" | "preguntas";
/** Una sección tal como la guarda la API. */
export interface SeccionGuardada { id: string; visible?: boolean; tipo: Tipo; props?: Record<string, unknown> }
export interface Ajustes {
  acento?: string | null; logo?: string | null; intro?: string | null; anuncio?: boolean;
  portada?: { titular?: string | null; boton?: string | null; foto?: string | null };
  inicio?: SeccionGuardada[]; colores?: { fondo?: string | null; texto?: string | null }; letras?: { titulos?: string | null; texto?: string | null };
}
export interface Tema { id: string; name: string; templateKey: string; templateName: string; isActive: boolean; designTokens: Ajustes; draftTokens: Ajustes | null; draftUpdatedAt: string | null }
export interface Temas { data: Tema[]; activeTemplate: string }

/** Las letras que sirve la aplicación de las tiendas (las mismas que acepta la API). */
export const LETRAS = ["Cormorant Garamond", "Jost", "Archivo", "Manrope", "Instrument Serif", "Inter Tight", "Anton", "Inter", "DM Serif Display", "DM Sans", "Space Grotesk", "Bricolage Grotesque"];

// ───────────── Lo que se está cambiando en pantalla ─────────────
export interface Pregunta { pregunta: string; respuesta: string }
/** Lo que se puede cambiar de una sección. Los textos vacíos son «lo que diga la plantilla» (o nada). */
export interface Props { titular: string; boton: string; foto: string | null; lado: Lado; texto: string; cantidad: number; titulo: string; categoria: string; enlace: string; lista: Pregunta[] }
export interface Seccion { id: string; tipo: Tipo; visible: boolean; props: Props }
export interface Estado { anuncio: boolean; logo: string | null; acento: string; fondo: string; texto: string; titulos: string; letra: string; secciones: Seccion[] }

export const TIPOS: Record<Tipo, { nombre: string; detalle: string; icono: string; unica: boolean }> = {
  heroe: { nombre: "Portada", detalle: "La foto grande con el titular y el botón.", icono: "foto", unica: true },
  intro: { nombre: "Presentación", detalle: "Una o dos frases sobre la tienda.", icono: "texto", unica: true },
  categorias: { nombre: "Categorías", detalle: "Las categorías principales, cada una con su foto.", icono: "capas", unica: true },
  "rejilla-productos": { nombre: "Productos", detalle: "Los destacados de la tienda o los de una categoría.", icono: "producto", unica: false },
  promesa: { nombre: "Promesas", detalle: "Cuándo llega el pedido, cómo se paga y cómo contactar.", icono: "escudo", unica: true },
  "texto-y-foto": { nombre: "Texto con foto", detalle: "Un apartado con título, texto y una foto al lado.", icono: "editar", unica: false },
  banner: { nombre: "Anuncio con foto", detalle: "Una foto a lo ancho con un título, para anunciar algo.", icono: "estrella", unica: false },
  preguntas: { nombre: "Preguntas frecuentes", detalle: "Las dudas de siempre, con su respuesta.", icono: "ayuda", unica: false },
};
export const ORDEN_DE_TIPOS: Tipo[] = ["texto-y-foto", "banner", "rejilla-productos", "preguntas", "heroe", "intro", "categorias", "promesa"];
export const TOPE_DE_SECCIONES = 20, TOPE_DE_PREGUNTAS = 20;

const VACIAS: Props = { titular: "", boton: "", foto: null, lado: "derecha", texto: "", cantidad: 0, titulo: "", categoria: "", enlace: "", lista: [] };
const cadena = (v: unknown): string => (typeof v === "string" ? v : "");
const cantidadPorDefecto = (tipo: Tipo, p: Plantilla) => (tipo === "categorias" ? p.home.categorias : tipo === "rejilla-productos" ? p.home.cantidad : 0);

/** Las propiedades de una sección guardada, listas para sus campos. */
function aProps(tipo: Tipo, guardadas: Record<string, unknown> | undefined, p: Plantilla): Props {
  const g = guardadas ?? {};
  return {
    titular: cadena(g.titular), boton: cadena(g.boton), foto: typeof g.foto === "string" ? g.foto : null, lado: g.lado === "izquierda" ? "izquierda" : "derecha",
    texto: cadena(g.texto), cantidad: typeof g.cantidad === "number" ? g.cantidad : cantidadPorDefecto(tipo, p), titulo: cadena(g.titulo), categoria: cadena(g.categoria), enlace: cadena(g.enlace),
    lista: Array.isArray(g.lista) ? g.lista.map((x) => ({ pregunta: cadena((x as Pregunta | null)?.pregunta), respuesta: cadena((x as Pregunta | null)?.respuesta) })) : [],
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
  return { anuncio: a.anuncio !== false, logo: a.logo ?? null, acento: a.acento ?? "", fondo: a.colores?.fondo ?? "", texto: a.colores?.texto ?? "", titulos: a.letras?.titulos ?? "", letra: a.letras?.texto ?? "", secciones };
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
    case "rejilla-productos": return { titulo: o(p.titulo), cantidad: p.cantidad, categoria: o(p.categoria) };
    case "promesa": return {};
    case "texto-y-foto": return { titulo: p.titulo.trim(), texto: p.texto.trim(), foto: p.foto, ...lado(p), ...boton(p) };
    case "banner": return { titulo: p.titulo.trim(), texto: o(p.texto), foto: p.foto, ...boton(p) };
    case "preguntas": return { titulo: o(p.titulo), lista: preguntasCompletas(p) };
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
