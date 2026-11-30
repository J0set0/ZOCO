"use client";

import { useState, type FormEvent } from "react";
import type { Caracteristica } from "../../../../componentes/catalogo";
import { Icono } from "../../../../componentes/Icono";
import { Hoja } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../componentes/pedir";
import { Alerta, Area, Campo, Fila, Pildora, Tarjeta, Vacio } from "../../../../componentes/piezas";
import { useAccion } from "../../../../componentes/usarAccion";

type Abierta = { tipo: "editar"; antes?: Caracteristica } | { tipo: "borrar"; antes: Caracteristica } | null;

export function Caracteristicas({ tiendaId, caracteristicas, puedo }: { tiendaId: string; caracteristicas: Caracteristica[]; puedo: boolean }) {
  const { ocupado, problema, limpiar, hacer } = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const cerrar = () => { setHoja(null); limpiar(); };
  const raiz = `/stores/${tiendaId}/attributes`;
  const general = problema ? textoDe(problema) : "";
  // Los errores de un valor concreto llegan como «values.2»: se enseñan todos bajo el mismo campo.
  const deValores = problema?.errors?.find((e) => e.field === "values" || e.field.startsWith("values."))?.message;

  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "editar") return;
    const f = new FormData(e.currentTarget);
    const datos = { name: String(f.get("name")).trim(), values: String(f.get("values")).split(/[\n,]/).map((v) => v.trim()).filter(Boolean) };
    if (hoja.antes) void hacer(() => pedir("PATCH", `${raiz}/${hoja.antes!.id}`, datos), "Característica guardada", cerrar);
    else void hacer(() => pedir("POST", raiz, datos), "Característica creada", cerrar);
  }

  return (
    <>
      <Tarjeta titulo={`Características (${caracteristicas.length})`} accion={puedo ? <button type="button" className="btn principal" onClick={() => setHoja({ tipo: "editar" })}><Icono n="mas" />Crear característica</button> : undefined}>
        <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Lo que distingue unas variantes de otras: la talla, el color, el formato… Se definen una vez y se usan en todos los productos de la tienda.</p>
        {caracteristicas.length === 0 ? (
          <Vacio titulo="Aún no hay características" icono="segmento">Si vendes un producto en varias tallas o colores, crea aquí «Talla» o «Color» con sus valores.</Vacio>
        ) : (
          <ul className="lista">
            {caracteristicas.map((c) => (
              <Fila key={c.id} larga titulo={c.name}
                detalle={<span className="extra" style={{ marginTop: 4 }}>{c.values.map((v) => <Pildora key={v.id}>{v.value}</Pildora>)}</span>}
                derecha={puedo ? <div className="acc-f"><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "editar", antes: c })}>Cambiar</button><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "borrar", antes: c })}>Borrar</button></div> : undefined} />
            ))}
          </ul>
        )}
      </Tarjeta>

      <Hoja abierta={hoja?.tipo === "editar"} alCerrar={cerrar} titulo={hoja?.tipo === "editar" && hoja.antes ? "Cambiar la característica" : "Crear una característica"}>
        {hoja?.tipo === "editar" ? (
          <form onSubmit={guardar} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="name" etiqueta="Nombre" defaultValue={hoja.antes?.name ?? ""} error={errorDe(problema, "name")} maxLength={60} autoComplete="off" placeholder="Por ejemplo: Talla" required />
            <Area id="values" etiqueta="Valores" defaultValue={hoja.antes?.values.map((v) => v.value).join("\n") ?? ""} error={deValores} rows={5} placeholder={"S\nM\nL"} ayuda="Uno por línea, en el orden en que quieres que se vean. No se puede quitar un valor que alguna variante esté usando." />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "borrar"} alCerrar={cerrar} titulo="¿Borrar esta característica?" sub={hoja?.tipo === "borrar" ? `«${hoja.antes.name}» y sus valores dejarán de existir. Solo se puede si ninguna variante la usa.` : undefined}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => hoja?.tipo === "borrar" && void hacer(() => pedir("DELETE", `${raiz}/${hoja.antes.id}`), "Característica borrada", cerrar)}>{ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>
    </>
  );
}
