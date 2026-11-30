"use client";
// Botón «Importar» de Productos y Clientes: subir un CSV (el de ZOCO, tocado o no en Excel, o el de Shopify), ver antes qué va
// a pasar sin guardar nada, importarlo viendo el avance y, al terminar, qué filas no se pudieron traer y por qué.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icono } from "./Icono";
import { Hoja } from "./Interactivas";
import { pedir, textoDe, type Problema } from "./pedir";
import { Alerta, Fila } from "./piezas";
import { subirArchivo } from "./subir";

type Que = "products" | "customers";
interface Comprobacion { source: "zoco" | "shopify"; fileName: string; totalRows: number; toCreate: number; toUpdate: number; ignoredColumns: string[]; errors: { rowNumber: number; message: string }[]; errorCount: number }
interface Importacion { id: string; status: "running" | "done" | "failed" | "cancelled"; totalRows: number; processedRows: number; createdRows: number; updatedRows: number; failedRows: number; error: string | null }
type Paso = { tipo: "elegir" } | { tipo: "subiendo"; parte: number } | { tipo: "comprobado"; assetId: string; c: Comprobacion } | { tipo: "importando"; imp: Importacion } | { tipo: "hecho"; imp: Importacion; errores: { rowNumber: number; message: string }[] };

const NOMBRES: Record<Que, { titulo: string; uno: string; varios: string }> = {
  products: { titulo: "Importar productos", uno: "producto", varios: "productos" },
  customers: { titulo: "Importar clientes", uno: "cliente", varios: "clientes" },
};
const cuantos = (n: number, que: Que) => `${n.toLocaleString("es-ES")} ${n === 1 ? NOMBRES[que].uno : NOMBRES[que].varios}`;
const filas = (n: number) => (n === 1 ? "1 fila" : `${n.toLocaleString("es-ES")} filas`);
/** «Se crearán 2 productos y se cambiará 1 que ya estaba», sin decir nunca «0». */
function previsto(c: Comprobacion, que: Que): string {
  const partes = [c.toCreate ? `se ${c.toCreate === 1 ? "creará" : "crearán"} ${cuantos(c.toCreate, que)}` : "", c.toUpdate ? `se ${c.toUpdate === 1 ? "cambiará 1 que ya estaba" : `cambiarán ${c.toUpdate.toLocaleString("es-ES")} que ya estaban`}` : ""].filter(Boolean);
  const t = partes.length ? partes.join(" y ") : "no hay nada que importar";
  return t[0]!.toUpperCase() + t.slice(1) + ".";
}
/** «Hecho: 2 productos creados y 1 cambiado.» */
function hecho(i: Importacion, que: Que): string {
  const partes = [i.createdRows ? `${cuantos(i.createdRows, que)} ${i.createdRows === 1 ? "creado" : "creados"}` : "", i.updatedRows ? `${i.updatedRows.toLocaleString("es-ES")} ${i.updatedRows === 1 ? "cambiado" : "cambiados"}` : ""].filter(Boolean);
  return partes.length ? partes.join(" y ") : "nada importado";
}

export function Importar({ tiendaId, que }: { tiendaId: string; que: Que }) {
  const router = useRouter();
  const [abierta, setAbierta] = useState(false);
  const [paso, setPaso] = useState<Paso>({ tipo: "elegir" });
  const [problema, setProblema] = useState<Problema | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const elegir = useRef<HTMLInputElement>(null);
  const raiz = `/stores/${tiendaId}/imports`;

  async function comprobar(archivo: File | undefined) {
    if (!archivo) return;
    setProblema(null);
    setPaso({ tipo: "subiendo", parte: 0 });
    const subido = await subirArchivo(tiendaId, archivo, "document", (parte) => setPaso({ tipo: "subiendo", parte }));
    if (!subido.ok) { setProblema(subido.problema); setPaso({ tipo: "elegir" }); return; }
    const r = await pedir<{ check: Comprobacion }>("POST", raiz, { assetId: subido.datos.id, entity: que, dryRun: true });
    if (!r.ok) { setProblema(r.problema); setPaso({ tipo: "elegir" }); return; }
    setPaso({ tipo: "comprobado", assetId: subido.datos.id, c: r.datos.check });
  }
  async function importar() {
    if (paso.tipo !== "comprobado") return;
    setOcupado(true); setProblema(null);
    const r = await pedir<Importacion>("POST", raiz, { assetId: paso.assetId, entity: que }, { "idempotency-key": paso.assetId });
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    setPaso({ tipo: "importando", imp: r.datos });
  }
  // Mientras importa, mira el avance cada segundo.
  const enMarcha = paso.tipo === "importando" ? paso.imp.id : null;
  useEffect(() => {
    if (!enMarcha) return;
    let vivo = true;
    const mirar = async () => {
      const r = await pedir<Importacion>("GET", `${raiz}/${enMarcha}`);
      if (!vivo || !r.ok) return;
      if (r.datos.status === "running") { setPaso({ tipo: "importando", imp: r.datos }); return; }
      const e = await pedir<{ data: { rowNumber: number; message: string }[] }>("GET", `${raiz}/${enMarcha}/errors?limit=50`);
      if (vivo) { setPaso({ tipo: "hecho", imp: r.datos, errores: e.ok ? e.datos.data : [] }); router.refresh(); }
    };
    const reloj = setInterval(() => void mirar(), 1000);
    return () => { vivo = false; clearInterval(reloj); };
  }, [enMarcha, raiz, router]);
  async function parar() {
    if (paso.tipo !== "importando") return;
    const r = await pedir<Importacion>("POST", `${raiz}/${paso.imp.id}/cancel`);
    if (!r.ok) setProblema(r.problema);
  }
  const abrir = () => { setPaso({ tipo: "elegir" }); setProblema(null); setAbierta(true); };
  const cerrar = () => setAbierta(false);
  const t = NOMBRES[que];

  return (
    <>
      <button type="button" className="btn" onClick={abrir}><Icono n="subir" />Importar</button>
      <Hoja abierta={abierta} alCerrar={paso.tipo === "importando" ? () => undefined : cerrar} titulo={t.titulo}
        sub={paso.tipo === "elegir" || paso.tipo === "subiendo" ? `Sube un CSV: el que exporta ZOCO (también si lo has tocado en Excel) o el que exporta Shopify. Antes de guardar nada verás qué va a pasar.${que === "customers" ? " Usa un archivo reciente: a quien pidió borrar sus datos se le volvería a dar de alta." : ""}` : undefined}>
        {problema ? <Alerta>{textoDe(problema) || problema.errors?.[0]?.message || "No se ha podido"}</Alerta> : null}
        {problema?.errors?.[0] && textoDe(problema) ? <p className="mini apagado" style={{ marginBottom: "var(--e3)" }}>{problema.errors[0].message}</p> : null}
        <input ref={elegir} type="file" accept=".csv,text/csv,.txt" hidden aria-label="Elegir el archivo CSV" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void comprobar(f); }} />

        {paso.tipo === "elegir" ? (
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="button" className="btn principal" onClick={() => elegir.current?.click()}><Icono n="subir" />Elegir el archivo</button>
          </div>
        ) : null}

        {paso.tipo === "subiendo" ? (
          <div aria-live="polite">
            <p style={{ marginBottom: "var(--e2)" }}>{paso.parte < 1 ? `Subiendo… ${Math.round(paso.parte * 100)} %` : "Leyendo el archivo…"}</p>
            <div className="barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(paso.parte * 100)}><span style={{ width: `${Math.round(paso.parte * 100)}%` }} /></div>
          </div>
        ) : null}

        {paso.tipo === "comprobado" ? (
          <>
            <Alerta tono={paso.c.toCreate + paso.c.toUpdate > 0 ? "info" : "aviso"}>
              {`«${paso.c.fileName}»${paso.c.source === "shopify" ? ", de Shopify" : ""}: ${filas(paso.c.totalRows)}. ${previsto(paso.c, que)}`}
            </Alerta>
            {paso.c.errorCount > 0 ? (
              <>
                <p style={{ fontWeight: 600, margin: "var(--e3) 0 var(--e2)" }}>{`${filas(paso.c.errorCount)} con errores: se saltarán`}</p>
                <ul className="lista plana errores-importar">{paso.c.errors.map((x) => <Fila key={x.rowNumber} plana larga titulo={`Fila ${x.rowNumber}`} detalle={x.message} />)}</ul>
              </>
            ) : null}
            {paso.c.ignoredColumns.length ? <p className="mini apagado" style={{ margin: "var(--e3) 0" }}>{`No se usan estas columnas: ${paso.c.ignoredColumns.join(", ")}.`}</p> : null}
            <div className="pie">
              <button type="button" className="btn" onClick={() => elegir.current?.click()}>Elegir otro</button>
              <button type="button" className="btn principal" disabled={ocupado || paso.c.toCreate + paso.c.toUpdate === 0} onClick={() => void importar()}>{ocupado ? "Empezando…" : "Importar"}</button>
            </div>
          </>
        ) : null}

        {paso.tipo === "importando" ? (
          <div aria-live="polite">
            <p style={{ marginBottom: "var(--e2)" }}>{`Importando… ${paso.imp.processedRows.toLocaleString("es-ES")} de ${filas(paso.imp.totalRows)}`}</p>
            <div className="barra" role="progressbar" aria-valuemin={0} aria-valuemax={paso.imp.totalRows} aria-valuenow={paso.imp.processedRows}><span style={{ width: `${paso.imp.totalRows ? Math.round((paso.imp.processedRows / paso.imp.totalRows) * 100) : 0}%` }} /></div>
            <p className="mini apagado" style={{ margin: "var(--e3) 0" }}>Puedes cerrar esta pantalla: la importación sigue sola.</p>
            <div className="acciones sueltas" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="discreto" onClick={() => void parar()}>Parar la importación</button>
            </div>
          </div>
        ) : null}

        {paso.tipo === "hecho" ? (
          <>
            <Alerta tono={paso.imp.status === "done" && !paso.imp.failedRows ? "bien" : "aviso"}>
              {paso.imp.status === "cancelled" ? `Parada. Hasta entonces: ${hecho(paso.imp, que)}.`
                : paso.imp.status === "failed" ? (paso.imp.error ?? "No se ha podido terminar.")
                : `Hecho: ${hecho(paso.imp, que)}${paso.imp.failedRows ? `. ${filas(paso.imp.failedRows)} no se ${paso.imp.failedRows === 1 ? "ha" : "han"} podido traer` : ""}.`}
            </Alerta>
            {paso.errores.length ? <ul className="lista plana errores-importar">{paso.errores.map((x) => <Fila key={x.rowNumber + x.message} plana larga titulo={`Fila ${x.rowNumber}`} detalle={x.message} />)}</ul> : null}
            <div className="pie">
              <button type="button" className="btn principal" onClick={cerrar}>Cerrar</button>
            </div>
          </>
        ) : null}
      </Hoja>
    </>
  );
}
