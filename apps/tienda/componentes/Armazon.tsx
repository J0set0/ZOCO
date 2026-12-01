// Lo que rodea cada página de la tienda: el aviso de envíos, la cabecera con el menú y la cesta, y el pie.
import type { Categoria, Tienda } from "../lib/api";
import { euros, plazo } from "../lib/formato";
import { ajuste, enlace, type Plantilla } from "../lib/plantilla";
import { Icono } from "./Iconos";

/** La frase del aviso: lo que la tienda puede prometer de verdad sobre sus envíos. Sin datos, no hay aviso. */
export function frasesDeEnvio(t: Tienda): string[] {
  if (!t.shipping) return [];
  const frases: string[] = [];
  if (t.shipping.freeOver) frases.push(Number(t.shipping.freeOver) === 0 ? "Envío gratuito" : `Envío gratuito desde ${euros(t.shipping.freeOver, t.currency)}`);
  const cuando = plazo(t.shipping.minDays, t.shipping.maxDays);
  if (cuando) frases.push(`Lo recibes ${cuando}`);
  return frases;
}

export function Cabecera({ t, p, base, categorias, unidades }: { t: Tienda; p: Plantilla; base: string; categorias: Categoria[]; unidades: number }) {
  const menu = [
    ...categorias.filter((c) => c.parentId === null && c.productCount > 0).slice(0, 4).map((c) => ({ label: c.name, to: `/coleccion/${c.slug}` })),
    ...p.navigation.main,
  ];
  const aviso = ajuste(p, "anuncio") === true && t.theme?.tokens?.anuncio !== false ? frasesDeEnvio(t) : [];
  return (
    <>
      <a className="saltar" href="#contenido">Ir al contenido</a>
      {aviso.length ? <div className="aviso versalitas">{aviso.map((f) => <span key={f}>{f}</span>)}</div> : null}
      <header className="contenedor cab">
        <div className="izq">
          <details className="menu-movil solo-movil">
            <summary aria-label="Abrir el menú"><Icono n="menu" /></summary>
            <nav aria-label="Menú">
              <a href={base}>Inicio</a>
              {menu.map((m) => <a key={m.to} href={enlace(base, m.to)}>{m.label}</a>)}
              <a href={`${base}/coleccion#buscar`}>Buscar</a>
            </nav>
          </details>
          <nav className="principal" aria-label="Principal">{menu.map((m) => <a key={m.to} href={enlace(base, m.to)}>{m.label}</a>)}</nav>
        </div>
        {t.theme?.images?.logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- el logo llega del almacén de la tienda con su tamaño
          <a className="marca con-logo" href={base}><img src={t.theme.images.logo.url} alt={t.name} width={t.theme.images.logo.width ?? undefined} height={t.theme.images.logo.height ?? undefined} /></a>
        ) : <a className="marca" href={base}>{t.name}</a>}
        <div className="iconos">
          <a className="icono-btn" href={`${base}/coleccion#buscar`} aria-label="Buscar"><Icono n="buscar" /></a>
          <a className="icono-btn" href={`${base}/cesta`} aria-label={unidades ? `Tu cesta, ${unidades === 1 ? "1 pieza" : `${unidades} piezas`}` : "Tu cesta, vacía"}>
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
        <div><h2>Tienda</h2>{raiz.map((c) => <a key={c.id} href={`${base}/coleccion/${c.slug}`}>{c.name}</a>)}<a href={`${base}/coleccion`}>Toda la colección</a></div>
        <div><h2>Ayuda</h2>
          {(t.pages ?? []).map((x) => <a key={x.slug} href={`${base}/pagina/${x.slug}`}>{x.title}</a>)}
          <a href={`${base}/cesta`}>Tu cesta</a>
          {t.contact.email ? <a href={`mailto:${t.contact.email}`}>{t.contact.email}</a> : null}
          {t.contact.phone ? <a href={`tel:${t.contact.phone.replace(/[^\d+]/g, "")}`}>{t.contact.phone}</a> : null}
        </div>
        <div><h2>Legal</h2>{p.navigation.footer.filter((e) => e.to === "/aviso-legal" || e.to === "/privacidad").map((e) => <a key={e.to} href={enlace(base, e.to)}>{e.label}</a>)}</div>
        <div><h2>Pagos</h2>{t.paymentMethods.map((f) => <span key={f.id} className="linea-pie">{f.name}</span>)}</div>
      </div>
      <div className="fin">© {anio} {t.legal.name ?? t.name}</div>
    </footer>
  );
}
