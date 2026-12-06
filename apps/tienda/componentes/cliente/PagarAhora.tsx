"use client";
// «Pagar ahora» en un pedido que se paga con tarjeta o desde el banco y todavía no está pagado.
import { useActionState } from "react";
import { pagarPedido, type EstadoDeIrAPagar, type PedidoAPagar } from "../../app/[tienda]/acciones";
import { Icono } from "../Iconos";
import { IrAlBanco } from "./IrAlBanco";
import { useU } from "./textos";

export function PagarAhora({ tienda, de, texto }: { tienda: string; de: PedidoAPagar; texto: string }) {
  const u = useU();
  const [estado, enviar, ocupado] = useActionState(pagarPedido.bind(null, tienda, de), { mensaje: null, formulario: null, vez: 0 } satisfies EstadoDeIrAPagar);
  if (estado.formulario) return <IrAlBanco formulario={estado.formulario} />;
  return (
    <form action={enviar} className="pagar-ahora">
      <button type="submit" className="boton" disabled={ocupado}><Icono n="pago" tam={16} />{ocupado ? u("Abriendo la página de pago…") : texto}</button>
      <div role="alert">{estado.mensaje ? <p className="problema"><Icono n="aviso" tam={16} />{estado.mensaje}</p> : null}</div>
    </form>
  );
}
