"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { aFecha, aFechaYHora } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { avisar, Hoja } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "../../../../componentes/pedir";
import { Alerta, Campo, Fila, Pildora, Seleccion, Tarjeta, Vacio } from "../../../../componentes/piezas";

export interface Rol { id: string; key: string; name: string; system: boolean; permissions: string[]; members: number }
export interface Miembro { id: string; joinedAt: string; role: { id: string; key: string; name: string }; storeName: string | null; you: boolean;
  user: { id: string; name: string; email: string; lastLoginAt: string | null; mfaEnabled: boolean } }
export interface Invitacion { id: string; email: string; createdAt: string; expiresAt: string; expired: boolean; role: { id: string; key: string; name: string }; invitedBy: { name: string } | null }

type Abierta = { tipo: "invitar" } | { tipo: "enlace"; correo: string; enlace: string; enviada: boolean } | { tipo: "rol"; miembro: Miembro } | { tipo: "quitar"; miembro: Miembro } | null;

export function Personas({ miembros, invitaciones, roles, misPermisos, hayCorreo }: { miembros: Miembro[]; invitaciones: Invitacion[]; roles: Rol[]; misPermisos: string[]; hayCorreo: boolean }) {
  const router = useRouter();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);
  const cerrar = useCallback(() => { setHoja(null); setProblema(null); }, []);
  // Solo se ofrecen los roles que esta persona puede dar: nadie da más permisos de los que tiene.
  const puedeDar = (r: Rol) => r.permissions.every((p) => misPermisos.includes(p));
  const rolesQuePuedoDar = roles.filter(puedeDar).map((r) => ({ valor: r.id, nombre: r.name }));
  const puedoTocar = (m: Miembro) => { const r = roles.find((x) => x.id === m.role.id); return r ? puedeDar(r) : false; };

  async function hacer<T>(tarea: () => ReturnType<typeof pedir<T>>, alTerminar: (datos: T) => void) {
    setOcupado(true); setProblema(null);
    const r = await tarea();
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    alTerminar(r.datos); router.refresh();
  }

  function invitar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void hacer(() => pedir<{ email: string; link: string; emailed: boolean }>("POST", "/invitations", { email: f.get("email"), roleId: f.get("roleId") }),
      (d) => setHoja({ tipo: "enlace", correo: d.email, enlace: d.link, enviada: d.emailed }));
  }
  function cambiarRol(e: FormEvent<HTMLFormElement>, m: Miembro) {
    e.preventDefault();
    void hacer(() => pedir("PATCH", "/members/" + m.id, { roleId: new FormData(e.currentTarget).get("roleId") }), () => { cerrar(); avisar("Rol cambiado"); });
  }
  const quitar = (m: Miembro) => hacer(() => pedir("DELETE", "/members/" + m.id), () => { cerrar(); avisar("Persona quitada de la organización"); });
  async function anular(i: Invitacion) {
    const r = await pedir("DELETE", "/invitations/" + i.id);
    avisar(r.ok ? "Invitación anulada" : r.problema.title); router.refresh();
  }
  async function copiar(texto: string) {
    try { await navigator.clipboard.writeText(texto); avisar("Enlace copiado"); } catch { avisar("No se ha podido copiar: selecciónalo a mano"); }
  }

  const general = problema ? textoDe(problema) : "";
  return (
    <div className="pila">
      <Tarjeta titulo={`Personas (${miembros.length})`} accion={<button type="button" className="btn principal" onClick={() => setHoja({ tipo: "invitar" })}><Icono n="mas" />Invitar</button>}>
        <ul className="lista">
          {miembros.map((m) => (
            <Fila key={m.id} larga titulo={m.user.name}
              detalle={<>{m.user.email} · {m.user.lastLoginAt ? `última entrada, ${aFechaYHora(m.user.lastLoginAt)}` : "todavía no ha entrado"}<span className="extra"><Pildora tono="acento">{m.role.name}</Pildora>{m.you ? <Pildora>Tú</Pildora> : null}{m.user.mfaEnabled ? <Pildora tono="bien">Doble paso</Pildora> : null}{m.storeName ? <Pildora tono="info">Solo {m.storeName}</Pildora> : null}</span></>}
              derecha={puedoTocar(m) ? (
                <span className="acc-f">
                  <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "rol", miembro: m })}>Cambiar rol</button>
                  {m.you ? null : <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "quitar", miembro: m })}>Quitar</button>}
                </span>) : undefined} />
          ))}
        </ul>
      </Tarjeta>

      <Tarjeta titulo={`Invitaciones pendientes (${invitaciones.length})`}>
        {invitaciones.length === 0 ? (
          <Vacio titulo="No hay invitaciones pendientes" icono="correo">Cuando invites a alguien, aparecerá aquí hasta que acepte.</Vacio>
        ) : (
          <ul className="lista">
            {invitaciones.map((i) => (
              <Fila key={i.id} larga titulo={i.email}
                detalle={<>{i.expired ? "Caducó" : "Caduca"} el {aFecha(i.expiresAt)}{i.invitedBy ? ` · invitó ${i.invitedBy.name}` : ""}<span className="extra"><Pildora tono="acento">{i.role.name}</Pildora>{i.expired ? <Pildora tono="aviso">Caducada</Pildora> : null}</span></>}
                derecha={<button type="button" className="btn mini" onClick={() => anular(i)}>Anular</button>} />
            ))}
          </ul>
        )}
      </Tarjeta>

      <Hoja abierta={hoja?.tipo === "invitar"} alCerrar={cerrar} titulo="Invitar a una persona" sub="Recibirá un enlace para crear su cuenta y entrar en la organización. Vale siete días.">
        {hayCorreo ? null : <Alerta tono="aviso">El correo no está configurado: ZOCO no puede enviar la invitación. Te daremos el enlace para que se lo pases tú.</Alerta>}
        {general ? <Alerta>{general}</Alerta> : null}
        <form onSubmit={invitar} noValidate>
          <Campo id="email" etiqueta="Correo" type="email" error={errorDe(problema, "email")} autoComplete="off" inputMode="email" autoCapitalize="none" spellCheck={false} required />
          <Seleccion id="roleId" etiqueta="Rol" error={errorDe(problema, "roleId")} opciones={rolesQuePuedoDar} defaultValue={roles.find((r) => r.key === "lector")?.id} ayuda="Decide qué podrá ver y hacer. Se puede cambiar después." />
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Invitando…" : "Invitar"}</button>
          </div>
        </form>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "enlace"} alCerrar={cerrar} titulo="Invitación creada" sub={hoja?.tipo === "enlace" ? `Para ${hoja.correo}` : undefined}>
        {hoja?.tipo === "enlace" ? (
          <>
            <Alerta tono={hoja.enviada ? "bien" : "aviso"}>{hoja.enviada ? "Le hemos enviado la invitación por correo. Si no le llega, pásale este enlace." : "No se ha enviado ningún correo. Pásale tú este enlace: es la única vez que se enseña."}</Alerta>
            <p className="copiable">{hoja.enlace}</p>
            <div className="pie">
              <button type="button" className="btn" onClick={() => copiar(hoja.enlace)}><Icono n="copiar" />Copiar el enlace</button>
              <button type="button" className="btn principal" onClick={cerrar}>Hecho</button>
            </div>
          </>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "rol"} alCerrar={cerrar} titulo="Cambiar el rol" sub={hoja?.tipo === "rol" ? hoja.miembro.user.name : undefined}>
        {hoja?.tipo === "rol" ? (
          <form onSubmit={(e) => cambiarRol(e, hoja.miembro)} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Seleccion id="roleId" etiqueta="Rol" error={errorDe(problema, "roleId")} opciones={rolesQuePuedoDar} defaultValue={hoja.miembro.role.id} />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "quitar"} alCerrar={cerrar} titulo="¿Quitar a esta persona?" sub={hoja?.tipo === "quitar" ? `${hoja.miembro.user.name} dejará de poder entrar en la organización en el acto. Su cuenta no se borra.` : undefined}>
        {hoja?.tipo === "quitar" ? (
          <>
            {general ? <Alerta>{general}</Alerta> : null}
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="button" className="btn principal" onClick={() => quitar(hoja.miembro)} disabled={ocupado}>{ocupado ? "Quitando…" : "Quitar"}</button>
            </div>
          </>
        ) : null}
      </Hoja>
    </div>
  );
}
