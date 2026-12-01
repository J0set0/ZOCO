"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Icono } from "../../../../../componentes/Icono";
import { avisar, Hoja } from "../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Campo, Fila, Pildora, Seleccion, Tarjeta, Vacio } from "../../../../../componentes/piezas";
import type { Tienda } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";
import { estadoDe, MODELOS, type Pagina } from "./comun";

/** Las páginas propias de la tienda: lista y crear una nueva, en blanco o a partir de un modelo. */
export function Paginas({ tienda: t, paginas, puedo }: { tienda: Tienda; paginas: Pagina[]; puedo: boolean }) {
  const router = useRouter();
  const accion = useAccion();
  const [abierta, setAbierta] = useState(false);
  const [modelo, setModelo] = useState(MODELOS[0]!);
  const cerrar = () => { setAbierta(false); accion.limpiar(); };
  const crearBoton = puedo ? <button type="button" className="btn principal" onClick={() => setAbierta(true)}><Icono n="mas" />Crear página</button> : null;

  function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const title = String(new FormData(e.currentTarget).get("title")).trim();
    const content = { sections: modelo.bloques.map((titulo) => ({ type: "texto", props: { ...(titulo ? { titulo } : {}), texto: "" } })) };
    void accion.hacer(() => pedir<Pagina>("POST", `/stores/${t.id}/pages`, { title, content }), undefined, (p) => { avisar("Página creada", { sigue: true }); router.push(`/tiendas/${t.id}/paginas/${p.id}`); });
  }

  return (
    <>
      <Tarjeta titulo="Páginas de la tienda" accion={paginas.length ? crearBoton : null}>
        {paginas.length === 0 ? (
          <Vacio titulo="Aún no hay páginas propias" icono="texto" accion={crearBoton ?? undefined}>Por ejemplo, «Sobre nosotros» o «Envíos y devoluciones». Salen en el pie de la tienda cuando las publicas.</Vacio>
        ) : (
          <ul className="lista plana">
            {paginas.map((p) => {
              const e = estadoDe(p);
              return <Fila key={p.id} plana titulo={p.title} detalle={`/pagina/${p.slug}`}
                derecha={<div className="der" style={{ display: "flex", alignItems: "center", gap: "var(--e2)" }}><Pildora tono={e.tono} punto>{e.nombre}</Pildora><Link prefetch={false} className="btn mini" href={`/tiendas/${t.id}/paginas/${p.id}`} aria-label={`Editar «${p.title}»`}><Icono n="editar" />Editar</Link></div>} />;
            })}
          </ul>
        )}
      </Tarjeta>

      <Hoja abierta={abierta} alCerrar={cerrar} titulo="Crear una página" sub="Nace como borrador: nadie la ve hasta que la publiques.">
        <form onSubmit={crear} noValidate key={modelo.valor}>
          {accion.problema && !accion.problema.errors?.length ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
          <Seleccion id="modelo" etiqueta="Empezar con" value={modelo.valor} onChange={(e) => setModelo(MODELOS.find((m) => m.valor === e.target.value) ?? MODELOS[0]!)} opciones={MODELOS.map((m) => ({ valor: m.valor, nombre: m.nombre }))}
            ayuda="Los modelos traen los apartados con su título; el texto lo escribes tú." />
          <Campo id="title" etiqueta="Título" defaultValue={modelo.titulo} error={errorDe(accion.problema, "title")} maxLength={120} autoComplete="off" required />
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={accion.ocupado}>{accion.ocupado ? "Creando…" : "Crear"}</button>
          </div>
        </form>
      </Hoja>
    </>
  );
}
