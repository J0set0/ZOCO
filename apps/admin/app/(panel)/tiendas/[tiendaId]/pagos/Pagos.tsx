"use client";

import { useState, type FormEvent } from "react";
import { aEuros } from "../../../../../componentes/formato";
import { Icono } from "../../../../../componentes/Icono";
import { avisar, Hoja, Interruptor } from "../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Area, Campo, Casillas, Fila, Pildora, Seleccion, Tarjeta, Vacio } from "../../../../../componentes/piezas";
import { aCampoDeImporte, aImporte, TIPOS, type Tienda } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";

/** Un dato que pide el proveedor. De los secretos solo se sabe si están puestos: nunca vuelven a la pantalla. */
interface CampoDeClave { key: string; label: string; help: string; secret: boolean; options: { valor: string; etiqueta: string }[] | null; filled: boolean; value: string | null }
export interface FormaDePago {
  id: string; provider: string; providerName: string; displayName: string; isEnabled: boolean; isTestMode: boolean; connected: boolean;
  config: { instructions?: string; surcharge?: string; countries?: string[] };
  online: { fields: CampoDeClave[]; webhookUrl: string | null; currencies: string[] | null } | null;
}
/** Lo que ZOCO sabe cobrar. Las de tarjeta o banco se conectan con las claves de tu cuenta en el proveedor. */
const PROVEEDORES: Record<string, { nombre: string; detalle: string; icono: string; conEnvio: boolean; monedas?: string[] }> = {
  prueba: { nombre: "Pago de prueba", detalle: "Pago simulado, para probar la tienda sin mover dinero.", icono: "escudo", conEnvio: false },
  transferencia: { nombre: "Transferencia bancaria", detalle: "El cliente te paga por transferencia siguiendo tus instrucciones.", icono: "euro", conEnvio: false },
  contra_reembolso: { nombre: "Contra reembolso", detalle: "El cliente paga al recibir el paquete.", icono: "camion", conEnvio: true },
  stripe: { nombre: "Tarjeta con Stripe", detalle: "El cliente paga con tarjeta en la página segura de Stripe. Necesitas una cuenta de Stripe.", icono: "tarjeta", conEnvio: false },
  redsys: { nombre: "Tarjeta con Redsys", detalle: "El cliente paga con tarjeta en la página segura de tu banco. Necesitas el TPV virtual que da tu banco.", icono: "tarjeta", conEnvio: false, monedas: ["EUR"] },
  gocardless: { nombre: "Pago desde el banco con GoCardless", detalle: "El cliente elige su banco y autoriza el pago desde su app. Necesitas una cuenta de GoCardless.", icono: "euro", conEnvio: false, monedas: ["EUR", "GBP"] },
};
/** Cómo se conecta cada proveedor, en pocos pasos. */
const PASOS: Record<string, string[]> = {
  stripe: [
    "En Stripe, entra en Desarrolladores › Claves de API y copia la clave secreta. Empieza en modo de prueba (sk_test_…).",
    "En Desarrolladores › Webhooks, añade un destino con la dirección de abajo y elige estos avisos: checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed y checkout.session.expired.",
    "Copia el secreto de firma de ese destino (whsec_…) y pégalo aquí.",
  ],
  redsys: [
    "Tu banco te da el número de comercio (FUC), el terminal y el acceso al portal de Redsys.",
    "En el portal de Redsys, copia la clave de firma SHA-256 del entorno que vayas a usar: la de pruebas y la de real son distintas.",
    "No hay que dar de alta ninguna dirección: ZOCO le dice a Redsys en cada cobro adónde mandar el resultado.",
  ],
  gocardless: [
    "En GoCardless, entra en Desarrolladores › Crear › Token de acceso, con permiso de lectura y escritura. Empieza en el entorno de pruebas (sandbox_…).",
    "En Desarrolladores › Webhooks, crea uno con la dirección de abajo y escribe un secreto que solo sepas tú.",
    "Pega aquí el token y ese mismo secreto.",
  ],
};
/** Países donde puede estar el banco de quien paga desde el banco (zona euro y Reino Unido). GoCardless documenta hoy Alemania, Francia e Irlanda. */
const PAISES_DEL_BANCO = ["DE", "FR", "IE", "AT", "BE", "CY", "EE", "ES", "FI", "GB", "GR", "HR", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK"];
const nombreDePais = new Intl.DisplayNames(["es"], { type: "region" });
type Abierta = { tipo: "anadir" } | { tipo: "cambiar"; forma: FormaDePago } | { tipo: "conectar"; forma: FormaDePago } | { tipo: "desconectar"; forma: FormaDePago } | { tipo: "borrar"; forma: FormaDePago } | null;

export function Pagos({ tienda, formas, puedo }: { tienda: Tienda; formas: FormaDePago[]; puedo: boolean }) {
  const { ocupado, problema, limpiar, hacer } = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [malo, setMalo] = useState("");
  const [vuelta, setVuelta] = useState(0); // para devolver un interruptor a su sitio si el cambio falla
  const [probando, setProbando] = useState<string | null>(null);
  const [prueba, setPrueba] = useState<{ nombre: string; bien: boolean; texto: string } | null>(null);
  const cerrar = () => { setHoja(null); limpiar(); setMalo(""); };
  const raiz = `/stores/${tienda.id}/payment-methods`;
  const general = problema ? textoDe(problema) : "";
  const libres = Object.entries(PROVEEDORES).filter(([clave, p]) => !formas.some((f) => f.provider === clave) && (!p.conEnvio || TIPOS[tienda.kind].envia)
    && (!p.monedas || p.monedas.includes(tienda.defaultCurrency)));

  async function activar(f: FormaDePago, activa: boolean) {
    const ok = await hacer(() => pedir("PATCH", `${raiz}/${f.id}`, { isEnabled: activa }), activa ? `${f.displayName}: activada` : `${f.displayName}: desactivada`);
    if (!ok) setVuelta((v) => v + 1);
  }
  async function probar(f: FormaDePago) {
    setProbando(f.id); setPrueba(null);
    const r = await pedir<{ message: string }>("POST", `${raiz}/${f.id}/test`);
    setProbando(null);
    // Se nombra el proveedor, no el nombre que ve el cliente: dos formas pueden llamarse «Tarjeta».
    setPrueba({ nombre: PROVEEDORES[f.provider]?.nombre ?? f.displayName, bien: r.ok, texto: r.ok ? r.datos.message : textoDe(r.problema) });
  }
  async function copiar(texto: string) {
    try { await navigator.clipboard.writeText(texto); avisar("Dirección copiada"); } catch { avisar("No se ha podido copiar: selecciónala y cópiala a mano"); }
  }
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "cambiar") return;
    const f = new FormData(e.currentTarget), config: Record<string, unknown> = {};
    if (hoja.forma.provider === "transferencia") config.instructions = String(f.get("instructions")).trim() || null;
    if (hoja.forma.provider === "contra_reembolso") {
      const texto = String(f.get("surcharge")).trim();
      if (texto && aImporte(texto) === null) { setMalo("Escribe un importe válido, por ejemplo 2,50, o déjalo vacío"); return; }
      config.surcharge = texto ? aImporte(texto) : null;
    }
    if (hoja.forma.provider === "gocardless") {
      config.countries = f.getAll("countries").map(String);
      if (!(config.countries as string[]).length) { setMalo("Marca al menos un país"); return; }
    }
    setMalo("");
    const limpio = Object.fromEntries(Object.entries(config).filter(([, v]) => v !== null));
    void hacer(() => pedir("PATCH", `${raiz}/${hoja.forma.id}`, { displayName: String(f.get("displayName")).trim(), config: limpio }), "Forma de pago guardada", cerrar);
  }
  function conectar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "conectar" || !hoja.forma.online) return;
    const f = new FormData(e.currentTarget), claves: Record<string, string> = {};
    // Lo que se deja en blanco y ya estaba puesto no se cambia.
    for (const c of hoja.forma.online.fields) { const v = String(f.get(`c-${c.key}`) ?? "").trim(); if (v) claves[c.key] = v; }
    const nombre = PROVEEDORES[hoja.forma.provider]?.nombre ?? hoja.forma.providerName;
    void hacer(() => pedir("PUT", `${raiz}/${hoja.forma.id}/credentials`, { credentials: claves }), hoja.forma.connected ? `${nombre}: claves guardadas` : `${nombre}: conectada. Pulsa «Comprobar» para probar las claves`, cerrar);
  }

  return (
    <>
      <Tarjeta titulo={`Formas de pago (${formas.length})`} accion={puedo && libres.length > 0 ? <button type="button" className="btn principal" onClick={() => setHoja({ tipo: "anadir" })}><Icono n="mas" />Añadir</button> : undefined}>
        <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Las que estén activas son las que podrá elegir el cliente al pagar. Con tarjeta o desde el banco, el cliente paga en la página segura del proveedor: ZOCO nunca ve ni guarda los números de la tarjeta.</p>
        {!hoja && general ? <Alerta>{general}</Alerta> : null}
        {prueba ? <Alerta tono={prueba.bien ? "bien" : "error"}>{`${prueba.nombre}. ${prueba.texto}`}</Alerta> : null}
        {formas.length === 0 ? (
          <Vacio titulo="Esta tienda no tiene formas de pago" icono="tarjeta">Añade al menos una para poder cobrar.</Vacio>
        ) : (
          <ul className="lista">
            {formas.map((f) => {
              const enLinea = Boolean(f.online);
              return (
                <Fila key={f.id} larga icono={<span className="ic-l"><Icono n={PROVEEDORES[f.provider]?.icono ?? "tarjeta"} /></span>} titulo={f.displayName}
                  detalle={<>
                    {enLinea ? <b className="proveedor">{PROVEEDORES[f.provider]?.nombre ?? f.providerName}. </b> : null}
                    {PROVEEDORES[f.provider]?.detalle ?? f.providerName}
                    {f.config.instructions ? ` Instrucciones: «${f.config.instructions}»` : ""}
                    {f.config.surcharge ? ` Recargo: ${aEuros(f.config.surcharge, tienda.defaultCurrency)}.` : ""}
                    {f.config.countries ? ` Bancos de: ${f.config.countries.map((c) => nombreDePais.of(c) ?? c).join(", ")}.` : ""}
                    {enLinea && f.connected && f.isTestMode ? " Está en modo de pruebas: no cobra de verdad." : ""}
                    <span className="extra">
                      <Pildora tono={f.isEnabled ? "bien" : ""} punto>{f.isEnabled ? "Activa" : "Sin activar"}</Pildora>
                      {enLinea ? <Pildora tono={f.connected ? "info" : "aviso"}>{f.connected ? "Conectada" : "Sin conectar"}</Pildora> : null}
                      {f.isTestMode && (!enLinea || f.connected) ? <Pildora tono="aviso">{enLinea ? "En pruebas" : "Solo pruebas"}</Pildora> : null}
                    </span>
                  </>}
                  derecha={puedo ? (
                    <div className="acc-f">
                      {!enLinea || f.connected ? <Interruptor key={`${f.id}-${String(f.isEnabled)}-${vuelta}`} nombre={`${f.displayName}: activa`} inicial={f.isEnabled} alCambiar={(v) => void activar(f, v)} /> : null}
                      {enLinea ? <button type="button" className={f.connected ? "btn mini" : "btn mini principal"} onClick={() => setHoja({ tipo: "conectar", forma: f })}><Icono n="candado" />{f.connected ? "Claves" : "Conectar"}</button> : null}
                      {enLinea && f.connected ? <button type="button" className="btn mini" disabled={probando === f.id} onClick={() => void probar(f)}><Icono n="ok" />{probando === f.id ? "Comprobando…" : "Comprobar"}</button> : null}
                      <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "cambiar", forma: f })}><Icono n="editar" />Cambiar</button>
                      <button type="button" className="discreto" onClick={() => setHoja({ tipo: "borrar", forma: f })}>Quitar</button>
                    </div>
                  ) : undefined} />
              );
            })}
          </ul>
        )}
      </Tarjeta>

      <Hoja abierta={hoja?.tipo === "anadir"} alCerrar={cerrar} titulo="Añadir una forma de pago" sub="Se añade sin activar: la revisas (y, si es con tarjeta o banco, la conectas) y la activas tú.">
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="opciones">
          {libres.map(([clave, p]) => (
            <button key={clave} type="button" className="opcion" disabled={ocupado} onClick={() => void hacer(() => pedir("POST", raiz, { provider: clave }), `${p.nombre}: añadida`, cerrar)}>
              <Icono n={p.icono} /><div className="tx"><b>{p.nombre}</b><span>{p.detalle}</span></div><Icono n="flecha" />
            </button>
          ))}
        </div>
        <div className="pie"><button type="button" className="btn" onClick={cerrar}>Cancelar</button></div>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "conectar"} alCerrar={cerrar} titulo={hoja?.tipo === "conectar" ? `Conectar ${PROVEEDORES[hoja.forma.provider]?.nombre.replace(/^Tarjeta con |^Pago desde el banco con /, "") ?? ""}` : ""}
        sub="Las claves se guardan cifradas y no se vuelven a enseñar. Lo que dejes en blanco y ya estuviera puesto se queda como estaba.">
        {hoja?.tipo === "conectar" && hoja.forma.online ? (
          <form onSubmit={conectar} noValidate autoComplete="off">
            {general ? <Alerta>{general}</Alerta> : null}
            <ol className="pasos-conexion">{(PASOS[hoja.forma.provider] ?? []).map((p, i) => <li key={i}>{p}</li>)}</ol>
            {hoja.forma.online.webhookUrl ? (
              <div className="direccion-avisos">
                <span className="etq">Dirección de avisos</span>
                <code>{hoja.forma.online.webhookUrl}</code>
                <button type="button" className="btn mini" onClick={() => void copiar(hoja.forma.online!.webhookUrl!)}><Icono n="copiar" />Copiar</button>
              </div>
            ) : null}
            {hoja.forma.online.fields.map((c) => c.options ? (
              <Seleccion key={c.key} id={`c-${c.key}`} etiqueta={c.label} ayuda={c.help} defaultValue={c.value ?? c.options[0]?.valor} error={errorDe(problema, `credentials.${c.key}`)}
                opciones={c.options.map((o) => ({ valor: o.valor, nombre: o.etiqueta }))} />
            ) : (
              <Campo key={c.key} id={`c-${c.key}`} etiqueta={c.label} ayuda={c.help} error={errorDe(problema, `credentials.${c.key}`)} type={c.secret ? "password" : "text"} autoComplete="off" spellCheck={false}
                defaultValue={c.secret ? "" : c.value ?? ""} placeholder={c.secret && c.filled ? "Guardada · déjala en blanco para no cambiarla" : undefined} maxLength={400} />
            ))}
            <div className="pie">
              {hoja.forma.connected ? <button type="button" className="discreto" onClick={() => { limpiar(); setHoja({ tipo: "desconectar", forma: hoja.forma }); }}>Desconectar</button> : null}
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}><Icono n="candado" />{ocupado ? "Guardando…" : "Guardar las claves"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "desconectar"} alCerrar={cerrar} titulo="¿Desconectar esta forma de pago?" sub={hoja?.tipo === "desconectar" ? `Se borran las claves de «${hoja.forma.displayName}» y deja de ofrecerse. Los cobros ya hechos no cambian, pero para devolver su dinero desde aquí tendrás que volver a conectarla.` : undefined}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => hoja?.tipo === "desconectar" && void hacer(() => pedir("DELETE", `${raiz}/${hoja.forma.id}/credentials`), "Forma de pago desconectada", cerrar)}>{ocupado ? "Desconectando…" : "Desconectar"}</button>
        </div>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "cambiar"} alCerrar={cerrar} titulo="Cambiar la forma de pago" sub={hoja?.tipo === "cambiar" ? PROVEEDORES[hoja.forma.provider]?.nombre : undefined}>
        {hoja?.tipo === "cambiar" ? (
          <form onSubmit={guardar} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="displayName" etiqueta="Nombre que verá el cliente" defaultValue={hoja.forma.displayName} error={errorDe(problema, "displayName")} maxLength={60} autoComplete="off" required />
            {hoja.forma.provider === "transferencia" ? <Area id="instructions" etiqueta="Instrucciones para el cliente" defaultValue={hoja.forma.config.instructions ?? ""} error={errorDe(problema, "config.instructions")} maxLength={1000} rows={4}
              placeholder="Por ejemplo: haz la transferencia a la cuenta ES00 … e indica el número de pedido en el concepto." ayuda="Se enseñan al terminar el pedido. Aquí va la cuenta a la que debe pagar." /> : null}
            {hoja.forma.provider === "contra_reembolso" ? <Campo id="surcharge" etiqueta={`Recargo por pagar al recibir (${tienda.defaultCurrency})`} defaultValue={aCampoDeImporte(hoja.forma.config.surcharge ?? null)} error={malo || errorDe(problema, "config.surcharge")} inputMode="decimal" autoComplete="off" placeholder="Opcional"
              ayuda="En los pedidos de la tienda online se suma a los gastos de envío, con su mismo impuesto." /> : null}
            {hoja.forma.provider === "gocardless" ? (
              <Casillas nombre="countries" etiqueta="Bancos de estos países" compactas marcadas={hoja.forma.config.countries ?? ["DE", "FR", "IE"]} error={malo || errorDe(problema, "config.countries")}
                opciones={PAISES_DEL_BANCO.map((c) => ({ valor: c, nombre: nombreDePais.of(c) ?? c, detalle: ["DE", "FR", "IE"].includes(c) ? "Documentado por GoCardless" : undefined }))} />
            ) : null}
            {hoja.forma.provider === "gocardless" ? <p className="ayuda-suelta">GoCardless documenta hoy el pago desde el banco en euros con bancos de Alemania, Francia e Irlanda. Marca otros países solo si GoCardless te confirma que funcionan con tu cuenta.</p> : null}
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "borrar"} alCerrar={cerrar} titulo="¿Quitar esta forma de pago?" sub={hoja?.tipo === "borrar" ? `«${hoja.forma.displayName}» dejará de ofrecerse${hoja.forma.connected ? " y se borrarán sus claves" : ""}. Si ya tiene cobros no se puede quitar: desactívala.` : undefined}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => hoja?.tipo === "borrar" && void hacer(() => pedir("DELETE", `${raiz}/${hoja.forma.id}`), "Forma de pago quitada", cerrar)}>{ocupado ? "Quitando…" : "Quitar"}</button>
        </div>
      </Hoja>
    </>
  );
}
