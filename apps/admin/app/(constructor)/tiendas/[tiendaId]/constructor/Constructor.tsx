"use client";

// El constructor visual: a un lado, las secciones de la portada y los colores y letras; al otro, la tienda tal como queda. En el
// móvil, la tienda arriba y el panel abajo. Cada cambio se guarda solo como borrador (lo ve esta pantalla y la vista previa, no el
// público) y «Publicar» lo pone a la vista de todos.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  aEstado, aGuardar, falta, idNuevo, nombreDe, nueva, ORDEN_DE_TIPOS, TIPOS, TOPE_DE_SECCIONES,
  type Estado, type Plantilla, type Props, type Seccion, type Tema, type Tipo,
} from "../../../../../componentes/aspecto";
import { Icono } from "../../../../../componentes/Icono";
import { avisar, Hoja } from "../../../../../componentes/Interactivas";
import { pedir, textoDe, type Problema } from "../../../../../componentes/pedir";
import { Alerta, Pildora } from "../../../../../componentes/piezas";
import type { Tienda } from "../../../../../componentes/tiendas";
import type { Destino } from "./Campos";
import { Estilo, FormularioDeSeccion, type Categoria } from "./Formularios";

type Abierta = { tipo: "anadir" } | { tipo: "quitar"; id: string } | { tipo: "publicar" } | { tipo: "descartar" } | null;
interface Vista { url: string; origin: string }
/** El ancho con el que se pinta la tienda «de ordenador»: si el hueco es más estrecho, se encoge entera para que quepa. */
/** A qué tamaño se enseña la tienda dentro del constructor en un teléfono (1 sería su tamaño real). */
const ESCALA_EN_TELEFONO = 0.68;
const ANCHO_DE_ORDENADOR = 1280;
const ESPERA = 700;
const textoDeGuardar = (e: Estado) => JSON.stringify(aGuardar(e).cuerpo);

export function Constructor({ tienda: t, plantilla, tema, categorias, destinos, puedeSubir }: {
  tienda: Tienda; plantilla: Plantilla; tema: Tema | null; categorias: Categoria[]; destinos: Destino[]; puedeSubir: boolean;
}) {
  const inicial = useMemo(() => aEstado(tema?.draftTokens ?? tema?.designTokens ?? {}, plantilla), []); // eslint-disable-line react-hooks/exhaustive-deps -- solo al abrir
  const [estado, setEstado] = useState<Estado>(inicial);
  const ultimo = useRef(estado);
  ultimo.current = estado;
  const temaId = useRef(tema?.id ?? null);
  /** Lo que ve el público ahora: a esto se vuelve al descartar. */
  const publicado = useRef(tema?.designTokens ?? {});
  /** Lo último que la API ha dado por guardado, y lo último que se le ha mandado (para no insistir con lo que ya ha rechazado). */
  const guardado = useRef(textoDeGuardar(inicial)), intentado = useRef("");
  const enVuelo = useRef(false);
  const formulario = useRef<HTMLFormElement>(null);
  const [borrador, setBorrador] = useState(Boolean(tema?.draftTokens));
  const [guardando, setGuardando] = useState(false), [pendiente, setPendiente] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({}), [fallo, setFallo] = useState("");
  const [pestana, setPestana] = useState<"secciones" | "estilo">("secciones");
  const [elegida, setElegida] = useState<string | null>(null);
  const [hoja, setHoja] = useState<Abierta>(null);
  const [ocupado, setOcupado] = useState(false), [problema, setProblema] = useState<Problema | null>(null);
  const [aparato, setAparato] = useState<"ordenador" | "movil">("ordenador");
  const [estrecho, setEstrecho] = useState(false), [plegado, setPlegado] = useState(false);
  const [arrastre, setArrastre] = useState<{ id: string; sobre: string | null; despues: boolean } | null>(null);

  // ───────────── La tienda dentro de la pantalla ─────────────
  const marco = useRef<HTMLIFrameElement>(null), lienzo = useRef<HTMLDivElement>(null);
  const [vista, setVista] = useState<Vista | null>(null), [vistaLista, setVistaLista] = useState(false), [vistaFallo, setVistaFallo] = useState("");
  const [vacias, setVacias] = useState<string[]>([]);
  const [hueco, setHueco] = useState({ ancho: 0, alto: 0 });
  const tocada = useRef(false);
  const decir = useCallback((mensaje: Record<string, unknown>) => { if (vista) marco.current?.contentWindow?.postMessage({ zoco: "constructor", ...mensaje }, vista.origin); }, [vista]);

  const pedirVista = useCallback(async () => {
    setVistaFallo(""); setVistaLista(false); setVista(null);
    const r = await pedir<{ url: string; origin: string; expiresAt: string }>("POST", `/stores/${t.id}/preview-links/builder`);
    if (!r.ok) { setVistaFallo(textoDe(r.problema) || "No se ha podido preparar la vista de la tienda."); return; }
    setVista({ url: r.datos.url, origin: r.datos.origin });
  }, [t.id]);
  useEffect(() => { void pedirVista(); }, [pedirVista]);
  // Si la tienda no dice «lista» en un rato, no ha cargado: se cuenta, con un botón para volver a intentarlo.
  useEffect(() => {
    if (!vista || vistaLista) return;
    const r = setTimeout(() => setVistaFallo("La tienda no ha cargado aquí dentro. Puede que la aplicación de las tiendas no responda o que le falte saber la dirección de este panel."), 20_000);
    return () => clearTimeout(r);
  }, [vista, vistaLista]);
  useEffect(() => {
    if (!vista) return;
    function alMensaje(e: MessageEvent) {
      const m = e.data as { zoco?: string; que?: string; id?: unknown; ids?: unknown } | null;
      if (e.origin !== vista!.origin || e.source !== marco.current?.contentWindow || !m || m.zoco !== "constructor") return;
      if (m.que === "lista") { setVistaLista(true); setVistaFallo(""); }
      if (m.que === "vacias" && Array.isArray(m.ids)) setVacias(m.ids.filter((x): x is string => typeof x === "string"));
      if (m.que === "tocada" && typeof m.id === "string" && ultimo.current.secciones.some((s) => s.id === m.id)) { tocada.current = true; setPestana("secciones"); setElegida(m.id); setPlegado(false); }
    }
    window.addEventListener("message", alMensaje);
    return () => window.removeEventListener("message", alMensaje);
  }, [vista]);
  // La sección que se está cambiando va enmarcada en la tienda. Al elegirla en la lista, la tienda se mueve hasta ella.
  const seccionElegida = pestana === "secciones" ? estado.secciones.find((s) => s.id === elegida) ?? null : null;
  const nombreElegida = seccionElegida ? nombreDe(seccionElegida) : "", idElegida = seccionElegida?.id ?? null;
  const anterior = useRef<string | null>(null);
  useEffect(() => {
    if (!vistaLista) return;
    decir({ que: "elegir", id: idElegida, nombre: nombreElegida, ir: idElegida !== anterior.current && !tocada.current });
    anterior.current = idElegida; tocada.current = false;
  }, [vistaLista, idElegida, nombreElegida, decir]);

  useEffect(() => {
    const medio = window.matchMedia("(max-width: 899px)"), poner = () => setEstrecho(medio.matches);
    poner(); medio.addEventListener("change", poner);
    return () => medio.removeEventListener("change", poner);
  }, []);
  useEffect(() => {
    const caja = lienzo.current;
    if (!caja) return;
    const medir = () => setHueco({ ancho: caja.clientWidth, alto: caja.clientHeight });
    const o = new ResizeObserver(medir);
    o.observe(caja); medir();
    return () => o.disconnect();
  }, []);

  // ───────────── Guardar solo ─────────────
  const guardar = useCallback(async () => {
    if (enVuelo.current) return;
    const { cuerpo, enviadas } = aGuardar(ultimo.current), texto = JSON.stringify(cuerpo);
    if (texto === guardado.current) { setPendiente(false); return; }
    enVuelo.current = true; intentado.current = texto; setGuardando(true);
    let r = null as Awaited<ReturnType<typeof pedir<Tema>>> | null;
    // Una tienda que nunca ha elegido plantilla no tiene tema: se crea uno con la que se ve ahora, y se activa.
    if (!temaId.current) {
      const nuevo = await pedir<Tema>("POST", `/stores/${t.id}/themes`, { templateKey: plantilla.key });
      r = nuevo.ok ? await pedir<Tema>("POST", `/stores/${t.id}/themes/${nuevo.datos.id}/activate`) : nuevo;
      if (r.ok) temaId.current = r.datos.id;
    }
    if (temaId.current) r = await pedir<Tema>("PUT", `/stores/${t.id}/themes/${temaId.current}/draft`, cuerpo);
    enVuelo.current = false; setGuardando(false);
    if (r?.ok) {
      guardado.current = texto; setBorrador(true); setErrores({}); setFallo("");
      decir({ que: "refrescar" });
    } else if (r && r.problema.errors?.length) {
      // «inicio.2.props.enlace» es el campo «enlace» de la tercera sección mandada.
      const mapa: Record<string, string> = {};
      for (const e of r.problema.errors) {
        const m = /^inicio\.(\d+)\.props\.([a-z]+)/.exec(e.field), id = m ? enviadas[Number(m[1])] : undefined;
        mapa[m && id ? `${id}.${m[2]}` : e.field] ??= e.message;
      }
      setErrores(mapa); setFallo("");
      formulario.current?.dispatchEvent(new Event("submit", { cancelable: true })); // los campos vuelven a enseñar su error aunque se hubiera tocado
    } else if (r) setFallo(textoDe(r.problema) || "No se ha podido guardar.");
    // Si mientras se guardaba ha cambiado algo más, se guarda otra vez.
    const ahora = textoDeGuardar(ultimo.current);
    if (ahora !== texto) void guardar(); else setPendiente(false);
  }, [t.id, plantilla.key, decir]);
  useEffect(() => {
    const texto = textoDeGuardar(estado);
    if (texto === guardado.current) { setPendiente(false); setErrores({}); setFallo(""); return; }
    if (texto === intentado.current) return;
    setPendiente(true);
    const r = setTimeout(() => void guardar(), ESPERA);
    return () => clearTimeout(r);
  }, [estado, guardar]);
  // Salir con algo a medio guardar avisa antes.
  const aMedias = pendiente || guardando;
  useEffect(() => {
    if (!aMedias) return;
    const al = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", al);
    return () => window.removeEventListener("beforeunload", al);
  }, [aMedias]);

  // ───────────── Cambiar ─────────────
  const cambiar = (cambio: Partial<Estado>) => setEstado((e) => ({ ...e, ...cambio }));
  const cambiarSeccion = (id: string, cambio: Partial<Seccion>) => setEstado((e) => ({ ...e, secciones: e.secciones.map((s) => (s.id === id ? { ...s, ...cambio } : s)) }));
  const cambiarProps = (id: string, cambio: Partial<Props>) => setEstado((e) => ({ ...e, secciones: e.secciones.map((s) => (s.id === id ? { ...s, props: { ...s.props, ...cambio } } : s)) }));
  function mover(id: string, pasos: number) {
    setEstado((e) => {
      const i = e.secciones.findIndex((s) => s.id === id), j = i + pasos;
      if (i < 0 || j < 0 || j >= e.secciones.length) return e;
      const lista = [...e.secciones], [s] = lista.splice(i, 1);
      lista.splice(j, 0, s!);
      return { ...e, secciones: lista };
    });
  }
  const mitadDeAbajo = (e: DragEvent<HTMLLIElement>) => { const r = e.currentTarget.getBoundingClientRect(); return e.clientY > r.top + r.height / 2; };
  /** Suelta la sección arrastrada antes o después de la fila donde cae (según la mitad en la que se suelte). */
  function soltar(e: DragEvent<HTMLLIElement>, sobre: string) {
    e.preventDefault();
    const id = arrastre?.id ?? e.dataTransfer.getData("text/plain"), despues = mitadDeAbajo(e);
    setArrastre(null);
    if (!id || id === sobre) return;
    setEstado((antes) => {
      const lista = antes.secciones.filter((s) => s.id !== id), s = antes.secciones.find((x) => x.id === id), i = lista.findIndex((x) => x.id === sobre);
      if (!s || i < 0) return antes;
      lista.splice(i + (despues ? 1 : 0), 0, s);
      return { ...antes, secciones: lista };
    });
  }
  const alArrastrarSobre = (e: DragEvent<HTMLLIElement>, id: string) => {
    if (!arrastre) return;
    e.preventDefault();
    const despues = mitadDeAbajo(e);
    if (arrastre.sobre !== id || arrastre.despues !== despues) setArrastre({ ...arrastre, sobre: id, despues });
  };
  function anadir(tipo: Tipo) {
    const id = idNuevo(tipo, estado.secciones), s = nueva(tipo, id, plantilla);
    setEstado((e) => {
      const i = e.secciones.findIndex((x) => x.id === elegida);
      const lista = [...e.secciones];
      lista.splice(i < 0 ? lista.length : i + 1, 0, s);
      return { ...e, secciones: lista };
    });
    setHoja(null); setPestana("secciones"); setElegida(id); setPlegado(false);
  }
  function quitar(id: string) {
    setEstado((e) => ({ ...e, secciones: e.secciones.filter((s) => s.id !== id) }));
    if (elegida === id) setElegida(null);
    setHoja(null);
  }
  const cerrar = () => { setHoja(null); setProblema(null); };

  async function publicar() {
    if (!temaId.current) return;
    setOcupado(true); setProblema(null);
    const r = await pedir<Tema>("POST", `/stores/${t.id}/themes/${temaId.current}/draft/publish`);
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    publicado.current = r.datos.designTokens;
    setBorrador(false); setHoja(null);
    avisar(t.status === "published" ? "Publicado: el público ya ve la tienda así" : "Publicado: se verá así cuando publiques la tienda");
    decir({ que: "refrescar" });
  }
  async function descartar() {
    setOcupado(true); setProblema(null);
    if (borrador && temaId.current) {
      const r = await pedir<Tema>("DELETE", `/stores/${t.id}/themes/${temaId.current}/draft`);
      if (!r.ok) { setOcupado(false); setProblema(r.problema); return; }
      publicado.current = r.datos.designTokens;
    }
    const limpio = aEstado(publicado.current, plantilla);
    guardado.current = textoDeGuardar(limpio); intentado.current = "";
    setEstado(limpio); setBorrador(false); setErrores({}); setFallo(""); setElegida(null); setOcupado(false); setHoja(null);
    avisar("Cambios descartados");
    decir({ que: "refrescar" });
  }
  async function abrirVistaPrevia() {
    // La pestaña se abre al tocar (si se abriera después de preguntar a la API, el navegador la bloquearía) y luego se la lleva al enlace.
    const pestanaNueva = window.open("about:blank", "_blank");
    const r = await pedir<{ url: string }>("POST", `/stores/${t.id}/preview-links`);
    if (!r.ok) { pestanaNueva?.close(); avisar(textoDe(r.problema) || "No se ha podido abrir la vista previa"); return; }
    if (pestanaNueva) { pestanaNueva.opener = null; pestanaNueva.location.replace(r.datos.url); } else window.location.assign(r.datos.url);
  }

  // ───────────── Lo que se ve ─────────────
  const sinTerminar = estado.secciones.filter((s) => falta(s).length > 0);
  const hayErrores = Object.keys(errores).length > 0 || Boolean(fallo);
  const distinto = textoDeGuardar(estado) !== guardado.current;
  // En el móvil no cabe la frase entera junto al nombre de la tienda: va la corta.
  const situacion = aMedias ? <Pildora>Guardando…</Pildora> : hayErrores ? <Pildora tono="error" punto>{estrecho ? "Algo que corregir" : "Hay algo que corregir"}</Pildora>
    : borrador ? <Pildora tono="aviso" punto>{estrecho ? "Sin publicar" : "Borrador: cambios sin publicar"}</Pildora> : <Pildora tono="bien" punto>{estrecho ? "Todo publicado" : "Sin cambios pendientes"}</Pildora>;
  const puedePublicar = borrador && !aMedias && !hayErrores;
  const puedeDescartar = (borrador || distinto || sinTerminar.length > 0) && !aMedias;
  const quedanTipos = ORDEN_DE_TIPOS.filter((tipo) => !TIPOS[tipo].unica || !estado.secciones.some((s) => s.tipo === tipo));
  const puedeAnadir = estado.secciones.length < TOPE_DE_SECCIONES && quedanTipos.length > 0;
  const detalle = estrecho && pestana === "secciones" && elegida !== null; // en el móvil, al elegir una sección se ve solo ella
  const enMovil = estrecho || aparato === "movil";
  const escala = enMovil || !hueco.ancho ? 1 : Math.min(1, hueco.ancho / ANCHO_DE_ORDENADOR);
  // En un teléfono la tienda se ve entera pero más pequeña, centrada: así cabe mucho más trozo de página en el hueco que deja el
  // panel y se ve qué sección se está cambiando, en vez de un recorte ampliado.
  const anchoDeTelefono = Math.min(430, Math.max(360, hueco.ancho || 390));
  const medidas = estrecho ? { width: anchoDeTelefono, height: Math.round((hueco.alto || 300) / ESCALA_EN_TELEFONO), transform: `scale(${ESCALA_EN_TELEFONO})`, marginLeft: Math.max(0, Math.round(((hueco.ancho || anchoDeTelefono) - anchoDeTelefono * ESCALA_EN_TELEFONO) / 2)) }
    : enMovil ? { width: 390, height: Math.min(hueco.alto, 844) }
    : { width: Math.round(hueco.ancho / escala), height: Math.round(hueco.alto / escala), transform: `scale(${escala})` };

  const ojo = (s: Seccion) => (
    <button type="button" className="cv-icono" aria-pressed={!s.visible} aria-label={s.visible ? `Ocultar «${nombreDe(s)}»` : `Enseñar «${nombreDe(s)}»`} title={s.visible ? "Ocultar" : "Enseñar"}
      onClick={() => cambiarSeccion(s.id, { visible: !s.visible })}><Icono n={s.visible ? "ojo" : "ojo-no"} /></button>
  );
  const ojoDelAviso = (
    <button type="button" className="cv-icono" aria-pressed={!estado.anuncio} aria-label={estado.anuncio ? "Ocultar el aviso de envíos" : "Enseñar el aviso de envíos"} title={estado.anuncio ? "Ocultar" : "Enseñar"}
      onClick={() => cambiar({ anuncio: !estado.anuncio })}><Icono n={estado.anuncio ? "ojo" : "ojo-no"} /></button>
  );
  const aQuitar = hoja?.tipo === "quitar" ? estado.secciones.find((s) => s.id === hoja.id) : undefined;
  const formularioDe = (s: Seccion, i: number) => (
    <div className="cv-form">
      {detalle ? (
        <div className="cv-cab-sec">
          <button type="button" className="cv-icono" aria-label="Volver a la lista de secciones" onClick={() => setElegida(null)}><Icono n="izq" /></button>
          <h2>{nombreDe(s)}</h2>
          <button type="button" className="cv-icono borde" aria-label="Subir la sección" disabled={i === 0} onClick={() => mover(s.id, -1)}><Icono n="arriba" /></button>
          <button type="button" className="cv-icono borde" aria-label="Bajar la sección" disabled={i === estado.secciones.length - 1} onClick={() => mover(s.id, 1)}><Icono n="abajo" /></button>
          {ojo(s)}
        </div>
      ) : null}
      {/* En el teléfono, de una sección a la siguiente sin volver a la lista: lo cómodo para ir poniendo las fotos una tras otra. */}
      {detalle ? (
        <div className="cv-pasos">
          <button type="button" className="btn mini" disabled={i === 0} onClick={() => setElegida(estado.secciones[i - 1]!.id)}><Icono n="izq" />Anterior</button>
          <span className="apagado mini">{i + 1} de {estado.secciones.length}</span>
          <button type="button" className="btn mini" disabled={i === estado.secciones.length - 1} onClick={() => setElegida(estado.secciones[i + 1]!.id)}>Siguiente<Icono n="der" /></button>
        </div>
      ) : null}
      <FormularioDeSeccion tiendaId={t.id} s={s} cambiar={(c) => cambiarProps(s.id, c)} errores={errores} vacia={vacias.includes(s.id)} categorias={categorias} destinos={destinos} puedeSubir={puedeSubir} />
      <div className="cv-pie-sec">
        {detalle ? null : (
          <>
            <button type="button" className="btn mini" disabled={i === 0} onClick={() => mover(s.id, -1)}><Icono n="arriba" />Subir</button>
            <button type="button" className="btn mini" disabled={i === estado.secciones.length - 1} onClick={() => mover(s.id, 1)}><Icono n="abajo" />Bajar</button>
          </>
        )}
        <button type="button" className="discreto" onClick={() => setHoja({ tipo: "quitar", id: s.id })}>Quitar esta sección</button>
      </div>
    </div>
  );

  return (
    <div className={`cv${plegado ? " plegado" : ""}`}>
      <header className="cv-barra">
        <a className="btn mini cv-salir" href={`/tiendas/${t.id}/aspecto`} aria-label="Salir del constructor"><Icono n="izq" /><span>Salir</span></a>
        <div className="cv-titulo"><b>{t.name}</b>{situacion}</div>
        <div className="cv-seg cv-aparato" role="group" aria-label="Ver la tienda como en">
          <button type="button" aria-pressed={aparato === "ordenador"} onClick={() => setAparato("ordenador")}><Icono n="monitor" />Ordenador</button>
          <button type="button" aria-pressed={aparato === "movil"} onClick={() => setAparato("movil")}><Icono n="movil" />Móvil</button>
        </div>
        <div className="cv-acciones">
          <button type="button" className="btn icono" aria-label="Descartar los cambios sin publicar" title="Descartar los cambios sin publicar" disabled={!puedeDescartar} onClick={() => setHoja({ tipo: "descartar" })}><Icono n="deshacer" /></button>
          <button type="button" className="btn mini cv-previa" onClick={() => void abrirVistaPrevia()}><Icono n="enlace" />Vista previa</button>
          <button type="button" className="btn principal" disabled={!puedePublicar} onClick={() => setHoja({ tipo: "publicar" })}><Icono n="ok" />Publicar</button>
        </div>
      </header>

      <aside className="cv-panel" aria-label="Lo que se puede cambiar">
        <div className="cv-cabecera">
          <div className="cv-seg cv-pestanas" role="tablist" aria-label="Qué cambiar">
            <button type="button" role="tab" aria-selected={pestana === "secciones"} onClick={() => { setPestana("secciones"); setPlegado(false); }}><Icono n="capas" />Secciones</button>
            <button type="button" role="tab" aria-selected={pestana === "estilo"} onClick={() => { setPestana("estilo"); setPlegado(false); }}><Icono n="pincel" />Estilo</button>
          </div>
          <button type="button" className="cv-icono cv-plegar" aria-expanded={!plegado} aria-label={plegado ? "Abrir el panel de cambios" : "Recoger el panel para ver más tienda"} onClick={() => setPlegado(!plegado)}><Icono n="chev" /></button>
        </div>
        <form className="cv-cuerpo" ref={formulario} onSubmit={(e) => e.preventDefault()} noValidate>
          {fallo ? <Alerta>{fallo} <button type="button" className="discreto" onClick={() => { intentado.current = ""; void guardar(); }}>Volver a intentarlo</button></Alerta> : null}
          {errores.inicio ? <Alerta>{errores.inicio}</Alerta> : null}
          {pestana === "estilo" ? <Estilo tiendaId={t.id} estado={estado} cambiar={cambiar} plantilla={plantilla} errores={errores} puedeSubir={puedeSubir} alTocarBotones={() => decir({ que: "boton" })} alProbar={(zona, valor) => decir({ que: "probar", zona, valor })} /> : detalle ? (
            elegida === "anuncio" ? (
              <div className="cv-form">
                <div className="cv-cab-sec">
                  <button type="button" className="cv-icono" aria-label="Volver a la lista de secciones" onClick={() => setElegida(null)}><Icono n="izq" /></button>
                  <h2>Aviso de envíos</h2>
                  {ojoDelAviso}
                </div>
                <AvisoDeEnvios visible={estado.anuncio} />
              </div>
            ) : estado.secciones.map((s, i) => (s.id === elegida ? <Fragment key={s.id}>{formularioDe(s, i)}</Fragment> : null))
          ) : (
            <>
              <p className="cv-nota">{`Portada de la tienda · toca una sección para cambiarla${estrecho ? "" : ", arrástrala para moverla"}`}</p>
              <ul className="cv-lista">
                <li className={elegida === "anuncio" ? "cv-fila fija elegida" : "cv-fila fija"}>
                  <span className="cv-agarre" aria-hidden="true" />
                  <button type="button" className="cv-nombre" aria-expanded={elegida === "anuncio"} onClick={() => setElegida(elegida === "anuncio" ? null : "anuncio")}><Icono n="camion" /><span>Aviso de envíos</span></button>
                  {ojoDelAviso}
                </li>
                {elegida === "anuncio" ? <li><div className="cv-form"><AvisoDeEnvios visible={estado.anuncio} /></div></li> : null}
                {estado.secciones.map((s, i) => (
                  <Fragment key={s.id}>
                    <li className={["cv-fila", s.id === elegida ? "elegida" : "", s.visible ? "" : "oculta", arrastre?.id === s.id ? "arrastrada" : "", arrastre?.sobre === s.id && arrastre.id !== s.id ? (arrastre.despues ? "sobre-despues" : "sobre-antes") : ""].filter(Boolean).join(" ")}
                      draggable={!estrecho} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", s.id); setArrastre({ id: s.id, sobre: null, despues: false }); }}
                      onDragOver={(e) => alArrastrarSobre(e, s.id)} onDrop={(e) => soltar(e, s.id)} onDragEnd={() => setArrastre(null)}>
                      <span className="cv-agarre" aria-hidden="true"><Icono n="agarre" /></span>
                      <button type="button" className="cv-nombre" aria-expanded={s.id === elegida} onClick={() => setElegida(s.id === elegida ? null : s.id)}>
                        <Icono n={TIPOS[s.tipo].icono} /><span>{nombreDe(s)}</span>
                        {falta(s).length ? <Pildora tono="aviso">Sin terminar</Pildora> : Object.keys(errores).some((k) => k.startsWith(s.id + ".")) ? <Pildora tono="error">Corregir</Pildora> : null}
                      </button>
                      {ojo(s)}
                    </li>
                    {s.id === elegida ? <li>{formularioDe(s, i)}</li> : null}
                  </Fragment>
                ))}
              </ul>
            </>
          )}
        </form>
        {pestana === "secciones" && !detalle ? (
          <div className="cv-pie">
            <button type="button" className="btn ancho" disabled={!puedeAnadir} onClick={() => setHoja({ tipo: "anadir" })}><Icono n="mas" />Añadir sección</button>
          </div>
        ) : null}
      </aside>

      <main className={`cv-vista${enMovil && !estrecho ? " movil" : ""}`} aria-label="La tienda, con los cambios sin publicar">
        <div className="cv-lienzo" ref={lienzo}>
          {vista ? <iframe ref={marco} src={vista.url} title="La tienda, con los cambios sin publicar" sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" style={medidas} /> : null}
          {vistaFallo ? (
            <div className="cv-espera"><p>{vistaFallo}</p><button type="button" className="btn mini" onClick={() => void pedirVista()}><Icono n="auto" />Volver a intentarlo</button></div>
          ) : !vistaLista ? <div className="cv-espera" role="status"><p>Cargando la tienda…</p></div> : null}
        </div>
      </main>

      <Hoja abierta={hoja?.tipo === "anadir"} alCerrar={cerrar} titulo="Añadir sección" sub={estrecho || !seccionElegida ? "Se pone al final de la portada. Después la mueves donde quieras." : `Se pone debajo de «${nombreElegida}». Después la mueves donde quieras.`}>
        <ul className="cv-tipos">
          {quedanTipos.map((tipo) => (
            <li key={tipo}><button type="button" onClick={() => anadir(tipo)}><Icono n={TIPOS[tipo].icono} /><span><b>{TIPOS[tipo].nombre}</b><small>{TIPOS[tipo].detalle}</small></span></button></li>
          ))}
        </ul>
        <div className="pie"><button type="button" className="btn" onClick={cerrar}>Cancelar</button></div>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "quitar"} alCerrar={cerrar} titulo={`¿Quitar «${aQuitar ? nombreDe(aQuitar) : ""}»?`}
        sub="Se quita de la portada con lo que tenga escrito. El público no lo nota hasta que publiques.">
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" onClick={() => hoja?.tipo === "quitar" && quitar(hoja.id)}>Quitar la sección</button>
        </div>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "publicar"} alCerrar={cerrar} titulo="¿Publicar los cambios?"
        sub={t.status === "published" ? "El público verá la tienda así en cuanto publiques." : "La tienda todavía no está publicada: se verá así cuando la publiques."}>
        {problema ? <Alerta>{textoDe(problema) || problema.errors?.[0]?.message || "No se ha podido publicar."}</Alerta> : null}
        {sinTerminar.length ? <Alerta tono="aviso">{sinTerminar.length === 1 ? `«${nombreDe(sinTerminar[0]!)}» está sin terminar y no se publicará.` : `Hay ${sinTerminar.length} secciones sin terminar que no se publicarán.`}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => void publicar()}>{ocupado ? "Publicando…" : "Publicar"}</button>
        </div>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "descartar"} alCerrar={cerrar} titulo="¿Descartar los cambios sin publicar?" sub="La portada, los colores y las letras vuelven a como los ve el público ahora. No se puede deshacer.">
        {problema ? <Alerta>{textoDe(problema) || "No se han podido descartar."}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => void descartar()}>{ocupado ? "Descartando…" : "Descartar los cambios"}</button>
        </div>
      </Hoja>
    </div>
  );
}

function AvisoDeEnvios({ visible }: { visible: boolean }) {
  return (
    <>
      {!visible ? <Alerta tono="info">Está oculto: no sale en la tienda hasta que lo enseñes con el ojo.</Alerta> : null}
      <p className="apagado cv-sola">La franja de arriba de la tienda: desde cuánto es gratis el envío y en cuántos días llega. Se rellena sola con lo que tienes puesto en «Envíos».</p>
    </>
  );
}
