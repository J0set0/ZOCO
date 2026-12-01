"use client";

import { useState, type FormEvent } from "react";
import { aEuros } from "../../../../../componentes/formato";
import { Icono } from "../../../../../componentes/Icono";
import { Hoja, Interruptor } from "../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Area, Campo, Fila, Pildora, Tarjeta, Vacio } from "../../../../../componentes/piezas";
import { aCampoDeImporte, aImporte, TIPOS, type Tienda } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";

export interface FormaDePago { id: string; provider: string; providerName: string; displayName: string; isEnabled: boolean; isTestMode: boolean; connected: boolean; config: { instructions?: string; surcharge?: string } }
/** Lo que ZOCO sabe cobrar hoy. Las pasarelas con tarjeta llegan con las integraciones. */
const PROVEEDORES: Record<string, { nombre: string; detalle: string; icono: string; conEnvio: boolean }> = {
  prueba: { nombre: "Pago de prueba", detalle: "Pago simulado, para probar la tienda sin mover dinero.", icono: "escudo", conEnvio: false },
  transferencia: { nombre: "Transferencia bancaria", detalle: "El cliente te paga por transferencia siguiendo tus instrucciones.", icono: "euro", conEnvio: false },
  contra_reembolso: { nombre: "Contra reembolso", detalle: "El cliente paga al recibir el paquete.", icono: "camion", conEnvio: true },
};
type Abierta = { tipo: "anadir" } | { tipo: "cambiar"; forma: FormaDePago } | { tipo: "borrar"; forma: FormaDePago } | null;

export function Pagos({ tienda, formas, puedo }: { tienda: Tienda; formas: FormaDePago[]; puedo: boolean }) {
  const { ocupado, problema, limpiar, hacer } = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [malo, setMalo] = useState("");
  const [vuelta, setVuelta] = useState(0); // para devolver un interruptor a su sitio si el cambio falla
  const cerrar = () => { setHoja(null); limpiar(); setMalo(""); };
  const raiz = `/stores/${tienda.id}/payment-methods`;
  const general = problema ? textoDe(problema) : "";
  const libres = Object.entries(PROVEEDORES).filter(([clave, p]) => !formas.some((f) => f.provider === clave) && (!p.conEnvio || TIPOS[tienda.kind].envia));

  async function activar(f: FormaDePago, activa: boolean) {
    const ok = await hacer(() => pedir("PATCH", `${raiz}/${f.id}`, { isEnabled: activa }), activa ? `${f.displayName}: activada` : `${f.displayName}: desactivada`);
    if (!ok) setVuelta((v) => v + 1);
  }
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "cambiar") return;
    const f = new FormData(e.currentTarget), config: Record<string, string | null> = {};
    if (hoja.forma.provider === "transferencia") config.instructions = String(f.get("instructions")).trim() || null;
    if (hoja.forma.provider === "contra_reembolso") {
      const texto = String(f.get("surcharge")).trim();
      if (texto && aImporte(texto) === null) { setMalo("Escribe un importe válido, por ejemplo 2,50, o déjalo vacío"); return; }
      config.surcharge = texto ? aImporte(texto) : null;
    }
    setMalo("");
    const limpio = Object.fromEntries(Object.entries(config).filter(([, v]) => v !== null));
    void hacer(() => pedir("PATCH", `${raiz}/${hoja.forma.id}`, { displayName: String(f.get("displayName")).trim(), config: limpio }), "Forma de pago guardada", cerrar);
  }

  return (
    <>
      <Tarjeta titulo={`Formas de pago (${formas.length})`} accion={puedo && libres.length > 0 ? <button type="button" className="btn principal" onClick={() => setHoja({ tipo: "anadir" })}><Icono n="mas" />Añadir</button> : undefined}>
        <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Las que estén activas son las que podrá elegir el cliente al pagar. El cobro con tarjeta (Stripe, PayPal, Redsys) se conecta en la fase de integraciones del proyecto.</p>
        {!hoja && general ? <Alerta>{general}</Alerta> : null}
        {formas.length === 0 ? (
          <Vacio titulo="Esta tienda no tiene formas de pago" icono="tarjeta">Añade al menos una para poder cobrar.</Vacio>
        ) : (
          <ul className="lista">
            {formas.map((f) => (
              <Fila key={f.id} larga icono={<span className="ic-l"><Icono n={PROVEEDORES[f.provider]?.icono ?? "tarjeta"} /></span>} titulo={f.displayName}
                detalle={<>
                  {PROVEEDORES[f.provider]?.detalle ?? f.providerName}
                  {f.config.instructions ? ` Instrucciones: «${f.config.instructions}»` : ""}
                  {f.config.surcharge ? ` Recargo: ${aEuros(f.config.surcharge, tienda.defaultCurrency)}.` : ""}
                  <span className="extra"><Pildora tono={f.isEnabled ? "bien" : ""} punto>{f.isEnabled ? "Activa" : "Sin activar"}</Pildora>{f.isTestMode ? <Pildora tono="aviso">Solo pruebas</Pildora> : null}</span>
                </>}
                derecha={puedo ? (
                  <div className="acc-f">
                    <Interruptor key={`${f.id}-${String(f.isEnabled)}-${vuelta}`} nombre={`${f.displayName}: activa`} inicial={f.isEnabled} alCambiar={(v) => void activar(f, v)} />
                    <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "cambiar", forma: f })}>Cambiar</button>
                    <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "borrar", forma: f })}>Quitar</button>
                  </div>
                ) : undefined} />
            ))}
          </ul>
        )}
      </Tarjeta>

      <Hoja abierta={hoja?.tipo === "anadir"} alCerrar={cerrar} titulo="Añadir una forma de pago" sub="Se añade sin activar: la revisas y la activas tú.">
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

      <Hoja abierta={hoja?.tipo === "cambiar"} alCerrar={cerrar} titulo="Cambiar la forma de pago" sub={hoja?.tipo === "cambiar" ? PROVEEDORES[hoja.forma.provider]?.nombre : undefined}>
        {hoja?.tipo === "cambiar" ? (
          <form onSubmit={guardar} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="displayName" etiqueta="Nombre que verá el cliente" defaultValue={hoja.forma.displayName} error={errorDe(problema, "displayName")} maxLength={60} autoComplete="off" required />
            {hoja.forma.provider === "transferencia" ? <Area id="instructions" etiqueta="Instrucciones para el cliente" defaultValue={hoja.forma.config.instructions ?? ""} error={errorDe(problema, "config.instructions")} maxLength={1000} rows={4}
              placeholder="Por ejemplo: haz la transferencia a la cuenta ES00 … e indica el número de pedido en el concepto." ayuda="Se enseñan al terminar el pedido. Aquí va la cuenta a la que debe pagar." /> : null}
            {hoja.forma.provider === "contra_reembolso" ? <Campo id="surcharge" etiqueta={`Recargo por pagar al recibir (${tienda.defaultCurrency})`} defaultValue={aCampoDeImporte(hoja.forma.config.surcharge ?? null)} error={malo || errorDe(problema, "config.surcharge")} inputMode="decimal" autoComplete="off" placeholder="Opcional"
              ayuda="En los pedidos de la tienda online se suma a los gastos de envío, con su mismo impuesto." /> : null}
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "borrar"} alCerrar={cerrar} titulo="¿Quitar esta forma de pago?" sub={hoja?.tipo === "borrar" ? `«${hoja.forma.displayName}» dejará de ofrecerse. Si ya tiene cobros no se puede quitar: desactívala.` : undefined}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => hoja?.tipo === "borrar" && void hacer(() => pedir("DELETE", `${raiz}/${hoja.forma.id}`), "Forma de pago quitada", cerrar)}>{ocupado ? "Quitando…" : "Quitar"}</button>
        </div>
      </Hoja>
    </>
  );
}
