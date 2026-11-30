"use client";

import { useState, type FormEvent } from "react";
import { Icono } from "../../../../../componentes/Icono";
import { Hoja } from "../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Campo, Fila, Seleccion, Tarjeta, Vacio } from "../../../../../componentes/piezas";
import { aCampoDePorcentaje, aFraccion, aPorcentaje, conValor, nombreDePais, PAISES, type Tienda } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";

export interface TipoDeImpuesto { id: string; key: string; name: string; rates: number; products: number }
export interface Porcentaje { id: string; taxClassId: string; country: string; countryName: string; region: string | null; name: string; rate: string }
type Abierta = { tipo: "nuevo-tipo" } | { tipo: "renombrar"; de: TipoDeImpuesto } | { tipo: "borrar-tipo"; de: TipoDeImpuesto }
  | { tipo: "porcentaje"; de: TipoDeImpuesto; antes?: Porcentaje } | { tipo: "borrar-porcentaje"; antes: Porcentaje } | null;

export function Impuestos({ tienda, tipos, porcentajes, puedo }: { tienda: Tienda; tipos: TipoDeImpuesto[]; porcentajes: Porcentaje[]; puedo: boolean }) {
  const { ocupado, problema, limpiar, hacer } = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [malo, setMalo] = useState("");
  const cerrar = () => { setHoja(null); limpiar(); setMalo(""); };
  const raiz = `/stores/${tienda.id}`;
  const general = problema ? textoDe(problema) : "";

  function guardarTipo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    if (hoja?.tipo === "renombrar") void hacer(() => pedir("PATCH", `${raiz}/tax-classes/${hoja.de.id}`, { name }), "Nombre guardado", cerrar);
    else void hacer(() => pedir("POST", `${raiz}/tax-classes`, { name }), "Tipo de impuesto creado", cerrar);
  }
  function guardarPorcentaje(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "porcentaje") return;
    const f = new FormData(e.currentTarget);
    const rate = aFraccion(String(f.get("rate")));
    if (rate === null) { setMalo("Escribe un porcentaje entre 0 y 100, por ejemplo 21 o 10,5"); return; }
    setMalo("");
    const datos = { country: String(f.get("country")), region: String(f.get("region")).trim() || null, name: String(f.get("name")).trim(), rate };
    if (hoja.antes) void hacer(() => pedir("PATCH", `${raiz}/tax-rates/${hoja.antes!.id}`, datos), "Porcentaje guardado", cerrar);
    else void hacer(() => pedir("POST", `${raiz}/tax-rates`, { ...datos, taxClassId: hoja.de.id }), "Porcentaje añadido", cerrar);
  }

  return (
    <>
      <Tarjeta titulo={`Tipos de impuesto (${tipos.length})`} accion={puedo ? <button type="button" className="btn principal" onClick={() => setHoja({ tipo: "nuevo-tipo" })}><Icono n="mas" />Crear tipo</button> : undefined}>
        <p className="apagado" style={{ marginBottom: "var(--e3)" }}>
          Cada producto lleva un tipo de impuesto, y cada tipo dice qué porcentaje se aplica según el país del cliente. Los precios de esta tienda van <b>{tienda.pricesIncludeTax ? "con impuestos incluidos" : "sin impuestos incluidos"}</b>;
          {" "}se cambia en el apartado General.
        </p>
        {tipos.length === 0 ? <Vacio titulo="No hay tipos de impuesto" icono="porcentaje">Crea al menos uno para poder poner precio a los productos.</Vacio> : null}
      </Tarjeta>

      {tipos.map((t) => {
        const suyos = porcentajes.filter((p) => p.taxClassId === t.id);
        return (
          <div className="bloque" key={t.id}>
            <Tarjeta titulo={t.name} accion={puedo ? <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "porcentaje", de: t })}><Icono n="mas" />Añadir porcentaje</button> : undefined}>
              {suyos.length === 0 ? (
                <p className="apagado">Sin porcentajes: a los productos con este tipo no se les aplica impuesto en ningún país.</p>
              ) : (
                <ul className="lista">
                  {suyos.map((p) => (
                    <Fila key={p.id} larga titulo={<>{p.name} · <span className="num">{aPorcentaje(p.rate)}</span></>} detalle={`${p.countryName}${p.region ? ` · ${p.region}` : " · todo el país"}`}
                      derecha={puedo ? <div className="acc-f"><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "porcentaje", de: t, antes: p })}>Cambiar</button><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "borrar-porcentaje", antes: p })}>Borrar</button></div> : undefined} />
                  ))}
                </ul>
              )}
              {puedo ? (
                <div className="acciones sueltas" style={{ marginTop: "var(--e3)" }}>
                  <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "renombrar", de: t })}><Icono n="editar" />Cambiar el nombre</button>
                  {tipos.length > 1 ? <button type="button" className="discreto" onClick={() => setHoja({ tipo: "borrar-tipo", de: t })}>Borrar este tipo</button> : null}
                </div>
              ) : null}
            </Tarjeta>
          </div>
        );
      })}

      <Hoja abierta={hoja?.tipo === "nuevo-tipo" || hoja?.tipo === "renombrar"} alCerrar={cerrar} titulo={hoja?.tipo === "renombrar" ? "Cambiar el nombre" : "Crear un tipo de impuesto"} sub={hoja?.tipo === "renombrar" ? undefined : "Por ejemplo «Exento» o «Libros». Después le añades sus porcentajes."}>
        <form onSubmit={guardarTipo} noValidate>
          {general ? <Alerta>{general}</Alerta> : null}
          <Campo id="name" etiqueta="Nombre" defaultValue={hoja?.tipo === "renombrar" ? hoja.de.name : ""} error={errorDe(problema, "name")} maxLength={60} autoComplete="off" required />
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
          </div>
        </form>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "porcentaje"} alCerrar={cerrar} titulo={hoja?.tipo === "porcentaje" && hoja.antes ? "Cambiar el porcentaje" : "Añadir un porcentaje"} sub={hoja?.tipo === "porcentaje" ? `Tipo de impuesto: ${hoja.de.name}` : undefined}>
        {hoja?.tipo === "porcentaje" ? (
          <form onSubmit={guardarPorcentaje} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Seleccion id="country" etiqueta="País del cliente" defaultValue={hoja.antes?.country ?? tienda.country} error={errorDe(problema, "country")} opciones={conValor(conValor(PAISES, tienda.country), hoja.antes?.country ?? tienda.country)} />
            <Campo id="region" etiqueta="Región (opcional)" defaultValue={hoja.antes?.region ?? ""} error={errorDe(problema, "region")} maxLength={60} autoComplete="off" placeholder="Por ejemplo: Canarias" ayuda="Déjalo vacío si vale para todo el país." />
            <div className="par">
              <Campo id="name" etiqueta="Nombre" defaultValue={hoja.antes?.name ?? hoja.de.name} error={errorDe(problema, "name")} maxLength={60} autoComplete="off" required />
              <Campo id="rate" etiqueta="Porcentaje (%)" defaultValue={hoja.antes ? aCampoDePorcentaje(hoja.antes.rate) : ""} error={malo || errorDe(problema, "rate")} inputMode="decimal" autoComplete="off" placeholder="21" required />
            </div>
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "borrar-tipo"} alCerrar={cerrar} titulo="¿Borrar este tipo de impuesto?" sub={hoja?.tipo === "borrar-tipo" ? `«${hoja.de.name}» y sus porcentajes dejarán de existir. Solo se puede si ningún producto lo usa.` : undefined}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => hoja?.tipo === "borrar-tipo" && void hacer(() => pedir("DELETE", `${raiz}/tax-classes/${hoja.de.id}`), "Tipo de impuesto borrado", cerrar)}>{ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "borrar-porcentaje"} alCerrar={cerrar} titulo="¿Borrar este porcentaje?" sub={hoja?.tipo === "borrar-porcentaje" ? `«${hoja.antes.name}» (${aPorcentaje(hoja.antes.rate)}) para ${nombreDePais(hoja.antes.country)} dejará de aplicarse.` : undefined}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => hoja?.tipo === "borrar-porcentaje" && void hacer(() => pedir("DELETE", `${raiz}/tax-rates/${hoja.antes.id}`), "Porcentaje borrado", cerrar)}>{ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>
    </>
  );
}
