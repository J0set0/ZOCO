"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Informe, PlantillaMia } from "../../../componentes/biblioteca";
import { Icono } from "../../../componentes/Icono";
import { avisar, Hoja } from "../../../componentes/Interactivas";
import { errorDe, textoDe, type Problema } from "../../../componentes/pedir";
import { Alerta, Campo, Seleccion } from "../../../componentes/piezas";
import { mandarArchivo } from "../../../componentes/subir";

const TOPE = 20 * 1024 * 1024;

/** El botón «Importar» y su hoja: una plantilla de ZOCO, un tema de Shopify en ZIP o una web o proyecto en ZIP. */
export function ImportarPlantilla({ series }: { series: { key: string; name: string }[] }) {
  const router = useRouter();
  const [abierta, setAbierta] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [elegido, setElegido] = useState("");
  const cerrar = () => { setAbierta(false); setProblema(null); setElegido(""); };

  async function importar(datos: FormData) {
    const archivo = datos.get("archivo");
    // Lo que se puede decir sin preguntar al servidor se dice ya: falta el archivo o falta marcar que se puede usar.
    const faltan = [!(archivo instanceof File) || !archivo.name ? { field: "file", message: "Elige el archivo de la plantilla" } : null,
      datos.get("rights") !== "yes" ? { field: "rights", message: "Marca que tienes derecho a usar esta plantilla en tus tiendas" } : null].filter((x) => x !== null);
    if (faltan.length || !(archivo instanceof File)) { setProblema({ status: 422, code: "validacion", title: "Falta algo", errors: faltan }); return; }
    setOcupado(true); setProblema(null);
    const consulta = new URLSearchParams({ file: archivo.name });
    const nombre = String(datos.get("name") ?? "").trim(), licencia = String(datos.get("license") ?? "").trim(), base = String(datos.get("baseKey") ?? "");
    if (nombre) consulta.set("name", nombre);
    if (licencia) consulta.set("license", licencia);
    if (base) consulta.set("baseKey", base);
    if (datos.get("rights") === "yes") consulta.set("rights", "yes");
    const r = await mandarArchivo<PlantillaMia & { report: Informe }>(`/library/templates/import?${consulta.toString()}`, archivo, TOPE, "20 MB");
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    avisar(`«${r.datos.name}» importada. Mira abajo qué se ha traído y qué no.`, { sigue: true });
    router.push(`/plantillas/${r.datos.id}`);
  }

  return (
    <>
      <button type="button" className="btn" onClick={() => setAbierta(true)}><Icono n="importar" />Importar</button>
      <Hoja abierta={abierta} alCerrar={cerrar} titulo="Importar una plantilla" sub="Una plantilla de ZOCO (.json), un tema de Shopify en ZIP, o una web o un proyecto (HTML, React, Next.js) en ZIP. Se leen sus colores, sus letras, sus botones y su portada: su código no se ejecuta ni se guarda.">
        <form onSubmit={(e) => { e.preventDefault(); void importar(new FormData(e.currentTarget)); }} noValidate>
          {problema && !problema.errors?.length ? <Alerta>{textoDe(problema)}</Alerta> : null}
          {/* El selector de archivos del navegador sale en el idioma del aparato: aquí va uno propio, siempre en español. */}
          <div className="campo">
            <span className="et" id="plantilla-archivo-etiqueta">Archivo</span>
            <div className="ajuste-foto">
              <label className="btn"><Icono n="subir" />Elegir archivo<input id="plantilla-archivo" name="archivo" type="file" hidden accept=".zip,.json,application/zip,application/json" aria-labelledby="plantilla-archivo-etiqueta"
                onChange={(e) => { setElegido(e.target.files?.[0]?.name ?? ""); setProblema(null); }} /></label>
              <span className={elegido ? "nombre-de-archivo" : "nombre-de-archivo apagado"}>{elegido || "Ningún archivo elegido"}</span>
            </div>
            <div className="ayuda">Como mucho 20 MB. Las fotos no se traen: cada tienda sube las suyas.</div>
            {errorDe(problema, "file") ? <div className="err" role="alert">{errorDe(problema, "file")}</div> : null}
          </div>
          <Campo id="importar-nombre" name="name" etiqueta="Nombre (opcional)" maxLength={80} autoComplete="off" placeholder="Si lo dejas vacío, el del archivo" error={errorDe(problema, "name")} />
          <Seleccion id="importar-base" name="baseKey" etiqueta="Plantilla de serie de la que parte" opciones={[{ valor: "", nombre: "La que más se le parezca" }, ...series.map((p) => ({ valor: p.key, nombre: p.name }))]} error={errorDe(problema, "baseKey")} />
          <Campo id="importar-licencia" name="license" etiqueta="De dónde es (opcional)" maxLength={300} autoComplete="off" placeholder="Por ejemplo: tema comprado para mi tienda" error={errorDe(problema, "license")} />
          <fieldset className="casillas">
            <legend className="oculto">Derecho a usarla</legend>
            <label className="casilla"><input type="checkbox" name="rights" value="yes" /><span><b>Tengo derecho a usar esta plantilla en mis tiendas</b><small>Es mía, la he comprado o su licencia me lo permite. ZOCO no la reparte a nadie más.</small></span></label>
            {errorDe(problema, "rights") ? <div className="err" role="alert">{errorDe(problema, "rights")}</div> : null}
          </fieldset>
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Importando…" : "Importar"}</button>
          </div>
        </form>
      </Hoja>
    </>
  );
}
