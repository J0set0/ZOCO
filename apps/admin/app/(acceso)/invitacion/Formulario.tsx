"use client";

import { useState, type FormEvent } from "react";
import { Alerta, Campo } from "../../../componentes/piezas";
import { errorDe, pedir, textoDe, type Problema } from "../../../componentes/pedir";

export function FormularioDeInvitacion({ enlace, invitacion }: { enlace: string; invitacion: { organizationName: string; email: string; roleName: string; accountExists: boolean } }) {
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);

  async function aceptar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setOcupado(true); setProblema(null);
    const r = await pedir("POST", `/auth/invitations/${encodeURIComponent(enlace)}/accept`, { ...(invitacion.accountExists ? {} : { name: f.get("name") }), password: f.get("password") });
    if (!r.ok) { setProblema(r.problema); setOcupado(false); return; }
    window.location.assign("/");
  }

  const delEnlace = errorDe(problema, "token");
  const general = problema ? textoDe(problema) : "";
  return (
    <section className="tarjeta">
      <h1>Te han invitado</h1>
      <p className="entrada">A entrar en «{invitacion.organizationName}» en ZOCO, como {invitacion.roleName}. La invitación es para {invitacion.email}.</p>
      {delEnlace ? <Alerta>{delEnlace}</Alerta> : null}
      {general ? <Alerta>{general}</Alerta> : null}
      <form onSubmit={aceptar} noValidate>
        {invitacion.accountExists ? (
          <Campo id="password" etiqueta="Tu contraseña de ZOCO" type="password" error={errorDe(problema, "password")} ayuda="Ya tienes cuenta con este correo: confirma que eres tú." autoComplete="current-password" autoFocus required />
        ) : (
          <>
            <Campo id="name" etiqueta="Tu nombre" error={errorDe(problema, "name")} autoComplete="name" autoFocus required />
            <Campo id="password" etiqueta="Elige una contraseña" type="password" error={errorDe(problema, "password")} ayuda="Al menos 10 caracteres. Mejor una frase que solo tú sepas." autoComplete="new-password" required />
          </>
        )}
        <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Entrando…" : "Aceptar y entrar"}</button>
      </form>
    </section>
  );
}
