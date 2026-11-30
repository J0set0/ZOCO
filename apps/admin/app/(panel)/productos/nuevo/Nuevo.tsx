"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { enArbol, rutaDe, type Categoria, type Entrega, type Producto } from "../../../../componentes/catalogo";
import { avisar } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "../../../../componentes/pedir";
import { Alerta, Area, Campo, Casillas, Seleccion, Tarjeta } from "../../../../componentes/piezas";
import { aImporte, type Tienda } from "../../../../componentes/tiendas";

export function Nuevo({ tienda, impuestos, categorias }: { tienda: Tienda; impuestos: { id: string; name: string }[]; categorias: Categoria[] }) {
  const router = useRouter();
  const mixta = tienda.kind === "mixed";
  const [entrega, setEntrega] = useState<Entrega>(tienda.kind === "digital" ? "download" : "shipped");
  const [malos, setMalos] = useState<Record<string, string>>({});
  const [problema, setProblema] = useState<Problema | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), m: Record<string, string> = {};
    const texto = (campo: string) => String(f.get(campo) ?? "").trim();
    if (!texto("title")) m.title = "Escribe el nombre del producto";
    const precio = texto("amount"), anterior = texto("compareAtAmount"), coste = texto("costAmount"), peso = texto("weightGrams");
    if (precio && aImporte(precio) === null) m.amount = "Escribe un importe válido, por ejemplo 19,90";
    if (anterior && aImporte(anterior) === null) m.compareAtAmount = "Escribe un importe válido o déjalo vacío";
    if (anterior && !precio) m.compareAtAmount = "Pon antes el precio";
    if (!m.amount && !m.compareAtAmount && precio && anterior && Number(aImporte(anterior)) <= Number(aImporte(precio))) m.compareAtAmount = "Tiene que ser mayor que el precio";
    if (coste && aImporte(coste) === null) m.costAmount = "Escribe un importe válido o déjalo vacío";
    if (coste && !precio) m.costAmount = "Pon antes el precio";
    if (peso && !/^\d{1,7}$/.test(peso)) m.weightGrams = "El peso va en gramos, sin decimales";
    setMalos(m);
    if (Object.keys(m).length) return;
    setOcupado(true); setProblema(null);
    const r = await pedir<Producto>("POST", `/stores/${tienda.id}/products`, {
      title: texto("title"), description: texto("description") || null, vendor: texto("vendor") || null, delivery: entrega, taxClassId: texto("taxClassId") || null, categoryIds: f.getAll("categoryIds").map(String),
      variant: { sku: texto("sku") || null, barcode: texto("barcode") || null, ...(entrega === "shipped" && peso ? { weightGrams: Number(peso) } : {}),
        ...(precio ? { price: { amount: aImporte(precio), compareAtAmount: anterior ? aImporte(anterior) : null, costAmount: coste ? aImporte(coste) : null } } : {}) },
    });
    if (!r.ok) { setOcupado(false); setProblema(r.problema); return; }
    avisar("Producto creado", { sigue: true });
    router.push(`/productos/${tienda.id}/${r.datos.id}`); router.refresh();
  }
  /** Al corregir un campo se quita su aviso de error, sin esperar a volver a enviar. */
  const alEscribir = (e: FormEvent<HTMLFormElement>) => { const campo = (e.target as HTMLElement).id; setMalos((m) => (m[campo] ? Object.fromEntries(Object.entries(m).filter(([k]) => k !== campo)) : m)); };
  const de = (local: string, deLaApi: string) => malos[local] || errorDe(problema, deLaApi);
  const general = problema ? textoDe(problema) : "";

  return (
    <form onSubmit={crear} onInput={alEscribir} noValidate>
      {general ? <Alerta>{general}</Alerta> : null}
      <div className="pila doble">
        <Tarjeta titulo="Qué vendes">
          <Campo id="title" etiqueta="Nombre del producto" error={de("title", "title")} maxLength={200} autoComplete="off" placeholder={entrega === "download" ? "Por ejemplo: Plantilla de control de gastos" : "Por ejemplo: Maillot de manga corta"} required />
          <Area id="description" etiqueta="Descripción (opcional)" error={errorDe(problema, "description")} maxLength={20000} rows={5} placeholder="Qué es, para quién y qué lo hace distinto." />
          {mixta ? <Seleccion id="delivery" etiqueta="Cómo llega al cliente" value={entrega} onChange={(e) => setEntrega(e.target.value as Entrega)} error={errorDe(problema, "delivery")}
            opciones={[{ valor: "shipped", nombre: "Se envía: es un producto físico" }, { valor: "download", nombre: "Se descarga: es un producto digital" }]} /> : null}
          <Campo id="vendor" etiqueta="Marca o fabricante (opcional)" error={errorDe(problema, "vendor")} maxLength={120} autoComplete="off" />
          {categorias.length > 0 ? <Casillas compactas nombre="categoryIds" etiqueta="Categorías" error={errorDe(problema, "categoryIds")} opciones={enArbol(categorias).map((c) => ({ valor: c.id, nombre: rutaDe(c) }))} /> : null}
        </Tarjeta>

        <div className="pila">
          <Tarjeta titulo="Precio">
            <Campo id="amount" etiqueta={`Precio (${tienda.defaultCurrency})`} error={de("amount", "variant.price.amount")} inputMode="decimal" autoComplete="off" placeholder="0,00"
              ayuda={`${tienda.pricesIncludeTax ? "Con impuestos incluidos" : "Sin impuestos: se suman al pagar"}. Puedes dejarlo vacío y ponerlo después: sin precio no se puede poner a la venta.`} />
            <div className="par">
              <Campo id="compareAtAmount" etiqueta="Precio anterior, tachado" error={de("compareAtAmount", "variant.price.compareAtAmount")} inputMode="decimal" autoComplete="off" placeholder="Opcional" />
              <Campo id="costAmount" etiqueta="Lo que te cuesta a ti" error={de("costAmount", "variant.price.costAmount")} inputMode="decimal" autoComplete="off" placeholder="Opcional" />
            </div>
            <Seleccion id="taxClassId" etiqueta="Impuesto" error={errorDe(problema, "taxClassId")} opciones={impuestos.map((i) => ({ valor: i.id, nombre: i.name }))} />
          </Tarjeta>
          <Tarjeta titulo="Referencia">
            <div className="par">
              <Campo id="sku" etiqueta="Referencia (SKU)" error={errorDe(problema, "variant.sku") || errorDe(problema, "sku")} maxLength={64} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="Opcional" />
              <Campo id="barcode" etiqueta="Código de barras" error={errorDe(problema, "variant.barcode")} maxLength={64} autoComplete="off" inputMode="numeric" placeholder="Opcional" />
            </div>
            {entrega === "shipped" ? <Campo id="weightGrams" etiqueta="Peso (gramos)" error={de("weightGrams", "variant.weightGrams")} inputMode="numeric" autoComplete="off" placeholder="Opcional" ayuda="Con el paquete. Servirá para calcular el envío." /> : null}
            <p className="apagado mini">Si se vende en varias tallas o colores, las añades después de crearlo, en «Variantes y precios».</p>
          </Tarjeta>
        </div>
      </div>
      <div className="pie-asis">
        <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Creando…" : "Crear producto"}</button>
      </div>
    </form>
  );
}
