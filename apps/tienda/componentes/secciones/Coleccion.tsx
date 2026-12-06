// La colección: todos los productos o los de una categoría, con buscador, orden y páginas.
import { notFound } from "next/navigation";
import type { Lista } from "../../lib/api";
import { leer, leerCategorias } from "../../lib/api";
import { ajuste, numero, texto, type Seccion } from "../../lib/plantilla";
import { ORDENES } from "../../lib/ordenes";
import { Ordenar } from "../cliente/Ordenar";
import { Icono } from "../Iconos";
import { Tarjeta } from "../Tarjeta";
import type { Contexto } from "./Inicio";
import { piezas, u } from "../../lib/textos";

export interface Filtros { categoria?: string; q?: string; orden?: string; desde?: string; pagina?: number }
type DeCategoria = Lista & { category: { name: string; slug: string; description: string | null; parentId: string | null; children: { name: string; slug: string }[] } };

export async function Coleccion({ s, c, f }: { s: Seccion; c: Contexto; f: Filtros }) {
  const orden = ORDENES.some((o) => o.valor === f.orden) ? f.orden! : "destacados";
  const q = (f.q ?? "").trim().slice(0, 80);
  const pp = ajuste(c.p, "productosPorPagina"), porPagina = typeof pp === "number" && pp >= 4 && pp <= 60 ? pp : 24;
  const consulta = new URLSearchParams({ limit: String(porPagina), sort: orden, ...(q ? { q } : {}), ...(f.desde ? { cursor: f.desde } : {}) });
  const [datos, categorias] = await Promise.all([
    f.categoria ? leer<DeCategoria>(`/storefront/${c.t.id}/categories/${f.categoria}?${consulta}`) : leer<Lista>(`/storefront/${c.t.id}/products?${consulta}`),
    leerCategorias(c.t.id),
  ]);
  if (!datos) notFound();
  const cat = "category" in datos ? (datos as DeCategoria).category : null;
  const padre = cat?.parentId ? categorias.find((x) => x.id === cat.parentId) : null;
  const titulo = cat?.name ?? (q ? u("Resultados de «{busqueda}»", { busqueda: q }) : texto(s.props, "titulo", u("La colección")));
  const aqui = `${c.base}/coleccion${cat ? `/${cat.slug}` : ""}`;
  const pagina = Math.max(1, f.pagina ?? 1);
  const siguiente = datos.nextCursor ? `${aqui}?${new URLSearchParams({ ...(q ? { q } : {}), ...(orden !== "destacados" ? { orden } : {}), desde: datos.nextCursor, p: String(pagina + 1) })}` : null;
  const subcategorias = cat ? cat.children : categorias.filter((x) => x.parentId === null && x.productCount > 0).map((x) => ({ name: x.name, slug: x.slug }));
  const total = datos.total ?? datos.data.length;
  return (
    <div className="contenedor">
      <nav className="migas" aria-label={u("Estás en")}>
        <a href={c.base || "/"}>{u("Inicio")}</a> / {cat ? <><a href={`${c.base}/coleccion`}>{u("La colección")}</a> / {padre ? <><a href={`${c.base}/coleccion/${padre.slug}`}>{padre.name}</a> / </> : null}<span aria-current="page">{cat.name}</span></> : <span aria-current="page">{u("La colección")}</span>}
      </nav>
      <div className="cabecera-col">
        <h1 className="serif">{titulo}</h1>
        {cat?.description ? <p>{cat.description}</p> : null}
      </div>
      {subcategorias.length > 1 || (cat && subcategorias.length) ? (
        <nav className="chips" aria-label={u("Categorías")}>{subcategorias.map((x) => <a key={x.slug} href={`${c.base}/coleccion/${x.slug}`}>{x.name}</a>)}</nav>
      ) : null}
      <div className="barra-col">
        <span className="num">{piezas(total)}{pagina > 1 ? ` · ${u("página {n}", { n: pagina })}` : ""}</span>
        <div className="acciones">
          <form className="buscar" method="get" action={`${c.base}/coleccion`} role="search" id="buscar">
            <label className="oculto" htmlFor="q">{u("Buscar en la tienda")}</label>
            <input id="q" name="q" type="search" defaultValue={q} placeholder={u("Buscar")} maxLength={80} autoComplete="off" enterKeyHint="search" />
            <button type="submit" aria-label={u("Buscar")}><Icono n="buscar" tam={18} /></button>
          </form>
          <Ordenar actual={orden} q={q} />
        </div>
      </div>
      {datos.data.length ? (
        <div className={`rejilla c${numero(s.props, "columnas", 3)}`}>{datos.data.map((p, i) => <Tarjeta key={p.id} p={p} base={c.base} prioridad={i < 2 && pagina === 1} />)}</div>
      ) : (
        <div className="vacio">
          <p className="serif">{q ? u("No hay nada que se llame «{busqueda}».", { busqueda: q }) : u("Aquí todavía no hay nada a la venta.")}</p>
          {q || cat ? <a className="boton claro" href={`${c.base}/coleccion`}>{u("Ver toda la colección")}</a> : null}
        </div>
      )}
      <div className="paginas">
        {pagina > 1 ? <a className="subrayado" href={`${aqui}${q || orden !== "destacados" ? `?${new URLSearchParams({ ...(q ? { q } : {}), ...(orden !== "destacados" ? { orden } : {}) })}` : ""}`}>{u("Volver al principio")}</a> : <span />}
        {siguiente ? <a className="boton claro" href={siguiente}>{u("Ver más")}</a> : null}
      </div>
    </div>
  );
}
