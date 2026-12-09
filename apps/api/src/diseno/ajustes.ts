// ZOCO · Lo que una tienda ajusta de su plantilla (y lo que hace con el constructor visual). Sin dependencias: lo usan los temas,
// la tienda pública y los archivos.

/** Las letras que se pueden elegir: las mismas que sirve la aplicación de las tiendas (apps/tienda/lib/plantilla.ts). */
export const LETRAS = ["Cormorant Garamond", "Jost", "Archivo", "Manrope", "Instrument Serif", "Inter Tight", "Anton", "Inter", "DM Serif Display", "DM Sans", "Space Grotesk", "Bricolage Grotesque"] as const;
/** Las secciones que se pueden poner en la portada con el constructor visual, y lo que se puede cambiar de cada una. */
export type SeccionDeInicio = { id: string; visible: boolean } & (
  | { tipo: "heroe"; props: { titular?: string | null; boton?: string | null; foto?: string | null; lado?: "izquierda" | "derecha" } }
  | { tipo: "intro"; props: { texto?: string | null } }
  | { tipo: "categorias"; props: { cantidad?: number } }
  | { tipo: "rejilla-productos"; props: { titulo?: string | null; cantidad?: number; categoria?: string | null; recomendado?: number | null; etiqueta?: string | null } }
  | { tipo: "promesa"; props: Record<string, never> }
  | { tipo: "texto-y-foto"; props: { titulo: string; texto: string; foto?: string | null; lado?: "izquierda" | "derecha"; boton?: string | null; enlace?: string | null } }
  | { tipo: "banner"; props: { titulo: string; texto?: string | null; foto: string; boton?: string | null; enlace?: string | null } }
  | { tipo: "preguntas"; props: { titulo?: string | null; lista: { pregunta: string; respuesta: string }[] } }
  // Las tres secciones que se tocan: comparar opciones, ver el producto por pestañas y un test que recomienda una opción.
  | { tipo: "comparador"; props: { titulo?: string | null; columnas: string[]; destacada?: number | null; etiqueta?: string | null; filas: { nombre: string; valores: boolean[] }[]; boton?: string | null; enlace?: string | null } }
  | { tipo: "visor"; props: { titulo?: string | null; pestanas: { nombre: string; titulo?: string | null; texto: string; foto?: string | null }[] } }
  | { tipo: "test"; props: { titulo?: string | null; preguntas: { pregunta: string; respuestas: { texto: string; resultado: number }[] }[]; resultados: { nombre: string; texto: string; boton?: string | null; enlace?: string | null }[] } }
  // Unas pocas cifras grandes del producto o de la tienda, que cuentan desde cero al llegar a ellas.
  | { tipo: "cifras"; props: { titulo?: string | null; lista: { numero: number; texto: string }[] } }
);
/** Cuánto aire hay entre secciones y entre el texto y los bordes. El de costumbre es «normal». */
export const ESPACIADOS = ["normal", "amplio"] as const;
/** Lo que una tienda puede ajustar de su plantilla sin tocar su diseño. */
export interface AjustesDeTema {
  acento?: string | null; logo?: string | null; intro?: string | null; anuncio?: boolean;
  portada?: { titular?: string | null; boton?: string | null; foto?: string | null };
  /** La portada hecha con el constructor: sus secciones en orden. Sin esto, la de la plantilla. */
  inicio?: SeccionDeInicio[];
  /** El color del fondo y el del texto, si no se quieren los de la plantilla. */
  colores?: { fondo?: string | null; texto?: string | null };
  letras?: { titulos?: string | null; texto?: string | null };
  /** Cómo son los botones, si no se quieren los de la plantilla: sus esquinas, rellenos o solo con borde, sus colores y su letra. */
  botones?: AjustesDeBotones;
  /** Lo que se mueve en la tienda, zona por zona. Lo que no se dice va como de costumbre (ver ANIMACIONES). */
  animaciones?: AjustesDeAnimaciones;
  /** El aire entre secciones y a los lados del texto, si no se quiere el de costumbre. */
  espaciado?: (typeof ESPACIADOS)[number] | null;
}
/**
 * Las animaciones que se pueden elegir en cada zona. La primera de cada lista es la de costumbre (la que hay si no se elige otra):
 * los botones no se mueven, las fotos de producto se acercan al pasar, las secciones no se animan, y al añadir a la cesta salta su
 * icono y se abre la cesta desde un lado. La tienda las apaga todas a quien ha pedido menos movimiento en su aparato.
 */
export const ANIMACIONES = {
  botones: ["ninguna", "elevar", "crecer", "brillo"],
  fotos: ["acercar", "ninguna"],
  secciones: ["ninguna", "aparecer", "subir"],
  cesta: ["las-dos", "salto", "deslizante", "ninguna"],
} as const;
export type AjustesDeAnimaciones = { [Z in keyof typeof ANIMACIONES]?: (typeof ANIMACIONES)[Z][number] | null };
export const FORMAS_DE_BOTON = ["rectas", "redondeadas", "pildora"] as const;
export const ESTILOS_DE_BOTON = ["relleno", "borde"] as const;
export interface AjustesDeBotones {
  forma?: (typeof FORMAS_DE_BOTON)[number] | null; estilo?: (typeof ESTILOS_DE_BOTON)[number] | null; grosor?: 1 | 2 | 3 | null;
  /** El color del botón y el de su letra van juntos; el del borde, si no se dice, es el del botón. */
  fondo?: string | null; texto?: string | null; borde?: string | null; mayusculas?: boolean | null;
}
/** Todas las fotos que usa un tema: el logo, la de portada y las de sus secciones. */
export function fotosDe(a: AjustesDeTema): { campo: string; id: string }[] {
  const fotos: { campo: string; id: string }[] = [];
  if (a.logo) fotos.push({ campo: "logo", id: a.logo });
  if (a.portada?.foto) fotos.push({ campo: "portada.foto", id: a.portada.foto });
  a.inicio?.forEach((x, n) => {
    const f = (x.props as { foto?: string | null }).foto;
    if (f) fotos.push({ campo: `inicio.${n}.props.foto`, id: f });
    // El visor lleva una foto por pestaña.
    if (x.tipo === "visor") x.props.pestanas?.forEach((p, i) => { if (p?.foto) fotos.push({ campo: `inicio.${n}.props.pestanas.${i}.foto`, id: p.foto }); });
  });
  return fotos;
}
