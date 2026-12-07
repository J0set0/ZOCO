"use client";

// El asistente de IA que hay en todas las pantallas del panel. Sabe en qué pantalla estás, mira los datos con las herramientas que
// le da la API y, si conviene cambiar algo, lo deja como propuesta: aquí mismo se aprueba o se descarta. No cambia nada por su cuenta.
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Icono } from "./Icono";
import { avisar } from "./Interactivas";
import { pedir, textoDe } from "./pedir";
import { Pildora } from "./piezas";
import { SECCIONES } from "./secciones";

export interface PropuestaDeIa {
  id: string; kind: string; kindName: string; storeId: string | null; title: string; summary: string; payload: Record<string, unknown>; before: Record<string, unknown> | null; result: Record<string, unknown> | null;
  status: "pending" | "applied" | "discarded" | "failed"; canApprove: boolean; storeName: string | null; agentName: string; decidedBy: string | null; createdAt: string;
}
interface Paso { position: number; label: string; isError: boolean; by?: string | null }
interface Ejecucion { id: string; conversationId: string; status: "running" | "done" | "failed" | "stopped"; answer: string | null; error: string | null; steps: Paso[]; proposals: PropuestaDeIa[] }
interface Estado { connected: boolean; paused: boolean; canManage: boolean }
interface Turno { clave: number; pregunta: string; ejecucion: Ejecucion | null; problema: string | null }

const CAMPOS: Record<string, string> = { title: "Nombre", description: "Descripción", seoTitle: "Título para buscadores", seoDescription: "Descripción para buscadores",
  acento: "Color de acento", fondo: "Color del fondo", texto: "Color del texto", titulos: "Letra de los títulos", letra: "Letra del texto", botonForma: "Esquinas de los botones", botonEstilo: "Estilo de los botones",
  botonFondo: "Color de los botones", botonTexto: "Color de la letra de los botones", titular: "Titular de la portada", boton: "Botón de la portada", intro: "Presentación de la portada" };
const VALORES: Record<string, string> = { rectas: "Rectas", redondeadas: "Redondeadas", pildora: "Píldora", relleno: "Rellenos", borde: "Solo con borde" };
/** Un valor de una propuesta de aspecto, como se lee: los colores, con su muestra al lado. */
function Valor({ v }: { v: unknown }) {
  if (v === null || v === undefined || v === "") return <>(como en la plantilla)</>;
  const t = String(v);
  if (/^#[0-9a-f]{6}$/i.test(t)) return <><i className="p-color" style={{ background: t }} aria-hidden="true" />{t.toUpperCase()}</>;
  return <>{VALORES[t] ?? t}</>;
}

/** Qué se le puede pedir desde cada pantalla. Solo cosas que sabe hacer de verdad con sus herramientas. */
function ideasDe(ruta: string): { hola: string; ideas: string[] } {
  const [uno, dos, tres] = ruta.split("/").filter(Boolean);
  if (uno === "analisis") return { hola: "Estoy viendo tus cifras. Pregúntame por qué ha cambiado algo y te lo explico con los datos.", ideas: ["Explícame estas cifras con palabras sencillas", "¿Qué aviso es el más importante y qué harías?", "¿Qué producto se ve mucho y se vende poco?"] };
  if (uno === "productos" && dos && tres) return { hola: "Estoy viendo este producto. Puedo revisar su ficha y dejarte preparados unos textos mejores para que los apruebes.", ideas: ["Mejora los textos de este producto", "¿Qué le falta a esta ficha para vender más?", "Escribe el título y la descripción para buscadores"] };
  if (uno === "productos") return { hola: "Estoy viendo tu catálogo. Puedo buscar productos, decirte qué se está agotando y mejorar sus textos.", ideas: ["¿Qué productos se están quedando sin existencias?", "¿Cuáles son los productos más vendidos este mes?"] };
  if (uno === "pedidos") return { hola: "Estoy viendo tus pedidos. Puedo decirte qué queda por preparar y por cobrar.", ideas: ["¿Qué pedidos tengo por preparar?", "¿Hay pedidos sin cobrar?"] };
  if (uno === "tiendas" && tres === "aspecto") return { hola: "Estoy viendo el aspecto de esta tienda. Puedo dejarte preparado uno nuevo como tema guardado, para que lo veas antes de activarlo.", ideas: ["Propón un aspecto más cálido y elegante para esta tienda", "Cambia los colores a tonos azules, que se lean bien", "¿Qué mejorarías del aspecto de esta tienda?"] };
  if (uno === "tiendas") return { hola: "Estoy viendo tus tiendas. Puedo comparar cómo va cada una y decirte dónde mirar.", ideas: ["¿Qué tienda necesita más atención?", "Compara las ventas de mis tiendas este mes"] };
  return { hola: "Puedo explicarte tus cifras, buscar en tus productos y pedidos, y dejar preparadas mejoras para que tú las apruebes.", ideas: ["¿Cómo van las ventas este mes?", "¿Qué tengo por hacer hoy?", "¿Qué debería mirar esta semana?"] };
}
function dondeEstoy(ruta: string): string {
  const titulo = typeof document === "undefined" ? "" : document.title.replace(/\s*[·|–-]\s*ZOCO\s*$/, "").trim();
  if (titulo && titulo !== "ZOCO") return titulo;
  const uno = ruta.split("/").filter(Boolean)[0];
  return !uno ? "Inicio" : uno === "configuracion" ? "Configuración" : SECCIONES.find((s) => s.ruta === uno)?.nombre ?? "ZOCO";
}

/** Lo que contesta la IA, con lo poco de formato que usa: párrafos, listas con guiones y negritas. Nunca se pinta como HTML. */
function Texto({ t }: { t: string }) {
  const negritas = (linea: string): ReactNode[] => linea.split(/\*\*(.+?)\*\*/g).map((trozo, i) => (i % 2 ? <b key={i}>{trozo}</b> : trozo));
  const bloques: ReactNode[] = [];
  let lista: string[] = [];
  const cerrar = () => { if (lista.length) { bloques.push(<ul key={bloques.length}>{lista.map((l, i) => <li key={i}>{negritas(l)}</li>)}</ul>); lista = []; } };
  for (const linea of t.split("\n")) {
    const m = /^\s*(?:[-•*]|\d+[.)])\s+(.*)$/.exec(linea);
    if (m) { lista.push(m[1]!); continue; }
    cerrar();
    if (linea.trim()) bloques.push(<p key={bloques.length}>{negritas(linea.replace(/^#+\s*/, ""))}</p>);
  }
  cerrar();
  return <>{bloques}</>;
}

/** Una propuesta: qué cambiaría, con su antes y su después, y los botones para aprobarla o descartarla. */
export function Propuesta({ p, alDecidir, sinAviso = false }: { p: PropuestaDeIa; alDecidir: (p: PropuestaDeIa) => void; /** En el asistente no hace falta el aviso breve: la propia propuesta dice cómo ha quedado. */ sinAviso?: boolean }) {
  const aspecto = p.kind === "tema.aspecto";
  const [ocupada, setOcupada] = useState<"si" | "no" | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const decidir = async (aprobar: boolean) => {
    setOcupada(aprobar ? "si" : "no"); setFallo(null);
    const r = await pedir<PropuestaDeIa>("POST", `/ai/proposals/${p.id}/${aprobar ? "approve" : "discard"}`);
    setOcupada(null);
    if (!r.ok) { setFallo(textoDe(r.problema) || r.problema.title); return; }
    alDecidir(r.datos);
    if (!sinAviso) avisar(!aprobar ? "Propuesta descartada" : aspecto ? "Propuesta aprobada: la plantilla está guardada" : "Propuesta aprobada: el cambio está hecho");
  };
  const cambios = Object.entries(p.payload).filter(([k]) => k in CAMPOS);
  const corto = (v: unknown) => (aspecto ? <Valor v={v} /> : v === null || v === undefined || v === "" ? "(vacío)" : String(v));
  return (
    <div className="propuesta">
      <div className="p-cab">
        <Pildora tono={p.status === "applied" ? "bien" : p.status === "pending" ? "acento" : ""}>{p.status === "applied" ? "Aprobada" : p.status === "discarded" ? "Descartada" : "Propuesta"}</Pildora>
        {p.storeName ? <span className="mini apagado">{p.storeName}</span> : null}
      </div>
      <b>{p.title}</b>
      <p className="p-motivo">{p.summary}</p>
      {cambios.map(([k, v]) => (
        <div className="p-cambio" key={k}>
          <span className="p-campo">{CAMPOS[k]}</span>
          <div className="p-antes"><i>Antes</i><span>{corto(p.before?.[k])}</span></div>
          <div className="p-despues"><i>Después</i><span>{corto(v)}</span></div>
        </div>
      ))}
      {fallo ? <p className="p-fallo" role="alert">{fallo}</p> : null}
      {p.status === "pending" ? (
        p.canApprove ? (
          <div className="p-botones">
            <button type="button" className="btn principal" disabled={ocupada !== null} onClick={() => decidir(true)}><Icono n="ok" />{ocupada === "si" ? "Aprobando…" : "Aprobar"}</button>
            <button type="button" className="btn" disabled={ocupada !== null} onClick={() => decidir(false)}>{ocupada === "no" ? "Descartando…" : "Descartar"}</button>
          </div>
        ) : (
          <>
            <span className="nota">Para aprobarla hace falta permiso para {aspecto ? "cambiar el aspecto de las tiendas" : "cambiar productos"}. Puede aprobarla quien lo tenga.</span>
            <div className="p-botones"><button type="button" className="btn" disabled={ocupada !== null} onClick={() => decidir(false)}>{ocupada === "no" ? "Descartando…" : "Descartar"}</button></div>
          </>
        )
      ) : (
        <>
          <span className="nota">{p.status !== "applied" ? "No se ha cambiado nada." : aspecto ? `Guardado como la plantilla «${String(p.result?.themeName ?? p.payload.name ?? "")}» de tu biblioteca y puesto en la tienda como tema sin activar${p.decidedBy ? ` (lo aprobó ${p.decidedBy})` : ""}. Lo que ve el público no cambia hasta que lo actives.`
            : `Hecho${p.decidedBy ? `, la aprobó ${p.decidedBy}` : ""}. Queda apuntado en el registro de actividad.`}</span>
          {p.status === "applied" && aspecto && p.storeId ? <div className="p-botones"><Link className="btn" href={`/tiendas/${p.storeId}/aspecto`}><Icono n="pincel" />Verlo en Aspecto</Link></div> : null}
        </>
      )}
    </div>
  );
}

export function Asistente({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const ruta = usePathname(), consulta = useSearchParams(), ir = useRouter();
  const [estado, setEstado] = useState<Estado | null>(null);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [texto, setTexto] = useState("");
  const conversacion = useRef<string | null>(null);
  const serie = useRef(0);
  const hilo = useRef<HTMLDivElement>(null);
  const cerrarBoton = useRef<HTMLButtonElement>(null);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  const trabajando = turnos.some((t) => t.ejecucion?.status === "running" || (!t.ejecucion && !t.problema));
  const { hola, ideas } = ideasDe(ruta);

  // Al abrirse: se pregunta cómo está la IA, se pone el foco en cerrar y, en el móvil, la página de debajo no se mueve.
  useEffect(() => {
    if (!abierto) return;
    void pedir<Estado>("GET", "/ai").then((r) => { if (vivo.current && r.ok) setEstado(r.datos); });
    cerrarBoton.current?.focus();
    document.body.classList.add("con-asis");
    if (window.innerWidth < 1000) document.body.style.overflow = "hidden";
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".velo.ver")) alCerrar(); };
    window.addEventListener("keydown", tecla);
    return () => { document.body.classList.remove("con-asis"); document.body.style.overflow = ""; window.removeEventListener("keydown", tecla); };
  }, [abierto, alCerrar]);
  // Lo último que se ha dicho queda siempre a la vista.
  useEffect(() => { if (abierto && hilo.current) hilo.current.scrollTop = hilo.current.scrollHeight; }, [abierto, turnos]);

  const poner = useCallback((clave: number, cambio: Partial<Turno>) => setTurnos((ts) => ts.map((t) => (t.clave === clave ? { ...t, ...cambio } : t))), []);

  const preguntar = useCallback(async (pregunta: string) => {
    const limpia = pregunta.trim();
    if (!limpia || trabajando) return;
    const clave = ++serie.current;
    setTurnos((ts) => [...ts, { clave, pregunta: limpia, ejecucion: null, problema: null }]);
    setTexto("");
    const pantalla = (ruta + (consulta.size ? "?" + consulta.toString() : "")).slice(0, 200);
    const r = await pedir<Ejecucion>("POST", "/ai/runs", { message: limpia, screen: pantalla, ...(conversacion.current ? { conversationId: conversacion.current } : {}) });
    if (!r.ok) { poner(clave, { problema: textoDe(r.problema) || r.problema.errors?.[0]?.message || r.problema.title }); return; }
    conversacion.current = r.datos.conversationId;
    poner(clave, { ejecucion: r.datos });
    // Se va mirando cómo avanza hasta que termina: así se ve qué está consultando.
    let e = r.datos;
    while (e.status === "running" && vivo.current) {
      await new Promise((x) => setTimeout(x, 1200));
      const v = await pedir<Ejecucion>("GET", "/ai/runs/" + e.id);
      if (!v.ok) { if (v.problema.status === 0) continue; poner(clave, { problema: textoDe(v.problema) || v.problema.title }); return; }
      e = v.datos;
      poner(clave, { ejecucion: e });
    }
  }, [trabajando, ruta, consulta, poner]);

  const parar = async () => {
    const t = turnos.find((x) => x.ejecucion?.status === "running");
    if (t?.ejecucion) await pedir("POST", `/ai/runs/${t.ejecucion.id}/stop`);
  };
  const decidida = (clave: number, p: PropuestaDeIa) => {
    setTurnos((ts) => ts.map((t) => (t.clave === clave && t.ejecucion ? { ...t, ejecucion: { ...t.ejecucion, proposals: t.ejecucion.proposals.map((x) => (x.id === p.id ? p : x)) } } : t)));
    // Lo que hay debajo puede haber cambiado (el producto, la lista): se vuelve a pedir.
    if (p.status === "applied") ir.refresh();
  };
  const enviar = (e: FormEvent) => { e.preventDefault(); void preguntar(texto); };

  if (!abierto) return null;
  const sinIa = estado !== null && !estado.connected, parada = estado !== null && estado.connected && estado.paused;
  return (
    <>
      <div className="asis-fondo ver" onClick={alCerrar} />
      <aside className="asis ver" role="dialog" aria-labelledby="asis-tit">
        <div className="asis-cab">
          <span className="ic-l"><Icono n="ia" /></span>
          <div className="tit">
            <h2 id="asis-tit">Asistente de IA</h2>
            <p>Estás en: {dondeEstoy(ruta)}</p>
          </div>
          <button type="button" className="asis-cerrar" onClick={alCerrar} aria-label="Cerrar el asistente" ref={cerrarBoton}>×</button>
        </div>
        <div className="asis-hilo" ref={hilo}>
          {sinIa ? (
            <div className="burbuja ia">
              <p><b>La IA todavía no está conectada.</b></p>
              <p>Para que el asistente funcione hace falta una clave de Anthropic en el servidor. Mientras tanto, ZOCO funciona entero sin ella.</p>
              <p><Link className="btn mini" href="/configuracion/ia" onClick={alCerrar}>Ver cómo se conecta</Link></p>
            </div>
          ) : parada ? (
            <div className="burbuja ia">
              <p><b>La IA está parada.</b></p>
              <p>{estado?.canManage ? "Se reanuda en Configuración, en el apartado «IA»." : "La puede reanudar quien lleva la IA de la organización."}</p>
              {estado?.canManage ? <p><Link className="btn mini" href="/configuracion/ia" onClick={alCerrar}>Ir a reanudarla</Link></p> : null}
            </div>
          ) : (
            <div className="burbuja ia"><p>{hola}</p></div>
          )}
          {turnos.map((t) => (
            <div className="asis-turno" key={t.clave}>
              <div className="burbuja yo">{t.pregunta}</div>
              {t.ejecucion && t.ejecucion.steps.length > 0 ? (
                <ul className="asis-pasos" aria-label="Lo que ha consultado">
                  {t.ejecucion.steps.map((p) => <li key={p.position} className={p.isError ? "mal" : ""}><Icono n={p.isError ? "aviso" : "ok"} />{p.by ? `${p.by}: ${p.label.charAt(0).toLowerCase()}${p.label.slice(1)}` : p.label}</li>)}
                </ul>
              ) : null}
              {t.problema ? <div className="burbuja ia fallo" role="alert">{t.problema}</div>
                : !t.ejecucion || t.ejecucion.status === "running" ? <div className="burbuja ia pensando" role="status"><span className="asis-puntos" aria-hidden="true"><i /><i /><i /></span>Pensando…</div>
                : t.ejecucion.status === "done" ? <div className="burbuja ia"><Texto t={t.ejecucion.answer ?? ""} /></div>
                : <div className={"burbuja ia" + (t.ejecucion.status === "failed" ? " fallo" : "")} role={t.ejecucion.status === "failed" ? "alert" : undefined}>{t.ejecucion.error ?? "No ha terminado."}</div>}
              {t.ejecucion?.proposals.map((p) => <Propuesta key={p.id} p={p} sinAviso alDecidir={(x) => decidida(t.clave, x)} />)}
            </div>
          ))}
          {!trabajando && !sinIa && !parada ? (
            <div className="asis-ideas">
              {ideas.map((idea) => <button type="button" className="opcion" key={idea} onClick={() => void preguntar(idea)}>{idea}</button>)}
            </div>
          ) : null}
        </div>
        <div className="asis-pie">
          <form onSubmit={enviar} autoComplete="off">
            <label className="oculto" htmlFor="asis-txt">Escribe lo que necesitas</label>
            <input id="asis-txt" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe lo que necesitas" enterKeyHint="send" maxLength={4000} disabled={sinIa || parada} />
            {trabajando
              ? <button type="button" className="btn" onClick={parar} aria-label="Parar">Parar</button>
              : <button type="submit" className="btn principal" aria-label="Enviar" disabled={!texto.trim() || sinIa || parada}><Icono n="flecha" /></button>}
          </form>
          <div className="nota"><span>Propone y tú apruebas. Nada cambia sin tu visto bueno.</span></div>
        </div>
      </aside>
    </>
  );
}
