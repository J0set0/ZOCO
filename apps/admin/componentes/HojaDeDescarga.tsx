"use client";
// El archivo que se lleva quien compra una variante digital: subirlo o cambiarlo, el nombre con el que se descarga,
// cuántas veces se puede descargar y cuántos días vale el enlace.
import { useState, type FormEvent } from "react";
import type { Descargable, Variante } from "./catalogo";
import { Icono } from "./Icono";
import { Hoja } from "./Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "./pedir";
import { Alerta, Campo } from "./piezas";
import { ACEPTA, aPeso, subirArchivo, TOPE, type Archivo } from "./subir";
import { useAccion } from "./usarAccion";

const entero = (texto: string) => (/^\d{1,4}$/.test(texto) ? Number(texto) : NaN);

export function HojaDeDescarga({ tiendaId, productoId, variante, alCerrar }: { tiendaId: string; productoId: string; variante: Variante | null; alCerrar: () => void }) {
  const accion = useAccion();
  const [nuevo, setNuevo] = useState<Archivo | null>(null);
  const [parte, setParte] = useState<number | null>(null);
  const [fallo, setFallo] = useState<Problema | null>(null);
  const [malos, setMalos] = useState<Record<string, string>>({});
  const [de, setDe] = useState<string | null>(null);
  // Al abrirla para otra variante, empieza de cero.
  if ((variante?.id ?? null) !== de) { setDe(variante?.id ?? null); setNuevo(null); setParte(null); setFallo(null); setMalos({}); accion.limpiar(); }
  const actual: Descargable | null = variante?.digitalFile ?? null;
  const archivo = nuevo ?? actual?.asset ?? null;

  async function elegir(lista: FileList | null) {
    const f = lista?.[0];
    if (!f) return;
    setFallo(null); setParte(0);
    const r = await subirArchivo(tiendaId, f, "download", setParte);
    setParte(null);
    if (r.ok) setNuevo(r.datos); else setFallo(r.problema);
  }
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!variante) return;
    const f = new FormData(e.currentTarget), m: Record<string, string> = {};
    const texto = (c: string) => String(f.get(c) ?? "").trim();
    const limite = texto("downloadLimit"), dias = texto("expiresDays");
    if (!archivo) m.archivo = "Sube el archivo que se descarga";
    if (limite && !(entero(limite) >= 1 && entero(limite) <= 1000)) m.downloadLimit = "Un número de 1 a 1.000, o vacío para no poner límite";
    if (dias && !(entero(dias) >= 1 && entero(dias) <= 3650)) m.expiresDays = "Un número de días de 1 a 3.650, o vacío para que no caduque";
    setMalos(m);
    if (Object.keys(m).length) return;
    void accion.hacer(() => pedir("PUT", `/stores/${tiendaId}/products/${productoId}/variants/${variante.id}/digital-file`, {
      assetId: archivo!.id, name: texto("name") || undefined, downloadLimit: limite ? entero(limite) : null, expiresDays: dias ? entero(dias) : null,
    }), "Archivo guardado", alCerrar);
  }
  const error = (local: string, api: string) => malos[local] || errorDe(accion.problema, api);

  return (
    <Hoja abierta={variante !== null} alCerrar={alCerrar} titulo="Archivo que se descarga" sub={variante ? `Lo que se lleva quien compre «${variante.title}». Si lo cambias, quien ya lo compró se llevará la versión nueva.` : undefined}>
      {variante ? (
        <form onSubmit={guardar} noValidate onInput={(e) => { const c = (e.target as HTMLElement).id; setMalos((m) => (m[c] ? Object.fromEntries(Object.entries(m).filter(([k]) => k !== c)) : m)); }}>
          {accion.problema && !Object.keys(malos).length && !accion.problema.errors?.length ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
          {fallo ? <Alerta>{textoDe(fallo)}</Alerta> : null}
          <div className="campo">
            <span className="et">Archivo</span>
            <div className={malos.archivo ? "archivo-elegido mal" : "archivo-elegido"}>
              <span className="ic-s"><Icono n="descarga" /></span>
              <div className="txt">
                {parte !== null ? <><b>Subiendo… {Math.round(parte * 100)} %</b><div className="barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(parte * 100)}><span style={{ width: `${Math.round(parte * 100)}%` }} /></div></>
                  : archivo ? <><b>{archivo.name}</b><span className="mini apagado">{aPeso(archivo.byteSize)}{nuevo ? " · nuevo, falta guardar" : ""}</span></>
                  : <><b>Sin archivo</b><span className="mini apagado">PDF, ZIP, EPUB, Office, audio, vídeo, imagen o texto, hasta {TOPE.download.texto}.</span></>}
              </div>
              <label className="btn mini">
                <Icono n="subir" />{archivo ? "Cambiar" : "Elegir"}
                <input type="file" accept={ACEPTA.download} hidden disabled={parte !== null} onChange={(e) => { const l = e.target.files; void elegir(l).then(() => { e.target.value = ""; }); setMalos((m) => ({ ...m, archivo: "" })); }} />
              </label>
            </div>
            {malos.archivo ? <div className="err" role="alert">{malos.archivo}</div> : null}
          </div>
          <Campo key={"n" + (nuevo?.id ?? "")} id="name" etiqueta="Nombre con el que se descarga" defaultValue={nuevo ? nuevo.name : actual?.name ?? ""} error={error("name", "name")} maxLength={200} autoComplete="off" ayuda="La extensión (.pdf, .zip…) se pone sola." />
          <div className="par">
            <Campo id="downloadLimit" etiqueta="Descargas por compra" defaultValue={actual ? actual.downloadLimit ?? "" : 5} error={error("downloadLimit", "downloadLimit")} inputMode="numeric" autoComplete="off" placeholder="Sin límite" />
            <Campo id="expiresDays" etiqueta="Días que vale el enlace" defaultValue={actual ? actual.expiresDays ?? "" : 30} error={error("expiresDays", "expiresDays")} inputMode="numeric" autoComplete="off" placeholder="No caduca" />
          </div>
          <div className="pie">
            <button type="button" className="btn" onClick={alCerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={accion.ocupado || parte !== null}>{accion.ocupado ? "Guardando…" : "Guardar"}</button>
          </div>
        </form>
      ) : null}
    </Hoja>
  );
}
