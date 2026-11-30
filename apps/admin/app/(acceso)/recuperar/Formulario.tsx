"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alerta, Campo } from "../../../componentes/piezas";
import { errorDe, pedir, textoDe, type Problema } from "../../../componentes/pedir";

export function FormularioDeRecuperar({ sinCorreo }: { sinCorreo: boolean }) {
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [enviado, setEnviado] = useState(false);

  async function pedirEnlace(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true); setProblema(null);
    const r = await pedir("POST", "/auth/password/forgot", { email: new FormData(e.currentTarget).get("email") });
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    setEnviado(true);
  }

  const general = problema ? textoDe(problema) : "";
  return (
    <>
      <section className="tarjeta">
        <h1>Recuperar la contraseña</h1>
        {sinCorreo ? (
          <Alerta tono="aviso">Este ZOCO no tiene el correo configurado, así que no puede enviar el enlace. Quien lo administra debe poner el servidor de correo (SMTP_URL) en el archivo .env.</Alerta>
        ) : null}
        {enviado ? (
          <Alerta tono="bien">Si ese correo tiene cuenta, le hemos enviado un enlace para elegir otra contraseña. Vale durante una hora.</Alerta>
        ) : (
          <>
            <p className="entrada">Escribe tu correo y te enviaremos un enlace para elegir otra.</p>
            {general ? <Alerta>{general}</Alerta> : null}
            <form onSubmit={pedirEnlace} noValidate>
              <Campo id="email" etiqueta="Correo" type="email" error={errorDe(problema, "email")} autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} autoFocus required />
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Enviando…" : "Enviar el enlace"}</button>
            </form>
          </>
        )}
      </section>
      <div className="acceso-pie">
        <Link className="enlace" href="/entrar">Volver a entrar</Link>
      </div>
    </>
  );
}
