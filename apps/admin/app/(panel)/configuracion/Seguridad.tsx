"use client";

import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { aFechaYHora, aNavegador } from "../../../componentes/formato";
import { Icono } from "../../../componentes/Icono";
import { avisar, Hoja } from "../../../componentes/Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "../../../componentes/pedir";
import { Alerta, Campo, Fila, Pildora, Tarjeta } from "../../../componentes/piezas";

// ───────────── Contraseña ─────────────
export function CambiarClave() {
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);

  async function cambiar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulario = e.currentTarget, f = new FormData(formulario);
    setOcupado(true); setProblema(null);
    const r = await pedir("POST", "/auth/password/change", { currentPassword: f.get("currentPassword"), newPassword: f.get("newPassword") });
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    formulario.reset();
    avisar("Contraseña cambiada");
  }

  const general = problema ? textoDe(problema) : "";
  return (
    <Tarjeta titulo="Contraseña">
      {general ? <Alerta>{general}</Alerta> : null}
      <form onSubmit={cambiar} noValidate>
        <Campo id="currentPassword" etiqueta="Contraseña actual" type="password" error={errorDe(problema, "currentPassword")} autoComplete="current-password" required />
        <Campo id="newPassword" etiqueta="Contraseña nueva" type="password" error={errorDe(problema, "newPassword")} ayuda="Al menos 10 caracteres. Al cambiarla se cierran tus demás sesiones." autoComplete="new-password" required />
        <button type="submit" className="btn suave" disabled={ocupado}>{ocupado ? "Guardando…" : "Cambiar la contraseña"}</button>
      </form>
    </Tarjeta>
  );
}

// ───────────── Doble paso ─────────────
type Fase = { paso: "reposo" } | { paso: "confirmar"; secreto: string; dibujo: string } | { paso: "codigos"; codigos: string[] };

export function DoblePaso({ activado }: { activado: boolean }) {
  const router = useRouter();
  const [fase, setFase] = useState<Fase>({ paso: "reposo" });
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [hoja, setHoja] = useState<"quitar" | "renovar" | null>(null);
  const cerrarHoja = useCallback(() => { setHoja(null); setProblema(null); }, []);

  async function empezar() {
    setOcupado(true); setProblema(null);
    const r = await pedir<{ secret: string; uri: string }>("POST", "/auth/mfa/setup", {});
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    const dibujo = await QRCode.toString(r.datos.uri, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
    setFase({ paso: "confirmar", secreto: r.datos.secret, dibujo });
  }

  async function confirmar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true); setProblema(null);
    const r = await pedir<{ recoveryCodes: string[] }>("POST", "/auth/mfa/enable", { code: new FormData(e.currentTarget).get("code") });
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    setFase({ paso: "codigos", codigos: r.datos.recoveryCodes });
  }

  async function conClave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = new FormData(e.currentTarget).get("password");
    setOcupado(true); setProblema(null);
    if (hoja === "quitar") {
      const r = await pedir("POST", "/auth/mfa/disable", { password });
      setOcupado(false);
      if (!r.ok) { setProblema(r.problema); return; }
      setHoja(null); avisar("Doble paso desactivado"); router.refresh();
    } else {
      const r = await pedir<{ recoveryCodes: string[] }>("POST", "/auth/mfa/recovery-codes", { password });
      setOcupado(false);
      if (!r.ok) { setProblema(r.problema); return; }
      setHoja(null); setFase({ paso: "codigos", codigos: r.datos.recoveryCodes });
    }
  }

  async function copiar(codigos: string[]) {
    try { await navigator.clipboard.writeText(codigos.join("\n")); avisar("Códigos copiados"); }
    catch { avisar("No se han podido copiar: apúntalos a mano"); }
  }

  const general = problema && !hoja ? textoDe(problema) : "";
  return (
    <Tarjeta titulo="Doble paso" accion={<Pildora tono={activado ? "bien" : ""}>{activado ? "Activado" : "Sin activar"}</Pildora>}>
      {fase.paso === "codigos" ? (
        <>
          <Alerta tono="aviso">Guarda ahora estos códigos de rescate. Cada uno sirve una vez si pierdes el móvil, y no se vuelven a enseñar.</Alerta>
          <ul className="codigos">{fase.codigos.map((c) => <li key={c}>{c}</li>)}</ul>
          <div className="acciones">
            <button type="button" className="btn" onClick={() => copiar(fase.codigos)}><Icono n="copiar" />Copiar</button>
            <button type="button" className="btn suave" onClick={() => { setFase({ paso: "reposo" }); router.refresh(); }}>Ya los he guardado</button>
          </div>
        </>
      ) : fase.paso === "confirmar" ? (
        <>
          <p className="apagado" style={{ marginBottom: "var(--e3)" }}>1. Abre tu aplicación de códigos (Google Authenticator, Authy, 1Password…) y escanea este dibujo.</p>
          <div className="qr" role="img" aria-label="Código para escanear con la aplicación de códigos" dangerouslySetInnerHTML={{ __html: fase.dibujo }} />
          <p className="mini apagado">Si no puedes escanearlo, escribe esta clave en la aplicación:</p>
          <p className="secreto">{fase.secreto.match(/.{1,4}/g)?.join(" ")}</p>
          <p className="apagado" style={{ margin: "var(--e4) 0 var(--e3)" }}>2. Escribe el código de 6 cifras que te enseña.</p>
          {general ? <Alerta>{general}</Alerta> : null}
          <form onSubmit={confirmar} noValidate>
            <Campo id="code" etiqueta="Código" error={errorDe(problema, "code")} inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
            <div className="acciones">
              <button type="submit" className="btn suave" disabled={ocupado}>{ocupado ? "Comprobando…" : "Confirmar y activar"}</button>
              <button type="button" className="btn" onClick={() => { setFase({ paso: "reposo" }); setProblema(null); }}>Cancelar</button>
            </div>
          </form>
        </>
      ) : activado ? (
        <>
          <p className="apagado" style={{ marginBottom: "var(--e4)" }}>Para entrar hace falta, además de la contraseña, el código de tu aplicación de códigos.</p>
          <div className="acciones">
            <button type="button" className="btn" onClick={() => setHoja("renovar")}>Códigos de rescate nuevos</button>
            <button type="button" className="btn" onClick={() => setHoja("quitar")}>Desactivar</button>
          </div>
        </>
      ) : (
        <>
          <p className="apagado" style={{ marginBottom: "var(--e4)" }}>Añade un segundo paso al entrar: además de la contraseña, un código que cambia cada 30 segundos en tu móvil. Aunque alguien averigüe tu contraseña, no podrá entrar.</p>
          {general ? <Alerta>{general}</Alerta> : null}
          <button type="button" className="btn suave" onClick={empezar} disabled={ocupado}><Icono n="escudo" />{ocupado ? "Preparando…" : "Activar el doble paso"}</button>
        </>
      )}

      <Hoja abierta={hoja !== null} alCerrar={cerrarHoja} titulo={hoja === "quitar" ? "¿Desactivar el doble paso?" : "Códigos de rescate nuevos"}
        sub={hoja === "quitar" ? "Para entrar bastará con la contraseña. Escríbela para confirmar." : "Los códigos anteriores dejarán de valer. Escribe tu contraseña para confirmar."}>
        {problema && hoja && textoDe(problema) ? <Alerta>{textoDe(problema)}</Alerta> : null}
        <form onSubmit={conClave} noValidate>
          <Campo id="password" etiqueta="Tu contraseña" type="password" error={errorDe(problema, "password")} autoComplete="current-password" required />
          <div className="pie">
            <button type="button" className="btn" onClick={cerrarHoja}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Comprobando…" : hoja === "quitar" ? "Desactivar" : "Generar códigos"}</button>
          </div>
        </form>
      </Hoja>
    </Tarjeta>
  );
}

// ───────────── Sesiones abiertas ─────────────
export interface SesionAbierta { id: string; ip: string | null; userAgent: string | null; createdAt: string; lastSeenAt: string; current: boolean }

export function SesionesAbiertas({ sesiones }: { sesiones: SesionAbierta[] }) {
  const router = useRouter();
  const [lista, setLista] = useState(sesiones);
  const [ocupada, setOcupada] = useState<string | null>(null);
  useEffect(() => setLista(sesiones), [sesiones]);

  async function cerrar(id: string) {
    setOcupada(id);
    const r = await pedir("DELETE", "/auth/sessions/" + id);
    setOcupada(null);
    if (!r.ok && r.problema.status !== 404) { avisar(r.problema.title); return; }
    setLista((l) => l.filter((s) => s.id !== id));
    avisar("Sesión cerrada"); router.refresh();
  }
  async function cerrarLasDemas() {
    setOcupada("todas");
    const r = await pedir("POST", "/auth/sessions/revoke-others", {});
    setOcupada(null);
    if (!r.ok) { avisar(r.problema.title); return; }
    setLista((l) => l.filter((s) => s.current));
    avisar("Se han cerrado las demás sesiones"); router.refresh();
  }

  const otras = lista.filter((s) => !s.current).length;
  return (
    <Tarjeta titulo="Sesiones abiertas">
      <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Los sitios donde tienes ZOCO abierto. Si no reconoces alguno, ciérralo y cambia tu contraseña.</p>
      <ul className="lista">
        {lista.map((s) => (
          <Fila key={s.id} larga titulo={aNavegador(s.userAgent)} detalle={`${s.ip ?? "Dirección desconocida"} · última vez, ${aFechaYHora(s.lastSeenAt)}`}
            derecha={s.current
              ? <Pildora tono="acento">Esta sesión</Pildora>
              : <button type="button" className="btn mini" onClick={() => cerrar(s.id)} disabled={ocupada !== null}>{ocupada === s.id ? "Cerrando…" : "Cerrar"}</button>} />
        ))}
      </ul>
      {otras > 0 ? (
        <div className="acciones" style={{ marginTop: "var(--e4)" }}>
          <button type="button" className="btn" onClick={cerrarLasDemas} disabled={ocupada !== null}><Icono n="salir" />{ocupada === "todas" ? "Cerrando…" : "Cerrar las demás sesiones"}</button>
        </div>
      ) : null}
    </Tarjeta>
  );
}
