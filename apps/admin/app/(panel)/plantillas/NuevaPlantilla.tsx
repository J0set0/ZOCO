"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Temas } from "../../../componentes/aspecto";
import { loQueNoViaja, type Fuera, type PlantillaMia } from "../../../componentes/biblioteca";
import { Icono } from "../../../componentes/Icono";
import { avisar, Hoja } from "../../../componentes/Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "../../../componentes/pedir";
import { Alerta, Area, Campo, Seleccion } from "../../../componentes/piezas";

/** El botón «Nueva plantilla» y su hoja: se parte del aspecto que tiene ahora una tienda o de una de las plantillas de serie. */
export function NuevaPlantilla({ tiendas, series }: { tiendas: { id: string; name: string }[]; series: { key: string; name: string }[] }) {
  const router = useRouter();
  const [abierta, setAbierta] = useState(false);
  const [de, setDe] = useState<"tienda" | "serie">(tiendas.length > 0 ? "tienda" : "serie");
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);
  const cerrar = () => { setAbierta(false); setProblema(null); };

  async function guardar(datos: FormData) {
    setOcupado(true); setProblema(null);
    const name = String(datos.get("name") ?? ""), description = String(datos.get("description") ?? "");
    let origen: { baseKey: string } | { from: { storeId: string; themeId: string } } = { baseKey: String(datos.get("baseKey") ?? "") };
    if (de === "tienda") {
      // El aspecto de la tienda es el de su tema activo; si todavía no ha tocado nada, es la plantilla de serie tal cual.
      const tienda = String(datos.get("storeId") ?? "");
      const temas = await pedir<Temas>("GET", `/stores/${tienda}/themes`);
      if (!temas.ok) { setOcupado(false); setProblema(temas.problema); return; }
      const activo = temas.datos.data.find((t) => t.isActive);
      origen = activo ? { from: { storeId: tienda, themeId: activo.id } } : { baseKey: temas.datos.activeTemplate };
    }
    const r = await pedir<PlantillaMia & { left?: Fuera }>("POST", "/library/templates", { name, description: description || null, ...origen });
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    avisar(`Plantilla «${r.datos.name}» guardada. ${loQueNoViaja(r.datos.left)}`.trim(), { sigue: true });
    router.push(`/plantillas/${r.datos.id}`);
  }

  return (
    <>
      <button type="button" className="btn principal" onClick={() => setAbierta(true)}><Icono n="mas" />Nueva plantilla</button>
      <Hoja abierta={abierta} alCerrar={cerrar} titulo="Nueva plantilla" sub="Se guardan los colores, las letras, los botones, las animaciones y la portada. Las fotos y el logotipo los pone cada tienda.">
        <form onSubmit={(e) => { e.preventDefault(); void guardar(new FormData(e.currentTarget)); }} noValidate>
          {problema && !problema.errors?.length ? <Alerta>{textoDe(problema)}</Alerta> : null}
          <Campo id="plantilla-nombre" name="name" etiqueta="Nombre" maxLength={80} autoComplete="off" placeholder="Por ejemplo: Verano claro" error={errorDe(problema, "name")} />
          <fieldset className="casillas">
            <legend>De dónde parte</legend>
            {tiendas.length > 0 ? (
              <label className="casilla"><input type="radio" name="de" value="tienda" checked={de === "tienda"} onChange={() => setDe("tienda")} /><span><b>Del aspecto de una tienda</b><small>Tal como la ve hoy el público.</small></span></label>
            ) : null}
            <label className="casilla"><input type="radio" name="de" value="serie" checked={de === "serie"} onChange={() => setDe("serie")} /><span><b>De una plantilla de serie</b><small>Sin cambios: la ajustas después en una tienda y guardas una versión nueva.</small></span></label>
          </fieldset>
          {de === "tienda"
            ? <Seleccion id="plantilla-tienda" name="storeId" etiqueta="Tienda" opciones={tiendas.map((t) => ({ valor: t.id, nombre: t.name }))} error={errorDe(problema, "from.themeId")} />
            : <Seleccion id="plantilla-base" name="baseKey" etiqueta="Plantilla de serie" opciones={series.map((p) => ({ valor: p.key, nombre: p.name }))} error={errorDe(problema, "baseKey")} />}
          <Area id="plantilla-descripcion" name="description" etiqueta="Para qué es (opcional)" maxLength={300} rows={2} error={errorDe(problema, "description")} />
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar plantilla"}</button>
          </div>
        </form>
      </Hoja>
    </>
  );
}
