// Lo que rodea cada página de la tienda: el aviso de envíos, la cabecera con el menú y la cesta, y el pie.
import type { Categoria, EnlaceDeMenu, Tienda } from "../lib/api";
import { ajuste, enlace, type Plantilla } from "../lib/plantilla";
import { Icono } from "./Iconos";
import { euros, piezas, plazo, u } from "../lib/textos";
import { Idiomas } from "./cliente/Idiomas";
import { MenuMovil } from "./cliente/MenuMovil";

/** La frase del aviso: lo que la tienda puede prometer de verdad sobre sus envíos. Sin datos, no hay aviso. */
export function frasesDeEnvio(t: Tienda): string[] {
  if (!t.shipping) return [];
  const frases: string[] = [];
  if (t.shipping.freeOver) frases.push(Number(t.shipping.freeOver) === 0 ? u("Envío gratuito") : u("Envío gratuito desde {importe}", { importe: euros(t.shipping.freeOver, t.currency) }));
  const cuando = plazo(t.shipping.minDays, t.shipping.maxDays);
  if (cuando) frases.push(u("Lo recibes {cuando}", { cuando }));
  return frases;
}

/** Los enlaces de un menú propio, listos para pintar: los de fuera se abren aparte y sin dar datos a la otra web. */
function propios(base: string, enlaces: EnlaceDeMenu[]) {
  return enlaces.map((e) => (e.url ? { label: e.label, href: e.url, fuera: true } : { label: e.label, href: enlace(base, e.path ?? "/"), fuera: false }));
}
const Enlace = ({ m }: { m: { label: string; href: string; fuera: boolean } }) => (m.fuera ? <a href={m.href} target="_blank" rel="noopener noreferrer">{m.label}</a> : <a href={m.href}>{m.label}</a>);

export function Cabecera({ t, p, base, categorias, unidades }: { t: Tienda; p: Plantilla; base: string; categorias: Categoria[]; unidades: number }) {
  // El menú propio de la tienda, si lo tiene; si no, el de siempre: sus categorías con productos y lo que traiga la plantilla.
  const menu = t.menus?.principal ? propios(base, t.menus.principal) : [
    ...categorias.filter((c) => c.parentId === null && c.productCount > 0).slice(0, 4).map((c) => ({ label: c.name, to: `/coleccion/${c.slug}` })),
    ...p.navigation.main,
  ].map((m) => ({ label: m.label, href: enlace(base, m.to), fuera: false }));
  const aviso = ajuste(p, "anuncio") === true && t.theme?.tokens?.anuncio !== false ? frasesDeEnvio(t) : [];
  return (
    <>
      <a className="saltar" href="#contenido">{u("Ir al contenido")}</a>
      {aviso.length ? <div className="aviso versalitas">{aviso.map((f) => <span key={f}>{f}</span>)}</div> : null}
      <header className="contenedor cab">
        <div className="izq">
          <details className="menu-movil solo-movil">
            <summary aria-label={u("Abrir el menú")}><Icono n="menu" /></summary>
            <nav aria-label={u("Menú")}>
              <a href={base || "/"}>{u("Inicio")}</a>
              {menu.map((m, i) => <Enlace key={i} m={m} />)}
              <a href={`${base}/coleccion#buscar`}>{u("Buscar")}</a>
            </nav>
          </details>
          <MenuMovil />
          <nav className="principal" aria-label={u("Principal")}>{menu.map((m, i) => <Enlace key={i} m={m} />)}</nav>
        </div>
        {t.theme?.images?.logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- el logo llega del almacén de la tienda con su tamaño
          <a className="marca con-logo" href={base || "/"}><img src={t.theme.images.logo.url} alt={t.name} width={t.theme.images.logo.width ?? undefined} height={t.theme.images.logo.height ?? undefined} /></a>
        ) : <a className="marca" href={base || "/"}>{t.name}</a>}
        <div className="iconos">
          <a className="icono-btn" href={`${base}/coleccion#buscar`} aria-label={u("Buscar")}><Icono n="buscar" /></a>
          <a className="icono-btn" href={`${base}/cuenta`} aria-label={u("Mi cuenta")}><Icono n="persona" /></a>
          <a className="icono-btn cesta-icono" href={`${base}/cesta`} aria-label={unidades ? u("Tu cesta, {piezas}", { piezas: piezas(unidades) }) : u("Tu cesta, vacía")}>
            <Icono n="cesta" />{unidades ? <span className="cuenta-cesta num" aria-hidden="true">{unidades > 99 ? "99+" : unidades}</span> : null}
          </a>
        </div>
      </header>
    </>
  );
}

export function Pie({ t, p, base, categorias }: { t: Tienda; p: Plantilla; base: string; categorias: Categoria[] }) {
  const raiz = categorias.filter((c) => c.parentId === null && c.productCount > 0).slice(0, 6);
  const anio = new Date().getFullYear();
  return (
    <footer className="pie">
      <div className="cols">
        <div><h2>{u("Tienda")}</h2>{t.menus?.pie ? propios(base, t.menus.pie).map((m, i) => <Enlace key={i} m={m} />)
          : <>{raiz.map((c) => <a key={c.id} href={`${base}/coleccion/${c.slug}`}>{c.name}</a>)}<a href={`${base}/coleccion`}>{u("Toda la colección")}</a></>}</div>
        <div><h2>{u("Ayuda")}</h2>
          {(t.pages ?? []).map((x) => <a key={x.slug} href={`${base}/pagina/${x.slug}`}>{x.title}</a>)}
          <a href={`${base}/cesta`}>{u("Tu cesta")}</a>
          {t.contact.email ? <a href={`mailto:${t.contact.email}`}>{t.contact.email}</a> : null}
          {t.contact.phone ? <a href={`tel:${t.contact.phone.replace(/[^\d+]/g, "")}`}>{t.contact.phone}</a> : null}
        </div>
        <div><h2>{u("Legal")}</h2>{p.navigation.footer.filter((e) => e.to === "/aviso-legal" || e.to === "/privacidad").map((e) => <a key={e.to} href={enlace(base, e.to)}>{e.label}</a>)}</div>
        <div><h2>{u("Pagos")}</h2>{t.paymentMethods.map((f) => <span key={f.id} className="linea-pie">{f.name}</span>)}</div>
      </div>
      <div className="fin">
        <span>© {anio} {t.legal.name ?? t.name}</span>
        {/* La base sin el idioma: el principal va sin nada detrás y los demás, con su código. */}
        <Idiomas idiomas={t.languages ?? [t.language]} actual={t.language} principal={t.defaultLanguage ?? t.language} base={t.defaultLanguage && t.language !== t.defaultLanguage ? base.slice(0, -(t.language.length + 1)) : base} />
      </div>
    </footer>
  );
}
