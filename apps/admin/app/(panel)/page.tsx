import Link from "next/link";
import { leerEstado, type Estado } from "../estado";
import { aEuros } from "../../componentes/formato";
import { Grafico } from "../../componentes/Grafico";
import { Icono } from "../../componentes/Icono";
import { COBROS_DE_PEDIDO, ESTADOS_DE_PEDIDO, type CobroDePedido, type EstadoDePedido } from "../../componentes/pedidos";
import { Cabecera, Cifra, Fila, Pildora, Tarjeta, Vacio } from "../../componentes/piezas";
import { ESTADOS, nombreDePais, TIPOS, type Tienda } from "../../componentes/tiendas";
import { leerDatos, leerSesion } from "../servidor";

export const dynamic = "force-dynamic";

/** Lo que dice la API de cómo van las tiendas a las que llega quien mira (GET /overview). */
interface Resumen {
  today: string; mailConfigured: boolean;
  sales: { currency: string; today: string; todayOrders: number; month: string; monthOrders: number; previousMonthToDate: string; average: string | null }[];
  ordersPlaced: { today: number; month: number };
  byDay: { currency: string; days: { day: string; amount: string }[] } | null;
  stores: { id: string; name: string; status: string; currency: string; monthSales: string; monthOrders: number; toShip: number; toCollect: number; lowStock: number }[];
  todo: { toShip: number; toCollect: number; lowStock: number };
  recentOrders: { id: string; storeId: string; storeName: string; number: number; total: string; currency: string; status: EstadoDePedido; paymentStatus: CobroDePedido; fulfillmentStatus: string; placedAt: string; customer: string | null }[];
}

function PildoraEstado({ estado }: { estado: Estado }) {
  return <Pildora tono={estado === "bien" ? "bien" : "error"}>{estado === "bien" ? "Funciona" : "No responde"}</Pildora>;
}
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const diaLargo = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const diaCorto = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });
const deDia = (dia: string) => new Date(dia + "T12:00:00Z");

/** El techo del gráfico: el primer número «redondo» (1, 2, 4, 5 u 8 seguido de ceros) que deja dentro la cifra más alta y se divide bien en cuatro. */
function tope(maximo: number): number {
  if (maximo <= 0) return 4;
  const base = 10 ** Math.floor(Math.log10(maximo));
  return [1, 2, 4, 5, 8, 10].map((f) => f * base).find((t) => t >= maximo && t >= 4) ?? 4;
}

/** Cuánto se lleva vendido respecto al mes pasado a estas alturas, dicho con palabras además de con la flecha. */
function comparado(mes: number, antes: number): { sube?: string; baja?: string; nota?: string } {
  if (antes <= 0) return mes > 0 ? { nota: "El mes pasado a estas alturas, nada" } : {};
  const cambio = Math.round(((mes - antes) / antes) * 100);
  if (cambio === 0) return { nota: "Igual que el mes pasado a estas alturas" };
  return cambio > 0 ? { sube: `${cambio} % más que el mes pasado a estas alturas` } : { baja: `${-cambio} % menos que el mes pasado a estas alturas` };
}

export default async function Inicio() {
  const [e, s] = await Promise.all([leerEstado(), leerSesion()]);
  const dentro = s.estado === "dentro" ? s.sesion : null;
  const permisos = dentro?.permissions ?? [];
  const [lista, r] = await Promise.all([
    permisos.includes("tiendas.ver") ? leerDatos<{ data: Tienda[] }>("/stores?limit=100") : null,
    permisos.includes("pedidos.ver") ? leerDatos<Resumen>("/overview") : null,
  ]);
  const tiendas = lista?.data ?? [];
  const puedeCrear = permisos.includes("tiendas.gestionar") && dentro?.storeId === null;
  const crear = puedeCrear ? <Link prefetch={false} className="btn principal" href="/tiendas/nueva"><Icono n="mas" />Crear tienda</Link> : null;
  const nombre = dentro?.user.name.trim().split(/\s+/)[0];
  const v = r?.sales[0] ?? null, otras = r?.sales.slice(1) ?? [];
  const variasTiendas = (r?.stores.length ?? 0) > 1;
  // Lo que hay que hacer, tienda por tienda: cada línea lleva a su lista ya filtrada.
  const porHacer = (r?.stores ?? []).flatMap((t) => [
    t.toShip > 0 ? { clave: t.id + "p", icono: "camion", titulo: plural(t.toShip, "pedido por preparar", "pedidos por preparar"), tienda: t.name, a: `/pedidos?tienda=${t.id}&ver=por-preparar`, boton: "Preparar" } : null,
    t.toCollect > 0 ? { clave: t.id + "c", icono: "euro", titulo: plural(t.toCollect, "transferencia por confirmar", "transferencias por confirmar"), tienda: t.name, a: `/pedidos?tienda=${t.id}&ver=por-cobrar`, boton: "Ver" } : null,
    t.lowStock > 0 && permisos.includes("existencias.ver") ? { clave: t.id + "e", icono: "aviso", titulo: plural(t.lowStock, "producto con pocas unidades", "productos con pocas unidades"), tienda: t.name, a: `/productos/existencias?tienda=${t.id}&ver=pocas`, boton: "Ver" } : null,
  ]).filter((x) => x !== null);
  const dias = r?.byDay?.days ?? [], de30 = dias.reduce((n, d) => n + Number(d.amount), 0);
  const techo = tope(Math.max(...dias.map((d) => Number(d.amount)), 0));
  const sinDecimales = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: r?.byDay?.currency ?? "EUR", maximumFractionDigits: 0, useGrouping: "always" }).format(n);
  const fecha = (dia: string) => diaCorto.format(deDia(dia)).replace(".", "");
  const mayor = Math.max(...(r?.stores ?? []).map((t) => Number(t.monthSales)), 0);
  return (
    <>
      <Cabecera titulo={nombre ? `👋 Hola, ${nombre}` : "👋 Hola"} sub={r ? `Así van tus tiendas hoy, ${diaLargo.format(deDia(r.today))}.` : "Aquí tienes tus tiendas."} />

      {r && v ? (
        <div className="rejilla cifras">
          <Cifra icono="euro" etiqueta="Ventas de hoy" valor={aEuros(v.today, v.currency)} nota={v.todayOrders > 0 ? plural(v.todayOrders, "pedido cobrado", "pedidos cobrados") : "Todavía ningún cobro"} />
          <Cifra icono="tendencia" etiqueta="Ventas del mes" valor={aEuros(v.month, v.currency)} {...comparado(Number(v.month), Number(v.previousMonthToDate))} />
          <Cifra icono="carro" etiqueta="Pedidos del mes" valor={String(r.ordersPlaced.month)} nota={r.ordersPlaced.today > 0 ? `${r.ordersPlaced.today} de hoy` : "Hoy, ninguno todavía"} />
          <Cifra icono="pedido" etiqueta="Compra media del mes" valor={v.average ? aEuros(v.average, v.currency) : "—"} nota={v.average ? "Por pedido cobrado" : "Sin pedidos cobrados"} />
        </div>
      ) : null}
      {otras.length > 0 ? <p className="mini apagado" style={{ marginTop: "var(--e2)" }}>Además, este mes: {otras.map((o) => aEuros(o.month, o.currency)).join(" y ")} en otras monedas.</p> : null}

      {r && r.stores.length > 0 ? (
        <div className="rejilla dos mitad" style={{ marginTop: "var(--e4)" }}>
          <Tarjeta titulo="Por hacer">
            {porHacer.length === 0 ? (
              <Vacio titulo="Todo al día" icono="ok">No hay pedidos por preparar ni transferencias por confirmar.</Vacio>
            ) : (
              <ul className="lista plana">
                {porHacer.map((x) => (
                  <Fila key={x.clave} plana larga icono={<span className="ic-l"><Icono n={x.icono} /></span>} titulo={x.titulo} detalle={variasTiendas ? x.tienda : undefined}
                    derecha={<Link prefetch={false} className="btn mini der" href={x.a} aria-label={`${x.boton}: ${x.titulo}${variasTiendas ? ` de ${x.tienda}` : ""}`}><Icono n="der" />{x.boton}</Link>} />
                ))}
              </ul>
            )}
            {!r.mailConfigured ? <p className="mini apagado" style={{ marginTop: "var(--e3)" }}><b>Falta el correo saliente:</b> los correos de los pedidos no se están enviando. Se pone en el servidor (ver la guía de instalación).</p> : null}
          </Tarjeta>

          <Tarjeta titulo="Últimos pedidos">
            {r.recentOrders.length === 0 ? (
              <Vacio titulo="Aún no hay pedidos" icono="carro">Cuando entre el primero, lo verás aquí.</Vacio>
            ) : (
              <ul className="lista plana enlaces">
                {r.recentOrders.map((p) => {
                  const estado = p.status === "cancelled" || p.status === "completed" ? ESTADOS_DE_PEDIDO[p.status] : COBROS_DE_PEDIDO[p.paymentStatus];
                  return (
                    <li key={p.id}>
                      <Link prefetch={false} className="fila plana" href={`/pedidos/${p.storeId}/${p.id}`} aria-label={`Pedido ${p.number}, ${aEuros(p.total, p.currency)}, ${estado.nombre}`}>
                        <div className="txt">
                          <b>#{p.number} · <span className="num">{aEuros(p.total, p.currency)}</span></b>
                          <span>{[p.customer ?? "Cliente sin datos", variasTiendas ? p.storeName : null].filter(Boolean).join(" · ")}</span>
                        </div>
                        <div className="der"><Pildora tono={estado.tono} punto>{estado.nombre}</Pildora></div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Tarjeta>
        </div>
      ) : null}

      {r && r.stores.length > 0 ? (
        <div className={variasTiendas ? "rejilla dos mitad" : "bloque"} style={{ marginTop: "var(--e4)" }}>
          <Tarjeta titulo="Ventas de los últimos 30 días" accion={de30 > 0 ? <b className="num">{aEuros(de30.toFixed(2), r.byDay!.currency)}</b> : undefined}>
            {de30 > 0 ? <Grafico id="ventas" etiqueta={`Lo cobrado cada día en los últimos 30 días: ${aEuros(de30.toFixed(2), r.byDay!.currency)} en total`} maximo={techo}
              ejeY={[1, 0.75, 0.5, 0.25, 0].map((f) => sinDecimales(techo * f))} ejeX={[0, 10, 20, 29].map((i) => fecha(dias[i]!.day))}
              series={[{ nombre: "Ventas", color: "#7842F6", valores: dias.map((d) => Number(d.amount)) }]} /> : <Vacio titulo="Aún no hay ventas que enseñar" icono="tendencia">Aquí verás lo cobrado cada día en cuanto entre el primer pedido pagado.</Vacio>}
          </Tarjeta>
          {variasTiendas ? (
            <Tarjeta titulo="Ventas del mes por tienda">
              <ul className="reparto">
                {r.stores.map((t) => (
                  <li key={t.id}>
                    <div><b>{t.name}</b><span><span className="num">{aEuros(t.monthSales, t.currency)}</span> <span className="apagado">· {plural(t.monthOrders, "pedido", "pedidos")}</span></span></div>
                    <div className="progreso" role="img" aria-label={`${mayor > 0 ? Math.round((Number(t.monthSales) / mayor) * 100) : 0} % de lo que vende la que más`}><i style={{ width: `${mayor > 0 ? Math.max(0, Math.round((Number(t.monthSales) / mayor) * 100)) : 0}%` }} /></div>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          ) : null}
        </div>
      ) : null}

      <div className="rejilla dos mitad" style={{ marginTop: "var(--e4)" }}>
        <Tarjeta titulo={`Mis tiendas (${tiendas.length})`} accion={tiendas.length > 0 ? crear : undefined}>
          {tiendas.length === 0 ? (
            <Vacio titulo="Aún no tienes tiendas" icono="tienda" accion={crear}>Crea la primera: eliges si vende productos físicos, digitales o los dos, y ZOCO la deja preparada.</Vacio>
          ) : (
            <div className="lista">
              {tiendas.slice(0, 6).map((t) => (
                <Link prefetch={false} key={t.id} className="fila" href={`/tiendas/${t.id}`}>
                  <span className="ic-l"><Icono n={TIPOS[t.kind].icono} /></span>
                  <div className="txt"><b>{t.name}</b><span>{TIPOS[t.kind].nombre} · {nombreDePais(t.country)}</span></div>
                  <div className="der"><Pildora tono={ESTADOS[t.status].tono} punto>{ESTADOS[t.status].nombre}</Pildora></div>
                </Link>
              ))}
            </div>
          )}
          {tiendas.length > 6 ? <div className="acciones" style={{ marginTop: "var(--e3)" }}><Link prefetch={false} className="btn" href="/tiendas">Ver todas las tiendas</Link></div> : null}
        </Tarjeta>

        <Tarjeta titulo="Estado de los servicios">
          <ul className="lista plana">
            <Fila plana titulo="API" detalle="El motor de la plataforma" derecha={<PildoraEstado estado={e.api} />} />
            <Fila plana titulo="Base de datos" detalle="Tiendas, productos y pedidos" derecha={<PildoraEstado estado={e.baseDeDatos} />} />
            <Fila plana titulo="Colas de tareas" detalle="Trabajos en segundo plano" derecha={<PildoraEstado estado={e.colas} />} />
            {r ? <Fila plana titulo="Correo saliente" detalle="Los correos de los pedidos" derecha={<Pildora tono={r.mailConfigured ? "bien" : "aviso"}>{r.mailConfigured ? "Puesto" : "Sin poner"}</Pildora>} /> : null}
          </ul>
          <p className="mini apagado" style={{ marginTop: "var(--e3)" }}>
            {e.version ? `Versión ${e.version}` : "La API no responde: arráncala con «pnpm arrancar»."}
          </p>
        </Tarjeta>
      </div>
    </>
  );
}
