import type { Metadata } from "next";
import Link from "next/link";
import { aEuros } from "../../../componentes/formato";
import { Grafico, tope } from "../../../componentes/Grafico";
import { Icono } from "../../../componentes/Icono";
import { Alerta, Cabecera, Cifra, Fila, Pildora, SinPermiso, Tarjeta, Vacio } from "../../../componentes/piezas";
import { leerDatos, leerSesion } from "../../servidor";
import { ElegirTienda } from "./ElegirTienda";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Análisis" };

interface Margen { revenue: string; cost: string; amount: string; rate: number | null; coverage: number | null }
interface Cifras { visitors: number; pageViews: number; orders: number; sales: string; units: number; conversion: number | null; averageOrder: string | null; margin: Margen }
/** Lo que dice la API de las visitas y las ventas de un periodo (GET /analytics). */
interface Analitica {
  today: string; currency: string; otherCurrencies: string[]; storeId: string | null; counting: boolean;
  period: { from: string; to: string; days: number }; previous: { from: string; to: string; days: number };
  storeOptions: { id: string; name: string }[];
  totals: Cifras; previousTotals: Cifras;
  days: { day: string; visitors: number; orders: number; sales: string }[];
  funnel: { visitors: number; sawProduct: number; addedToCart: number; beganCheckout: number; purchased: number };
  stores: (Cifras & { id: string; name: string; status: string; previousSales: string; previousVisitors: number })[];
  products: { id: string; storeId: string; storeName: string; title: string; views: number; addToCarts: number; units: number; sales: string; margin: { amount: string; rate: number | null } | null }[];
  sources: { source: string | null; visitors: number; purchasers: number }[];
  devices: { device: string; visitors: number; purchasers: number }[];
  alerts: { severity: "info" | "warning" | "error"; title: string; detail: string; storeId: string | null }[];
}

const PERIODOS: { clave: string; nombre: string }[] = [{ clave: "7", nombre: "7 días" }, { clave: "30", nombre: "30 días" }, { clave: "90", nombre: "90 días" }, { clave: "mes", nombre: "Este mes" }];
const APARATOS: Record<string, { nombre: string; icono: string }> = { movil: { nombre: "Móvil", icono: "movil" }, tableta: { nombre: "Tableta", icono: "movil" }, ordenador: { nombre: "Ordenador", icono: "monitor" } };
const TONO_DE_AVISO = { error: "error", warning: "aviso", info: "info" } as const;

const numero = new Intl.NumberFormat("es-ES", { useGrouping: "always" });
const decimal = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1, useGrouping: "always" });
const diaCorto = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });
const fecha = (dia: string) => diaCorto.format(new Date(dia + "T12:00:00Z")).replace(".", "");
const plural = (n: number, uno: string, varios: string) => `${numero.format(n)} ${n === 1 ? uno : varios}`;
const porCiento = (n: number | null) => (n === null ? "—" : `${decimal.format(n)} %`);
const parte = (n: number, de: number) => (de > 0 ? Math.round((n / de) * 100) : 0);


/** Cuánto ha cambiado una cifra respecto al periodo anterior, dicho con palabras además de con la flecha. */
function comparado(ahora: number, antes: number): { sube?: string; baja?: string; nota?: string } {
  if (antes <= 0) return ahora > 0 ? { nota: "Antes, nada" } : {};
  const cambio = Math.round(((ahora - antes) / antes) * 100);
  if (cambio === 0) return { nota: "Igual que antes" };
  return cambio > 0 ? { sube: `${numero.format(cambio)} % más` } : { baja: `${numero.format(-cambio)} % menos` };
}
/** Lo mismo para lo que ya es un porcentaje (la conversión, el margen): la diferencia se dice en puntos. */
function enPuntos(ahora: number | null, antes: number | null): { sube?: string; baja?: string; nota?: string } {
  if (ahora === null || antes === null) return {};
  const cambio = Math.round((ahora - antes) * 10) / 10;
  if (cambio === 0) return { nota: "Igual que antes" };
  const puntos = `${decimal.format(Math.abs(cambio))} ${Math.abs(cambio) === 1 ? "punto" : "puntos"}`;
  return cambio > 0 ? { sube: `${puntos} más` } : { baja: `${puntos} menos` };
}

/** Las marcas del eje de los días: el primero, el último y dos por medio, sin repetir. */
function marcas(dias: { day: string }[]): string[] {
  const n = dias.length;
  return [...new Set([0, Math.round((n - 1) / 3), Math.round(((n - 1) * 2) / 3), n - 1])].map((i) => fecha(dias[i]!.day));
}

/** Una barra con su nombre y su cifra: para el embudo, los orígenes y los aparatos. */
function Barra({ nombre, cifra, detalle, ancho }: { nombre: string; cifra: string; detalle?: string; ancho: number }) {
  return (
    <li>
      <div><b>{nombre}</b><span><span className="num">{cifra}</span>{detalle ? <span className="apagado"> · {detalle}</span> : null}</span></div>
      <div className="progreso" role="img" aria-label={`${ancho} %`}><i style={{ width: `${Math.max(0, Math.min(100, ancho))}%` }} /></div>
    </li>
  );
}

export default async function Analisis({ searchParams }: { searchParams: Promise<{ periodo?: string; tienda?: string }> }) {
  const { periodo: pedido, tienda } = await searchParams;
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  if (!s.sesion.permissions.includes("analitica.ver")) return <><Cabecera titulo="Análisis" /><SinPermiso /></>;
  const periodo = PERIODOS.some((p) => p.clave === pedido) ? pedido! : "30";
  const elegida = tienda && /^[0-9a-f-]{36}$/i.test(tienda) ? tienda : null;
  const consulta = new URLSearchParams({ last: periodo === "mes" ? "month" : periodo, ...(elegida ? { storeId: elegida } : {}) });
  const a = await leerDatos<Analitica>(`/analytics?${consulta.toString()}`);
  if (!a) return <><Cabecera titulo="Análisis" /><Alerta>No se han podido leer las cifras. Vuelve a intentarlo dentro de un momento.</Alerta></>;
  if (a.storeOptions.length === 0)
    return <><Cabecera titulo="Análisis" /><section className="tarjeta"><Vacio titulo="Primero necesitas una tienda" icono="tienda" accion={<Link className="btn principal" href="/tiendas">Ir a Tiendas</Link>}>Aquí verás cuánta gente entra en tus tiendas, cuánta compra y cuánto te queda de lo vendido.</Vacio></section></>;

  // Sin una sola visita contada y sin un solo pedido cobrado, ni ahora ni antes: no hay cifras que enseñar.
  const nada = !a.counting && a.totals.orders === 0 && a.previousTotals.orders === 0 && a.products.length === 0;
  const enlace = (clave: string) => { const c = new URLSearchParams({ ...(clave !== "30" ? { periodo: clave } : {}), ...(elegida ? { tienda: elegida } : {}) }).toString(); return "/analisis" + (c ? "?" + c : ""); };
  const anteriores = a.period.days === 1 ? "el día anterior" : `los ${a.period.days} días anteriores`;

  return (
    <>
      <Cabecera titulo="Análisis" sub={`Del ${fecha(a.period.from)} al ${fecha(a.period.to)}, comparado con ${anteriores}.`} />
      {a.storeOptions.length > 1 ? <ElegirTienda tiendas={a.storeOptions} elegida={a.storeId} periodo={periodo} /> : null}
      <nav className="pestanas" aria-label="Periodo">
        {PERIODOS.map((p) => <Link key={p.clave} prefetch={false} href={enlace(p.clave)} aria-current={p.clave === periodo ? "page" : undefined}>{p.nombre}</Link>)}
      </nav>

      {nada ? (
        <section className="tarjeta">
          <Vacio titulo="Aún no hay nada que analizar" icono="analisis">
            Aquí verás cuánta gente entra en tus tiendas, cuánta compra, lo que vendes y lo que te queda. Las visitas se cuentan desde que una tienda está publicada, sin cookies y sin guardar datos de quien entra.
          </Vacio>
        </section>
      ) : <Cuerpo a={a} />}
    </>
  );
}

/** Las cifras del periodo: solo se pinta cuando hay algo que enseñar. */
function Cuerpo({ a }: { a: Analitica }) {
  const t = a.totals, antes = a.previousTotals, moneda = a.currency;
  const sinDecimales = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: moneda, maximumFractionDigits: 0, useGrouping: "always" }).format(n);
  const techoVisitas = tope(Math.max(...a.days.map((d) => d.visitors), 0)), techoVentas = tope(Math.max(...a.days.map((d) => Number(d.sales)), 0));
  const curva = a.days.length >= 2;
  const margen = t.margin, hayMargen = margen.rate !== null;
  const variasTiendas = a.stores.length > 1;
  const mayorOrigen = Math.max(...a.sources.map((o) => o.visitors), 0), todosLosAparatos = a.devices.reduce((n, d) => n + d.visitors, 0);
  const e = a.funnel;
  return (
    <>
      {!a.counting ? <Alerta tono="info"><b>Todavía no ha entrado nadie que contar.</b> Las visitas se cuentan desde que una tienda está publicada, sin cookies y sin guardar datos de quien entra. Las ventas y el margen salen de tus pedidos.</Alerta> : null}
      {a.otherCurrencies.length > 0 ? <Alerta tono="info">Las cifras de dinero son solo de lo cobrado en {moneda}. Lo cobrado en {a.otherCurrencies.join(", ")} no se suma: míralo eligiendo esa tienda.</Alerta> : null}

      {a.alerts.length > 0 ? (
        <div className="bloque">
          <Tarjeta titulo="Lo que merece atención" accion={<Pildora tono={a.alerts.some((x) => x.severity === "error") ? "error" : a.alerts.some((x) => x.severity === "warning") ? "aviso" : "info"}>{plural(a.alerts.length, "aviso", "avisos")}</Pildora>}>
            <ul className="lista plana">
              {a.alerts.map((x, i) => (
                <Fila key={i} plana larga icono={<span className={`ic-aviso ${TONO_DE_AVISO[x.severity]}`}><Icono n={x.severity === "info" ? "info" : "aviso"} /></span>} titulo={x.title} detalle={x.detail} />
              ))}
            </ul>
          </Tarjeta>
        </div>
      ) : null}

      <div className="rejilla cifras bloque">
        <Cifra icono="usuarios" etiqueta="Visitantes" valor={a.counting ? numero.format(t.visitors) : "—"} {...(a.counting ? comparado(t.visitors, antes.visitors) : { nota: "Aún sin visitas" })} />
        <Cifra icono="carro" etiqueta="Pedidos cobrados" valor={numero.format(t.orders)} {...comparado(t.orders, antes.orders)} />
        <Cifra icono="porcentaje" etiqueta="Conversión" valor={porCiento(t.conversion)} {...(t.conversion === null ? { nota: "Sin visitas" } : enPuntos(t.conversion, antes.conversion))} />
        <Cifra icono="euro" etiqueta="Ventas" valor={aEuros(t.sales, moneda)} {...comparado(Number(t.sales), Number(antes.sales))} />
        <Cifra icono="pedido" etiqueta="Compra media" valor={t.averageOrder ? aEuros(t.averageOrder, moneda) : "—"} {...(t.averageOrder && antes.averageOrder ? comparado(Number(t.averageOrder), Number(antes.averageOrder)) : { nota: t.averageOrder ? "Por pedido cobrado" : "Sin pedidos cobrados" })} />
        <Cifra icono="tendencia" etiqueta="Margen" valor={hayMargen ? porCiento(margen.rate) : "—"} {...(hayMargen ? (antes.margin.rate !== null ? enPuntos(margen.rate, antes.margin.rate) : { nota: `${aEuros(margen.amount, moneda)} sin IVA` }) : { nota: Number(t.sales) > 0 ? "Falta el coste de lo vendido" : "Sin ventas" })} />
        <Cifra icono="producto" etiqueta="Unidades vendidas" valor={numero.format(t.units)} {...comparado(t.units, antes.units)} />
        <Cifra icono="ojo" etiqueta="Páginas vistas" valor={a.counting ? numero.format(t.pageViews) : "—"} {...(a.counting ? comparado(t.pageViews, antes.pageViews) : { nota: "Aún sin visitas" })} />
      </div>
      {/* Por debajo de la mitad ya lo dice un aviso de arriba: no se repite. */}
      {hayMargen && margen.coverage !== null && margen.coverage < 100 && margen.coverage >= 50 ? (
        <p className="apagado nota-al-pie">El margen solo cuenta lo que tiene coste puesto: el {decimal.format(margen.coverage)} % de lo vendido. Pon el coste en la ficha de cada producto para verlo entero.</p>
      ) : null}

      <div className="rejilla a-la-par bloque">
        <Tarjeta titulo="Visitantes por día" accion={a.counting ? <b className="num">{numero.format(t.visitors)}</b> : undefined}>
          {a.counting && t.visitors > 0 && curva ? <Grafico id="visitas" etiqueta={`Visitantes de cada día del periodo: ${numero.format(t.visitors)} en total`} maximo={techoVisitas}
            ejeY={[1, 0.75, 0.5, 0.25, 0].map((f) => numero.format(techoVisitas * f))} ejeX={marcas(a.days)}
            series={[{ nombre: "Visitantes", color: "#7842F6", valores: a.days.map((d) => d.visitors) }]} />
            : <Vacio titulo={a.counting && t.visitors > 0 ? `${plural(t.visitors, "visitante", "visitantes")} hoy` : "Sin visitas en estos días"} icono="usuarios">{a.counting && t.visitors > 0 ? "Con un solo día no hay curva que dibujar: elige un periodo más largo." : "Aquí verás cuánta gente entra cada día en cuanto haya visitas."}</Vacio>}
        </Tarjeta>
        <Tarjeta titulo="Ventas por día" accion={Number(t.sales) > 0 ? <b className="num">{aEuros(t.sales, moneda)}</b> : undefined}>
          {Number(t.sales) > 0 && curva ? <Grafico id="ventas" etiqueta={`Lo cobrado cada día del periodo: ${aEuros(t.sales, moneda)} en total`} maximo={techoVentas}
            ejeY={[1, 0.75, 0.5, 0.25, 0].map((f) => sinDecimales(techoVentas * f))} ejeX={marcas(a.days)}
            series={[{ nombre: "Ventas", color: "#7842F6", valores: a.days.map((d) => Math.max(0, Number(d.sales))) }]} />
            : <Vacio titulo={Number(t.sales) > 0 ? `${aEuros(t.sales, moneda)} hoy` : "Sin ventas en estos días"} icono="tendencia">{Number(t.sales) > 0 ? "Con un solo día no hay curva que dibujar: elige un periodo más largo." : "Aquí verás lo cobrado cada día en cuanto entre un pedido pagado."}</Vacio>}
        </Tarjeta>
      </div>

      <div className="rejilla a-la-par bloque">
        <Tarjeta titulo="De entrar a comprar">
          {e.visitors > 0 ? (
            <ul className="reparto">
              <Barra nombre="Entraron" cifra={numero.format(e.visitors)} ancho={100} />
              <Barra nombre="Vieron un producto" cifra={numero.format(e.sawProduct)} detalle={`${parte(e.sawProduct, e.visitors)} %`} ancho={parte(e.sawProduct, e.visitors)} />
              <Barra nombre="Añadieron al carrito" cifra={numero.format(e.addedToCart)} detalle={`${parte(e.addedToCart, e.visitors)} %`} ancho={parte(e.addedToCart, e.visitors)} />
              <Barra nombre="Empezaron a pagar" cifra={numero.format(e.beganCheckout)} detalle={`${parte(e.beganCheckout, e.visitors)} %`} ancho={parte(e.beganCheckout, e.visitors)} />
              <Barra nombre="Compraron" cifra={numero.format(e.purchased)} detalle={`${parte(e.purchased, e.visitors)} %`} ancho={parte(e.purchased, e.visitors)} />
            </ul>
          ) : <Vacio titulo="Aún no hay camino que enseñar" icono="segmento">Aquí verás en qué paso se queda la gente: ver un producto, añadirlo, empezar a pagar y comprar.</Vacio>}
        </Tarjeta>
        <Tarjeta titulo="De dónde vienen">
          {a.sources.length > 0 ? (
            <ul className="reparto">
              {a.sources.map((o) => <Barra key={o.source ?? ""} nombre={o.source ?? "Directo o sin saber"} cifra={numero.format(o.visitors)} detalle={o.purchasers > 0 ? plural(o.purchasers, "compró", "compraron") : undefined} ancho={parte(o.visitors, mayorOrigen)} />)}
            </ul>
          ) : <Vacio titulo="Aún no se sabe" icono="enlace">Aquí verás desde qué webs llega la gente: buscadores, redes y enlaces.</Vacio>}
          {a.devices.length > 0 ? (
            <ul className="aparatos" aria-label="Con qué aparato entran">
              {a.devices.map((d) => <li key={d.device}><Icono n={APARATOS[d.device]?.icono ?? "monitor"} /><span>{APARATOS[d.device]?.nombre ?? d.device}</span><b className="num">{parte(d.visitors, todosLosAparatos)} %</b></li>)}
            </ul>
          ) : null}
        </Tarjeta>
      </div>

      {variasTiendas ? (
        <div className="bloque">
          <Tarjeta titulo="Tienda por tienda">
            <ul className="lista plana">
              {a.stores.map((x) => (
                <Fila key={x.id} plana larga titulo={x.name}
                  detalle={`${plural(x.visitors, "visitante", "visitantes")} · ${plural(x.orders, "pedido", "pedidos")} · conversión ${porCiento(x.conversion)}${x.margin.rate !== null ? ` · margen ${porCiento(x.margin.rate)}` : ""}`}
                  derecha={<div className="der"><b className="num">{aEuros(x.sales, moneda)}</b><Cambio ahora={Number(x.sales)} antes={Number(x.previousSales)} /></div>} />
              ))}
            </ul>
          </Tarjeta>
        </div>
      ) : null}

      <div className="bloque">
        <Tarjeta titulo="Productos">
          {a.products.length > 0 ? (
            <ul className="lista plana">
              {a.products.map((p) => (
                <Fila key={p.id} plana larga titulo={p.title}
                  detalle={`${variasTiendas ? p.storeName + " · " : ""}${plural(p.views, "vista", "vistas")} · ${plural(p.units, "vendida", "vendidas")}${p.margin?.rate != null ? ` · margen ${porCiento(p.margin.rate)}` : ""}`}
                  derecha={<div className="der"><b className="num">{aEuros(p.sales, moneda)}</b><span className="apagado cambio">sin IVA</span></div>} />
              ))}
            </ul>
          ) : <Vacio titulo="Aún no hay productos que enseñar" icono="producto">Aquí saldrán los productos más vistos y más vendidos del periodo.</Vacio>}
        </Tarjeta>
      </div>
    </>
  );
}

/** Debajo de la cifra de una tienda: cuánto ha cambiado respecto al periodo anterior. */
function Cambio({ ahora, antes }: { ahora: number; antes: number }) {
  const c = comparado(ahora, antes);
  if (c.sube) return <span className="sube cambio">↑ {c.sube}</span>;
  if (c.baja) return <span className="baja cambio">↓ {c.baja}</span>;
  return c.nota ? <span className="apagado cambio">{c.nota}</span> : null;
}
