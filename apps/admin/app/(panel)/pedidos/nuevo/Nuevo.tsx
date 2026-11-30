"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import type { Producto, ProductoEnLista } from "../../../../componentes/catalogo";
import type { Cliente, ClienteEnLista, Direccion } from "../../../../componentes/clientes";
import { aEuros } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { avisar } from "../../../../componentes/Interactivas";
import type { EnvioDeTienda, Pedido } from "../../../../componentes/pedidos";
import { errorDe, pedir, textoDe, type Problema } from "../../../../componentes/pedir";
import { Alerta, Area, Campo, Fila, Seleccion, Tarjeta, Vacio } from "../../../../componentes/piezas";
import { aCampoDeImporte, aImporte, nombreDePais, type Tienda } from "../../../../componentes/tiendas";

interface Puesta { variantId: string; nombre: string; sku: string | null; unidades: number; precio: string }
const centimos = (importe: string) => Math.round(Number(importe) * 100);

/** Un pedido apuntado a mano: quién compra, qué lleva y a qué precio. Al guardarlo aparta el género y queda pendiente de cobro. */
export function Nuevo({ tienda, productos, clientes, envios }: { tienda: Tienda; productos: ProductoEnLista[]; clientes: ClienteEnLista[]; envios: EnvioDeTienda[] }) {
  const router = useRouter();
  const moneda = tienda.defaultCurrency, raiz = `/stores/${tienda.id}`;
  const [cliente, setCliente] = useState("");
  const [direcciones, setDirecciones] = useState<Direccion[]>([]);
  const [direccion, setDireccion] = useState("");
  const [envio, setEnvio] = useState("");
  const [puestas, setPuestas] = useState<Puesta[]>([]);
  const [opciones, setOpciones] = useState(productos);
  const [busca, setBusca] = useState("");
  const [buscado, setBuscado] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [producto, setProducto] = useState<Producto | null>(null);
  const [elegido, setElegido] = useState("");
  const [variante, setVariante] = useState("");
  const [cuantas, setCuantas] = useState("1");
  const [precio, setPrecio] = useState("");
  const [malos, setMalos] = useState<Record<string, string>>({});
  const [problema, setProblema] = useState<Problema | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const sin = (campo: string) => setMalos((m) => (m[campo] ? Object.fromEntries(Object.entries(m).filter(([k]) => k !== campo)) : m));
  const libres = producto ? producto.variants.filter((v) => !puestas.some((p) => p.variantId === v.id)) : [];
  const precioDe = (p: Producto, id: string) => aCampoDeImporte(p.variants.find((v) => v.id === id)?.prices.find((x) => x.currency === moneda)?.amount ?? null);
  const productosEnTotal = puestas.reduce((n, p) => n + centimos(p.precio) * p.unidades, 0);
  // El envío se ofrece según el país de la dirección elegida, y sale gratis a partir del importe que diga su forma de envío. La cuenta definitiva la hace el servidor al guardar.
  const adonde = direcciones.find((x) => x.id === direccion), posibles = adonde ? envios.filter((f) => f.countries.includes(adonde.country)) : [];
  const forma = posibles.find((f) => f.id === envio), gratis = Boolean(forma?.freeOver && productosEnTotal >= centimos(forma.freeOver));
  const portes = forma && !gratis ? centimos(forma.price) : 0, total = productosEnTotal + portes;

  async function elegirCliente(id: string) {
    setCliente(id); setDirecciones([]); setDireccion(""); setEnvio(""); sin("email");
    if (!id) return;
    const r = await pedir<Cliente>("GET", `${raiz}/customers/${id}`);
    if (r.ok) { setDirecciones(r.datos.addresses); setDireccion(r.datos.addresses.find((x) => x.isDefaultShipping)?.id ?? ""); }
  }
  async function buscar() {
    setBuscando(true);
    const texto = busca.trim();
    const r = await pedir<{ data: ProductoEnLista[] }>("GET", `${raiz}/products?` + new URLSearchParams({ limit: "100", ...(texto ? { q: texto } : {}) }).toString());
    setBuscando(false);
    if (!r.ok) { setProblema(r.problema); return; }
    setOpciones(r.datos.data); setBuscado(texto); setElegido(""); setProducto(null);
  }
  async function elegirProducto(id: string) {
    setElegido(id); setProducto(null); setVariante(""); setPrecio(""); sin("producto"); sin("precio");
    if (!id) return;
    const r = await pedir<Producto>("GET", `${raiz}/products/${id}`);
    if (!r.ok) { setProblema(r.problema); return; }
    const primera = r.datos.variants.find((v) => !puestas.some((p) => p.variantId === v.id) && v.isDefault) ?? r.datos.variants.find((v) => !puestas.some((p) => p.variantId === v.id));
    setProducto(r.datos); setVariante(primera?.id ?? ""); setPrecio(primera ? precioDe(r.datos, primera.id) : "");
  }
  function anadir() {
    const m: Record<string, string> = {}, v = libres.find((x) => x.id === variante), importe = aImporte(precio);
    if (!producto || !v) m.producto = "Elige qué producto lleva";
    if (!/^\d{1,6}$/.test(cuantas.trim()) || Number(cuantas) < 1) m.unidades = "Escribe cuántas unidades, sin decimales";
    if (importe === null) m.precio = "Escribe a cuánto se vende cada una, por ejemplo 59,90";
    setMalos(m);
    if (!producto || !v || Object.keys(m).length || importe === null) return;
    setPuestas((p) => [...p, { variantId: v.id, nombre: v.title === "Única" ? producto.title : `${producto.title} · ${v.title}`, sku: v.sku, unidades: Number(cuantas), precio: Number(importe).toFixed(2) }]);
    setElegido(""); setProducto(null); setVariante(""); setCuantas("1"); setPrecio("");
  }
  const conIntro = (hacer: () => void) => (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") { e.preventDefault(); hacer(); } };

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), m: Record<string, string> = {}, correo = String(f.get("email") ?? "").trim(), nota = String(f.get("customerNote") ?? "").trim();
    if (!cliente && !correo) m.email = "Elige un cliente o escribe el correo de quien compra";
    if (producto) m.items = "Has empezado una línea: pulsa «Añadir al pedido», o vuelve a dejar el producto sin elegir si no la quieres";
    else if (puestas.length === 0) m.items = "Añade al pedido al menos un producto";
    setMalos(m);
    if (Object.keys(m).length) return;
    setOcupado(true); setProblema(null);
    const d = adonde;
    const r = await pedir<Pedido>("POST", raiz + "/orders", { ...(cliente ? { customerId: cliente } : { email: correo }), customerNote: nota || null, items: puestas.map((p) => ({ variantId: p.variantId, quantity: p.unidades, unitPrice: p.precio })),
      ...(d && forma ? { shippingMethodId: forma.id } : {}), ...(d ? { shippingAddress: { name: d.name, company: d.company, taxId: d.taxId, line1: d.line1, line2: d.line2, city: d.city, region: d.region, postalCode: d.postalCode, country: d.country, phone: d.phone } } : {}) }, { "idempotency-key": crypto.randomUUID() });
    if (!r.ok) { setOcupado(false); setProblema(r.problema); return; }
    avisar(`Pedido ${r.datos.name} creado`, { sigue: true });
    router.push(`/pedidos/${tienda.id}/${r.datos.id}`); router.refresh();
  }
  const general = problema ? textoDe(problema) : "", deLineas = malos.items || problema?.errors?.find((x) => x.field.startsWith("items"))?.message;

  return (
    <form onSubmit={guardar} noValidate>
      {general ? <Alerta>{general}</Alerta> : null}
      <div className="pila doble">
        <Tarjeta titulo="Quién compra">
          <Seleccion id="customerId" etiqueta="Cliente" value={cliente} onChange={(e) => void elegirCliente(e.target.value)} error={errorDe(problema, "customerId")}
            opciones={[{ valor: "", nombre: "Sin ficha de cliente: escribo su correo" }, ...clientes.map((c) => ({ valor: c.id, nombre: c.name === c.email ? c.email : `${c.name} · ${c.email}` }))]} />
          {cliente ? (
            <>
              <Seleccion id="direccion" etiqueta="Dirección de envío" value={direccion} onChange={(e) => { setDireccion(e.target.value); setEnvio(""); }}
                opciones={[{ valor: "", nombre: "Sin dirección: lo recoge o es digital" }, ...direcciones.map((x) => ({ valor: x.id, nombre: `${x.line1} · ${x.postalCode} ${x.city}` }))]}
                ayuda={direcciones.length === 0 ? "Este cliente no tiene direcciones guardadas. Puedes añadírselas en su ficha." : undefined} />
              {adonde ? (
                <Seleccion id="envio" etiqueta="Gastos de envío" value={forma ? envio : ""} onChange={(e) => setEnvio(e.target.value)} error={errorDe(problema, "shippingMethodId")}
                  opciones={[{ valor: "", nombre: "Sin gastos de envío" }, ...posibles.map((f) => ({ valor: f.id, nombre: `${f.name} · ${aEuros(f.price, moneda)}${f.freeOver ? ` · gratis desde ${aEuros(f.freeOver, moneda)}` : ""}` }))]}
                  ayuda={posibles.length === 0 ? `Esta tienda no tiene formas de envío para ${nombreDePais(adonde.country)}. Se añaden en Tiendas, apartado Envíos.` : undefined} />
              ) : null}
            </>
          ) : <Campo id="email" etiqueta="Correo de quien compra" type="email" inputMode="email" autoComplete="off" maxLength={254} error={malos.email || errorDe(problema, "email")} onChange={() => sin("email")} placeholder="nombre@ejemplo.es" />}
          <Area id="customerNote" etiqueta="Nota del pedido (opcional)" maxLength={1000} rows={3} error={errorDe(problema, "customerNote")} placeholder="Por ejemplo: llamar antes de entregar." />
          <p className="apagado mini">Al guardarlo, el género queda apartado para este pedido y el pedido queda pendiente de cobro.</p>
        </Tarjeta>

        <Tarjeta titulo={`Qué lleva (${puestas.length})`}>
          {deLineas ? <Alerta>{deLineas}</Alerta> : null}
          {puestas.length === 0 ? <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Aún no lleva nada. Elige abajo el producto, cuántas unidades y a qué precio.</p> : (
            <ul className="lista plana" style={{ marginBottom: "var(--e3)" }}>
              {puestas.map((p) => (
                <Fila key={p.variantId} plana larga titulo={<>{p.nombre} · <span className="num">{aEuros((centimos(p.precio) * p.unidades / 100).toFixed(2), moneda)}</span></>}
                  detalle={[p.sku ? `Ref. ${p.sku}` : "", `${p.unidades.toLocaleString("es-ES")} × ${aEuros(p.precio, moneda)}`].filter(Boolean).join(" · ")}
                  derecha={<div className="acc-f"><button type="button" className="btn mini" aria-label={`Quitar ${p.nombre}`} onClick={() => { setPuestas((l) => l.filter((x) => x.variantId !== p.variantId)); sin("items"); setProblema(null); }}>Quitar</button></div>} />
              ))}
              {forma ? <Fila plana titulo={`Envío: ${forma.name}`} derecha={<b className="num" id="portes-pedido">{gratis ? "Gratis" : aEuros((portes / 100).toFixed(2), moneda)}</b>} /> : null}
              <Fila plana titulo={tienda.pricesIncludeTax ? "Total, impuestos incluidos" : "Suma, sin impuestos"} detalle={tienda.pricesIncludeTax ? undefined : "Los impuestos se añaden al guardar el pedido."} derecha={<b className="num" id="total-pedido">{aEuros((total / 100).toFixed(2), moneda)}</b>} />
            </ul>
          )}
          <div role="group" aria-labelledby="t-anadir">
            <h3 id="t-anadir" style={{ marginBottom: "var(--e3)" }}>Añadir un producto</h3>
            <div className="barra-f" style={{ marginBottom: "var(--e3)" }}>
              <div className="buscador">
                <Icono n="buscar" />
                <label htmlFor="busca-producto" className="oculto">Buscar por nombre o referencia</label>
                <input id="busca-producto" type="search" placeholder="Buscar por nombre o referencia…" value={busca} onChange={(e) => setBusca(e.target.value)} onKeyDown={conIntro(() => void buscar())} autoComplete="off" enterKeyHint="search" />
              </div>
              <button type="button" className="btn" disabled={buscando} onClick={() => void buscar()}>{buscando ? "Buscando…" : "Buscar"}</button>
            </div>
            {opciones.length === 0 ? (
              <Vacio titulo={buscado ? "Nada coincide" : "No hay productos"} icono="buscar">{buscado ? `No hay ningún producto con «${buscado}» en esta tienda.` : "Esta tienda no tiene productos todavía. Da de alta alguno en Productos."}</Vacio>
            ) : (
              <>
                <Seleccion id="producto" etiqueta="Producto" value={elegido} onChange={(e) => void elegirProducto(e.target.value)} error={malos.producto}
                  opciones={[{ valor: "", nombre: "Elige un producto" }, ...opciones.map((o) => ({ valor: o.id, nombre: o.title + (o.sku ? ` (${o.sku})` : "") }))]} />
                {producto && libres.length === 0 ? <Alerta tono="info">Ya has añadido todas las variantes de este producto.</Alerta> : null}
                {producto && libres.length > 0 ? (
                  <>
                    {producto.variants.length > 1 ? <Seleccion id="variante" etiqueta="Variante" value={variante} onChange={(e) => { setVariante(e.target.value); setPrecio(precioDe(producto, e.target.value)); sin("precio"); }}
                      opciones={libres.map((v) => ({ valor: v.id, nombre: v.title + (v.sku ? ` (${v.sku})` : "") }))} /> : null}
                    <div className="par">
                      <Campo id="unidades" etiqueta="Unidades" value={cuantas} onChange={(e) => { setCuantas(e.target.value); sin("unidades"); }} onKeyDown={conIntro(anadir)} error={malos.unidades} inputMode="numeric" autoComplete="off" />
                      <Campo id="precio" etiqueta={`Precio de cada una (${moneda})`} value={precio} onChange={(e) => { setPrecio(e.target.value); sin("precio"); }} onKeyDown={conIntro(anadir)} error={malos.precio} inputMode="decimal" autoComplete="off"
                        ayuda={tienda.pricesIncludeTax ? "Con impuestos incluidos. Sale el del catálogo; cámbialo si haces otro precio." : "Sin impuestos. Sale el del catálogo; cámbialo si haces otro precio."} />
                    </div>
                    <button type="button" className="btn suave" onClick={anadir}><Icono n="mas" />Añadir al pedido</button>
                  </>
                ) : null}
              </>
            )}
          </div>
        </Tarjeta>
      </div>
      <div className="pie-asis">
        <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar el pedido"}</button>
      </div>
    </form>
  );
}
