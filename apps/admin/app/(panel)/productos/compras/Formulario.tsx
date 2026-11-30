"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { nombreDeVariante, type CompraEntera, type Disponible, type Proveedor } from "../../../../componentes/compras";
import { aEuros } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { avisar } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "../../../../componentes/pedir";
import { Alerta, Campo, Fila, Seleccion, Tarjeta, Vacio } from "../../../../componentes/piezas";
import { aCampoDeImporte, aImporte, type Tienda } from "../../../../componentes/tiendas";

interface Puesta { variantId: string; nombre: string; sku: string | null; unidades: number; coste: string }
const centimos = (importe: string) => Math.round(Number(importe) * 100);
const conElige = (opciones: { valor: string; nombre: string }[], texto: string) => (opciones.length === 1 ? opciones : [{ valor: "", nombre: texto }, ...opciones]);

/** Un pedido de compra en borrador: a quién, adónde llega y qué se pide. Sirve para crearlo y para cambiarlo. */
export function Formulario({ tienda, proveedores, almacenes, disponibles, antes }: { tienda: Tienda; proveedores: Proveedor[]; almacenes: { id: string; name: string }[]; disponibles: Disponible[]; antes?: CompraEntera }) {
  const router = useRouter();
  const moneda = antes?.currency ?? tienda.defaultCurrency;
  const [puestas, setPuestas] = useState<Puesta[]>(() => (antes?.items ?? []).map((l) => ({ variantId: l.variantId, nombre: nombreDeVariante(l), sku: l.sku, unidades: l.quantityOrdered, coste: l.unitCost })));
  const [opciones, setOpciones] = useState(disponibles);
  const [busca, setBusca] = useState("");
  const [buscado, setBuscado] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [elegida, setElegida] = useState("");
  const [cuantas, setCuantas] = useState("");
  const [coste, setCoste] = useState("");
  const [malos, setMalos] = useState<Record<string, string>>({});
  const [problema, setProblema] = useState<Problema | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const libres = opciones.filter((o) => !puestas.some((p) => p.variantId === o.id));
  const marcada = libres.some((o) => o.id === elegida) ? elegida : (libres[0]?.id ?? "");
  const total = puestas.reduce((n, p) => n + centimos(p.coste) * p.unidades, 0);
  const sin = (campo: string) => setMalos((m) => (m[campo] ? Object.fromEntries(Object.entries(m).filter(([k]) => k !== campo)) : m));

  async function buscar() {
    setBuscando(true);
    const texto = busca.trim();
    const r = await pedir<{ data: Disponible[] }>("GET", `/stores/${tienda.id}/inventory?` + new URLSearchParams({ limit: "100", ...(texto ? { q: texto } : {}) }).toString());
    setBuscando(false);
    if (!r.ok) { setProblema(r.problema); return; }
    setOpciones(r.datos.data); setBuscado(texto); setElegida("");
  }
  function anadir() {
    const m: Record<string, string> = {}, v = libres.find((o) => o.id === marcada), importe = aImporte(coste);
    if (!v) m.variantId = "Elige qué producto pides";
    if (!/^\d{1,7}$/.test(cuantas.trim()) || Number(cuantas) < 1) m.unidades = "Escribe cuántas unidades, sin decimales";
    if (importe === null) m.coste = "Escribe lo que te cuesta cada una, por ejemplo 24,50";
    setMalos(m);
    if (!v || Object.keys(m).length || importe === null) return;
    setPuestas((p) => [...p, { variantId: v.id, nombre: nombreDeVariante(v), sku: v.sku, unidades: Number(cuantas), coste: Number(importe).toFixed(2) }]);
    setCuantas(""); setCoste(""); setElegida("");
  }
  const conIntro = (hacer: () => void) => (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") { e.preventDefault(); hacer(); } };

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), m: Record<string, string> = {};
    const proveedor = String(f.get("supplierId") ?? ""), almacen = String(f.get("warehouseId") ?? ""), fecha = String(f.get("expectedAt") ?? "");
    if (!proveedor) m.supplierId = "Elige a quién se lo pides";
    if (!almacen) m.warehouseId = "Elige a qué almacén llega";
    if (cuantas.trim() || coste.trim()) m.items = "Has empezado una línea: pulsa «Añadir a la lista» o borra lo escrito";
    else if (puestas.length === 0) m.items = "Añade a la lista al menos un producto";
    setMalos(m);
    if (Object.keys(m).length) return;
    setOcupado(true); setProblema(null);
    const cuerpo = { supplierId: proveedor, warehouseId: almacen, currency: moneda, expectedAt: fecha || null, items: puestas.map((p) => ({ variantId: p.variantId, quantity: p.unidades, unitCost: p.coste })) };
    const r = antes ? await pedir<CompraEntera>("PATCH", "/purchase-orders/" + antes.id, cuerpo) : await pedir<CompraEntera>("POST", "/purchase-orders", cuerpo);
    if (!r.ok) { setOcupado(false); setProblema(r.problema); return; }
    avisar(antes ? "Pedido de compra guardado" : "Pedido de compra creado en borrador", { sigue: true });
    router.push(`/productos/compras/${r.datos.id}?tienda=${tienda.id}`); router.refresh();
  }
  const general = problema ? textoDe(problema) : "", deLineas = malos.items || problema?.errors?.find((x) => x.field.startsWith("items"))?.message;

  return (
    <form onSubmit={guardar} noValidate>
      {general ? <Alerta>{general}</Alerta> : null}
      <div className="pila doble">
        <Tarjeta titulo="A quién y adónde">
          <Seleccion id="supplierId" etiqueta="Proveedor" defaultValue={antes?.supplierId ?? (proveedores.length === 1 ? proveedores[0].id : "")} onChange={() => sin("supplierId")} error={malos.supplierId || errorDe(problema, "supplierId")}
            opciones={conElige(proveedores.map((p) => ({ valor: p.id, nombre: p.name })), "Elige un proveedor")} />
          <Seleccion id="warehouseId" etiqueta="Almacén al que llega" defaultValue={antes?.warehouseId ?? (almacenes.length === 1 ? almacenes[0].id : "")} onChange={() => sin("warehouseId")} error={malos.warehouseId || errorDe(problema, "warehouseId")}
            opciones={conElige(almacenes.map((a) => ({ valor: a.id, nombre: a.name })), "Elige un almacén")} />
          <Campo id="expectedAt" etiqueta="Fecha prevista de llegada (opcional)" type="date" defaultValue={antes?.expectedAt ? antes.expectedAt.slice(0, 10) : ""} error={errorDe(problema, "expectedAt")} />
          <p className="apagado mini">Se guarda como borrador. El género entra en el almacén cuando apuntes que ha llegado, no antes.</p>
        </Tarjeta>

        <Tarjeta titulo={`Qué pides (${puestas.length})`}>
          {deLineas ? <Alerta>{deLineas}</Alerta> : null}
          {puestas.length === 0 ? <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Aún no hay nada en la lista. Elige abajo el producto, cuántas unidades y lo que te cuesta cada una.</p> : (
            <ul className="lista plana" style={{ marginBottom: "var(--e3)" }}>
              {puestas.map((p) => (
                <Fila key={p.variantId} plana larga titulo={<>{p.nombre} · <span className="num">{aEuros((centimos(p.coste) * p.unidades / 100).toFixed(2), moneda)}</span></>}
                  detalle={[p.sku ? `Ref. ${p.sku}` : "", `${p.unidades.toLocaleString("es-ES")} × ${aEuros(p.coste, moneda)}`].filter(Boolean).join(" · ")}
                  derecha={<div className="acc-f"><button type="button" className="btn mini" aria-label={`Quitar ${p.nombre}`} onClick={() => { setPuestas((l) => l.filter((x) => x.variantId !== p.variantId)); sin("items"); setProblema(null); }}>Quitar</button></div>} />
              ))}
              <Fila plana titulo="Total del pedido" derecha={<b className="num" id="total-compra">{aEuros((total / 100).toFixed(2), moneda)}</b>} />
            </ul>
          )}
          <div role="group" aria-labelledby="t-anadir">
            <h3 id="t-anadir" style={{ marginBottom: "var(--e3)" }}>Añadir un producto</h3>
            <div className="barra-f" style={{ marginBottom: "var(--e3)" }}>
              <div className="buscador">
                <Icono n="buscar" />
                <label htmlFor="busca-variante" className="oculto">Buscar por producto o referencia</label>
                <input id="busca-variante" type="search" placeholder="Buscar por producto o referencia…" value={busca} onChange={(e) => setBusca(e.target.value)} onKeyDown={conIntro(() => void buscar())} autoComplete="off" enterKeyHint="search" />
              </div>
              <button type="button" className="btn" disabled={buscando} onClick={() => void buscar()}>{buscando ? "Buscando…" : "Buscar"}</button>
            </div>
            {libres.length === 0 ? (
              <Vacio titulo={opciones.length === 0 ? (buscado ? "Nada coincide" : "No hay género que pedir") : "Ya está todo en la lista"} icono={opciones.length === 0 ? "buscar" : "ok"}>
                {opciones.length === 0 ? (buscado ? `No hay nada con «${buscado}» que lleve existencias en esta tienda.` : "Esta tienda no tiene productos que lleven existencias. Da de alta alguno que se envíe.") : "Busca otro producto si quieres añadir más."}
              </Vacio>
            ) : (
              <>
                <Seleccion id="variantId" etiqueta="Producto" value={marcada} onChange={(e) => { setElegida(e.target.value); sin("variantId"); }} error={malos.variantId}
                  opciones={libres.map((o) => ({ valor: o.id, nombre: nombreDeVariante(o) + (o.sku ? ` (${o.sku})` : "") }))} />
                <div className="par">
                  <Campo id="unidades" etiqueta="Unidades" value={cuantas} onChange={(e) => { setCuantas(e.target.value); sin("unidades"); sin("items"); }} onKeyDown={conIntro(anadir)} error={malos.unidades} inputMode="numeric" autoComplete="off" />
                  <Campo id="coste" etiqueta={`Coste de cada una (${moneda})`} value={coste} onChange={(e) => { setCoste(e.target.value); sin("coste"); sin("items"); }} onKeyDown={conIntro(anadir)} error={malos.coste} inputMode="decimal" autoComplete="off" placeholder={aCampoDeImporte("0.00")} />
                </div>
                <button type="button" className="btn suave" onClick={anadir}><Icono n="mas" />Añadir a la lista</button>
              </>
            )}
          </div>
        </Tarjeta>
      </div>
      <div className="pie-asis">
        <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : antes ? "Guardar los cambios" : "Guardar el borrador"}</button>
      </div>
    </form>
  );
}
