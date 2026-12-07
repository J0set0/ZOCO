"use client";

// Configuración › IA: cómo está la IA de la organización, sus frenos (pararla y su tope de gasto), lo que tiene pendiente de
// aprobar, sus agentes y lo que ha trabajado. Quien solo puede usarla lo ve; cambiarlo es de quien la lleva.
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Propuesta, type PropuestaDeIa } from "../../../../componentes/Asistente";
import { aFechaYHora } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { Hoja, Interruptor } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../componentes/pedir";
import { Alerta, Area, Campo, Fila, Pildora, Seleccion, Tarjeta, Vacio } from "../../../../componentes/piezas";
import { useAccion } from "../../../../componentes/usarAccion";

export interface EstadoDeIa { connected: boolean; model: string; priceKnown: boolean; paused: boolean; pausedAt: string | null; pausedBy: string | null; monthlyLimitCents: number; spentMicros: number; pendingProposals: number; canUse: boolean; canManage: boolean }
export interface AgenteDeIa { key: string; name: string; description: string; responsibilities: string[]; isEnabled: boolean; autonomy: number; maxAutonomy: number; autonomyLabel: string; extraInstructions: string | null;
  tools: { name: string; title: string; proposes: boolean; allowed: boolean }[] }
export interface EjecucionDeIa { id: string; agentName: string; instruction: string; status: "running" | "done" | "failed" | "stopped"; answer: string | null; error: string | null; screen: string | null; storeName: string | null; askedBy: string | null;
  inputTokens: number; outputTokens: number; costMicros: number; steps: number; createdAt: string }
interface Detalle extends Omit<EjecucionDeIa, "steps"> { steps: { position: number; label: string; isError: boolean; by?: string | null }[]; proposals: PropuestaDeIa[] }
export interface NotaDeIa { id: string; kind: "preference" | "fact" | "decision"; kindName: string; text: string; storeName: string | null; byAgent: boolean; by: string | null; createdAt: string }

const NIVELES = [{ valor: 0, nombre: "Solo lee", detalle: "Mira los datos y contesta" }, { valor: 1, nombre: "Recomienda", detalle: "Además dice qué haría" }, { valor: 2, nombre: "Prepara cambios", detalle: "Los deja para que alguien los apruebe" }];
/** Dólares, que es como cobra Anthropic. Los importes muy pequeños se enseñan con más decimales para que no parezcan cero. */
export function aDolares(micros: number): string {
  const d = micros / 1_000_000;
  return new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: d > 0 && d < 0.01 ? 4 : 2 }).format(d) + " $";
}
const ESTADO: Record<EjecucionDeIa["status"], { nombre: string; tono: "bien" | "aviso" | "error" | "" }> = { running: { nombre: "Trabajando", tono: "aviso" }, done: { nombre: "Contestada", tono: "bien" }, failed: { nombre: "No terminó", tono: "error" }, stopped: { nombre: "Parada", tono: "" } };

function Frenos({ estado }: { estado: EstadoDeIa }) {
  const { ocupado, problema, hacer } = useAccion();
  const [tope, setTope] = useState(String(estado.monthlyLimitCents / 100).replace(".", ","));
  const gastado = estado.spentMicros / 1_000_000, limite = estado.monthlyLimitCents / 100;
  const parte = limite > 0 ? Math.min(100, Math.round((gastado / limite) * 100)) : 100;
  const guardar = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(tope.trim().replace(",", "."));
    void hacer(() => pedir("PATCH", "/ai", { monthlyLimitCents: Number.isFinite(n) ? Math.round(n * 100) : -1 }), "Tope de gasto guardado");
  };
  return (
    <Tarjeta titulo="Gasto y parada">
      {estado.paused ? (
        <div className="banda" role="status">
          <div><b>La IA está parada</b><span className="mini">{estado.pausedBy ? `La paró ${estado.pausedBy}` : "Parada"}{estado.pausedAt ? ` el ${aFechaYHora(estado.pausedAt)}` : ""}. Nadie puede preguntarle hasta que se reanude.</span></div>
          {estado.canManage ? <button type="button" className="btn principal" disabled={ocupado} onClick={() => void hacer(() => pedir("PATCH", "/ai", { paused: false }), "La IA vuelve a estar en marcha")}><Icono n="ok" />Reanudar la IA</button> : null}
        </div>
      ) : null}
      <div className="gasto-ia">
        <div className="g-cifras"><b>{aDolares(estado.spentMicros)}</b><span>gastados este mes, de un tope de {aDolares(estado.monthlyLimitCents * 10_000)}</span></div>
        <div className="progreso" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={parte} aria-label="Parte del tope gastada"><i style={{ width: parte + "%" }} className={parte >= 100 ? "lleno" : parte >= 80 ? "casi" : ""} /></div>
        <p className="mini apagado">Al llegar al tope la IA deja de contestar hasta el mes siguiente. Es una estimación con los precios que publica Anthropic para el modelo «{estado.model}»; la factura de verdad es la de Anthropic. Las traducciones que propone la IA no entran en esta cuenta.</p>
        {!estado.priceKnown ? <Alerta tono="aviso">ZOCO no conoce el precio de ese modelo, así que lo cuenta al precio más caro para no quedarse corto. Se puede decir su precio en el servidor (ZOCO_IA_PRECIO).</Alerta> : null}
      </div>
      {estado.canManage ? (
        <>
          <form className="tope-ia" onSubmit={guardar} noValidate>
            <Campo id="tope" etiqueta="Tope de gasto al mes, en dólares" inputMode="decimal" value={tope} onChange={(e) => setTope(e.target.value)} error={errorDe(problema, "monthlyLimitCents")} />
            <button type="submit" className="btn" disabled={ocupado}>Guardar el tope</button>
          </form>
          <p className="mini apagado">Con 0 la IA no contesta.</p>
          {problema && textoDe(problema) ? <Alerta>{textoDe(problema)}</Alerta> : null}
          {!estado.paused ? (
            <div className="parar-ia">
              <div><b>Parar la IA</b><span className="mini apagado">Corta lo que esté haciendo y nadie puede preguntarle hasta que la reanudes. Lo demás de ZOCO sigue igual.</span></div>
              <button type="button" className="btn" disabled={ocupado} onClick={() => void hacer(() => pedir("PATCH", "/ai", { paused: true }), "La IA está parada")}>Parar la IA</button>
            </div>
          ) : null}
        </>
      ) : null}
    </Tarjeta>
  );
}

function Agente({ a, puede }: { a: AgenteDeIa; puede: boolean }) {
  const { ocupado, problema, hacer } = useAccion();
  const [propias, setPropias] = useState(a.extraInstructions ?? "");
  const cambiar = (cuerpo: Record<string, unknown>, aviso: string) => void hacer(() => pedir("PATCH", "/ai/agents/" + a.key, cuerpo), aviso);
  return (
    <div className="agente-ia">
      <div className="a-cab">
        <span className="ic-l"><Icono n="ia" /></span>
        <div className="a-tit"><b>{a.name}</b><span>{a.description}</span></div>
        {puede ? <Interruptor key={String(a.isEnabled)} nombre={`${a.name}: ${a.isEnabled ? "apagar" : "encender"}`} inicial={a.isEnabled} alCambiar={(activo) => cambiar({ isEnabled: activo }, activo ? "Agente encendido" : "Agente apagado")} /> : <Pildora tono={a.isEnabled ? "bien" : ""}>{a.isEnabled ? "Encendido" : "Apagado"}</Pildora>}
      </div>
      <div className="a-dos">
        <div>
          <h4 className="sub-t">De qué se ocupa</h4>
          <ul className="a-lista">{a.responsibilities.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
        <div>
          <h4 className="sub-t">Lo que puede hacer</h4>
          <ul className="a-lista">{a.tools.map((t) => <li key={t.name} className={t.allowed ? "" : "no"}>{t.title}{t.allowed ? "" : " (ahora no: su nivel no llega)"}</li>)}</ul>
        </div>
      </div>
      <h4 className="sub-t">Hasta dónde llega</h4>
      {puede ? (
        <>
          <div className="elige-uno" role="radiogroup" aria-label="Hasta dónde llega">
            {NIVELES.filter((n) => n.valor <= a.maxAutonomy).map((n) => (
              <button type="button" className="btn" role="radio" key={n.valor} aria-checked={a.autonomy === n.valor} disabled={ocupado} onClick={() => a.autonomy !== n.valor && cambiar({ autonomy: n.valor }, "Nivel cambiado")}>{n.nombre}</button>
            ))}
          </div>
          <p className="a-nivel">{NIVELES.find((n) => n.valor === a.autonomy)?.detalle}.</p>
        </>
      ) : <p>{a.autonomyLabel}</p>}
      <p className="mini apagado nota-al-pie">Ningún agente cambia nada por su cuenta: como mucho deja el cambio preparado, y lo aprueba una persona que podría hacerlo a mano.</p>
      {puede ? (
        <form className="propias-ia" onSubmit={(e) => { e.preventDefault(); cambiar({ extraInstructions: propias.trim() || null }, "Instrucciones guardadas"); }} noValidate>
          <Area id={"propias-" + a.key} etiqueta="Instrucciones propias (opcional)" rows={3} maxLength={2000} value={propias} onChange={(e) => setPropias(e.target.value)} error={errorDe(problema, "extraInstructions")}
            ayuda="Cómo quieres que hable o qué debe tener en cuenta. Por ejemplo: «Trátame de tú» o «Nuestras descripciones no llevan exclamaciones»." />
          <button type="submit" className="btn" disabled={ocupado || propias.trim() === (a.extraInstructions ?? "")}>Guardar instrucciones</button>
        </form>
      ) : a.extraInstructions ? <><h4 className="sub-t">Instrucciones propias</h4><p>{a.extraInstructions}</p></> : null}
      {problema && textoDe(problema) ? <Alerta>{textoDe(problema)}</Alerta> : null}
    </div>
  );
}

function Historial({ ejecuciones }: { ejecuciones: EjecucionDeIa[] }) {
  const [abierta, setAbierta] = useState<Detalle | null>(null);
  const [cargando, setCargando] = useState<string | null>(null);
  const ver = async (id: string) => {
    setCargando(id);
    const r = await pedir<Detalle>("GET", "/ai/runs/" + id);
    setCargando(null);
    if (r.ok) setAbierta(r.datos);
  };
  if (ejecuciones.length === 0) return <Vacio icono="ia" titulo="La IA todavía no ha trabajado">Aquí quedará cada pregunta que se le haga, con lo que consultó, lo que contestó y lo que costó.</Vacio>;
  return (
    <>
      <ul className="lista plana">
        {ejecuciones.map((e) => (
          <Fila key={e.id} plana titulo={e.instruction} detalle={[e.askedBy, aFechaYHora(e.createdAt), e.storeName, aDolares(e.costMicros)].filter(Boolean).join(" · ")}
            derecha={<span className="acc-f"><Pildora tono={ESTADO[e.status].tono}>{ESTADO[e.status].nombre}</Pildora><button type="button" className="btn mini" disabled={cargando === e.id} onClick={() => void ver(e.id)} aria-label={`Ver «${e.instruction.slice(0, 60)}»`}><Icono n="ojo" />Ver</button></span>} />
        ))}
      </ul>
      <Hoja abierta={abierta !== null} alCerrar={() => setAbierta(null)} titulo="Lo que hizo la IA" sub={abierta ? [abierta.askedBy, aFechaYHora(abierta.createdAt)].filter(Boolean).join(" · ") : undefined}>
        {abierta ? (
          <div className="detalle-ia">
            <h4 className="sub-t">Lo que se le pidió</h4>
            <p>{abierta.instruction}</p>
            {abierta.steps.length ? (<><h4 className="sub-t">Lo que consultó</h4><ul className="asis-pasos">{abierta.steps.map((p) => <li key={p.position} className={p.isError ? "mal" : ""}><Icono n={p.isError ? "aviso" : "ok"} />{p.by ? `${p.by}: ${p.label.charAt(0).toLowerCase()}${p.label.slice(1)}` : p.label}</li>)}</ul></>) : null}
            <h4 className="sub-t">{abierta.status === "done" ? "Lo que contestó" : "Cómo terminó"}</h4>
            <p className="respuesta-ia">{abierta.status === "done" ? abierta.answer : abierta.error ?? ESTADO[abierta.status].nombre}</p>
            {abierta.proposals.length ? (<><h4 className="sub-t">Lo que dejó preparado</h4><ul className="a-lista">{abierta.proposals.map((p) => <li key={p.id}>{p.title} — {p.status === "applied" ? "aprobada" : p.status === "discarded" ? "descartada" : "pendiente"}</li>)}</ul></>) : null}
            <p className="mini apagado nota-al-pie">{abierta.agentName} · {abierta.inputTokens.toLocaleString("es-ES")} tokens de entrada y {abierta.outputTokens.toLocaleString("es-ES")} de salida · {aDolares(abierta.costMicros)}</p>
            <div className="pie"><button type="button" className="btn" onClick={() => setAbierta(null)}>Cerrar</button></div>
          </div>
        ) : null}
      </Hoja>
    </>
  );
}

/** Lo que la IA tiene apuntado: lo que le han dicho en una conversación y lo que escribe a mano quien la lleva. */
function Memoria({ notas, puede }: { notas: NotaDeIa[]; puede: boolean }) {
  const { ocupado, problema, hacer } = useAccion();
  const [texto, setTexto] = useState("");
  const [tipo, setTipo] = useState("preference");
  const [aBorrar, setABorrar] = useState<NotaDeIa | null>(null);
  const apuntar = (e: FormEvent) => { e.preventDefault(); void hacer(() => pedir("POST", "/ai/memories", { text: texto, kind: tipo }), "Nota apuntada", () => setTexto("")); };
  return (
    <>
      <p className="apagado nota-al-pie">Lo que la IA recuerda de una conversación a otra: cómo quieres que trabaje, datos de tu negocio y decisiones que has tomado. Lo tiene en cuenta siempre, pero no puede saltarse sus reglas por ello.</p>
      {notas.length === 0 ? <Vacio icono="ia" titulo="Todavía no tiene nada apuntado">Dile en el asistente cómo quieres que trabaje («trátame de tú», «no uses exclamaciones») y lo apuntará aquí.{puede ? " También puedes escribir una nota tú." : ""}</Vacio> : (
        <ul className="lista plana">
          {notas.map((n) => (
            <Fila key={n.id} plana larga titulo={n.text} detalle={[n.kindName, n.storeName ? `Solo en ${n.storeName}` : null, n.byAgent ? `La apuntó la IA${n.by ? ` hablando con ${n.by}` : ""}` : n.by ? `La escribió ${n.by}` : null, aFechaYHora(n.createdAt)].filter(Boolean).join(" · ")}
              derecha={puede ? <button type="button" className="discreto" onClick={() => setABorrar(n)} aria-label={`Borrar la nota «${n.text.slice(0, 50)}»`}>Borrar</button> : undefined} />
          ))}
        </ul>
      )}
      {puede ? (
        <form className="nota-ia" onSubmit={apuntar} noValidate>
          <Area id="nota-texto" etiqueta="Apuntar una nota" rows={2} maxLength={500} value={texto} onChange={(e) => setTexto(e.target.value)} error={errorDe(problema, "text")} ayuda="Una frase. Por ejemplo: «Vendemos sobre todo a mujeres de 35 a 55 años» o «No hacemos descuentos»." />
          <Seleccion id="nota-tipo" etiqueta="Qué es" value={tipo} onChange={(e) => setTipo(e.target.value)} opciones={[{ valor: "preference", nombre: "Cómo quiero que trabaje" }, { valor: "fact", nombre: "Un dato del negocio" }, { valor: "decision", nombre: "Una decisión tomada" }]} />
          <button type="submit" className="btn" disabled={ocupado || texto.trim().length < 3}>Apuntar</button>
        </form>
      ) : null}
      {problema && textoDe(problema) ? <Alerta>{textoDe(problema)}</Alerta> : null}
      <Hoja abierta={aBorrar !== null} alCerrar={() => setABorrar(null)} titulo="¿Borrar esta nota?" sub="La IA dejará de tenerla en cuenta.">
        <p className="respuesta-ia">{aBorrar?.text}</p>
        <div className="pie">
          <button type="button" className="btn" onClick={() => setABorrar(null)}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => aBorrar && void hacer(() => pedir("DELETE", "/ai/memories/" + aBorrar.id), "Nota borrada", () => setABorrar(null))}>{ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>
    </>
  );
}

export function Ia({ estado, agentes, propuestas, ejecuciones, notas }: { estado: EstadoDeIa; agentes: AgenteDeIa[]; propuestas: PropuestaDeIa[]; ejecuciones: EjecucionDeIa[]; notas: NotaDeIa[] }) {
  const router = useRouter();
  const [decididas, setDecididas] = useState<Record<string, PropuestaDeIa>>({});
  return (
    <div className="ia-conf">
      {!estado.connected ? (
        <Tarjeta titulo="La IA no está conectada">
          <p>ZOCO funciona entero sin IA. Para tener el asistente en cada pantalla y las traducciones propuestas hace falta una clave de la API de Anthropic, que es de pago por uso.</p>
          <ol className="pasos-f">
            <li>Entra en <b>console.anthropic.com</b>, crea una cuenta y añade saldo.</li>
            <li>En «API keys», crea una clave. Empieza por <b>sk-ant-</b>. Cópiala: solo se enseña una vez.</li>
            <li>En el servidor, escribe esta orden cambiando la clave por la tuya:<code className="orden">sudo bash /opt/zoco/infrastructure/servidor/ajustar.sh ZOCO_IA_CLAVE &apos;sk-ant-…&apos;</code></li>
            <li>Vuelve a esta pantalla: dirá que la IA está conectada.</li>
          </ol>
          <p className="mini apagado nota-al-pie">La clave se queda en el servidor y nunca vuelve a esta pantalla. El modelo de partida es «{estado.model}», el más barato.</p>
        </Tarjeta>
      ) : (
        <Tarjeta titulo="La IA está conectada" accion={<Pildora tono={estado.paused ? "aviso" : "bien"} punto>{estado.paused ? "Parada" : "En marcha"}</Pildora>}>
          <p>El asistente está en todas las pantallas: en el móvil, el botón redondo de abajo; en el ordenador, «Asistente de IA» en el menú. Mira tus datos con los permisos de quien le pregunta y no cambia nada sin que alguien lo apruebe.</p>
          <p className="mini apagado nota-al-pie">Modelo: {estado.model}. A Anthropic se le mandan la pregunta y los datos de la tienda que hagan falta para contestarla (cifras, productos, pedidos sin datos de clientes). Nunca claves ni datos personales de clientes.</p>
        </Tarjeta>
      )}
      {estado.connected || estado.spentMicros > 0 || estado.paused ? <Frenos estado={estado} /> : null}
      <Tarjeta titulo="Pendiente de aprobar" accion={propuestas.length ? <Pildora tono="acento">{propuestas.filter((p) => !decididas[p.id]).length}</Pildora> : undefined}>
        {propuestas.length === 0 ? <Vacio icono="ok" titulo="No hay nada pendiente">Cuando la IA deje un cambio preparado, saldrá aquí y en el asistente para que lo apruebes o lo descartes.</Vacio> : (
          <div className="propuestas-ia">{propuestas.map((p) => <Propuesta key={p.id} p={decididas[p.id] ?? p} alDecidir={(x) => { setDecididas((d) => ({ ...d, [x.id]: x })); router.refresh(); }} />)}</div>
        )}
      </Tarjeta>
      <Tarjeta titulo="Agentes">
        <div className="agentes-ia">{agentes.map((a) => <Agente key={a.key} a={a} puede={estado.canManage} />)}</div>
      </Tarjeta>
      <Tarjeta titulo="Memoria" accion={notas.length ? <Pildora>{notas.length}</Pildora> : undefined}>
        <Memoria notas={notas} puede={estado.canManage} />
      </Tarjeta>
      <Tarjeta titulo={estado.canManage ? "Lo que ha trabajado" : "Lo que te ha contestado"}>
        <Historial ejecuciones={ejecuciones} />
      </Tarjeta>
    </div>
  );
}
