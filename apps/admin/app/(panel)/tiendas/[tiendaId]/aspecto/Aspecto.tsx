"use client";

import { useRef, useState, type FormEvent } from "react";
import { Icono } from "../../../../../componentes/Icono";
import { Hoja } from "../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Campo, Pildora, Tarjeta } from "../../../../../componentes/piezas";
import { Area } from "../../../../../componentes/campos";
import { ACEPTA, subirArchivo } from "../../../../../componentes/subir";
import type { Tienda } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";

export interface Plantilla { key: string; name: string; description: string }
export interface Ajustes { acento?: string; logo?: string; intro?: string; anuncio?: boolean; portada?: { titular?: string; boton?: string; foto?: string };
  /** Lo hecho con el constructor visual: este formulario no lo toca, pero lo conserva al guardar. */
  inicio?: unknown[]; colores?: Record<string, string>; letras?: Record<string, string> }
export interface Tema { id: string; name: string; templateKey: string; templateName: string; isActive: boolean; designTokens: Ajustes }
export interface Temas { data: Tema[]; activeTemplate: string }

/** Elegir con qué plantilla se ve la tienda. Cambiarla cambia lo que ve el público al momento, y se puede volver atrás. */
export function Aspecto({ tienda: t, plantillas, temas, puedo, puedeSubir, urlTienda }: { tienda: Tienda; plantillas: Plantilla[]; temas: Temas; puedo: boolean; puedeSubir: boolean; urlTienda: string }) {
  const accion = useAccion();
  const [elegida, setElegida] = useState<Plantilla | null>(null);
  const actual = plantillas.find((p) => p.key === temas.activeTemplate);
  const cerrar = () => { setElegida(null); accion.limpiar(); };

  async function usar(p: Plantilla) {
    // Si ya hay un tema guardado con esa plantilla se vuelve a él; si no, se crea uno.
    const ya = temas.data.find((x) => x.templateKey === p.key);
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
          {`Ahora se ve con «${actual?.name ?? "Lujo sereno"}». `}
          {t.status === "published" ? "Si eliges otra, el público la ve al momento; puedes volver a la anterior cuando quieras." : "La tienda todavía no está publicada: nadie de fuera la ve."}
        </p>
        {!elegida && accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
        <ul className="elecciones">
          {plantillas.map((p) => {
            const enUso = p.key === temas.activeTemplate;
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

      <div className="bloque"><AjustesDelTema tienda={t} tema={temas.data.find((x) => x.isActive) ?? null} plantilla={actual} puedo={puedo && t.status !== "archived"} puedeSubir={puedeSubir} /></div>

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

/** Lo que cada tienda ajusta de su plantilla: logo, portada, presentación, color y aviso de envíos. Se guarda en el tema activo. */
function AjustesDelTema({ tienda: t, tema, plantilla, puedo, puedeSubir }: { tienda: Tienda; tema: Tema | null; plantilla: Plantilla | undefined; puedo: boolean; puedeSubir: boolean }) {
  const accion = useAccion();
  const inicial = tema?.designTokens ?? {};
  const [logo, setLogo] = useState(inicial.logo ?? null);
  const [foto, setFoto] = useState(inicial.portada?.foto ?? null);
  const [acento, setAcento] = useState(inicial.acento ?? "");
  const [anuncio, setAnuncio] = useState(inicial.anuncio !== false);
  const [subiendo, setSubiendo] = useState<"logo" | "foto" | null>(null);
  const elegirLogo = useRef<HTMLInputElement>(null), elegirFoto = useRef<HTMLInputElement>(null);
  const [fallo, setFallo] = useState("");
  const verFoto = (id: string) => `/api/v1/stores/${t.id}/assets/${id}/content`;

  async function subir(cual: "logo" | "foto", archivo: File | undefined) {
    if (!archivo) return;
    setFallo(""); setSubiendo(cual);
    const r = await subirArchivo(t.id, archivo, "image");
    setSubiendo(null);
    if (!r.ok) { setFallo(textoDe(r.problema)); return; }
    if (cual === "logo") setLogo(r.datos.id); else setFoto(r.datos.id);
  }
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), o = (n: string) => String(f.get(n) ?? "").trim() || null;
    // Las secciones, colores y letras del constructor visual se conservan tal cual.
    const designTokens = { ...(inicial.inicio ? { inicio: inicial.inicio } : {}), ...(inicial.colores ? { colores: inicial.colores } : {}), ...(inicial.letras ? { letras: inicial.letras } : {}),
      acento: acento || null, logo, intro: o("intro"), anuncio, portada: { titular: o("titular"), boton: o("boton"), foto } };
    void accion.hacer(async () => {
      // Sin tema activo (la tienda nunca ha elegido plantilla), se crea uno con la que se ve ahora.
      let id = tema?.id;
      if (!id) {
        const nuevo = await pedir<Tema>("POST", `/stores/${t.id}/themes`, { templateKey: plantilla?.key ?? "lujo-sereno" });
        if (!nuevo.ok) return nuevo;
        const activo = await pedir<Tema>("POST", `/stores/${t.id}/themes/${nuevo.datos.id}/activate`);
        if (!activo.ok) return activo;
        id = nuevo.datos.id;
      }
      return pedir<Tema>("PATCH", `/stores/${t.id}/themes/${id}`, { designTokens });
    }, "Aspecto guardado");
  }
  const general = accion.problema && !accion.problema.errors?.length ? textoDe(accion.problema) : "";

  return (
    <Tarjeta titulo={`Ajustes de «${plantilla?.name ?? "Lujo sereno"}»`}>
      <form onSubmit={guardar} noValidate key={JSON.stringify(inicial)}>
        <fieldset className="sin-marco" disabled={!puedo}>
          {general ? <Alerta>{general}</Alerta> : null}
          {fallo ? <Alerta>{fallo}</Alerta> : null}
          <div className="par">
            <div className="campo">
              <span className="et">Logo</span>
              <div className="ajuste-foto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {logo ? <img src={verFoto(logo)} alt="Logo de la tienda" className="logo" /> : <span className="apagado mini">Sin logo: arriba sale el nombre de la tienda.</span>}
                {puedo && puedeSubir ? <><input ref={elegirLogo} type="file" accept={ACEPTA.image} hidden aria-label="Subir logo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void subir("logo", f); }} /><button type="button" className="btn mini" disabled={subiendo !== null} onClick={() => elegirLogo.current?.click()}><Icono n="subir" />{subiendo === "logo" ? "Subiendo…" : logo ? "Cambiar" : "Subir logo"}</button></> : null}
                {puedo && logo ? <button type="button" className="discreto" onClick={() => setLogo(null)}>Quitar</button> : null}
              </div>
              {errorDe(accion.problema, "designTokens.logo") ? <p className="err">{errorDe(accion.problema, "designTokens.logo")}</p> : null}
            </div>
            <div className="campo">
              <span className="et">Foto de portada</span>
              <div className="ajuste-foto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {foto ? <img src={verFoto(foto)} alt="Foto de portada" className="portada" /> : <span className="apagado mini">Sin foto propia: sale la de la pieza más cara que quede.</span>}
                {puedo && puedeSubir ? <><input ref={elegirFoto} type="file" accept={ACEPTA.image} hidden aria-label="Subir foto" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void subir("foto", f); }} /><button type="button" className="btn mini" disabled={subiendo !== null} onClick={() => elegirFoto.current?.click()}><Icono n="subir" />{subiendo === "foto" ? "Subiendo…" : foto ? "Cambiar" : "Subir foto"}</button></> : null}
                {puedo && foto ? <button type="button" className="discreto" onClick={() => setFoto(null)}>Quitar</button> : null}
              </div>
              {errorDe(accion.problema, "designTokens.portada.foto") ? <p className="err">{errorDe(accion.problema, "designTokens.portada.foto")}</p> : null}
            </div>
          </div>
          <div className="par">
            <Campo id="titular" etiqueta="Titular de la portada" defaultValue={inicial.portada?.titular ?? ""} error={errorDe(accion.problema, "designTokens.portada.titular")} maxLength={80} autoComplete="off"
              placeholder="El título de la tienda" ayuda="Si lo dejas vacío, sale el título de la tienda para buscadores o su nombre." />
            <Campo id="boton" etiqueta="Botón de la portada" defaultValue={inicial.portada?.boton ?? ""} error={errorDe(accion.problema, "designTokens.portada.boton")} maxLength={30} autoComplete="off"
              placeholder="El de la plantilla" ayuda="Lleva a toda la colección." />
          </div>
          <Area id="intro" etiqueta="Presentación" defaultValue={inicial.intro ?? ""} error={errorDe(accion.problema, "designTokens.intro")} maxLength={300} rows={3}
            placeholder="La descripción de la tienda para buscadores" ayuda="Una o dos frases bajo la portada. Si la dejas vacía, sale la descripción de la tienda para buscadores." />
          <div className="campo">
            <label className="et" htmlFor="acento">Color de acento</label>
            <div className="ajuste-color">
              <input id="acento-muestra" type="color" value={acento || "#8A5A3B"} onChange={(e) => setAcento(e.target.value.toUpperCase())} aria-label="Elegir el color" />
              <input id="acento" value={acento} onChange={(e) => setAcento(e.target.value.trim())} placeholder="El de la plantilla" maxLength={7} autoComplete="off" spellCheck={false} aria-invalid={Boolean(errorDe(accion.problema, "designTokens.acento")) || undefined} />
              {acento ? <button type="button" className="discreto" onClick={() => setAcento("")}>Quitar</button> : null}
            </div>
            <span className="ayuda">Para los precios, los avisos y lo que se toca. Tiene que leerse bien con letra blanca encima; si no, se queda el de la plantilla.</span>
            {errorDe(accion.problema, "designTokens.acento") ? <p className="err">{errorDe(accion.problema, "designTokens.acento")}</p> : null}
          </div>
          <label className="casilla" style={{ marginBottom: "var(--e4)" }}><input type="checkbox" checked={anuncio} onChange={(e) => setAnuncio(e.target.checked)} /><span>Enseñar arriba desde cuánto es gratis el envío y en cuántos días llega</span></label>
          {puedo ? <button type="submit" className="btn suave" disabled={accion.ocupado || subiendo !== null}>{accion.ocupado ? "Guardando…" : "Guardar el aspecto"}</button> : null}
        </fieldset>
      </form>
    </Tarjeta>
  );
}
