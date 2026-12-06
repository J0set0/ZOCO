"use client";
// La tarjeta regalo de la cesta: escribir su código y usarla, o quitar la que hay. Si no vale, se dice por qué debajo.
import { useActionState } from "react";
import { ponerTarjeta, quitarTarjeta, type EstadoDeCupon } from "../../app/[tienda]/acciones";
import { Icono } from "../Iconos";
import { useFormato, useU } from "./textos";

export function TarjetaRegalo({ tiendaId, moneda, puesta }: { tiendaId: string; moneda: string; puesta: { last4: string; balance: string; problem: string | null } | null }) {
  const u = useU(), { euros } = useFormato();
  const [estado, poner, ocupado] = useActionState(ponerTarjeta.bind(null, tiendaId), { mensaje: null, vez: 0 } satisfies EstadoDeCupon);
  if (puesta) {
    return (
      <div className="cupon">
        <div className="cupon-puesto">
          <span>{u("Tarjeta regalo")} <b>····{puesta.last4}</b>{puesta.problem ? null : <span className="det"> · {u("saldo {importe}", { importe: euros(puesta.balance, moneda) })}</span>}</span>
          <form action={quitarTarjeta.bind(null, tiendaId)}><button type="submit" className="quitar" aria-label={u("Quitar la tarjeta regalo")}>{u("Quitar")}</button></form>
        </div>
        {puesta.problem ? <p className="problema" role="alert"><Icono n="aviso" tam={16} />{puesta.problem}. {u("Quítala para seguir.")}</p> : null}
      </div>
    );
  }
  return (
    <form className="cupon" action={poner} noValidate>
      <label htmlFor="codigo-tarjeta">{u("¿Tienes una tarjeta regalo?")}</label>
      <div className="cupon-fila">
        <input id="codigo-tarjeta" name="codigo" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} placeholder="XXXX-XXXX-XXXX-XXXX" aria-invalid={estado.mensaje ? true : undefined} aria-describedby={estado.mensaje ? "tarjeta-error" : undefined} />
        <button type="submit" className="boton claro" disabled={ocupado}>{ocupado ? u("Comprobando…") : u("Usar")}</button>
      </div>
      {estado.mensaje ? <p className="error" id="tarjeta-error" role="alert">{estado.mensaje}</p> : null}
    </form>
  );
}
