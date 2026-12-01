"use client";
// En «Mi cuenta»: cambiar el nombre y el teléfono, y poner o cambiar la contraseña.
import { useActionState } from "react";
import { guardarDatos, ponerClave, type EstadoDeFormulario } from "../../app/[tienda]/cuenta/acciones";
import type { Cliente } from "../../lib/api";

const INICIAL: EstadoDeFormulario = { ok: false, mensaje: null, campo: null, vez: 0 };

export function MisDatos({ tiendaId, c }: { tiendaId: string; c: Cliente }) {
  const [datos, guardar, guardando] = useActionState(guardarDatos.bind(null, tiendaId), INICIAL);
  const [clave, poner, poniendo] = useActionState(ponerClave.bind(null, tiendaId), INICIAL);
  return (
    <div className="mis-datos">
      <form action={guardar} noValidate>
        <h2 className="serif">Tus datos</h2>
        <p className="det">Tu correo: <b>{c.email}</b></p>
        <div className="par">
          <div className="campo"><label htmlFor="nombre-cuenta">Nombre</label><input id="nombre-cuenta" name="nombre" autoComplete="given-name" defaultValue={c.firstName ?? ""} maxLength={80} /></div>
          <div className="campo"><label htmlFor="apellidos-cuenta">Apellidos</label><input id="apellidos-cuenta" name="apellidos" autoComplete="family-name" defaultValue={c.lastName ?? ""} maxLength={80} /></div>
        </div>
        <div className="campo"><label htmlFor="telefono-cuenta">Teléfono <span className="det">(opcional)</span></label><input id="telefono-cuenta" name="telefono" type="tel" inputMode="tel" autoComplete="tel" defaultValue={c.phone ?? ""} maxLength={30} /></div>
        {datos.mensaje ? <p className={datos.ok ? "bien" : "error"} role={datos.ok ? "status" : "alert"}>{datos.mensaje}</p> : null}
        <button type="submit" className="boton claro" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
      </form>
      <form action={poner} noValidate>
        <h2 className="serif">{c.hasPassword ? "Cambiar la contraseña" : "Poner una contraseña"}</h2>
        <p className="det">{c.hasPassword ? "Al cambiarla se cierra tu cuenta en los demás dispositivos." : "Es opcional: también puedes entrar siempre con un código por correo."}</p>
        {c.hasPassword ? <div className="campo"><label htmlFor="actual-cuenta">Contraseña de ahora</label><input id="actual-cuenta" name="actual" type="password" autoComplete="current-password" aria-invalid={clave.campo === "currentPassword" ? true : undefined} /></div> : null}
        <div className="campo"><label htmlFor="nueva-cuenta">{c.hasPassword ? "Contraseña nueva" : "Contraseña"}</label>
          <input id="nueva-cuenta" name="nueva" type="password" autoComplete="new-password" minLength={10} aria-invalid={clave.campo === "password" ? true : undefined} aria-describedby="ayuda-clave" />
          <span className="det" id="ayuda-clave">Al menos 10 caracteres. Una frase es más segura y más fácil de recordar.</span></div>
        {clave.mensaje ? <p className={clave.ok ? "bien" : "error"} role={clave.ok ? "status" : "alert"}>{clave.mensaje}</p> : null}
        <button type="submit" className="boton claro" disabled={poniendo}>{poniendo ? "Guardando…" : "Guardar la contraseña"}</button>
      </form>
    </div>
  );
}
