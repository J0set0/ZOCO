"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { aFecha } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { avisar, Hoja } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "../../../../componentes/pedir";
import { CamposFiscales, enUnaLinea, faltanFiscales, leerFiscales, type Fiscales } from "../../../../componentes/fiscales";
import { Alerta, Campo, Fila, Pildora, Tarjeta } from "../../../../componentes/piezas";

export interface Actual { id: string; name: string; slug: string; createdAt: string; billing?: Partial<Fiscales> }
export interface Mia { id: string; name: string; slug: string; role: { key: string; name: string }; current: boolean }

export function Organizacion({ actual, mias, puedoCambiar }: { actual: Actual | null; mias: Mia[]; puedoCambiar: boolean }) {
  const router = useRouter();
  const [crear, setCrear] = useState(false);
  const [ocupado, setOcupado] = useState("");
  const [problema, setProblema] = useState<{ donde: "nombre" | "crear" | "pasar" | "fiscales"; p: Problema } | null>(null);
  const cerrar = useCallback(() => { setCrear(false); setProblema(null); }, []);

  async function guardarNombre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nombre = new FormData(e.currentTarget).get("nombre");
    setOcupado("nombre"); setProblema(null);
    const r = await pedir("PATCH", "/organizations/current", { name: nombre });
    setOcupado("");
    if (!r.ok) { setProblema({ donde: "nombre", p: r.problema }); return; }
    avisar("Nombre guardado"); router.refresh();
  }
  async function guardarFiscales(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado("fiscales"); setProblema(null);
    const r = await pedir("PATCH", "/organizations/current", { billing: leerFiscales(new FormData(e.currentTarget), "org") });
    setOcupado("");
    if (!r.ok) { setProblema({ donde: "fiscales", p: r.problema }); return; }
    avisar("Datos fiscales guardados"); router.refresh();
  }
  async function crearOtra(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nombre = new FormData(e.currentTarget).get("nueva");
    setOcupado("crear"); setProblema(null);
    const r = await pedir("POST", "/organizations", { name: nombre });
    setOcupado("");
    if (!r.ok) { setProblema({ donde: "crear", p: r.problema }); return; }
    cerrar(); avisar("Organización creada"); router.refresh();
  }
  async function pasarA(o: Mia) {
    setOcupado(o.id); setProblema(null);
    const r = await pedir("POST", "/auth/switch-organization", { organizationId: o.id });
    setOcupado("");
    if (!r.ok) { setProblema({ donde: "pasar", p: r.problema }); return; }
    avisar(`Ahora estás en ${o.name}`); router.refresh();
  }

  const de = (donde: "nombre" | "crear" | "pasar" | "fiscales") => (problema?.donde === donde ? problema.p : null);
  const general = (donde: "nombre" | "crear" | "pasar" | "fiscales") => { const p = de(donde); return p ? textoDe(p) : ""; };
  return (
    <div className="pila doble">
      <Tarjeta titulo="Esta organización">
        {actual ? (
          puedoCambiar ? (
            <form onSubmit={guardarNombre} noValidate key={actual.name}>
              {general("nombre") ? <Alerta>{general("nombre")}</Alerta> : null}
              <Campo id="nombre" etiqueta="Nombre" defaultValue={actual.name} error={errorDe(de("nombre"), "name")} maxLength={120} autoComplete="organization" required
                ayuda={`Es el nombre que ven las personas que invitas. Creada el ${aFecha(actual.createdAt)}.`} />
              <button type="submit" className="btn suave" disabled={ocupado === "nombre"}>{ocupado === "nombre" ? "Guardando…" : "Guardar el nombre"}</button>
            </form>
          ) : (
            <>
              <ul className="lista plana">
                <Fila plana titulo="Nombre" detalle={actual.name} />
                <Fila plana titulo="Creada" detalle={`El ${aFecha(actual.createdAt)}`} />
              </ul>
              <p className="apagado" style={{ marginTop: "var(--e3)" }}>Solo quien administra la organización puede cambiar su nombre.</p>
            </>
          )
        ) : (
          <Alerta tono="aviso">No se han podido leer los datos de la organización. Vuelve a cargar la página.</Alerta>
        )}
      </Tarjeta>

      <Tarjeta titulo={`Tus organizaciones (${mias.length})`} accion={<button type="button" className="btn" onClick={() => setCrear(true)}><Icono n="mas" />Crear otra</button>}>
        <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Cada organización tiene sus tiendas, sus personas y sus datos por separado. Nada se mezcla entre ellas.</p>
        {general("pasar") ? <Alerta>{general("pasar")}</Alerta> : null}
        <ul className="lista">
          {mias.map((o) => (
            <Fila key={o.id} larga titulo={o.name}
              detalle={<>Tu rol: {o.role.name}{o.current ? <span className="extra"><Pildora tono="bien">Estás aquí</Pildora></span> : null}</>}
              derecha={o.current ? undefined : <button type="button" className="btn mini" disabled={ocupado === o.id} onClick={() => pasarA(o)}>{ocupado === o.id ? "Entrando…" : "Entrar"}</button>} />
          ))}
        </ul>
      </Tarjeta>

      <Tarjeta titulo="Datos para las facturas">
        {actual && puedoCambiar ? (
          <form onSubmit={guardarFiscales} noValidate key={JSON.stringify(actual.billing ?? {})}>
            {general("fiscales") ? <Alerta>{general("fiscales")}</Alerta> : null}
            {faltanFiscales(actual.billing) ? <Alerta tono="aviso">Sin estos datos, los pedidos se cobran pero no se emite su factura. Cuando los guardes, podrás emitir las que falten desde cada pedido.</Alerta> : null}
            <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Salen como vendedor en las facturas de todas tus tiendas. Cambiarlos no altera las facturas ya emitidas.</p>
            <CamposFiscales antes={actual.billing} problema={de("fiscales")} grupo="org" campo="billing" />
            <button type="submit" className="btn suave" disabled={ocupado === "fiscales"}>{ocupado === "fiscales" ? "Guardando…" : "Guardar los datos fiscales"}</button>
          </form>
        ) : actual && !faltanFiscales(actual.billing) ? <p>{enUnaLinea(actual.billing as Fiscales)}</p>
          : <p className="apagado">Todavía no hay datos fiscales. Solo quien administra la organización puede ponerlos.</p>}
      </Tarjeta>

      <Hoja abierta={crear} alCerrar={cerrar} titulo="Crear otra organización" sub="Serás su propietario. Empieza vacía: sin tiendas ni personas.">
        <form onSubmit={crearOtra} noValidate>
          {general("crear") ? <Alerta>{general("crear")}</Alerta> : null}
          <Campo id="nueva" etiqueta="Nombre" error={errorDe(de("crear"), "name")} placeholder="Por ejemplo: Tiendas del taller" maxLength={120} autoComplete="off" required />
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={ocupado === "crear"}>{ocupado === "crear" ? "Creando…" : "Crear la organización"}</button>
          </div>
        </form>
      </Hoja>
    </div>
  );
}
