// Las secciones de la portada: la foto grande, la presentación, las categorías, los productos destacados y lo que promete la tienda.
import type { Categoria, Lista, Tienda } from "../../lib/api";
import { leer, leerCategorias } from "../../lib/api";
import { euros, plazo } from "../../lib/formato";
import { enlace, numero, texto, type Plantilla, type Seccion } from "../../lib/plantilla";
import { Foto } from "../Foto";
import { Icono } from "../Iconos";
import { Tarjeta } from "../Tarjeta";

export interface Contexto { t: Tienda; base: string; p: Plantilla }
/** «Transferencia bancaria o contra reembolso»: una lista de nombres dentro de una frase, en minúscula salvo el primero. */
export const enFrase = (nombres: string[]): string => nombres.map((n, i) => (i ? n.charAt(0).toLowerCase() + n.slice(1) : n)).join(", ").replace(/, ([^,]*)$/, " o $1");
const destacados = (t: Tienda, cantidad: number) => leer<Lista>(`/storefront/${t.id}/products?limit=${cantidad}&sort=destacados`);
const raices = (cs: Categoria[]) => cs.filter((c) => c.parentId === null && c.productCount > 0);

export async function Heroe({ s, c }: { s: Seccion; c: Contexto }) {
  // Hasta que se pueda elegir la foto de portada (llega con los temas), sale la pieza más cara que quede, que en esta plantilla es la estrella.
  const [lista, categorias] = await Promise.all([leer<Lista>(`/storefront/${c.t.id}/products?limit=12&sort=precio_desc`), leerCategorias(c.t.id)]);
  const ajustes = c.t.theme?.tokens?.portada;
  const portada = c.t.theme?.images?.hero ?? (lista?.data.find((p) => p.image && p.available) ?? lista?.data.find((p) => p.image))?.image ?? null;
  const etiqueta = raices(categorias).slice(0, 3).map((x) => x.name).join(" · ");
  const titular = ajustes?.titular ?? c.t.seo.title ?? c.t.name;
  return (
    <section className={portada ? "heroe" : "heroe sin-foto-heroe"}>
      {portada ? <Foto foto={portada} nombre={titular} proporcion="var(--prop-heroe)" prioridad tamanos="100vw" /> : null}
      <div className="texto">
        {etiqueta ? <div className="versalitas">{etiqueta}</div> : null}
        <h1 className="serif">{titular}</h1>
        <a className="boton" href={enlace(c.base, texto(s.props, "to", "/coleccion"))}>{ajustes?.boton ?? texto(s.props, "boton", "Ver la colección")}</a>
      </div>
    </section>
  );
}

export function Intro({ c }: { s: Seccion; c: Contexto }) {
  const presentacion = c.t.theme?.tokens?.intro ?? c.t.seo.description;
  if (!presentacion) return null;
  return <section className="intro"><p className="serif">{presentacion}</p></section>;
}

export async function Categorias({ s, c }: { s: Seccion; c: Contexto }) {
  const todas = raices(await leerCategorias(c.t.id)).slice(0, numero(s.props, "cantidad", 3));
  if (todas.length < 2) return null; // con una sola categoría, la rejilla de productos ya lo dice todo
  const fotos = await Promise.all(todas.map((x) => leer<Lista>(`/storefront/${c.t.id}/products?limit=4&category=${x.slug}`)));
  return (
    <section className="contenedor seccion">
      <div className={`categorias n${todas.length}`}>
        {todas.map((x, i) => (
          <a key={x.id} className="categoria" href={`${c.base}/coleccion/${x.slug}`}>
            <Foto foto={fotos[i]?.data.find((p) => p.image)?.image ?? null} nombre={x.name} proporcion="1 / 1" tamanos="(min-width: 760px) 33vw, 100vw" />
            <b>{x.name}<Icono n="flecha" tam={20} /></b>
          </a>
        ))}
      </div>
    </section>
  );
}

export async function Rejilla({ s, c }: { s: Seccion; c: Contexto }) {
  // Lo agotado no se destaca: se piden de más y se enseñan los primeros que quedan.
  const cantidad = numero(s.props, "cantidad", 4), lista = await destacados(c.t, cantidad * 3);
  const quedan = lista?.data.filter((p) => p.available).slice(0, cantidad) ?? [];
  if (!quedan.length) return null;
  const titulo = texto(s.props, "titulo", "Lo más querido");
  return (
    <section className="contenedor seccion" aria-labelledby={`t-${s.id}`}>
      <div className="titulo-sec"><h2 className="serif" id={`t-${s.id}`}>{titulo}</h2><a className="subrayado" href={`${c.base}/coleccion`}>{texto(s.props, "enlace", "Ver todo")}</a></div>
      <div className={`rejilla c${numero(s.props, "columnas", 4)}`}>{quedan.map((p) => <Tarjeta key={p.id} p={p} base={c.base} />)}</div>
    </section>
  );
}

/** Lo que la tienda promete y puede cumplir: cuándo llega, desde cuánto no se paga el envío, cómo se paga y cómo contactar. */
export function Promesa({ s, c }: { s: Seccion; c: Contexto }) {
  const { t } = c, envio = t.shipping, cuando = envio ? plazo(envio.minDays, envio.maxDays) : null;
  const piezas = [
    envio ? { icono: "camion", titulo: cuando ? `Lo recibes ${cuando}` : "Enviamos a casa", detalle: envio.freeOver ? (Number(envio.freeOver) === 0 ? "El envío es gratis." : `El envío es gratis desde ${euros(envio.freeOver, t.currency)}.`) : `Enviamos a ${t.shipsTo.length === 1 && t.shipsTo[0] === "ES" ? "toda España" : `${t.shipsTo.length} países`}.` } : null,
    t.paymentMethods.length ? { icono: "pago", titulo: "Cómo pagar", detalle: `${enFrase(t.paymentMethods.map((f) => f.name))}.` } : null,
    t.contact.email ? { icono: "correo", titulo: "Estamos para ayudarte", detalle: t.contact.email } : null,
  ].filter((x) => x !== null);
  if (!piezas.length) return null;
  return (
    <section className="contenedor seccion" aria-label={texto(s.props, "titulo", "Comprar aquí")}>
      <ul className="promesa">{piezas.map((p) => <li key={p.titulo}><Icono n={p.icono} tam={26} /><b>{p.titulo}</b><span>{p.detalle}</span></li>)}</ul>
    </section>
  );
}
