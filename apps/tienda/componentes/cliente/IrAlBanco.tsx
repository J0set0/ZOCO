"use client";
// Redsys no se abre con un enlace: hay que mandarle un formulario firmado. Se manda solo al aparecer; si el navegador no lo deja,
// queda un botón para hacerlo a mano.
import { useEffect, useRef } from "react";
import type { FormularioDePago } from "../../app/[tienda]/acciones";
import { useU } from "./textos";

export function IrAlBanco({ formulario }: { formulario: FormularioDePago }) {
  const u = useU();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { ref.current?.submit(); }, [formulario]);
  return (
    <form ref={ref} method="post" action={formulario.action} className="ir-al-banco" role="status">
      {Object.entries(formulario.fields).map(([n, v]) => <input key={n} type="hidden" name={n} value={v} />)}
      <p>{u("Te llevamos a la página de pago de tu banco…")}</p>
      <button type="submit" className="boton">{u("Ir a pagar")}</button>
    </form>
  );
}
