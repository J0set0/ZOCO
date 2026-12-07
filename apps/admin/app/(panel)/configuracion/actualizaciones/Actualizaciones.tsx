"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { aFechaYHora } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { avisar, Hoja } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "../../../../componentes/pedir";
import { Alerta, Campo, Fila, Pildora, Tarjeta } from "../../../../componentes/piezas";

interface Cambio { id: string; title: string; date: string }
interface Vuelta {
  state: "running" | "done" | "failed" | "unchanged"; step: number; steps: number; message: string | null; origin: "panel" | "terminal";
  versionBefore: string | null; versionAfter: string | null; startedAt: string; updatedAt: string; finishedAt: string | null; detail: string | null;
}
export interface Datos {
  available: boolean; reason: "sin_instalador" | "sin_repositorio" | null;
  installed: { version: string; commit: string | null; date: string | null };
  pending: { count: number; version: string | null; changes: Cambio[] } | null;
  checkedAt: string | null; run: Vuelta | null; requestedAt: string | null;
}

/** Lo que hace el servidor al actualizar, en el orden en que lo hace. */
const PASOS = ["Mirar si hay versión nueva", "Parar ZOCO y hacer una copia de seguridad", "Bajar lo nuevo", "Compilar la versión nueva", "Arrancar y comprobar que funciona"];
const CADA = 4000;
const UNA_HORA = 3600_000;
const cambios = (n: number) => (n === 1 ? "1 cambio" : `${n} cambios`);
/** El servidor apunta la versión con su fecha entre paréntesis, a su manera: aquí se enseña solo el número. */
const numero = (version: string | null) => (version ?? "").split(" (")[0] ?? "";

export function Actualizaciones({ inicial }: { inicial: Datos | null }) {
  const [datos, setDatos] = useState<Datos | null>(inicial);
  const [buscando, setBuscando] = useState(false);
  const [hoja, setHoja] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [aviso, setAviso] = useState<Problema | null>(null);
  // Desde cuándo se espera a que termine una actualización (pedida aquí, o que ya estaba en marcha al abrir la pantalla).
  const [esperaDesde, setEsperaDesde] = useState<number | null>(() =>
    inicial?.run?.state === "running" ? Date.parse(inicial.run.startedAt) : inicial?.requestedAt ? Date.parse(inicial.requestedAt) : null);
  const [parado, setParado] = useState(false);
  const cerrar = useCallback(() => { setHoja(false); setProblema(null); }, []);

  const buscar = useCallback(async (callado = false) => {
    setBuscando(true); setAviso(null);
    const r = await pedir<Datos>("POST", "/system/update/check");
    setBuscando(false);
    if (!r.ok) { if (!callado) setAviso(r.problema); return; }
    setDatos(r.datos);
    if (!callado) avisar(r.datos.pending?.count ? "Hay una versión nueva" : "Ya tienes la última versión");
  }, []);

  // Al abrir la pantalla se mira en GitHub, si hace más de una hora que no se mira y no hay una actualización en marcha.
  const mirado = useRef(false);
  useEffect(() => {
    if (mirado.current || !inicial?.available || esperaDesde !== null) return;
    mirado.current = true;
    if (!inicial.checkedAt || Date.now() - Date.parse(inicial.checkedAt) > UNA_HORA) void buscar(true);
  }, [inicial, esperaDesde, buscar]);

  // Mientras se actualiza, se pregunta cada pocos segundos. ZOCO está parado un rato: que no conteste es lo normal, y se sigue preguntando.
  useEffect(() => {
    if (esperaDesde === null) return;
    let vivo = true;
    const reloj = setInterval(async () => {
      const r = await pedir<Datos>("GET", "/system/update");
      if (!vivo) return;
      if (!r.ok) {
        // Si al volver hay que entrar otra vez, se recarga y el panel lleva a la entrada.
        if (r.problema.status === 401) window.location.reload(); else setParado(true);
        return;
      }
      setParado(false); setDatos(r.datos);
      const v = r.datos.run;
      const terminada = v && v.state !== "running" && !r.datos.requestedAt && v.finishedAt && Date.parse(v.finishedAt) >= esperaDesde - 5000;
      if (!terminada) return;
      setEsperaDesde(null);
      // Con la versión nueva puesta, el panel que hay en pantalla es el viejo: se recarga entero.
      if (v.state === "done") window.location.reload();
    }, CADA);
    return () => { vivo = false; clearInterval(reloj); };
  }, [esperaDesde]);

  async function actualizar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = new FormData(e.currentTarget).get("password");
    setOcupado(true); setProblema(null);
    const r = await pedir<Datos>("POST", "/system/update/apply", { password });
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    setDatos(r.datos); setHoja(false); setEsperaDesde(Date.now());
  }
  async function copiar(texto: string) {
    try { await navigator.clipboard.writeText(texto); avisar("Detalle copiado"); } catch { avisar("No se ha podido copiar: selecciónalo a mano"); }
  }

  if (!datos) return <Tarjeta titulo="Actualizaciones"><Alerta tono="aviso">ZOCO no responde ahora mismo. Recarga la página dentro de un momento.</Alerta></Tarjeta>;

  const { installed: puesta, pending: nueva, run: vuelta } = datos;
  const instalada = (
    <ul className="lista">
      <Fila larga icono={<span className="marca-req bien"><Icono n="ok" /></span>} titulo={`ZOCO ${puesta.version}`}
        detalle={puesta.date ? <>Con los cambios hasta el {aFechaYHora(puesta.date)}{puesta.commit ? <> · {puesta.commit}</> : null}</> : "Versión instalada en este servidor"}
        derecha={!datos.available ? undefined : nueva?.count ? <Pildora tono="aviso">Hay versión nueva</Pildora> : <Pildora tono="bien">Al día</Pildora>} />
    </ul>
  );

  if (!datos.available) {
    return (
      <Tarjeta titulo="Versión instalada">
        {instalada}
        <div style={{ marginTop: "var(--e3)" }}>
        <Alerta tono="info">
          {datos.reason === "sin_instalador"
            ? "Aquí no se puede actualizar desde el panel: ZOCO no está instalado con su instalador de servidor (es lo normal en un ordenador de pruebas). En el servidor, este apartado enseña la versión nueva y el botón para ponerla."
            : "Aquí no se puede actualizar desde el panel: la carpeta del programa no es una copia de su repositorio de GitHub. Vuelve a instalar ZOCO con su instalador para tener las actualizaciones."}
        </Alerta>
        </div>
      </Tarjeta>
    );
  }

  const enMarcha = esperaDesde !== null || vuelta?.state === "running" || datos.requestedAt !== null;
  if (enMarcha) {
    const paso = vuelta?.state === "running" ? vuelta.step : 0;
    // Si ZOCO no contesta es que el servidor ya ha empezado: el aviso de «no ha empezado» solo vale mientras sí contesta.
    const sinRecoger = !parado && datos.requestedAt !== null && Date.now() - Date.parse(datos.requestedAt) > 120_000;
    return (
      <Tarjeta titulo="Actualizando ZOCO">
        <p className="apagado" style={{ marginBottom: "var(--e5)" }}>
          Tarda entre 5 y 15 minutos. Mientras tanto el panel y las tiendas están parados. Puedes cerrar esta pantalla: la actualización sigue en el servidor, y al terminar esta página se pone al día sola.
        </p>
        <ol className="marcas" aria-label="Pasos de la actualización">
          {PASOS.map((nombre, i) => {
            const n = i + 1;
            // Con ZOCO parado no se puede preguntar por cuál va. Lo que se sabe: ya ha mirado (por eso ha parado) y está entre
            // parar y compilar; hasta que no arranca, la pantalla no vuelve a tener respuesta.
            const hecho = parado ? n === 1 : n < paso;
            const ahora = parado ? n >= 2 && n <= 4 : n === paso;
            return (
              <li key={nombre} className={hecho ? "ya" : ahora ? "hoy" : undefined} aria-current={ahora ? "step" : undefined}>
                <i><Icono n="ok" /></i>
                <span>{nombre}{n === 4 ? " (lo más largo)" : ""}<span className="oculto">{hecho ? " · hecho" : ahora ? " · en marcha" : " · pendiente"}</span></span>
              </li>
            );
          })}
        </ol>
        <div style={{ marginTop: "var(--e5)" }} aria-live="polite">
          {sinRecoger
            ? <Alerta tono="aviso">El servidor todavía no ha empezado. Si sigue así un par de minutos más, actualiza desde el servidor con la orden «actualizar.sh» y dile a quien te ayuda que el vigilante de actualizaciones no ha respondido.</Alerta>
            : parado
              ? <Alerta tono="info">ZOCO está parado mientras se actualiza: va por alguno de los pasos marcados. Es lo normal; esta pantalla sigue preguntando y se pondrá al día sola.</Alerta>
              : <Alerta tono="info">{paso ? `Paso ${paso} de ${PASOS.length}.` : "Avisando al servidor…"} Antes de tocar nada se hace una copia de seguridad, y si la versión nueva falla, ZOCO vuelve solo a la que tenía.</Alerta>}
        </div>
      </Tarjeta>
    );
  }

  const general = problema ? textoDe(problema) : "";
  // Si la última falló, va lo primero: es lo que hay que ver al volver a la pantalla.
  const ultima = vuelta ? (
    <Tarjeta titulo="Última actualización">
      <ul className="lista">
        <Fila larga titulo={vuelta.finishedAt ? aFechaYHora(vuelta.finishedAt) : aFechaYHora(vuelta.startedAt)}
          detalle={<>Pedida desde {vuelta.origin === "panel" ? "el panel" : "el servidor"}{numero(vuelta.versionBefore) ? <> · {vuelta.state === "done" ? "antes tenías" : "tenías"} la versión {numero(vuelta.versionBefore)}</> : null}</>}
          derecha={vuelta.state === "done" ? <Pildora tono="bien">Hecha</Pildora> : vuelta.state === "failed" ? <Pildora tono="error">No se pudo</Pildora> : <Pildora>Sin cambios</Pildora>} />
      </ul>
      <div style={{ marginTop: "var(--e3)" }}>
        {vuelta.state === "failed" ? <Alerta>{vuelta.message ?? "La actualización no se pudo hacer. ZOCO sigue con la versión que tenía."}</Alerta>
          : vuelta.state === "done" ? <Alerta tono="bien">{numero(vuelta.versionAfter) ? `ZOCO se actualizó a la versión ${numero(vuelta.versionAfter)}.` : "ZOCO se actualizó."}</Alerta>
          : <Alerta tono="info">No había nada nuevo: ya tenías la última versión.</Alerta>}
      </div>
      {vuelta.state === "failed" && vuelta.detail ? (
        <details className="detalle-tecnico" onToggle={(e) => { const caja = e.currentTarget.querySelector("pre"); if (caja) caja.scrollTop = caja.scrollHeight; }}>
          <summary>Ver el detalle técnico</summary>
          <p className="apagado mini">Son las últimas líneas de lo que salió al compilar; el motivo suele estar al final. Si pides ayuda, cópialas y envíalas tal cual.</p>
          <pre tabIndex={0}>{vuelta.detail}</pre>
          <button type="button" className="btn mini" onClick={() => void copiar(vuelta.detail!)}><Icono n="copiar" />Copiar el detalle</button>
        </details>
      ) : null}
    </Tarjeta>
  ) : null;
  return (
    <>
      <div className="pila">
      {vuelta?.state === "failed" ? ultima : null}
      <Tarjeta titulo="Versión instalada"
        accion={<button type="button" className="btn mini" onClick={() => void buscar()} disabled={buscando}><Icono n="buscar" />{buscando ? "Buscando…" : "Buscar actualizaciones"}</button>}>
        {aviso ? <Alerta>{textoDe(aviso)}</Alerta> : null}
        {instalada}
        <p className="apagado mini" style={{ marginTop: "var(--e3)" }}>
          {datos.checkedAt ? `Se miró por última vez el ${aFechaYHora(datos.checkedAt)}.` : "Todavía no se ha mirado si hay versión nueva."} Las versiones salen de tu repositorio de GitHub, el mismo del que se instaló ZOCO.
        </p>
      </Tarjeta>

      {nueva?.count ? (
        <Tarjeta titulo={nueva.version && nueva.version !== puesta.version ? `Versión nueva: ZOCO ${nueva.version}` : "Versión nueva"}
          accion={<button type="button" className="btn principal" onClick={() => setHoja(true)}><Icono n="descarga" />Actualizar ahora</button>}>
          <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Trae {cambios(nueva.count)}. Esto es lo nuevo, de lo más reciente a lo más antiguo:</p>
          <ul className="lista plana">
            {nueva.changes.map((c) => <Fila key={c.id} plana larga titulo={c.title} detalle={c.date ? aFechaYHora(c.date) : undefined} />)}
          </ul>
          {nueva.count > nueva.changes.length ? <p className="apagado mini" style={{ marginTop: "var(--e3)" }}>…y {cambios(nueva.count - nueva.changes.length)} más, anteriores.</p> : null}
        </Tarjeta>
      ) : null}

      {vuelta?.state !== "failed" ? ultima : null}
      </div>

      <Hoja abierta={hoja} alCerrar={cerrar} titulo={`¿Actualizar ZOCO${nueva?.version && nueva.version !== puesta.version ? ` a la versión ${nueva.version}` : ""}?`}
        sub="El panel y las tiendas estarán parados entre 5 y 15 minutos: mejor a una hora con pocas ventas. Antes se hace una copia de seguridad, y si la versión nueva falla, ZOCO vuelve solo a la que tiene ahora.">
        {general ? <Alerta>{general}</Alerta> : null}
        <form onSubmit={actualizar} noValidate>
          <Campo id="password" etiqueta="Tu contraseña" type="password" error={errorDe(problema, "password")} ayuda="Se pide otra vez para confirmar que eres tú." autoComplete="current-password" required />
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Comprobando…" : "Actualizar ahora"}</button>
          </div>
        </form>
      </Hoja>
    </>
  );
}
