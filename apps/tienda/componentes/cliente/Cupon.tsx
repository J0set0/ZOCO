"use client";
// El cupón de la cesta: escribir el código y aplicarlo, o quitar el que hay. Si no vale, se dice por qué debajo.
import { useActionState } from "react";
import { ponerCupon, quitarCupon, type EstadoDeCupon } from "../../app/[tienda]/acciones";
import { Icono } from "../Iconos";
import { useU } from "./textos";

export function Cupon({ tiendaId, puesto }: { tiendaId: string; puesto: { code: string; problem: string | null } | null }) {
  const u = useU();
  const [estado, poner, ocupado] = useActionState(ponerCupon.bind(null, tiendaId), { mensaje: null, vez: 0 } satisfies EstadoDeCupon);
  if (puesto) {
    return (
      <div className="cupon">
        <div className="cupon-puesto">
          <span>{u("Cupón")} <b>{puesto.code}</b></span>
          <form action={quitarCupon.bind(null, tiendaId)}><button type="submit" className="quitar">{u("Quitar")}</button></form>
        </div>
        {puesto.problem ? <p className="problema" role="alert"><Icono n="aviso" tam={16} />{puesto.problem}</p> : null}
      </div>
    );
  }
  return (
    <form className="cupon" action={poner} noValidate>
      <label htmlFor="codigo-cupon">{u("¿Tienes un código de descuento?")}</label>
      <div className="cupon-fila">
        <input id="codigo-cupon" name="codigo" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} aria-invalid={estado.mensaje ? true : undefined} aria-describedby={estado.mensaje ? "cupon-error" : undefined} />
        <button type="submit" className="boton claro" disabled={ocupado}>{ocupado ? u("Aplicando…") : u("Aplicar")}</button>
      </div>
      {estado.mensaje ? <p className="error" id="cupon-error" role="alert">{estado.mensaje}</p> : null}
    </form>
  );
}
