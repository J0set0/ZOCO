"use client";
// Los enlaces de descarga de un pedido con productos digitales: cuántas veces se han usado, hasta cuándo valen,
// sacar un enlace nuevo para mandárselo al cliente y darle más descargas o más días.
import { useState, type FormEvent } from "react";
import { aFecha } from "./formato";
import { Icono } from "./Icono";
import { avisar, Hoja } from "./Interactivas";
import { errorDe, pedir, textoDe } from "./pedir";
import { ESTADOS_DE_DESCARGA, type Descarga } from "./pedidos";
import { Alerta, Campo, Fila, Pildora, Tarjeta } from "./piezas";
import { useAccion } from "./usarAccion";

type Abierta = { tipo: "enlace"; de: Descarga; url: string; copiado: boolean } | { tipo: "mas"; de: Descarga } | null;

export function Descargas({ tiendaId, pedidoId, descargas, cobrado, cancelado, puedo }: { tiendaId: string; pedidoId: string; descargas: Descarga[]; cobrado: boolean; cancelado: boolean; puedo: boolean }) {
  const accion = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [malos, setMalos] = useState<Record<string, string>>({});
  const raiz = `/stores/${tiendaId}/orders/${pedidoId}/downloads`;
  const cerrar = () => { setHoja(null); accion.limpiar(); setMalos({}); };

  async function copiar(url: string): Promise<boolean> {
    try { await navigator.clipboard.writeText(url); return true; } catch { return false; }
  }
  const enlaceNuevo = (d: Descarga) => void accion.hacer(() => pedir<{ url: string }>("POST", `${raiz}/${d.id}/link`), undefined, async (r) => {
    const copiado = await copiar(r.url);
    setHoja({ tipo: "enlace", de: d, url: r.url, copiado });
  });
  function darMas(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "mas") return;
    const f = new FormData(e.currentTarget), m: Record<string, string> = {};
    const num = (c: string) => String(f.get(c) ?? "").trim();
    const mas = num("extraDownloads"), dias = num("extraDays");
    if (mas && !/^\d{1,3}$/.test(mas)) m.extraDownloads = "Un número entero, por ejemplo 3";
    if (dias && !/^\d{1,3}$/.test(dias)) m.extraDays = "Un número de días, por ejemplo 30";
    if (!mas && !dias && !Object.keys(m).length) m.extraDownloads = "Di cuántas descargas o cuántos días más";
    setMalos(m);
    if (Object.keys(m).length) return;
    void accion.hacer(() => pedir("POST", `${raiz}/${hoja.de.id}/extend`, { ...(mas && Number(mas) ? { extraDownloads: Number(mas) } : {}), ...(dias && Number(dias) ? { extraDays: Number(dias) } : {}) }), "Enlace ampliado", cerrar);
  }
  const usos = (d: Descarga) => d.downloadLimit === null ? `Descargado ${d.downloads === 1 ? "1 vez" : `${d.downloads} veces`}, sin límite` : `Descargado ${d.downloads} de ${d.downloadLimit} ${d.downloadLimit === 1 ? "vez" : "veces"}`;
  const plazo = (d: Descarga) => d.revokedAt ? `Anulado el ${aFecha(d.revokedAt)}` : d.expiresAt ? `${new Date(d.expiresAt).getTime() > Date.now() ? "Vale hasta el" : "Caducó el"} ${aFecha(d.expiresAt)}` : "No caduca";

  return (
    <Tarjeta titulo={descargas.length > 1 ? `Descargas (${descargas.length})` : "Descarga"}>
      {!hoja && accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
      {descargas.length > 0 ? (
        <>
          <ul className="lista plana">
            {descargas.map((d) => (
              <Fila key={d.id} plana larga titulo={d.fileName} detalle={<>{`${usos(d)} · ${plazo(d)}`}<span className="extra"><Pildora tono={ESTADOS_DE_DESCARGA[d.status].tono} punto>{ESTADOS_DE_DESCARGA[d.status].nombre}</Pildora></span></>}
                derecha={puedo && d.status !== "revoked" ? (
                  <div className="acc-f">
                    <button type="button" className="btn mini" disabled={accion.ocupado} onClick={() => enlaceNuevo(d)}><Icono n="enlace" />Enlace</button>
                    {d.downloadLimit !== null || d.expiresAt !== null ? <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "mas", de: d })}><Icono n="mas" />Dar más</button> : null}
                  </div>
                ) : undefined} />
            ))}
          </ul>
          <p className="mini apagado" style={{ marginTop: "var(--e3)" }}>Por seguridad, el enlace no se guarda: cada vez que pulses «Enlace» se hace uno nuevo y el anterior deja de valer. Las descargas ya hechas se siguen contando.</p>
        </>
      ) : cancelado ? <p className="apagado">El pedido está cancelado: no tiene descargas.</p>
        : !cobrado ? <p className="apagado">Los enlaces de descarga salen solos en cuanto el pedido quede cobrado.</p>
        : (
          <>
            <Alerta tono="aviso">Está cobrado, pero no tiene enlaces de descarga: cuando se cobró, el producto aún no tenía su archivo.</Alerta>
            {puedo ? <button type="button" className="btn" disabled={accion.ocupado} onClick={() => void accion.hacer(() => pedir<{ created: number }>("POST", raiz), undefined, (r) => avisar(r.created ? (r.created === 1 ? "Enlace de descarga dado" : `${r.created} enlaces de descarga dados`) : "Todavía no hay archivo: ponlo en el producto y vuelve aquí"))}><Icono n="descarga" />Dar los enlaces que falten</button> : null}
          </>
        )}

      <Hoja abierta={hoja?.tipo === "enlace"} alCerrar={cerrar} titulo="Enlace de descarga" sub={hoja?.tipo === "enlace" ? (hoja.copiado ? "Copiado. Mándaselo al cliente por correo o por WhatsApp." : "Cópialo y mándaselo al cliente por correo o por WhatsApp.") : undefined}>
        {hoja?.tipo === "enlace" ? (
          <>
            <div className="campo">
              <label htmlFor="enlace-descarga">{hoja.de.fileName}</label>
              <input id="enlace-descarga" readOnly value={hoja.url} onFocus={(e) => e.currentTarget.select()} />
              <div className="ayuda">El enlace anterior de esta descarga ya no vale.</div>
            </div>
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cerrar</button>
              <button type="button" className="btn principal" onClick={() => void copiar(hoja.url).then((ok) => setHoja({ ...hoja, copiado: ok }))}><Icono n="copiar" />{hoja.copiado ? "Copiado" : "Copiar"}</button>
            </div>
          </>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "mas"} alCerrar={cerrar} titulo="Dar más descargas o más días" sub={hoja?.tipo === "mas" ? `${hoja.de.fileName}. ${usos(hoja.de)} · ${plazo(hoja.de)}.` : undefined}>
        {hoja?.tipo === "mas" ? (
          <form onSubmit={darMas} noValidate onInput={(e) => { const c = (e.target as HTMLElement).id; setMalos((m) => (m[c] ? {} : m)); }}>
            {accion.problema && !accion.problema.errors?.length ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
            <div className="par">
              {hoja.de.downloadLimit !== null ? <Campo id="extraDownloads" etiqueta="Descargas más" defaultValue={3} error={malos.extraDownloads || errorDe(accion.problema, "extraDownloads")} inputMode="numeric" autoComplete="off" /> : null}
              {hoja.de.expiresAt !== null ? <Campo id="extraDays" etiqueta="Días más" defaultValue={hoja.de.status === "expired" ? 30 : ""} error={malos.extraDays || errorDe(accion.problema, "extraDays")} inputMode="numeric" autoComplete="off" placeholder="0" /> : null}
            </div>
            {hoja.de.expiresAt !== null && new Date(hoja.de.expiresAt).getTime() < Date.now() ? <p className="mini apagado" style={{ marginBottom: "var(--e3)" }}>Como ya ha caducado, los días se cuentan desde hoy.</p> : null}
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={accion.ocupado}>{accion.ocupado ? "Guardando…" : "Dar más"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>
    </Tarjeta>
  );
}
