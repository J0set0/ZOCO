"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { aFechaYHora } from "../../../../../../componentes/formato";
import { Icono } from "../../../../../../componentes/Icono";
import { avisar, Hoja } from "../../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../../../componentes/pedir";
import { Alerta, Campo, Fila, Pildora, Tarjeta } from "../../../../../../componentes/piezas";
import { Area } from "../../../../../../componentes/campos";
import type { Tienda } from "../../../../../../componentes/tiendas";
import { useAccion } from "../../../../../../componentes/usarAccion";
import { estadoDe, type Bloque, type Pagina, type Version } from "../comun";

/** Escribir una página por bloques (un título opcional y su texto), guardar versiones, publicarla y volver a una versión anterior. */
export function Editor({ tienda: t, pagina: p, versiones, puedo, urlTienda }: { tienda: Tienda; pagina: Pagina; versiones: Version[]; puedo: boolean; urlTienda: string }) {
  const router = useRouter();
  const guardar = useAccion(), publicar = useAccion(), datos = useAccion(), otra = useAccion();
  const [bloques, setBloques] = useState<Bloque[]>(p.content?.sections.length ? p.content.sections : [{ type: "texto", props: { texto: "" } }]);
  const [hoja, setHoja] = useState<"borrar" | "recuperar" | null>(null);
  const [aRecuperar, setARecuperar] = useState<Version | null>(null);
  const guardado = JSON.stringify(p.content?.sections ?? []) === JSON.stringify(bloques);
  const e = estadoDe(p);
  const cambiar = (i: number, campo: "titulo" | "texto", valor: string) => setBloques((bs) => bs.map((b, j) => (j === i ? { ...b, props: { ...b.props, [campo]: valor } } : b)));
  const mover = (i: number, paso: number) => setBloques((bs) => { const n = [...bs]; const [b] = n.splice(i, 1); n.splice(i + paso, 0, b!); return n; });
  const cerrar = () => { setHoja(null); otra.limpiar(); };

  function guardarContenido(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const sections = bloques.map((b) => ({ ...(b.id ? { id: b.id } : {}), type: "texto", props: { ...(b.props.titulo?.trim() ? { titulo: b.props.titulo.trim() } : {}), texto: b.props.texto } }));
    void guardar.hacer(() => pedir<Pagina>("POST", `/stores/${t.id}/pages/${p.id}/versions`, { content: { sections } }), "Cambios guardados", (nueva) => setBloques(nueva.content?.sections ?? []));
  }
  function guardarDatos(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const formulario = ev.currentTarget, f = new FormData(formulario), o = (n: string) => String(f.get(n) ?? "").trim();
    // Al guardar se enseña lo que ha quedado de verdad (la dirección se limpia sola: «Quiénes Somos!» pasa a «quienes-somos»).
    const poner = (n: string, v: string | null) => { const c = formulario.elements.namedItem(n); if (c instanceof HTMLInputElement || c instanceof HTMLTextAreaElement) c.value = v ?? ""; };
    void datos.hacer(() => pedir<Pagina>("PATCH", `/stores/${t.id}/pages/${p.id}`, { title: o("title"), slug: o("slug"), seoTitle: o("seoTitle") || null, seoDescription: o("seoDescription") || null }), "Datos de la página guardados",
      (nueva) => { poner("title", nueva.title); poner("slug", nueva.slug); poner("seoTitle", nueva.seoTitle); poner("seoDescription", nueva.seoDescription); });
  }
  const estado = (status: "published" | "draft") => void publicar.hacer(() => pedir("PATCH", `/stores/${t.id}/pages/${p.id}`, { status }), status === "published" ? "Página publicada" : "Página retirada");
  const borrar = () => void otra.hacer(() => pedir("DELETE", `/stores/${t.id}/pages/${p.id}`), undefined, () => { avisar("Página borrada", { sigue: true }); router.push(`/tiendas/${t.id}/paginas`); });
  const recuperar = () => aRecuperar && void otra.hacer(() => pedir<Pagina>("POST", `/stores/${t.id}/pages/${p.id}/versions/${aRecuperar.id}/restore`), `Recuperada la versión ${aRecuperar.version}`, (nueva) => { setBloques(nueva.content?.sections ?? []); setHoja(null); });

  return (
    <>
      <div className="acciones sueltas" style={{ marginBottom: "var(--e4)" }}>
        <Link prefetch={false} className="enlace" href={`/tiendas/${t.id}/paginas`}><Icono n="izq" />Todas las páginas</Link>
      </div>
      <div className="pila doble">
        <Tarjeta titulo={`Contenido de «${p.title}»`}>
          <form onSubmit={guardarContenido} noValidate>
            <fieldset className="sin-marco" disabled={!puedo}>
              {guardar.problema && !guardar.problema.errors?.length ? <Alerta>{textoDe(guardar.problema)}</Alerta> : null}
              <ol className="bloques">
                {bloques.map((b, i) => (
                  <li key={b.id ?? `nuevo-${i}`} className="bloque-texto">
                    <div className="cab-bloque">
                      <b>Bloque {i + 1}</b>
                      {puedo ? (
                        <div className="acciones-bloque">
                          <button type="button" className="btn mini icono" aria-label={`Subir el bloque ${i + 1}`} disabled={i === 0} onClick={() => mover(i, -1)}><Icono n="flecha" /></button>
                          <button type="button" className="btn mini icono abajo" aria-label={`Bajar el bloque ${i + 1}`} disabled={i === bloques.length - 1} onClick={() => mover(i, 1)}><Icono n="flecha" /></button>
                          <button type="button" className="discreto" disabled={bloques.length === 1} onClick={() => setBloques((bs) => bs.filter((_, j) => j !== i))}>Quitar</button>
                        </div>
                      ) : null}
                    </div>
                    <Campo id={`titulo-${i}`} etiqueta="Título del bloque" value={b.props.titulo ?? ""} onChange={(ev) => cambiar(i, "titulo", ev.target.value)} maxLength={120} autoComplete="off" placeholder="Opcional" />
                    <Area id={`texto-${i}`} etiqueta="Texto" value={b.props.texto} onChange={(ev) => cambiar(i, "texto", ev.target.value)} maxLength={10000} rows={6}
                      error={errorDe(guardar.problema, `content.sections.${i}.props.texto`)} ayuda="Deja una línea en blanco entre párrafos. Empieza una línea con «- » para hacer una lista." />
                  </li>
                ))}
              </ol>
              {puedo ? (
                <div className="acciones sueltas" style={{ marginTop: "var(--e3)" }}>
                  <button type="button" className="btn" disabled={bloques.length >= 30} onClick={() => setBloques((bs) => [...bs, { type: "texto", props: { texto: "" } }])}><Icono n="mas" />Añadir un bloque</button>
                  <button type="submit" className="btn suave" disabled={guardar.ocupado || guardado}>{guardar.ocupado ? "Guardando…" : guardado ? "Guardado" : "Guardar los cambios"}</button>
                </div>
              ) : null}
            </fieldset>
          </form>
        </Tarjeta>

        <div className="pila">
          <Tarjeta titulo="Publicación" accion={<Pildora tono={e.tono} punto>{e.nombre}</Pildora>}>
            {publicar.problema ? <Alerta>{publicar.problema.errors?.[0]?.message ?? textoDe(publicar.problema)}</Alerta> : null}
            <p className="apagado" style={{ marginBottom: "var(--e3)" }}>
              {p.status === "draft" ? "Es un borrador: nadie de fuera la ve." : p.hasUnpublishedChanges ? `El público ve la versión ${p.publishedVersion}. Lo que has guardado después no se ve hasta que lo publiques.` : `El público ve esta página, en el pie de la tienda.`}
            </p>
            {!guardado ? <p className="apagado mini" style={{ marginBottom: "var(--e3)" }}>Guarda los cambios antes de publicar.</p> : null}
            <div className="acciones sueltas">
              {puedo && (p.status === "draft" || p.hasUnpublishedChanges) ? <button type="button" className="btn principal" disabled={publicar.ocupado || !guardado} onClick={() => estado("published")}><Icono n="mundo" />{p.status === "draft" ? "Publicar" : "Publicar los cambios"}</button> : null}
              {p.status === "published" && t.status === "published" ? <a className="btn mini" href={`${urlTienda}/${t.id}/pagina/${p.slug}`} target="_blank" rel="noopener noreferrer"><Icono n="enlace" />Ver en la tienda</a> : null}
              {puedo && p.status === "published" ? <button type="button" className="discreto" onClick={() => estado("draft")}>Retirar</button> : null}
            </div>
          </Tarjeta>

          <Tarjeta titulo="Dirección y buscadores">
            <form onSubmit={guardarDatos} noValidate key={p.updatedAt}>
              <fieldset className="sin-marco" disabled={!puedo}>
                {datos.problema && !datos.problema.errors?.length ? <Alerta>{textoDe(datos.problema)}</Alerta> : null}
                <Campo id="title" etiqueta="Título" defaultValue={p.title} error={errorDe(datos.problema, "title")} maxLength={120} autoComplete="off" required />
                <Campo id="slug" etiqueta="Dirección" defaultValue={p.slug} error={errorDe(datos.problema, "slug")} maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false} ayuda={`Se ve así: /pagina/${p.slug}`} />
                <Campo id="seoTitle" etiqueta="Título para buscadores" defaultValue={p.seoTitle ?? ""} error={errorDe(datos.problema, "seoTitle")} maxLength={70} autoComplete="off" placeholder="El título de la página" />
                <Area id="seoDescription" etiqueta="Descripción para buscadores" defaultValue={p.seoDescription ?? ""} error={errorDe(datos.problema, "seoDescription")} maxLength={160} rows={2} />
                {puedo ? <button type="submit" className="btn suave" disabled={datos.ocupado}>{datos.ocupado ? "Guardando…" : "Guardar los datos"}</button> : null}
              </fieldset>
            </form>
          </Tarjeta>

          <Tarjeta titulo="Versiones">
            <ul className="lista plana">
              {versiones.slice(0, 20).map((v) => (
                <Fila key={v.id} plana titulo={`Versión ${v.version}${v.note ? ` · ${v.note}` : ""}`} detalle={`${aFechaYHora(v.createdAt)}${v.by ? ` · ${v.by}` : ""}`}
                  derecha={<div className="der" style={{ display: "flex", alignItems: "center", gap: "var(--e2)" }}>
                    {v.published ? <Pildora tono="bien">Publicada</Pildora> : null}
                    {puedo && v.version !== p.version ? <button type="button" className="btn mini" aria-label={`Recuperar la versión ${v.version}`} onClick={() => { setARecuperar(v); setHoja("recuperar"); }}><Icono n="copiar" />Recuperar</button> : null}
                  </div>} />
              ))}
            </ul>
          </Tarjeta>
        </div>
      </div>
      {puedo ? <div className="bloque"><button type="button" className="discreto" onClick={() => setHoja("borrar")}>Borrar esta página</button></div> : null}

      <Hoja abierta={hoja === "recuperar"} alCerrar={cerrar} titulo={`¿Recuperar la versión ${aRecuperar?.version ?? ""}?`} sub="Su contenido pasa a ser la versión más nueva. No se borra nada: las demás siguen guardadas. Si la página está publicada, el público no lo ve hasta que publiques.">
        {otra.problema ? <Alerta>{textoDe(otra.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" onClick={recuperar} disabled={otra.ocupado}>{otra.ocupado ? "Recuperando…" : "Recuperar"}</button>
        </div>
      </Hoja>
      <Hoja abierta={hoja === "borrar"} alCerrar={cerrar} titulo="¿Borrar esta página?" sub={`«${p.title}» deja de verse en la tienda y desaparece de esta lista. Su dirección queda libre.`}>
        {otra.problema ? <Alerta>{textoDe(otra.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" onClick={borrar} disabled={otra.ocupado}>{otra.ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>
    </>
  );
}
