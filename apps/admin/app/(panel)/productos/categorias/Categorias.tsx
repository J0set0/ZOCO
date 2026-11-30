"use client";

import { useState, type FormEvent } from "react";
import { enArbol, rutaDe, type Categoria } from "../../../../componentes/catalogo";
import { Icono } from "../../../../componentes/Icono";
import { Hoja } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../componentes/pedir";
import { Alerta, Area, Campo, Fila, Seleccion, Tarjeta, Vacio } from "../../../../componentes/piezas";
import { useAccion } from "../../../../componentes/usarAccion";

type Abierta = { tipo: "editar"; antes?: Categoria } | { tipo: "borrar"; antes: Categoria } | null;

export function Categorias({ tiendaId, categorias, puedo }: { tiendaId: string; categorias: Categoria[]; puedo: boolean }) {
  const { ocupado, problema, limpiar, hacer } = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const cerrar = () => { setHoja(null); limpiar(); };
  const raiz = `/stores/${tiendaId}/categories`, arbol = enArbol(categorias);
  const general = problema ? textoDe(problema) : "";
  // Una categoría no puede colgar de sí misma ni de las que tiene dentro.
  const dentroDe = (id: string): Set<string> => { const s = new Set([id]); for (let cambia = true; cambia;) { cambia = false; for (const c of categorias) if (c.parentId && s.has(c.parentId) && !s.has(c.id)) { s.add(c.id); cambia = true; } } return s; };
  const madres = hoja?.tipo === "editar" ? arbol.filter((c) => !hoja.antes || !dentroDe(hoja.antes.id).has(c.id)) : [];

  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "editar") return;
    const f = new FormData(e.currentTarget);
    const datos = { name: String(f.get("name")).trim(), parentId: String(f.get("parentId")) || null, description: String(f.get("description")).trim() || null };
    if (hoja.antes) void hacer(() => pedir("PATCH", `${raiz}/${hoja.antes!.id}`, datos), "Categoría guardada", cerrar);
    else void hacer(() => pedir("POST", raiz, datos), "Categoría creada", cerrar);
  }

  return (
    <>
      <Tarjeta titulo={`Categorías (${categorias.length})`} accion={puedo ? <button type="button" className="btn principal" onClick={() => setHoja({ tipo: "editar" })}><Icono n="mas" />Crear categoría</button> : undefined}>
        <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Sirven para ordenar el catálogo y, más adelante, el menú de la tienda. Una categoría puede tener otras dentro, y un producto puede estar en varias.</p>
        {categorias.length === 0 ? (
          <Vacio titulo="Aún no hay categorías" icono="capas">Crea la primera, por ejemplo «Ropa» o «Plantillas».</Vacio>
        ) : (
          <ul className="lista">
            {arbol.map((c) => (
              <Fila key={c.id} larga titulo={<span style={{ paddingLeft: c.nivel * 20, display: "block" }}>{c.name}</span>}
                detalle={<span style={{ paddingLeft: c.nivel * 20, display: "block" }}>{`${c.products === 1 ? "1 producto" : `${c.products} productos`}${c.children ? ` · ${c.children === 1 ? "1 categoría dentro" : `${c.children} categorías dentro`}` : ""}`}</span>}
                derecha={puedo ? <div className="acc-f"><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "editar", antes: c })}>Cambiar</button><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "borrar", antes: c })}>Borrar</button></div> : undefined} />
            ))}
          </ul>
        )}
      </Tarjeta>

      <Hoja abierta={hoja?.tipo === "editar"} alCerrar={cerrar} titulo={hoja?.tipo === "editar" && hoja.antes ? "Cambiar la categoría" : "Crear una categoría"}>
        {hoja?.tipo === "editar" ? (
          <form onSubmit={guardar} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="name" etiqueta="Nombre" defaultValue={hoja.antes?.name ?? ""} error={errorDe(problema, "name")} maxLength={120} autoComplete="off" required />
            <Seleccion id="parentId" etiqueta="Dentro de" defaultValue={hoja.antes?.parentId ?? ""} error={errorDe(problema, "parentId")} opciones={[{ valor: "", nombre: "Ninguna: es una categoría principal" }, ...madres.map((c) => ({ valor: c.id, nombre: rutaDe(c) }))]} />
            <Area id="description" etiqueta="Descripción (opcional)" defaultValue={hoja.antes?.description ?? ""} error={errorDe(problema, "description")} maxLength={5000} rows={3} />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "borrar"} alCerrar={cerrar} titulo="¿Borrar esta categoría?" sub={hoja?.tipo === "borrar" ? `«${hoja.antes.name}» dejará de existir. Sus productos no se borran: solo dejan de estar en ella.` : undefined}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => hoja?.tipo === "borrar" && void hacer(() => pedir("DELETE", `${raiz}/${hoja.antes.id}`), "Categoría borrada", cerrar)}>{ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>
    </>
  );
}
