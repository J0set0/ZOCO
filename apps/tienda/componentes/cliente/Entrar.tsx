"use client";
// Entrar en «Mi cuenta»: primero el correo y un código que llega por correo (así también se da de alta); o, si ya se puso
// una, con la contraseña.
import { useActionState, useState } from "react";
import { entrar, pedirCodigo, type EstadoDeEntrar } from "../../app/[tienda]/cuenta/acciones";
import { Icono } from "../Iconos";

export function Entrar({ tiendaId, nombre }: { tiendaId: string; nombre: string }) {
  const [codigo, pedir, pidiendo] = useActionState(pedirCodigo.bind(null, tiendaId), { paso: "correo", correo: "", mensaje: null, vez: 0 } satisfies EstadoDeEntrar);
  const [entrada, conDatos, entrando] = useActionState(entrar.bind(null, tiendaId), { paso: "correo", correo: "", mensaje: null, vez: 0 } satisfies EstadoDeEntrar);
  const [conClave, setConClave] = useState(false);
  const paso = conClave ? "clave" : entrada.paso === "codigo" || codigo.paso === "codigo" ? "codigo" : "correo";
  const correo = entrada.correo || codigo.correo;
  const error = paso === "correo" ? codigo.mensaje : entrada.mensaje;

  return (
    <div className="entrar">
      <h1 className="serif">Mi cuenta</h1>
      <p className="det">Para ver tus pedidos y tus descargas en {nombre}. Si es la primera vez, entrar con el código te da de alta.</p>
      {paso === "correo" ? (
        <form action={pedir} noValidate>
          <div className="campo"><label htmlFor="correo-cuenta">Tu correo</label>
            <input id="correo-cuenta" name="correo" type="email" inputMode="email" autoComplete="email" defaultValue={correo} required aria-invalid={error ? true : undefined} aria-describedby={error ? "error-entrar" : undefined} /></div>
          {error ? <p className="error" id="error-entrar" role="alert">{error}</p> : null}
          <button type="submit" className="boton ancho" disabled={pidiendo}><Icono n="correo" tam={18} />{pidiendo ? "Mandando…" : "Mandarme un código"}</button>
          <button type="button" className="subrayado otra-forma" onClick={() => setConClave(true)}>Entrar con contraseña</button>
        </form>
      ) : paso === "codigo" ? (
        <form action={conDatos} noValidate>
          <p className="aviso-correo" role="status">Te hemos mandado un código de 6 cifras a <b>{correo}</b>. Caduca en 10 minutos.</p>
          <input type="hidden" name="correo" value={correo} />
          <div className="campo"><label htmlFor="codigo-cuenta">Código</label>
            <input id="codigo-cuenta" name="codigo" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} className="codigo" required aria-invalid={error ? true : undefined} aria-describedby={error ? "error-entrar" : undefined} /></div>
          {error ? <p className="error" id="error-entrar" role="alert">{error}</p> : null}
          <button type="submit" className="boton ancho" disabled={entrando}>{entrando ? "Entrando…" : "Entrar"}</button>
          <p className="det otra-nota">¿No te llega? Mira en el correo no deseado.</p>
          <button type="submit" formAction={pedir} formNoValidate className="subrayado otra-forma">Pedir otro código</button>
        </form>
      ) : (
        <form action={conDatos} noValidate>
          <input type="hidden" name="modo" value="clave" />
          <div className="campo"><label htmlFor="correo-clave">Tu correo</label><input id="correo-clave" name="correo" type="email" inputMode="email" autoComplete="email" defaultValue={correo} required /></div>
          <div className="campo"><label htmlFor="clave-cuenta">Contraseña</label><input id="clave-cuenta" name="clave" type="password" autoComplete="current-password" required aria-invalid={error ? true : undefined} aria-describedby={error ? "error-entrar" : undefined} /></div>
          {error ? <p className="error" id="error-entrar" role="alert">{error}</p> : null}
          <button type="submit" className="boton ancho" disabled={entrando}>{entrando ? "Entrando…" : "Entrar"}</button>
          <button type="button" className="subrayado otra-forma" onClick={() => setConClave(false)}>Entrar con un código por correo</button>
        </form>
      )}
    </div>
  );
}
