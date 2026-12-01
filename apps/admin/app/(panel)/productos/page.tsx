import { Exportar } from "../../../componentes/Exportar";
import { Importar } from "../../../componentes/Importar";
import type { Metadata } from "next";
import Link from "next/link";
import { ENTREGAS, ESTADOS_DE_PRODUCTO, type ProductoEnLista } from "../../../componentes/catalogo";
import { aEuros } from "../../../componentes/formato";
import { Icono } from "../../../componentes/Icono";
import { Cabecera, Pildora, SinPermiso, Vacio } from "../../../componentes/piezas";
import { leerDatos } from "../../servidor";
import { BarraDelCatalogo } from "./Barra";
import { tiendaElegida } from "./elegida";

export const metadata: Metadata = { title: "Productos" };
export const dynamic = "force-dynamic";

const precio = (p: ProductoEnLista): string => p.priceFrom === null ? "Sin precio" : p.priceFrom === p.priceTo ? aEuros(p.priceFrom, p.currency) : `${aEuros(p.priceFrom, p.currency)} – ${aEuros(p.priceTo!, p.currency)}`;

/** La foto de portada del producto, o el icono de cómo se entrega si aún no tiene fotos. */
function portada(p: ProductoEnLista) {
  // eslint-disable-next-line @next/next/no-img-element -- la foto viene del almacén de ZOCO, con la sesión
  return p.image ? <img className="miniatura" src={p.image.url} alt="" loading="lazy" /> : <span className="ic-l"><Icono n={ENTREGAS[p.delivery].icono} /></span>;
}

export default async function Productos({ searchParams }: { searchParams: Promise<{ tienda?: string; q?: string; estado?: string; cursor?: string }> }) {
  const { tienda: pedida, q = "", estado, cursor } = await searchParams;
  const e = await tiendaElegida(pedida);
  if (!e) return null;
  if (!e.ver) return <><Cabecera titulo="Productos" /><SinPermiso /></>;
  if (!e.tienda)
    return (
      <>
        <Cabecera titulo="Productos" />
        <section className="tarjeta">
          <Vacio titulo="Primero necesitas una tienda" icono="tienda" accion={<Link className="btn principal" href="/tiendas">Ir a Tiendas</Link>}>Los productos son de cada tienda. Crea una y vuelve aquí para dar de alta lo que vendes.</Vacio>
        </section>
      </>
    );
  const t = e.tienda, archivados = estado === "archivados";
  const consulta = new URLSearchParams({ limit: "30", status: archivados ? "archived" : "live", ...(q.trim() ? { q: q.trim() } : {}), ...(cursor ? { cursor } : {}) });
  const pagina = await leerDatos<{ data: ProductoEnLista[]; nextCursor: string | null }>(`/stores/${t.id}/products?${consulta.toString()}`);
  const productos = pagina?.data ?? [];
  const con = (extra: Record<string, string>) => "/productos?" + new URLSearchParams({ tienda: t.id, ...(archivados ? { estado: "archivados" } : {}), ...(q.trim() ? { q: q.trim() } : {}), ...extra }).toString();
  const puedeCrear = e.puedo && t.status !== "archived";
  const crear = puedeCrear ? <Link className="btn principal" href={`/productos/nuevo?tienda=${t.id}`}><Icono n="mas" />Crear producto</Link> : null;

  return (
    <>
      <Cabecera titulo="Productos">{e.permisos.includes("datos.importar") && t.status !== "archived" ? <Importar tiendaId={t.id} que="products" /> : null}{e.permisos.includes("clientes.exportar") ? <Exportar tiendaId={t.id} tiendaNombre={t.name} que="products" /> : null}{crear}</Cabecera>
      <BarraDelCatalogo tiendas={e.tiendas} tienda={t} />
      <form className="barra-f" method="get" action="/productos" role="search">
        <input type="hidden" name="tienda" value={t.id} />
        {archivados ? <input type="hidden" name="estado" value="archivados" /> : null}
        <div className="buscador">
          <Icono n="buscar" />
          <label htmlFor="busca-productos" className="oculto">Buscar producto por nombre o referencia</label>
          <input id="busca-productos" name="q" type="search" placeholder="Buscar por nombre o referencia…" defaultValue={q} autoComplete="off" enterKeyHint="search" />
        </div>
        <button type="submit" className="btn">Buscar</button>
      </form>
      <nav className="pestanas" aria-label="Qué productos ver">
        <Link prefetch={false} href={`/productos?tienda=${t.id}`} aria-current={archivados ? undefined : "page"}>En uso</Link>
        <Link prefetch={false} href={`/productos?tienda=${t.id}&estado=archivados`} aria-current={archivados ? "page" : undefined}>Archivados</Link>
      </nav>
      <section className="tarjeta" id="lista-productos">
        {productos.length === 0 ? (
          q.trim() ? <Vacio titulo="Ningún producto coincide" icono="buscar" accion={<Link className="btn" href={`/productos?tienda=${t.id}${archivados ? "&estado=archivados" : ""}`}>Quitar la búsqueda</Link>}>{`No hay nada con «${q.trim()}» en esta tienda.`}</Vacio>
            : archivados ? <Vacio titulo="No hay productos archivados" icono="archivar">Los productos que archives aparecerán aquí.</Vacio>
            : <Vacio titulo="Aún no hay productos" icono="producto" accion={crear}>{`Da de alta lo primero que vas a vender en «${t.name}»: con su precio, y con tallas o colores si los tiene.`}</Vacio>
        ) : (
          <>
            <table className="tabla solo-ordenador">
              <thead><tr><th>Producto</th><th>Estado</th><th className="sec">Entrega</th><th className="d">Precio</th><th className="c sec">Variantes</th><th className="c">Acciones</th></tr></thead>
              <tbody>
                {productos.map((p) => (
                  <tr key={p.id}>
                    <td><div className="nom">{portada(p)}<div style={{ minWidth: 0 }}><b>{p.title}</b><span>{p.sku ?? "Sin referencia"}</span></div></div></td>
                    <td><Pildora tono={ESTADOS_DE_PRODUCTO[p.status].tono} punto>{ESTADOS_DE_PRODUCTO[p.status].nombre}</Pildora></td>
                    <td className="num sec">{p.isBundle ? "Pack · se envía" : ENTREGAS[p.delivery].nombre}</td>
                    <td className="d num"><b>{precio(p)}</b></td>
                    <td className="c num sec">{p.variants}</td>
                    <td className="c"><Link prefetch={false} className="btn mini" href={`/productos/${t.id}/${p.id}`} aria-label={`Abrir ${p.title}`}>Abrir</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="lista solo-movil">
              {productos.map((p) => (
                <Link prefetch={false} key={p.id} className="fila" href={`/productos/${t.id}/${p.id}`}>
                  {portada(p)}
                  <div className="txt"><b>{p.title}</b><span>{`${precio(p)} · ${p.isBundle ? "pack" : p.variants === 1 ? "1 variante" : `${p.variants} variantes`}`}</span></div>
                  <div className="der"><Pildora tono={ESTADOS_DE_PRODUCTO[p.status].tono} punto>{ESTADOS_DE_PRODUCTO[p.status].nombre}</Pildora></div>
                </Link>
              ))}
            </div>
          </>
        )}
        {cursor || pagina?.nextCursor ? (
          <div className="acciones" style={{ marginTop: "var(--e4)" }}>
            {cursor ? <Link prefetch={false} className="btn" href={con({})}>Volver al principio</Link> : null}
            {pagina?.nextCursor ? <Link prefetch={false} className="btn" href={con({ cursor: pagina.nextCursor })}>Ver más productos</Link> : null}
          </div>
        ) : null}
      </section>
    </>
  );
}
