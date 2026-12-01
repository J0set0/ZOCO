"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Icono } from "../../../../../componentes/Icono";
import { avisar, Hoja } from "../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Campo, Pildora, Tarjeta, Vacio } from "../../../../../componentes/piezas";
import type { Tienda } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";

export interface Registro { type: string; name: string; value: string; purpose: string }
export interface Dominio { id: string; hostname: string; isPrimary: boolean; verified: boolean; records: Registro[] }

/** Los dominios propios de la tienda: añadirlos, ver qué poner en su DNS, comprobarlos y elegir el principal. */
export function Dominios({ tienda: t, dominios, configurado, puedo }: { tienda: Tienda; dominios: Dominio[]; configurado: boolean; puedo: boolean }) {
  const anadir = useAccion(), accion = useAccion();
  const [abierta, setAbierta] = useState(false);
  const [quitar, setQuitar] = useState<Dominio | null>(null);
  const [fallos, setFallos] = useState<{ id: string; mensajes: string[] } | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [comprobando, setComprobando] = useState<string | null>(null);
  const router = useRouter();
  const copiar = async (texto: string) => { try { await navigator.clipboard.writeText(texto); setCopiado(texto); } catch { setCopiado(null); } };

  function crear(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const hostname = String(new FormData(ev.currentTarget).get("hostname") ?? "");
    void anadir.hacer(() => pedir("POST", `/stores/${t.id}/domains`, { hostname }), "Dominio añadido", () => setAbierta(false));
  }
  // Al comprobar, si falta algo se dice qué, junto a ese dominio (no es un error: es lo que queda por hacer en el DNS).
  async function comprobarConMotivo(d: Dominio) {
    setFallos(null); setComprobando(d.id);
    const r = await pedir("POST", `/stores/${t.id}/domains/${d.id}/verify`);
    setComprobando(null);
    if (r.ok) { avisar("Dominio comprobado"); router.refresh(); return; }
    setFallos({ id: d.id, mensajes: r.problema.errors?.map((x) => x.message) ?? [textoDe(r.problema)] });
  }
  const principal = (d: Dominio) => void accion.hacer(() => pedir("POST", `/stores/${t.id}/domains/${d.id}/primary`), `${d.hostname} es ahora el principal`);
  const borrar = () => quitar && void accion.hacer(() => pedir("DELETE", `/stores/${t.id}/domains/${quitar.id}`), "Dominio quitado", () => setQuitar(null));

  const nuevo = puedo ? <button type="button" className="btn principal" onClick={() => { anadir.limpiar(); setAbierta(true); }}><Icono n="mas" />Añadir dominio</button> : null;
  return (
    <>
      {!configurado ? <Alerta tono="aviso">Para comprobar dominios falta que quien instala ZOCO diga adónde deben apuntar (la dirección del servidor). Puedes añadirlos ya y comprobarlos después.</Alerta> : null}
      {accion.problema && !quitar ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
      <Tarjeta titulo="Dominios propios" accion={dominios.length ? nuevo : null}>
        {dominios.length === 0 ? (
          <Vacio titulo="Aún no hay dominios propios" icono="mundo" accion={nuevo}>
            Con un dominio tuyo (por ejemplo, mitienda.es) la tienda se ve en él, con su candado de conexión segura. Mientras, se ve en la dirección de ZOCO.
          </Vacio>
        ) : (
          <ul className="dominios">
            {dominios.map((d) => (
              <li key={d.id} className="dominio">
                <div className="cab-dominio">
                  <div style={{ minWidth: 0 }}>
                    <b className="nombre-dominio">{d.hostname}</b>
                    <div className="pildoras">{d.verified ? <Pildora tono="bien" punto>Comprobado</Pildora> : <Pildora tono="aviso" punto>Falta comprobarlo</Pildora>}{d.isPrimary ? <Pildora tono="acento">Principal</Pildora> : null}</div>
                  </div>
                  {puedo ? (
                    <div className="acciones-dominio">
                      {!d.verified ? <button type="button" className="btn mini" onClick={() => void comprobarConMotivo(d)} disabled={comprobando !== null}><Icono n="ok" />{comprobando === d.id ? "Comprobando…" : "Comprobar"}</button> : null}
                      {d.verified && !d.isPrimary ? <button type="button" className="btn mini" onClick={() => principal(d)} disabled={accion.ocupado}><Icono n="estrella" />Hacer principal</button> : null}
                      {d.verified ? <a className="btn mini" href={`https://${d.hostname}`} target="_blank" rel="noopener noreferrer"><Icono n="enlace" />Abrir</a> : null}
                    </div>
                  ) : null}
                </div>
                {fallos?.id === d.id ? <Alerta tono="aviso">{fallos.mensajes.join(" ")}</Alerta> : null}
                {!d.verified ? (
                  <>
                    <p className="apagado mini" style={{ margin: "var(--e3) 0 var(--e2)" }}>Pon estos registros en el DNS del dominio, en la web donde lo compraste. Después pulsa «Comprobar».</p>
                    <ul className="registros">
                      {d.records.map((r) => (
                        <li key={r.type + r.name} className="registro">
                          <span className="tipo-registro">{r.type}</span>
                          <dl>
                            <dt>Nombre</dt><dd className="mono">{r.name}</dd>
                            <dt>Valor</dt><dd className="mono">{r.value}</dd>
                          </dl>
                          <button type="button" className="btn mini" onClick={() => void copiar(r.value)} aria-label={`Copiar el valor del registro ${r.type}`}><Icono n="copiar" />{copiado === r.value ? "Copiado" : "Copiar"}</button>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
                {puedo ? <button type="button" className="discreto" style={{ marginTop: "var(--e3)" }} onClick={() => { accion.limpiar(); setQuitar(d); }}>Quitar este dominio</button> : null}
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <Hoja abierta={abierta} alCerrar={() => setAbierta(false)} titulo="Añadir un dominio" sub="Escribe el dominio tal como lo compraste. Después te decimos qué poner en su DNS.">
        <form onSubmit={crear} noValidate>
          {anadir.problema && !anadir.problema.errors?.length ? <Alerta>{textoDe(anadir.problema)}</Alerta> : null}
          <Campo id="hostname" etiqueta="Dominio" placeholder="www.mitienda.es" autoCapitalize="none" autoComplete="off" spellCheck={false} inputMode="url" error={errorDe(anadir.problema, "hostname")} />
          <div className="pie">
            <button type="button" className="btn" onClick={() => setAbierta(false)}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={anadir.ocupado}>{anadir.ocupado ? "Añadiendo…" : "Añadir"}</button>
          </div>
        </form>
      </Hoja>
      <Hoja abierta={quitar !== null} alCerrar={() => setQuitar(null)} titulo={`¿Quitar ${quitar?.hostname ?? ""}?`} sub="La tienda deja de verse en ese dominio al momento. Sigue viéndose en la dirección de ZOCO y en sus otros dominios.">
        {accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={() => setQuitar(null)}>Cancelar</button>
          <button type="button" className="btn principal" onClick={borrar} disabled={accion.ocupado}>{accion.ocupado ? "Quitando…" : "Quitar"}</button>
        </div>
      </Hoja>
    </>
  );
}
