"use client";

import { useState, type FormEvent } from "react";
import { Alerta, Campo } from "../../../componentes/piezas";
import { errorDe, pedir, textoDe, type Problema } from "../../../componentes/pedir";

export function FormularioDeInstalacion({ faltaElCodigo }: { faltaElCodigo: boolean }) {
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);

  async function instalar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setOcupado(true); setProblema(null);
    const r = await pedir("POST", "/auth/setup", { code: f.get("code"), name: f.get("name"), email: f.get("email"), password: f.get("password"), organization: f.get("organization") });
    if (!r.ok) { setProblema(r.problema); setOcupado(false); return; }
    window.location.assign("/");
  }

  const general = problema ? textoDe(problema) : "";
  return (
    <section className="tarjeta">
      <h1>Crea tu cuenta</h1>
      <p className="entrada">Es la primera vez que se abre este ZOCO. Esta cuenta será la del administrador principal.</p>
      {faltaElCodigo ? (
        <Alerta tono="aviso">Falta el código de instalación. Arranca ZOCO con «pnpm arrancar»: lo genera y te lo enseña.</Alerta>
      ) : null}
      {general ? <Alerta>{general}</Alerta> : null}
      <form onSubmit={instalar} noValidate>
        <Campo id="code" etiqueta="Código de instalación" error={errorDe(problema, "code")} ayuda="Lo enseña «pnpm arrancar» y está en el archivo .env." autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
        <Campo id="name" etiqueta="Tu nombre" error={errorDe(problema, "name")} autoComplete="name" required />
        <Campo id="email" etiqueta="Correo" type="email" error={errorDe(problema, "email")} autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} required />
        <Campo id="password" etiqueta="Contraseña" type="password" error={errorDe(problema, "password")} ayuda="Al menos 10 caracteres. Mejor una frase que solo tú sepas." autoComplete="new-password" required />
        <Campo id="organization" etiqueta="Nombre de tu empresa o marca" error={errorDe(problema, "organization")} ayuda="Dentro crearás tus tiendas. Se puede cambiar después." autoComplete="organization" required />
        <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Creando tu cuenta…" : "Crear la cuenta y entrar"}</button>
      </form>
    </section>
  );
}
