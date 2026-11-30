"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alerta, Campo } from "../../../componentes/piezas";
import { errorDe, pedir, textoDe, type Problema } from "../../../componentes/pedir";

export function FormularioDeEntrada({ faltaElCodigo, sinApi }: { faltaElCodigo: boolean; sinApi: boolean }) {
  const [paso, setPaso] = useState<"clave" | "codigo">(faltaElCodigo ? "codigo" : "clave");
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);

  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setOcupado(true); setProblema(null);
    const r = await pedir<{ secondStepRequired: boolean }>("POST", "/auth/login", { email: f.get("email"), password: f.get("password") });
    if (!r.ok) { setProblema(r.problema); setOcupado(false); return; }
    if (r.datos.secondStepRequired) { setPaso("codigo"); setOcupado(false); return; }
    window.location.assign("/");
  }

  async function comprobarCodigo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setOcupado(true); setProblema(null);
    const r = await pedir("POST", "/auth/mfa/verify", { code: f.get("code") });
    if (!r.ok) { setProblema(r.problema); setOcupado(false); return; }
    window.location.assign("/");
  }

  async function volver() {
    await pedir("POST", "/auth/logout", {});
    setProblema(null); setPaso("clave");
  }

  const general = problema ? textoDe(problema) : "";

  if (paso === "codigo")
    return (
      <>
        <section className="tarjeta">
          <h1>Segundo paso</h1>
          <p className="entrada">Escribe el código de 6 cifras de tu aplicación de códigos. Si no tienes el móvil a mano, vale uno de tus códigos de rescate.</p>
          {general ? <Alerta>{general}</Alerta> : null}
          <form onSubmit={comprobarCodigo} noValidate>
            <Campo id="code" etiqueta="Código" error={errorDe(problema, "code")} inputMode="text" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} autoFocus required />
            <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Comprobando…" : "Entrar"}</button>
          </form>
        </section>
        <div className="acceso-pie">
          <button type="button" className="enlace" onClick={volver}>Entrar con otra cuenta</button>
        </div>
      </>
    );

  return (
    <>
      <section className="tarjeta">
        <h1>Entrar</h1>
        <p className="entrada">Tu panel para crear y llevar todas tus tiendas.</p>
        {sinApi ? <Alerta tono="aviso">ZOCO no responde ahora mismo. Puedes intentarlo, pero puede que no deje entrar hasta que vuelva.</Alerta> : null}
        {general ? <Alerta>{general}</Alerta> : null}
        <form onSubmit={entrar} noValidate>
          <Campo id="email" etiqueta="Correo" type="email" error={errorDe(problema, "email")} autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} autoFocus required />
          <Campo id="password" etiqueta="Contraseña" type="password" error={errorDe(problema, "password")} autoComplete="current-password" required />
          <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Entrando…" : "Entrar"}</button>
        </form>
      </section>
      <div className="acceso-pie">
        <Link className="enlace" href="/recuperar">He olvidado mi contraseña</Link>
      </div>
    </>
  );
}
