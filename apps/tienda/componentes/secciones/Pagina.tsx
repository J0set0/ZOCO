// Una página propia de la tienda («Sobre nosotros», «Envíos y devoluciones»…): sus bloques de texto, pintados siempre como texto.
import { notFound } from "next/navigation";
import { leer } from "../../lib/api";
import type { Seccion } from "../../lib/plantilla";
import type { Contexto } from "./Inicio";
import { u } from "../../lib/textos";

export interface PaginaPropia { title: string; slug: string; seo: { title: string; description: string | null }; content: { sections: { id: string; type: string; props: { titulo?: string; texto?: string } }[] } }
export const leerPagina = (tiendaId: string, slug: string) => (/^[a-z0-9-]{1,120}$/.test(slug) ? leer<PaginaPropia>(`/storefront/${tiendaId}/pages/${slug}`) : Promise.resolve(null));

/** Un texto escrito a mano: párrafos separados por una línea en blanco, y las líneas seguidas que empiezan por «- » como lista
 *  (también justo debajo de una frase, como «Para devolverlo:»). */
function Texto({ texto }: { texto: string }) {
  const piezas: ({ lista: false; lineas: string[] } | { lista: true; lineas: string[] })[] = [];
  for (const trozo of texto.split(/\n\s*\n/)) {
    let ultima: (typeof piezas)[number] | null = null;
    for (const linea of trozo.split("\n").map((l) => l.trim()).filter(Boolean)) {
      const lista = linea.startsWith("- ");
      if (!ultima || ultima.lista !== lista) { ultima = { lista, lineas: [] } as (typeof piezas)[number]; piezas.push(ultima); }
      ultima.lineas.push(lista ? linea.slice(2) : linea);
    }
  }
  return <>{piezas.map((p, i) => (p.lista ? <ul key={i}>{p.lineas.map((l, j) => <li key={j}>{l}</li>)}</ul> : <p key={i}>{p.lineas.join("\n")}</p>))}</>;
}

export async function Propia({ c, slug }: { s: Seccion; c: Contexto; slug: string }) {
  const p = await leerPagina(c.t.id, slug);
  if (!p) notFound();
  return (
    <article className="contenedor legal propia">
      <nav className="migas" aria-label={u("Estás en")}><a href={c.base || "/"}>{u("Inicio")}</a> / <span aria-current="page">{p.title}</span></nav>
      <h1 className="serif">{p.title}</h1>
      {p.content.sections.filter((b) => b.type === "texto" && b.props.texto).map((b) => (
        <section key={b.id}>{b.props.titulo ? <h2>{b.props.titulo}</h2> : null}<Texto texto={b.props.texto!} /></section>
      ))}
    </article>
  );
}
