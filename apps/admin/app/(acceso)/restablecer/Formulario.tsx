"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alerta, Campo } from "../../../componentes/piezas";
import { errorDe, pedir, textoDe, type Problema } from "../../../componentes/pedir";

export function FormularioDeRestablecer({ enlace }: { enlace: string }) {
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [hecho, setHecho] = useState(false);

  async function cambiar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true); setProblema(null);
    const r = await pedir("POST", "/auth/password/reset", { token: enlace, password: new FormData(e.currentTarget).get("password") });
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    setHecho(true);
  }

  const delEnlace = errorDe(problema, "token");
  const general = problema ? textoDe(problema) : "";
  return (
    <>
      <section className="tarjeta">
        <h1>Nueva contraseña</h1>
        {hecho ? (
          <Alerta tono="bien">Contraseña cambiada. Se han cerrado todas tus sesiones: entra con la nueva.</Alerta>
        ) : !enlace || delEnlace ? (
          <Alerta>{delEnlace ?? "Este enlace no está completo. Ábrelo tal como llegó en el correo, o pide otro."}</Alerta>
        ) : (
          <>
            <p className="entrada">Elige una contraseña nueva para tu cuenta.</p>
            {general ? <Alerta>{general}</Alerta> : null}
            <form onSubmit={cambiar} noValidate>
              <Campo id="password" etiqueta="Contraseña nueva" type="password" error={errorDe(problema, "password")} ayuda="Al menos 10 caracteres. Mejor una frase que solo tú sepas." autoComplete="new-password" autoFocus required />
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar la contraseña"}</button>
            </form>
          </>
        )}
      </section>
      <div className="acceso-pie">
        {hecho ? <Link className="enlace" href="/entrar">Entrar</Link> : <Link className="enlace" href="/recuperar">Pedir otro enlace</Link>}
      </div>
    </>
  );
}
