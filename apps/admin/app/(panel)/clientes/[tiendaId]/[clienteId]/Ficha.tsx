"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FINALIDADES, ORIGENES, type Cliente, type Direccion, type Grupo, type Permiso } from "../../../../../componentes/clientes";
import { aFecha, aFechaYHora } from "../../../../../componentes/formato";
import { Icono } from "../../../../../componentes/Icono";
import { avisar, Hoja, Interruptor } from "../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "../../../../../componentes/pedir";
import { Alerta, Area, Campo, Casillas, Fila, Pildora, Seleccion, Tarjeta, Vacio } from "../../../../../componentes/piezas";
import { conValor, PAISES } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";

type Abierta = { tipo: "direccion"; antes?: Direccion } | { tipo: "borrar-direccion"; antes: Direccion } | { tipo: "olvidar" } | null;
const general = (p: Problema | null) => (p ? textoDe(p) : "");

export function FichaDeCliente({ tiendaId, cliente: c, grupos, historial, puedo, puedeExportar }: { tiendaId: string; cliente: Cliente; grupos: Grupo[]; historial: Permiso[]; puedo: boolean; puedeExportar: boolean }) {
  const susPedidos = `/pedidos?tienda=${tiendaId}&q=${encodeURIComponent(c.email)}`;
  const router = useRouter();
  const datos = useAccion(), deGrupos = useAccion(), accion = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [vuelta, setVuelta] = useState(0);
  const [clave, setClave] = useState("");
  const [bajando, setBajando] = useState(false);
  const cerrar = () => { setHoja(null); accion.limpiar(); };
  const raiz = `/stores/${tiendaId}/customers/${c.id}`, borrado = Boolean(c.anonymizedAt);

  function guardarDatos(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), o = (campo: string) => String(f.get(campo)).trim() || null;
    const nuevo: Record<string, string | null> = { email: String(f.get("email")).trim().toLowerCase(), firstName: o("firstName"), lastName: o("lastName"), phone: o("phone"), notes: o("notes") };
    const cambios = Object.fromEntries(Object.entries(nuevo).filter(([k, v]) => v !== (c as unknown as Record<string, unknown>)[k]));
    if (Object.keys(cambios).length === 0) { avisar("No hay cambios que guardar"); return; }
    void datos.hacer(() => pedir("PATCH", raiz, cambios), "Cliente guardado");
  }
  const guardarGrupos = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void deGrupos.hacer(() => pedir("PATCH", raiz, { segmentIds: new FormData(e.currentTarget).getAll("segmentIds").map(String) }), "Grupos guardados"); };
  async function permitir(finalidad: string, dado: boolean) {
    const ok = await accion.hacer(() => pedir("POST", raiz + "/consents", { purpose: finalidad, granted: dado }), dado ? "Permiso apuntado" : "Permiso retirado");
    if (!ok) setVuelta((v) => v + 1);
  }
  function guardarDireccion(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "direccion") return;
    const f = new FormData(e.currentTarget), t = (campo: string) => String(f.get(campo)).trim(), o = (campo: string) => t(campo) || null;
    const cuerpo = { name: t("name"), company: o("company"), taxId: o("taxId"), line1: t("line1"), line2: o("line2"), city: t("city"), region: o("region"), postalCode: t("postalCode"), country: t("country"), phone: o("phone"),
      isDefaultShipping: f.get("isDefaultShipping") === "si", isDefaultBilling: f.get("isDefaultBilling") === "si" };
    if (hoja.antes) void accion.hacer(() => pedir("PATCH", `${raiz}/addresses/${hoja.antes!.id}`, cuerpo), "Dirección guardada", cerrar);
    else void accion.hacer(() => pedir("POST", raiz + "/addresses", cuerpo), "Dirección añadida", cerrar);
  }
  /** Baja todos los datos del cliente en un archivo, para entregárselos. */
  async function descargar() {
    setBajando(true);
    const r = await pedir<unknown>("GET", raiz + "/export");
    setBajando(false);
    if (!r.ok) { avisar("No se han podido sacar los datos. Inténtalo otra vez."); return; }
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(new Blob([JSON.stringify(r.datos, null, 2)], { type: "application/json" }));
    enlace.download = `datos-del-cliente-${c.id.slice(0, 8)}.json`;
    enlace.click(); URL.revokeObjectURL(enlace.href);
    avisar("Datos descargados"); router.refresh();
  }
  const olvidar = () => void accion.hacer(() => pedir("POST", raiz + "/anonymize", {}, { "idempotency-key": clave }), "Datos personales borrados", () => setHoja(null));

  return (
    <>
      <div className="pila doble">
        <Tarjeta titulo="Datos del cliente">
          {borrado ? (
            <ul className="lista plana"><Fila plana titulo="Alta" detalle={`El ${aFecha(c.createdAt)}`} /><Fila plana titulo="Pedidos" detalle={c.orders === 1 ? "1 pedido" : `${c.orders} pedidos`} derecha={c.orders > 0 ? <div className="acc-f"><Link prefetch={false} className="btn mini" href={susPedidos} aria-label="Ver sus pedidos">Ver</Link></div> : undefined} /></ul>
          ) : (
            <form onSubmit={guardarDatos} noValidate key={c.updatedAt}>
              <fieldset className="sin-marco" disabled={!puedo}>
                {general(datos.problema) ? <Alerta>{general(datos.problema)}</Alerta> : null}
                <Campo id="email" etiqueta="Correo" type="email" defaultValue={c.email} error={errorDe(datos.problema, "email")} autoComplete="off" inputMode="email" required />
                <div className="par">
                  <Campo id="firstName" etiqueta="Nombre" defaultValue={c.firstName ?? ""} error={errorDe(datos.problema, "firstName")} maxLength={80} autoComplete="off" />
                  <Campo id="lastName" etiqueta="Apellidos" defaultValue={c.lastName ?? ""} error={errorDe(datos.problema, "lastName")} maxLength={120} autoComplete="off" />
                </div>
                <Campo id="phone" etiqueta="Teléfono" type="tel" defaultValue={c.phone ?? ""} error={errorDe(datos.problema, "phone")} maxLength={30} autoComplete="off" inputMode="tel" />
                <Area id="notes" etiqueta="Notas internas" defaultValue={c.notes ?? ""} error={errorDe(datos.problema, "notes")} maxLength={2000} rows={3} ayuda="Solo las ve tu equipo. El cliente puede pedir una copia de todo lo que guardas de él, también de esto." />
                <p className="apagado mini" style={{ marginBottom: "var(--e3)" }}>{`Cliente desde el ${aFecha(c.createdAt)} · ${c.orders === 1 ? "1 pedido" : `${c.orders} pedidos`}`}</p>
                {c.orders > 0 ? <div className="acciones sueltas" style={{ marginBottom: "var(--e3)" }}><Link prefetch={false} className="btn" href={susPedidos}><Icono n="pedido" />Ver sus pedidos</Link></div> : null}
                {puedo ? <button type="submit" className="btn suave" disabled={datos.ocupado}>{datos.ocupado ? "Guardando…" : "Guardar el cliente"}</button> : null}
              </fieldset>
            </form>
          )}
        </Tarjeta>

        <div className="pila">
          <Tarjeta titulo="Permisos que ha dado">
            {!hoja && general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
            <ul className="lista">
              {["marketing_email", "marketing_sms"].map((f) => (
                <Fila key={f} larga titulo={FINALIDADES[f]!.nombre} detalle={<>{FINALIDADES[f]!.detalle}<span className="extra"><Pildora tono={c.consents[f] ? "bien" : ""} punto>{c.consents[f] ? "Lo ha dado" : "No lo ha dado"}</Pildora></span></>}
                  derecha={puedo ? <Interruptor key={`${f}-${String(c.consents[f] ?? false)}-${vuelta}`} nombre={FINALIDADES[f]!.nombre} inicial={c.consents[f] ?? false} alCambiar={(v) => void permitir(f, v)} /> : undefined} />
              ))}
            </ul>
            {historial.length > 0 ? (
              <>
                <p className="mini apagado" style={{ fontWeight: 600, margin: "var(--e3) 0 var(--e1)" }}>Historial (no se puede cambiar)</p>
                <ul className="lista plana">
                  {historial.slice(0, 6).map((p) => <Fila key={p.id} plana larga titulo={`${p.granted ? "Dio" : "Retiró"} el permiso: ${(FINALIDADES[p.purpose]?.nombre ?? p.purpose).toLowerCase()}`} detalle={`${aFechaYHora(p.createdAt)} · ${ORIGENES[p.source] ?? p.source}`} />)}
                </ul>
              </>
            ) : null}
          </Tarjeta>

          {grupos.length > 0 && !borrado ? (
            <Tarjeta titulo="Grupos">
              <form onSubmit={guardarGrupos} noValidate key={c.segments.map((g) => g.id).join()}>
                <fieldset className="sin-marco" disabled={!puedo}>
                  {general(deGrupos.problema) ? <Alerta>{general(deGrupos.problema)}</Alerta> : null}
                  <Casillas compactas nombre="segmentIds" etiqueta="En cuáles está" marcadas={c.segments.map((g) => g.id)} error={errorDe(deGrupos.problema, "segmentIds")} opciones={grupos.map((g) => ({ valor: g.id, nombre: g.name }))} />
                  {puedo ? <button type="submit" className="btn suave" disabled={deGrupos.ocupado}>{deGrupos.ocupado ? "Guardando…" : "Guardar los grupos"}</button> : null}
                </fieldset>
              </form>
            </Tarjeta>
          ) : null}
        </div>
      </div>

      {borrado ? null : (
        <div className="bloque">
          <Tarjeta titulo={`Direcciones (${c.addresses.length})`} accion={puedo ? <button type="button" className="btn" onClick={() => setHoja({ tipo: "direccion" })}><Icono n="mas" />Añadir dirección</button> : undefined}>
            {c.addresses.length === 0 ? <Vacio titulo="Sin direcciones" icono="mundo">Cuando compre, la dirección del pedido se guardará aquí.</Vacio> : (
              <ul className="lista">
                {c.addresses.map((d) => (
                  <Fila key={d.id} larga titulo={d.company ? `${d.name} · ${d.company}` : d.name}
                    detalle={<>
                      {[d.line1, d.line2, `${d.postalCode} ${d.city}`, d.region, d.countryName, d.taxId ? `NIF ${d.taxId}` : "", d.phone].filter(Boolean).join(" · ")}
                      {d.isDefaultShipping || d.isDefaultBilling ? <span className="extra">{d.isDefaultShipping ? <Pildora tono="acento">Envío habitual</Pildora> : null}{d.isDefaultBilling ? <Pildora tono="info">Facturación habitual</Pildora> : null}</span> : null}
                    </>}
                    derecha={puedo ? <div className="acc-f"><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "direccion", antes: d })}>Cambiar</button><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "borrar-direccion", antes: d })}>Borrar</button></div> : undefined} />
                ))}
              </ul>
            )}
          </Tarjeta>
        </div>
      )}

      {(puedeExportar || puedo) && !borrado ? (
        <div className="bloque">
          <Tarjeta titulo="Sus derechos sobre sus datos">
            <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Si el cliente te lo pide, la ley te obliga a darle una copia de lo que guardas de él y a borrarlo.</p>
            <div className="acciones sueltas">
              {puedeExportar ? <button type="button" className="btn" disabled={bajando} onClick={() => void descargar()}><Icono n="descarga" />{bajando ? "Preparando…" : "Descargar todos sus datos"}</button> : <span />}
              {puedo ? <button type="button" className="discreto" onClick={() => { setClave(crypto.randomUUID()); setHoja({ tipo: "olvidar" }); }}>Borrar sus datos personales</button> : null}
            </div>
          </Tarjeta>
        </div>
      ) : null}

      <Hoja abierta={hoja?.tipo === "direccion"} alCerrar={cerrar} titulo={hoja?.tipo === "direccion" && hoja.antes ? "Cambiar la dirección" : "Añadir una dirección"}>
        {hoja?.tipo === "direccion" ? (
          <form onSubmit={guardarDireccion} noValidate>
            {general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
            <div className="hoja-larga">
              <Campo id="name" etiqueta="Nombre de quien recibe" defaultValue={hoja.antes?.name ?? c.name} error={errorDe(accion.problema, "name")} maxLength={120} autoComplete="off" required />
              <div className="par">
                <Campo id="company" etiqueta="Empresa (opcional)" defaultValue={hoja.antes?.company ?? ""} error={errorDe(accion.problema, "company")} maxLength={120} autoComplete="off" />
                <Campo id="taxId" etiqueta="NIF (opcional)" defaultValue={hoja.antes?.taxId ?? ""} error={errorDe(accion.problema, "taxId")} maxLength={30} autoComplete="off" autoCapitalize="characters" />
              </div>
              <Campo id="line1" etiqueta="Calle y número" defaultValue={hoja.antes?.line1 ?? ""} error={errorDe(accion.problema, "line1")} maxLength={160} autoComplete="off" required />
              <Campo id="line2" etiqueta="Piso, puerta u otros datos (opcional)" defaultValue={hoja.antes?.line2 ?? ""} error={errorDe(accion.problema, "line2")} maxLength={160} autoComplete="off" />
              <div className="par">
                <Campo id="postalCode" etiqueta="Código postal" defaultValue={hoja.antes?.postalCode ?? ""} error={errorDe(accion.problema, "postalCode")} maxLength={16} autoComplete="off" inputMode="numeric" required />
                <Campo id="city" etiqueta="Localidad" defaultValue={hoja.antes?.city ?? ""} error={errorDe(accion.problema, "city")} maxLength={80} autoComplete="off" required />
                <Campo id="region" etiqueta="Provincia (opcional)" defaultValue={hoja.antes?.region ?? ""} error={errorDe(accion.problema, "region")} maxLength={80} autoComplete="off" />
                <Seleccion id="country" etiqueta="País" defaultValue={hoja.antes?.country ?? "ES"} error={errorDe(accion.problema, "country")} opciones={conValor(PAISES, hoja.antes?.country ?? "ES")} />
              </div>
              <Campo id="phone" etiqueta="Teléfono para el reparto (opcional)" type="tel" defaultValue={hoja.antes?.phone ?? ""} error={errorDe(accion.problema, "phone")} maxLength={30} autoComplete="off" inputMode="tel" />
              <fieldset className="casillas">
                <legend>Usarla siempre para</legend>
                <label className="casilla"><input type="checkbox" name="isDefaultShipping" value="si" defaultChecked={hoja.antes ? hoja.antes.isDefaultShipping : c.addresses.length === 0} /><span><b>Los envíos</b></span></label>
                <label className="casilla"><input type="checkbox" name="isDefaultBilling" value="si" defaultChecked={hoja.antes ? hoja.antes.isDefaultBilling : c.addresses.length === 0} /><span><b>Las facturas</b></span></label>
              </fieldset>
            </div>
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={accion.ocupado}>{accion.ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "borrar-direccion"} alCerrar={cerrar} titulo="¿Borrar esta dirección?" sub={hoja?.tipo === "borrar-direccion" ? `${hoja.antes.line1}, ${hoja.antes.postalCode} ${hoja.antes.city}. Los pedidos ya hechos conservan la suya.` : undefined}>
        {general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={accion.ocupado} onClick={() => hoja?.tipo === "borrar-direccion" && void accion.hacer(() => pedir("DELETE", `${raiz}/addresses/${hoja.antes.id}`), "Dirección borrada", cerrar)}>{accion.ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "olvidar"} alCerrar={cerrar} titulo="¿Borrar sus datos personales?" sub={`Se borrarán el nombre, el correo, el teléfono, las notas y las direcciones de ${c.name}, y se retirarán sus permisos. Sus pedidos y facturas se conservan, sin su nombre en esta ficha. No se puede deshacer.`}>
        {general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={accion.ocupado} onClick={olvidar}>{accion.ocupado ? "Borrando…" : "Borrar sus datos"}</button>
        </div>
      </Hoja>
    </>
  );
}
