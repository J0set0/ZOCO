// El catálogo de secciones: cada tipo de sección de la plantilla y la pieza que lo pinta. Un tipo que la tienda no conoce no se pinta.
import type { ReactNode } from "react";
import { pagina, type Seccion } from "../../lib/plantilla";
import { Cesta } from "./Cesta";
import { Coleccion, type Filtros } from "./Coleccion";
import { Pago, Pedido, type AvisoDePago } from "./Compra";
import { Categorias, Heroe, Intro, Promesa, Rejilla, type Contexto } from "./Inicio";
import { NoEncontrada, TextoLegal } from "./Legal";
import { Propia } from "./Pagina";
import { Ficha, Relacionados } from "./Producto";

export interface Datos { slug?: string; filtros?: Filtros; clave?: string; nuevo?: boolean; pago?: AvisoDePago }

const CATALOGO: Record<string, (s: Seccion, c: Contexto, d: Datos) => ReactNode> = {
  heroe: (s, c) => <Heroe s={s} c={c} />,
  intro: (s, c) => <Intro s={s} c={c} />,
  categorias: (s, c) => <Categorias s={s} c={c} />,
  "rejilla-productos": (s, c) => <Rejilla s={s} c={c} />,
  promesa: (s, c) => <Promesa s={s} c={c} />,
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

/** Pinta las secciones de una página de la plantilla, en su orden. */
export function Pagina({ id, c, d = {} }: { id: string; c: Contexto; d?: Datos }) {
  return <>{pagina(c.p, id).sections.map((s) => { const pinta = CATALOGO[s.type]; return pinta ? <div key={s.id} data-seccion={s.type}>{pinta(s, c, d)}</div> : null; })}</>;
}
