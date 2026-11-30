"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Cliente } from "../../../componentes/clientes";
import { Icono } from "../../../componentes/Icono";
import { Hoja } from "../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../componentes/pedir";
import { Alerta, Campo } from "../../../componentes/piezas";
import { useAccion } from "../../../componentes/usarAccion";

/** El botón de dar de alta a un cliente y su hoja. Al crear, lleva a la ficha del cliente. */
export function NuevoCliente({ tiendaId }: { tiendaId: string }) {
  const router = useRouter();
  const { ocupado, problema, limpiar, hacer } = useAccion();
  const [abierta, setAbierta] = useState(false);
  const cerrar = () => { setAbierta(false); limpiar(); };
  function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), o = (campo: string) => String(f.get(campo)).trim() || null;
    void hacer(() => pedir<Cliente>("POST", `/stores/${tiendaId}/customers`, { email: String(f.get("email")).trim(), firstName: o("firstName"), lastName: o("lastName"), phone: o("phone"), marketingEmail: f.get("marketingEmail") === "si" }), "Cliente dado de alta",
      (c) => { setAbierta(false); router.push(`/clientes/${tiendaId}/${c.id}`); });
  }
  const general = problema ? textoDe(problema) : "";
  return (
    <>
      <button type="button" className="btn principal" onClick={() => setAbierta(true)}><Icono n="mas" />Añadir cliente</button>
      <Hoja abierta={abierta} alCerrar={cerrar} titulo="Añadir un cliente" sub="Normalmente los clientes se dan de alta solos al comprar. Aquí puedes apuntar a alguien que te ha comprado por otro lado.">
        <form onSubmit={crear} noValidate>
          {general ? <Alerta>{general}</Alerta> : null}
          <Campo id="email" etiqueta="Correo" type="email" error={errorDe(problema, "email")} autoComplete="off" inputMode="email" required />
          <div className="par">
            <Campo id="firstName" etiqueta="Nombre" error={errorDe(problema, "firstName")} maxLength={80} autoComplete="off" />
            <Campo id="lastName" etiqueta="Apellidos" error={errorDe(problema, "lastName")} maxLength={120} autoComplete="off" />
          </div>
          <Campo id="phone" etiqueta="Teléfono (opcional)" type="tel" error={errorDe(problema, "phone")} maxLength={30} autoComplete="off" inputMode="tel" />
          <label className="casilla" style={{ marginBottom: "var(--e2)" }}>
            <input type="checkbox" name="marketingEmail" value="si" />
            <span><b>Me ha dicho que quiere recibir correos con novedades</b><small>Márcalo solo si te lo ha pedido: queda apuntado como permiso suyo.</small></span>
          </label>
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Añadir"}</button>
          </div>
        </form>
      </Hoja>
    </>
  );
}
