"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { Grupo } from "../../../../componentes/clientes";
import { Icono } from "../../../../componentes/Icono";
import { Hoja } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../componentes/pedir";
import { Alerta, Campo, Fila, Tarjeta, Vacio } from "../../../../componentes/piezas";
import { useAccion } from "../../../../componentes/usarAccion";

type Abierta = { tipo: "editar"; antes?: Grupo } | { tipo: "borrar"; antes: Grupo } | null;

export function Grupos({ tiendaId, grupos, puedo }: { tiendaId: string; grupos: Grupo[]; puedo: boolean }) {
  const { ocupado, problema, limpiar, hacer } = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const cerrar = () => { setHoja(null); limpiar(); };
  const raiz = `/stores/${tiendaId}/segments`, general = problema ? textoDe(problema) : "";
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "editar") return;
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    if (hoja.antes) void hacer(() => pedir("PATCH", `${raiz}/${hoja.antes!.id}`, { name }), "Grupo guardado", cerrar);
    else void hacer(() => pedir("POST", raiz, { name }), "Grupo creado", cerrar);
  }
  return (
    <>
      <Tarjeta titulo={`Grupos (${grupos.length})`} accion={puedo ? <button type="button" className="btn principal" onClick={() => setHoja({ tipo: "editar" })}><Icono n="mas" />Crear grupo</button> : undefined}>
        <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Un grupo reúne clientes que quieres tratar igual: los del club, los mayoristas, los de una feria… Los metes y los sacas desde la ficha de cada cliente.</p>
        {grupos.length === 0 ? <Vacio titulo="Aún no hay grupos" icono="usuarios">Crea el primero, por ejemplo «Clientes del club».</Vacio> : (
          <ul className="lista">
            {grupos.map((g) => (
              <Fila key={g.id} larga titulo={g.name} detalle={g.customers === 1 ? "1 cliente" : `${g.customers} clientes`}
                derecha={<div className="acc-f">
                  <Link prefetch={false} className="btn mini" href={`/clientes?tienda=${tiendaId}&grupo=${g.id}`} aria-label={`Ver los clientes de ${g.name}`}>Ver clientes</Link>
                  {puedo ? <><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "editar", antes: g })}>Cambiar</button><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "borrar", antes: g })}>Borrar</button></> : null}
                </div>} />
            ))}
          </ul>
        )}
      </Tarjeta>
      <Hoja abierta={hoja?.tipo === "editar"} alCerrar={cerrar} titulo={hoja?.tipo === "editar" && hoja.antes ? "Cambiar el nombre del grupo" : "Crear un grupo"}>
        {hoja?.tipo === "editar" ? (
          <form onSubmit={guardar} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="name" etiqueta="Nombre" defaultValue={hoja.antes?.name ?? ""} error={errorDe(problema, "name")} maxLength={80} autoComplete="off" required />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>
      <Hoja abierta={hoja?.tipo === "borrar"} alCerrar={cerrar} titulo="¿Borrar este grupo?" sub={hoja?.tipo === "borrar" ? `«${hoja.antes.name}» dejará de existir. Sus clientes no se borran: solo dejan de estar en él.` : undefined}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => hoja?.tipo === "borrar" && void hacer(() => pedir("DELETE", `${raiz}/${hoja.antes.id}`), "Grupo borrado", cerrar)}>{ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>
    </>
  );
}
