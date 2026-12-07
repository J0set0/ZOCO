"use client";

import Link from "next/link";
import { useState } from "react";
import type { Plantilla, Tema, Temas } from "../../../../../componentes/aspecto";
import { loQueNoViaja, type Fuera, type PlantillaMia } from "../../../../../componentes/biblioteca";
import { Icono } from "../../../../../componentes/Icono";
import { avisar, Hoja } from "../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Campo, Fila, Pildora, Tarjeta } from "../../../../../componentes/piezas";
import type { Tienda } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";

export type { Plantilla, Temas };

/** Elegir con qué plantilla se ve la tienda. Cambiarla cambia lo que ve el público al momento, y se puede volver atrás. */
export function Aspecto({ tienda: t, plantillas, temas, puedo, urlTienda }: { tienda: Tienda; plantillas: Plantilla[]; temas: Temas; puedo: boolean; urlTienda: string }) {
  const accion = useAccion();
  const [elegida, setElegida] = useState<Plantilla | null>(null);
  const [hoja, setHoja] = useState<null | "guardar" | { activar: Tema }>(null);
  const actual = plantillas.find((p) => p.key === temas.activeTemplate);
  const activo = temas.data.find((x) => x.isActive) ?? null;
  // Los temas que salieron de una plantilla de la biblioteca: se listan aparte, con su nombre.
  const deBiblioteca = temas.data.filter((x) => x.libraryTemplateId);
  const conLaSuya = Boolean(activo?.libraryTemplateId);
  const cerrar = () => { setElegida(null); setHoja(null); accion.limpiar(); };

  /** Abre la tienda en otra pestaña con ese tema puesto, sin cambiar lo que ve el público. */
  async function verComoQueda(tema: Tema) {
    const ventana = window.open("about:blank", "_blank");
    const r = await pedir<{ url: string }>("POST", `/stores/${t.id}/preview-links`);
    if (!r.ok) { ventana?.close(); avisar(textoDe(r.problema)); return; }
    const destino = `${r.datos.url}?tema=${tema.id}`;
    if (ventana) ventana.location.href = destino; else window.location.href = destino;
  }
  const activar = (tema: Tema) => accion.hacer(() => pedir<Tema>("POST", `/stores/${t.id}/themes/${tema.id}/activate`), `La tienda ya se ve con «${tema.name}»`, cerrar);
  /** Guarda en la biblioteca el aspecto que ve hoy el público; si la tienda no ha tocado nada, es la plantilla de serie tal cual. */
  const guardar = (datos: FormData) => accion.hacer(
    () => pedir<PlantillaMia & { left?: Fuera }>("POST", "/library/templates", { name: String(datos.get("name") ?? ""), ...(activo ? { from: { storeId: t.id, themeId: activo.id } } : { baseKey: temas.activeTemplate }) }),
    undefined, (p) => { avisar(`Guardada en tu biblioteca como «${p.name}». ${loQueNoViaja(p.left)}`.trim()); cerrar(); });

  async function usar(p: Plantilla) {
    // Si ya hay un tema guardado con esa plantilla de serie se vuelve a él; si no, se crea uno. Los de la biblioteca van aparte.
    const ya = temas.data.find((x) => x.templateKey === p.key && !x.libraryTemplateId);
    await accion.hacer(async () => {
      let id = ya?.id;
      if (!id) {
        const r = await pedir<Tema>("POST", `/stores/${t.id}/themes`, { templateKey: p.key });
        if (!r.ok) return r;
        id = r.datos.id;
      }
      return pedir<Tema>("POST", `/stores/${t.id}/themes/${id}/activate`);
    }, `La tienda ya se ve con «${p.name}»`, () => setElegida(null));
  }

  return (
    <>
      <Tarjeta titulo="Plantilla de la tienda" accion={t.status === "published" ? <a className="btn mini" href={`${urlTienda}/${t.id}`} target="_blank" rel="noopener noreferrer"><Icono n="enlace" />Ver la tienda</a> : null}>
        <p className="apagado" style={{ marginBottom: "var(--e4)" }}>
          {conLaSuya ? `Ahora se ve con «${activo!.name}», de tu biblioteca (parte de «${actual?.name ?? "Lujo sereno"}»). ` : `Ahora se ve con «${actual?.name ?? "Lujo sereno"}». `}
          {t.status === "published" ? "Si eliges otra, el público la ve al momento; puedes volver a la anterior cuando quieras." : "La tienda todavía no está publicada: nadie de fuera la ve."}
        </p>
        {!elegida && hoja === null && accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
        <ul className="elecciones">
          {plantillas.map((p) => {
            const enUso = p.key === temas.activeTemplate && !conLaSuya;
            return (
              <li key={p.key} className={enUso ? "eleccion elegida" : "eleccion"}>
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura fija del propio panel */}
                <img src={`/plantillas/${p.key}.jpg`} alt={`Así se ve una tienda con «${p.name}»`} width={640} height={400} loading="lazy" />
                <div className="txt">
                  <div className="titulo"><b>{p.name}</b>{enUso ? <Pildora tono="bien" punto>En uso</Pildora> : null}</div>
                  <span>{p.description}</span>
                </div>
                {puedo && !enUso && t.status !== "archived" ? <button type="button" className="btn mini" onClick={() => setElegida(p)}><Icono n="plantilla" />Usar esta</button> : null}
              </li>
            );
          })}
        </ul>
        {!puedo ? <p className="apagado mini" style={{ marginTop: "var(--e4)" }}>Cambiar el aspecto lo hace quien tiene permiso para editar el diseño.</p> : null}
      </Tarjeta>

      {/* La portada, los colores y las letras se cambian en el constructor visual, viendo cómo queda. */}
      <div className="bloque">
        <Tarjeta titulo="Portada, colores y letras" accion={activo?.draftTokens ? <Pildora tono="aviso" punto>Hay cambios sin publicar</Pildora> : null}>
          <p className="apagado" style={{ marginBottom: "var(--e4)" }}>
            Con el constructor visual montas la portada sección a sección y cambias las fotos, los textos, el logo, los colores y las letras viendo cómo queda la tienda. Nada llega al público hasta que pulsas «Publicar».
          </p>
          {puedo && t.status !== "archived"
            ? <a className="btn principal" href={`/tiendas/${t.id}/constructor`}><Icono n="pincel" />{activo?.draftTokens ? "Seguir con los cambios" : "Abrir el constructor"}</a>
            : <p className="apagado mini">{t.status === "archived" ? "La tienda está archivada: recupérala para cambiar su aspecto." : "Lo abre quien tiene permiso para editar el diseño."}</p>}
        </Tarjeta>
      </div>

      {/* Las plantillas propias: las que se han puesto en esta tienda desde la biblioteca, y guardar en ella el aspecto de esta. */}
      <div className="bloque">
        <Tarjeta titulo="De tu biblioteca" accion={<Link prefetch={false} className="btn mini" href="/plantillas"><Icono n="plantilla" />Plantillas</Link>}>
          {deBiblioteca.length === 0
            ? <p className="apagado" style={{ marginBottom: "var(--e4)" }}>Esta tienda todavía no tiene ninguna plantilla de tu biblioteca. En «Plantillas» guardas el aspecto de una tienda con nombre y lo pones en las demás.</p>
            : (
              <ul className="lista plana" style={{ marginBottom: "var(--e4)" }}>
                {deBiblioteca.map((x) => (
                  <Fila key={x.id} plana larga titulo={x.name}
                    detalle={<>{x.isActive ? <Pildora tono="bien" punto>La ve el público</Pildora> : <Pildora>Guardada</Pildora>} <span className="apagado">Versión {x.libraryVersion ?? 1} · parte de «{x.templateName}»</span></>}
                    derecha={puedo && t.status !== "archived" && !x.isActive ? (
                      <div className="acc-f">
                        <button type="button" className="btn mini" onClick={() => void verComoQueda(x)}><Icono n="ojo" />Ver cómo queda</button>
                        <button type="button" className="btn mini" onClick={() => setHoja({ activar: x })}><Icono n="ok" />Activar</button>
                      </div>
                    ) : undefined} />
                ))}
              </ul>
            )}
          {puedo && t.status !== "archived" ? <button type="button" className="btn" onClick={() => setHoja("guardar")}><Icono n="mas" />Guardar como plantilla</button> : null}
        </Tarjeta>
      </div>

      <Hoja abierta={hoja === "guardar"} alCerrar={cerrar} titulo="Guardar en tu biblioteca" sub="Se guarda el aspecto que ve hoy el público: colores, letras, botones, animaciones y portada. Las fotos y el logotipo se quedan en esta tienda.">
        <form onSubmit={(e) => { e.preventDefault(); void guardar(new FormData(e.currentTarget)); }} noValidate>
          {accion.problema && !accion.problema.errors?.length ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
          <Campo id="plantilla-nombre" name="name" etiqueta="Nombre de la plantilla" maxLength={80} autoComplete="off" defaultValue={`Aspecto de ${t.name}`.slice(0, 80)} error={errorDe(accion.problema, "name")} />
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={accion.ocupado}>{accion.ocupado ? "Guardando…" : "Guardar plantilla"}</button>
          </div>
        </form>
      </Hoja>

      {hoja !== null && typeof hoja === "object" ? (
        <Hoja abierta alCerrar={cerrar} titulo={`¿Activar «${hoja.activar.name}»?`}
          sub={t.status === "published" ? "El público verá la tienda con esta plantilla desde ahora. Los productos, precios y datos no cambian, y puedes volver a la anterior cuando quieras." : "La tienda se verá con esta plantilla cuando la publiques. Los productos, precios y datos no cambian."}>
          {accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="button" className="btn principal" disabled={accion.ocupado} onClick={() => void activar(hoja.activar)}>{accion.ocupado ? "Activando…" : "Activar"}</button>
          </div>
        </Hoja>
      ) : null}

      <Hoja abierta={elegida !== null} alCerrar={cerrar} titulo={`¿Usar «${elegida?.name ?? ""}»?`}
        sub={t.status === "published" ? "El público verá la tienda con esta plantilla en cuanto la elijas. Los productos, precios y datos no cambian." : "La tienda se verá con esta plantilla cuando la publiques. Los productos, precios y datos no cambian."}>
        {accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" onClick={() => elegida && void usar(elegida)} disabled={accion.ocupado}>{accion.ocupado ? "Cambiando…" : "Usar esta plantilla"}</button>
        </div>
      </Hoja>
    </>
  );
}
