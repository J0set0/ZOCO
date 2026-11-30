"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { aEuros } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { avisar, Interruptor } from "../../../../componentes/Interactivas";
import { pedir, textoDe, type Problema } from "../../../../componentes/pedir";
import { Alerta, Campo, Fila, Seleccion } from "../../../../componentes/piezas";
import { aImporte, IDIOMAS, MONEDAS, nombreDeIdioma, nombreDePais, ORDEN_DE_TIPOS, PAISES, TIPOS, ZONAS, type Tienda, type Tipo } from "../../../../componentes/tiendas";

/** Plazo de entrega que se propone según quién envía. Se puede cambiar en el paso de envíos y después. */
const PLAZO: Record<Tipo, [string, string]> = { physical: ["2", "4"], mixed: ["2", "4"], dropshipping: ["7", "14"], digital: ["", ""] };
/** En qué paso se arregla cada dato, para llevar allí a la persona si la API lo rechaza. */
const PASO_DE: Record<string, number> = { name: 1, kind: 1, country: 2, timezone: 2, defaultLanguage: 2, defaultCurrency: 2, pricesIncludeTax: 2 };

export function Asistente() {
  const router = useRouter();
  const [paso, setPaso] = useState(1);
  const [d, setD] = useState({ nombre: "", tipo: "" as Tipo | "", pais: "ES", zona: "Europe/Madrid", idioma: "es", moneda: "EUR", conImpuestos: true, conEnvio: true, precio: "4,95", gratisDesde: "", minDias: "", maxDias: "" });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [problema, setProblema] = useState<Problema | null>(null);
  const [ocupado, setOcupado] = useState(false);
  /** Cambia datos del asistente y quita el aviso de error de lo que se acaba de corregir. */
  const pon = (cambios: Partial<typeof d>) => {
    setD((antes) => ({ ...antes, ...cambios }));
    setErrores((antes) => Object.fromEntries(Object.entries(antes).filter(([campo]) => !(campo in cambios))));
  };
  const envia = d.tipo !== "" && TIPOS[d.tipo].envia;
  const pasos = ["Tu negocio", "País y moneda", envia || d.tipo === "" ? "Envíos" : "Entrega", "Resumen"];

  /** Comprueba el paso en el que se está. Devuelve si se puede seguir. */
  function comprobar(): boolean {
    const e: Record<string, string> = {};
    if (paso === 1) {
      if (!d.nombre.trim()) e.nombre = "Escribe el nombre de la tienda";
      if (!d.tipo) e.tipo = "Elige qué vas a vender";
    }
    if (paso === 3 && envia && d.conEnvio) {
      if (aImporte(d.precio) === null) e.precio = "Escribe un importe válido, por ejemplo 4,95";
      if (d.gratisDesde.trim() && aImporte(d.gratisDesde) === null) e.gratisDesde = "Escribe un importe válido o déjalo vacío";
      const min = d.minDias.trim(), max = d.maxDias.trim();
      if (min && !/^\d{1,3}$/.test(min)) e.minDias = "Días enteros";
      if (max && !/^\d{1,3}$/.test(max)) e.maxDias = "Días enteros";
      if (!e.minDias && !e.maxDias && min && max && Number(max) < Number(min)) e.maxDias = "No puede ser menor que el mínimo";
    }
    setErrores(e);
    return Object.keys(e).length === 0;
  }
  function elegirTipo(tipo: Tipo) { pon({ tipo, minDias: PLAZO[tipo][0], maxDias: PLAZO[tipo][1] }); }
  function siguiente() { if (comprobar()) setPaso(paso + 1); }

  async function crear() {
    if (!d.tipo) return;
    setOcupado(true); setProblema(null);
    const envio = envia && d.conEnvio ? { price: aImporte(d.precio), freeOver: d.gratisDesde.trim() ? aImporte(d.gratisDesde) : null, minDays: d.minDias.trim() ? Number(d.minDias) : null, maxDays: d.maxDias.trim() ? Number(d.maxDias) : null } : null;
    const r = await pedir<Tienda>("POST", "/stores", { name: d.nombre.trim(), kind: d.tipo, country: d.pais, timezone: d.zona, defaultLanguage: d.idioma, defaultCurrency: d.moneda, pricesIncludeTax: d.conImpuestos, shipping: envio });
    if (!r.ok) {
      setOcupado(false); setProblema(r.problema);
      const campo = r.problema.errors?.[0]?.field;
      if (campo) setPaso(campo.startsWith("shipping") ? 3 : (PASO_DE[campo] ?? 4));
      return;
    }
    avisar("Tienda creada", { sigue: true });
    router.push(`/tiendas/${r.datos.id}`); router.refresh();
  }

  const deLaApi = (campo: string) => problema?.errors?.find((e) => e.field === campo)?.message;
  const general = problema ? textoDe(problema) : "";
  const resumen: [string, string][] = d.tipo === "" ? [] : [
    ["Tienda", `«${d.nombre.trim()}», para ${TIPOS[d.tipo].nombre.toLowerCase()}. Nace como borrador: nadie la ve hasta que la publiques.`],
    ["País, idioma y moneda", `${nombreDePais(d.pais)} · ${nombreDeIdioma(d.idioma)} · ${d.moneda} · precios ${d.conImpuestos ? "con impuestos incluidos" : "sin impuestos incluidos"}`],
    ["Impuestos", d.pais === "ES" ? "IVA general (21 %), reducido (10 %) y superreducido (4 %), listos para asignar a cada producto." : "Un tipo de impuesto general, sin porcentaje: lo pones tú en Impuestos según tu país."],
    ["Formas de pago", `Pago de prueba activo, para hacer pedidos de ensayo. Transferencia${d.tipo === "physical" || d.tipo === "mixed" ? " y contra reembolso" : ""}, sin activar.`],
    ["Envíos", !envia ? "Ninguno: los productos digitales se entregan por descarga al confirmarse el pago."
      : d.conEnvio && aImporte(d.precio) !== null ? `Envío estándar a ${nombreDePais(d.pais)} por ${aEuros(aImporte(d.precio)!, d.moneda)}${d.gratisDesde.trim() && aImporte(d.gratisDesde) ? `, gratis desde ${aEuros(aImporte(d.gratisDesde)!, d.moneda)}` : ""}${d.minDias && d.maxDias ? `, en ${d.minDias} a ${d.maxDias} días` : ""}.`
      : "Ninguno por ahora: los añades después en Envíos."],
  ];

  return (
    <div className="tarjeta">
      <div className="asistente">
        <ol className="pasos">
          {pasos.map((p, i) => <li key={p} className={i + 1 < paso ? "ya" : i + 1 === paso ? "hoy" : ""} aria-current={i + 1 === paso ? "step" : undefined}><i>{i + 1}</i><span>{p}</span></li>)}
        </ol>
        <div style={{ minWidth: 0 }}>
          {general ? <Alerta>{general}</Alerta> : null}
          {paso === 1 ? (
            <>
              <h2 className="tit-paso">Tu negocio</h2>
              <p className="apagado sub-paso">Con esto se prepara la tienda para lo que vas a vender.</p>
              <Campo id="nombre" etiqueta="Nombre de la tienda" value={d.nombre} onChange={(e) => pon({ nombre: e.target.value })} error={errores.nombre || deLaApi("name")} maxLength={120} autoComplete="off" placeholder="Por ejemplo: Bici Sur" />
              <div className="campo">
                <span className="et" id="et-tipo">Qué vas a vender</span>
                <div className="opc-g" role="group" aria-labelledby="et-tipo">
                  {ORDEN_DE_TIPOS.map((k) => <button key={k} type="button" className="opc" aria-pressed={d.tipo === k} onClick={() => elegirTipo(k)}><Icono n={TIPOS[k].icono} />{TIPOS[k].nombre}<span>{TIPOS[k].detalle}</span></button>)}
                </div>
                {errores.tipo || deLaApi("kind") ? <div className="err" role="alert">{errores.tipo || deLaApi("kind")}</div> : null}
              </div>
            </>
          ) : paso === 2 ? (
            <>
              <h2 className="tit-paso">País y moneda</h2>
              <p className="apagado sub-paso">Decide los impuestos de partida, el idioma de la tienda y en qué moneda cobras.</p>
              <Seleccion id="pais" etiqueta="País desde el que vendes" opciones={PAISES} value={d.pais} onChange={(e) => pon({ pais: e.target.value })} error={deLaApi("country")} />
              <Seleccion id="zona" etiqueta="Zona horaria" opciones={ZONAS} value={d.zona} onChange={(e) => pon({ zona: e.target.value })} error={deLaApi("timezone")} ayuda="Para las fechas de los pedidos y los informes." />
              <Seleccion id="idioma" etiqueta="Idioma principal" opciones={IDIOMAS} value={d.idioma} onChange={(e) => pon({ idioma: e.target.value })} error={deLaApi("defaultLanguage")} />
              <Seleccion id="moneda" etiqueta="Moneda principal" opciones={MONEDAS} value={d.moneda} onChange={(e) => pon({ moneda: e.target.value })} error={deLaApi("defaultCurrency")} />
              <ul className="lista">
                <Fila larga titulo="Los precios incluyen impuestos" detalle="Lo habitual al vender a particulares en España: el precio que escribes es el que paga el cliente." derecha={<Interruptor nombre="Los precios incluyen impuestos" inicial={d.conImpuestos} alCambiar={(v) => pon({ conImpuestos: v })} />} />
              </ul>
            </>
          ) : paso === 3 && envia ? (
            <>
              <h2 className="tit-paso">Envíos</h2>
              <p className="apagado sub-paso">{d.tipo === "dropshipping" ? "El paquete lo manda tu proveedor: indica lo que cobras al cliente y el plazo que le das." : `Un envío estándar a ${nombreDePais(d.pais)} para empezar. Después podrás añadir más zonas y formas de envío.`}</p>
              <ul className="lista" style={{ marginBottom: "var(--e4)" }}>
                <Fila larga titulo="Preparar un envío estándar" detalle="Si lo apagas, la tienda se crea sin envíos y los añades después." derecha={<Interruptor nombre="Preparar un envío estándar" inicial={d.conEnvio} alCambiar={(v) => pon({ conEnvio: v })} />} />
              </ul>
              {d.conEnvio ? (
                <>
                  <Campo id="precio" etiqueta={`Precio del envío (${d.moneda})`} value={d.precio} onChange={(e) => pon({ precio: e.target.value })} error={errores.precio || deLaApi("shipping.price")} inputMode="decimal" autoComplete="off" ayuda="Escribe 0 si el envío es gratis siempre." />
                  <Campo id="gratisDesde" etiqueta={`Envío gratis a partir de (${d.moneda})`} value={d.gratisDesde} onChange={(e) => pon({ gratisDesde: e.target.value })} error={errores.gratisDesde || deLaApi("shipping.freeOver")} inputMode="decimal" autoComplete="off" placeholder="Opcional" />
                  <div className="par">
                    <Campo id="minDias" etiqueta="Plazo mínimo (días)" value={d.minDias} onChange={(e) => pon({ minDias: e.target.value })} error={errores.minDias || deLaApi("shipping.minDays")} inputMode="numeric" autoComplete="off" />
                    <Campo id="maxDias" etiqueta="Plazo máximo (días)" value={d.maxDias} onChange={(e) => pon({ maxDias: e.target.value })} error={errores.maxDias || deLaApi("shipping.maxDays")} inputMode="numeric" autoComplete="off" />
                  </div>
                </>
              ) : null}
            </>
          ) : paso === 3 ? (
            <>
              <h2 className="tit-paso">Entrega</h2>
              <p className="apagado sub-paso">Una tienda de productos digitales no necesita envíos.</p>
              <ul className="lista">
                <Fila larga icono={<span className="ic-l"><Icono n="descarga" /></span>} titulo="Entrega por descarga" detalle="Al confirmarse el pago, el cliente recibe un enlace personal para descargar lo que ha comprado." />
                <Fila larga icono={<span className="ic-l"><Icono n="camion" /></span>} titulo="Sin envíos ni contra reembolso" detalle="No se crean zonas de envío y no se ofrece pagar al recibir el paquete." />
                <Fila larga icono={<span className="ic-l"><Icono n="capas" /></span>} titulo="¿Y si luego vendes algo físico?" detalle="Cambia el tipo de la tienda a «Físicos y digitales» y añade los envíos. No hay que crear otra." />
              </ul>
            </>
          ) : (
            <>
              <h2 className="tit-paso">Resumen</h2>
              <p className="apagado sub-paso">Esto es lo que se va a preparar. Todo se puede cambiar después.</p>
              <ul className="lista">{resumen.map(([titulo, detalle]) => <Fila key={titulo} larga titulo={titulo} detalle={detalle} />)}</ul>
            </>
          )}
          <div className="pie-asis">
            {paso > 1 ? <button type="button" className="btn" onClick={() => setPaso(paso - 1)} disabled={ocupado}>Atrás</button> : null}
            {paso < 4
              ? <button type="button" className="btn principal" onClick={siguiente}>Siguiente<Icono n="flecha" /></button>
              : <button type="button" className="btn principal" onClick={crear} disabled={ocupado}>{ocupado ? "Creando…" : "Crear tienda"}{ocupado ? null : <Icono n="flecha" />}</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
