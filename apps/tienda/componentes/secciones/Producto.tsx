// La ficha de un producto y los que van con él.
import { notFound } from "next/navigation";
import type { Producto } from "../../lib/api";
import { leer } from "../../lib/api";
import { animacionesDe, numero, texto, type Seccion } from "../../lib/plantilla";
import { Comprar } from "../cliente/Comprar";
import { Tarjeta } from "../Tarjeta";
import { enFrase, type Contexto } from "./Inicio";
import { euros, plazo, u } from "../../lib/textos";
import { Visita } from "../cliente/Visita";

export const leerProducto = (tiendaId: string, slug: string) => (/^[a-z0-9-]{1,120}$/.test(slug) ? leer<Producto>(`/storefront/${tiendaId}/products/${slug}`) : Promise.resolve(null));

export async function Ficha({ c, slug }: { s: Seccion; c: Contexto; slug: string }) {
  const p = await leerProducto(c.t.id, slug);
  if (!p) notFound();
  const envio = c.t.shipping, cuando = envio ? plazo(envio.minDays, envio.maxDays) : null;
  const garantias = [
    p.giftCard ? u("Recibes el código por correo en cuanto se confirma el pago; se usa al pagar en esta tienda") : p.delivery === "download" ? u("Lo descargas en cuanto se confirma el pago") : cuando ? (envio?.freeOver ? u("Lo recibes {cuando}; envío gratis desde {importe}", { cuando, importe: euros(envio.freeOver, c.t.currency) }) : u("Lo recibes {cuando}", { cuando })) : null,
    c.t.paymentMethods.length ? u("Pago: {formas}", { formas: enFrase(c.t.paymentMethods.map((f) => f.name.toLowerCase())) }) : null,
  ].filter((x): x is string => x !== null);
  return (
    <div className="contenedor">
      <nav className="migas" aria-label={u("Estás en")}>
        <a href={c.base || "/"}>{u("Inicio")}</a> / <a href={`${c.base}/coleccion`}>{u("La colección")}</a> / {p.categories[0] ? <><a href={`${c.base}/coleccion/${p.categories[0].slug}`}>{p.categories[0].name}</a> / </> : null}<span aria-current="page">{p.title}</span>
      </nav>
      <Comprar p={p} tiendaId={c.t.id} base={c.base} garantias={garantias} confirma={["las-dos", "salto"].includes(animacionesDe(c.t.theme?.tokens?.animaciones).cesta)} />
      {/* Una ficha vista, para la analítica (en vista previa no se cuenta). */}
      {c.t.preview ? null : <Visita base={c.base} clase="producto" producto={p.id} />}
    </div>
  );
}

export async function Relacionados({ s, c, slug }: { s: Seccion; c: Contexto; slug: string }) {
  const p = await leerProducto(c.t.id, slug);
  if (!p?.related.length) return null;
  return (
    <section className="contenedor seccion" aria-labelledby={`t-${s.id}`}>
      <div className="titulo-sec"><h2 className="serif" id={`t-${s.id}`}>{texto(s.props, "titulo", u("Completa el conjunto"))}</h2></div>
      <div className="rejilla c4">{p.related.slice(0, numero(s.props, "cantidad", 4)).map((r) => <Tarjeta key={r.id} p={r} base={c.base} />)}</div>
    </section>
  );
}
