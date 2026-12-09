// El catálogo de secciones: cada tipo de sección de la plantilla y la pieza que lo pinta. Un tipo que la tienda no conoce no se pinta.
import type { ReactNode } from "react";
import { pagina, type Seccion } from "../../lib/plantilla";
import { Cesta } from "./Cesta";
import { Coleccion, type Filtros } from "./Coleccion";
import { Pago, Pedido, type AvisoDePago } from "./Compra";
import { Banner, Categorias, Cifras, Comparador, Heroe, Intro, Preguntas, Promesa, Rejilla, TestDeSeccion, TextoYFoto, Visor, type Contexto } from "./Inicio";
import { NoEncontrada, TextoLegal } from "./Legal";
import { Propia } from "./Pagina";
import { Ficha, Relacionados } from "./Producto";
import { Visita } from "../cliente/Visita";

export interface Datos { slug?: string; filtros?: Filtros; clave?: string; nuevo?: boolean; pago?: AvisoDePago }

const CATALOGO: Record<string, (s: Seccion, c: Contexto, d: Datos) => ReactNode> = {
  heroe: (s, c) => <Heroe s={s} c={c} />,
  intro: (s, c) => <Intro s={s} c={c} />,
  categorias: (s, c) => <Categorias s={s} c={c} />,
  "rejilla-productos": (s, c) => <Rejilla s={s} c={c} />,
  promesa: (s, c) => <Promesa s={s} c={c} />,
  "texto-y-foto": (s, c) => <TextoYFoto s={s} c={c} />,
  banner: (s, c) => <Banner s={s} c={c} />,
  preguntas: (s, c) => <Preguntas s={s} c={c} />,
  comparador: (s, c) => <Comparador s={s} c={c} />,
  visor: (s, c) => <Visor s={s} c={c} />,
  test: (s, c) => <TestDeSeccion s={s} c={c} />,
  cifras: (s, c) => <Cifras s={s} c={c} />,
  coleccion: (s, c, d) => <Coleccion s={s} c={c} f={d.filtros ?? {}} />,
  "ficha-producto": (s, c, d) => <Ficha s={s} c={c} slug={d.slug ?? ""} />,
  relacionados: (s, c, d) => <Relacionados s={s} c={c} slug={d.slug ?? ""} />,
  cesta: (s, c) => <Cesta s={s} c={c} />,
  pago: (s, c) => <Pago s={s} c={c} />,
  pedido: (s, c, d) => <Pedido s={s} c={c} clave={d.clave ?? ""} nuevo={d.nuevo ?? false} pago={d.pago ?? null} />,
  "texto-legal": (s, c) => <TextoLegal s={s} c={c} />,
  "pagina-propia": (s, c, d) => <Propia s={s} c={c} slug={d.slug ?? ""} />,
  "no-encontrada": (s, c) => <NoEncontrada s={s} c={c} />,
};
export const TIPOS_CONOCIDOS = Object.keys(CATALOGO);

/**
 * Las secciones de una página, en su orden. La portada, si la tienda la ha montado con el constructor visual, son sus secciones
 * (las ocultas no salen); si no, las de la plantilla.
 */
export function secciones(id: string, c: Contexto): Seccion[] {
  const propia = id === "inicio" ? c.t.theme?.tokens?.inicio : undefined;
  if (Array.isArray(propia)) return propia.filter((x) => x.visible !== false).map((x) => ({ id: x.id, type: x.tipo, props: (x.props ?? {}) as Seccion["props"], components: [] }));
  return pagina(c.p, id).sections;
}

/** Qué clase de página es cada una, para la analítica. La del producto la apunta su ficha, que es la que sabe qué producto es. */
const CLASE_DE_VISITA: Record<string, string> = { inicio: "inicio", coleccion: "categoria", categoria: "categoria", pagina: "pagina", "aviso-legal": "pagina", privacidad: "pagina", cesta: "carrito", pago: "pago" };

/** Pinta las secciones de una página, en su orden. */
export function Pagina({ id, c, d = {} }: { id: string; c: Contexto; d?: Datos }) {
  return (
    <>
      {secciones(id, c).map((s) => { const pinta = CATALOGO[s.type]; return pinta ? <div key={s.id} data-seccion={s.type} data-id={s.id}>{pinta(s, c, d)}</div> : null; })}
      {/* Una página vista, para la analítica. En vista previa no se cuenta. */}
      {c.t.preview || id === "producto" ? null : <Visita base={c.base} clase={CLASE_DE_VISITA[id] ?? "otra"} />}
    </>
  );
}
