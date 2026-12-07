"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FORMA, loQueNoViaja, Muestra, type Fuera, type PlantillaEntera, type PlantillaMia, type Uso } from "../../../../componentes/biblioteca";
import { aFechaYHora } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { avisar, Hoja, Interruptor } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "../../../../componentes/pedir";
import { Alerta, Area, Cabecera, Campo, Fila, Pildora, Tarjeta, Vacio } from "../../../../componentes/piezas";
import { useAccion } from "../../../../componentes/usarAccion";

type TiendaViva = { id: string; name: string; published: boolean };
type Abierta = null | "usar" | "nombre" | "borrar" | { activar: Uso } | { volver: number } | { version: Uso };
/** Lo que se le dice a quien ha pulsado: el mensaje general o, si el fallo es de un dato, el de ese dato. */
const dicho = (p: Problema) => textoDe(p) || p.errors?.[0]?.message || p.title;

/** La ficha de una plantilla de la biblioteca: cómo es, en qué tiendas está, sus versiones y lo que se puede hacer con ella. */
export function FichaDePlantilla({ p, tiendas, puedoUsar }: { p: PlantillaEntera; tiendas: TiendaViva[]; puedoUsar: boolean }) {
  const router = useRouter();
  const accion = useAccion();
  const [abierta, setAbierta] = useState<Abierta>(null);
  const [activarYa, setActivarYa] = useState(false);
  // Una clave por visita a la ficha: dos toques seguidos en «Duplicar» dan una sola copia.
  const [claveDeCopia] = useState(() => `duplicar-${p.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
  const cerrar = () => { setAbierta(null); setActivarYa(false); accion.limpiar(); };
  const e = p.style, gestiono = p.canManage;
  const enTienda = (id: string) => tiendas.some((t) => t.id === id);

  /** Abre la tienda en otra pestaña con este tema puesto, sin cambiar lo que ve el público. */
  async function verComoQueda(u: Uso) {
    const ventana = window.open("about:blank", "_blank");
    const r = await pedir<{ url: string }>("POST", `/stores/${u.storeId}/preview-links`);
    if (!r.ok) { ventana?.close(); avisar(textoDe(r.problema)); return; }
    const destino = `${r.datos.url}?tema=${u.themeId}`;
    if (ventana) ventana.location.href = destino; else window.location.href = destino;
  }
  const usar = (datos: FormData) => accion.hacer(
    () => pedir<{ data: { storeName: string }[] }>("POST", `/library/templates/${p.id}/apply`, { storeIds: datos.getAll("storeIds").map(String), activate: activarYa }),
    activarYa ? "Plantilla puesta y activada" : "Plantilla puesta en las tiendas elegidas", cerrar);
  const actualizar = (u: Uso) => accion.hacer(() => pedir("POST", `/library/templates/${p.id}/apply`, { storeIds: [u.storeId] }), `«${u.storeName}» ya tiene la versión ${p.version}`);
  const activar = (u: Uso) => accion.hacer(() => pedir("POST", `/stores/${u.storeId}/themes/${u.themeId}/activate`), `«${u.storeName}» ya se ve con esta plantilla`, cerrar);
  const guardarVersion = (u: Uso, nota: string) => accion.hacer(
    () => pedir<PlantillaMia & { left?: Fuera }>("POST", `/library/templates/${p.id}/versions`, { from: { storeId: u.storeId, themeId: u.themeId }, note: nota || null }), "Versión nueva guardada", cerrar);
  const volver = (n: number) => accion.hacer(() => pedir("POST", `/library/templates/${p.id}/restore`, { version: n }), `Vuelta a la versión ${n}`, cerrar);
  const renombrar = (datos: FormData) => accion.hacer(() => pedir("PATCH", `/library/templates/${p.id}`, { name: String(datos.get("name") ?? ""), description: String(datos.get("description") ?? "") }), "Cambios guardados", cerrar);
  async function duplicar() {
    const r = await pedir<PlantillaMia>("POST", `/library/templates/${p.id}/duplicate`, undefined, { "idempotency-key": claveDeCopia });
    if (!r.ok) { avisar(textoDe(r.problema)); return; }
    avisar(`«${r.datos.name}» creada`, { sigue: true });
    router.push(`/plantillas/${r.datos.id}`);
  }
  async function borrar() {
    const hecho = await accion.hacer(() => pedir("DELETE", `/library/templates/${p.id}`));
    if (hecho) { avisar("Plantilla borrada", { sigue: true }); router.push("/plantillas"); }
  }

  return (
    <>
      <Cabecera titulo={p.name} sub={`Parte de «${p.baseName}» · versión ${p.version}`}>
        <Link prefetch={false} className="btn" href="/plantillas"><Icono n="izq" />Plantillas</Link>
        {puedoUsar && tiendas.length > 0 ? <button type="button" className="btn principal" onClick={() => setAbierta("usar")}><Icono n="tienda" />Usar en tiendas</button> : null}
      </Cabecera>
      {abierta === null && accion.problema ? <Alerta>{dicho(accion.problema)}</Alerta> : null}

      <div className="rejilla a-la-par bloque">
        <Tarjeta titulo="Cómo es" accion={gestiono ? <button type="button" className="btn mini" onClick={() => setAbierta("nombre")}><Icono n="editar" />Cambiar nombre</button> : undefined}>
          <div className="muestra-f"><Muestra estilo={e} nombre={p.name} /></div>
          {p.description ? <p style={{ margin: "var(--e4) 0 0" }}>{p.description}</p> : null}
          <dl className="datos-f" style={{ marginTop: "var(--e4)" }}>
            <div><dt>Colores</dt><dd>
              <ul className="colores">
                <li><i style={{ background: e.fondo }} />Fondo {e.fondo}</li><li><i style={{ background: e.texto }} />Texto {e.texto}</li><li><i style={{ background: e.acento }} />Marca {e.acento}</li>
              </ul>
            </dd></div>
            <div><dt>Letras</dt><dd>{e.titulos === e.letra ? e.titulos : `${e.titulos} en los títulos y ${e.letra} en el texto`}</dd></div>
            <div><dt>Botones</dt><dd>{FORMA[e.boton.forma]}, {e.boton.estilo === "relleno" ? "rellenos" : "solo con borde"}{e.boton.mayusculas ? ", en mayúsculas" : ""}</dd></div>
            <div><dt>Portada</dt><dd>{p.sections.length > 0 ? p.sections.join(" · ") : `La de «${p.baseName}», sin cambios`}</dd></div>
          </dl>
          <p className="apagado mini" style={{ marginTop: "var(--e4)" }}>Las fotos y el logotipo no van en la plantilla: cada tienda pone los suyos y los conserva al actualizarla.</p>
        </Tarjeta>

        <Tarjeta titulo="Dónde se usa">
          {p.usedIn.length === 0 ? (
            <Vacio titulo="Todavía no está en ninguna tienda" icono="tienda">{puedoUsar && tiendas.length > 0 ? "Ponla en una tienda con «Usar en tiendas». Queda guardada en ella y la ves antes de activarla." : "Cuando se ponga en una tienda, aparecerá aquí."}</Vacio>
          ) : (
            <ul className="lista plana">
              {p.usedIn.map((u) => {
                const atrasada = u.version !== null && u.version < p.version, mia = enTienda(u.storeId);
                return (
                  <Fila key={u.themeId} plana larga titulo={u.storeName}
                    detalle={<>{u.isActive ? <Pildora tono="bien" punto>La ve el público</Pildora> : <Pildora>Guardada</Pildora>} {atrasada ? <Pildora tono="aviso">Tiene la versión {u.version}</Pildora> : <span className="apagado">Versión {u.version ?? p.version}</span>}</>}
                    derecha={puedoUsar && mia ? (
                      <div className="acc-f">
                        <button type="button" className="btn mini" onClick={() => void verComoQueda(u)}><Icono n="ojo" />Ver cómo queda</button>
                        {atrasada ? <button type="button" className="btn mini" disabled={accion.ocupado} onClick={() => void actualizar(u)}><Icono n="subir" />Poner la versión {p.version}</button> : null}
                        {!u.isActive ? <button type="button" className="btn mini" onClick={() => setAbierta({ activar: u })}><Icono n="ok" />Activar</button> : null}
                        {gestiono ? <button type="button" className="btn mini" onClick={() => setAbierta({ version: u })}><Icono n="capas" />Guardar versión</button> : null}
                      </div>
                    ) : undefined} />
                );
              })}
            </ul>
          )}
        </Tarjeta>
      </div>

      <div className="bloque">
        <Tarjeta titulo="Versiones" accion={<span className="apagado mini">Se guardan las últimas 50</span>}>
          <ul className="lista plana">
            {p.versions.map((v) => (
              <Fila key={v.number} plana larga titulo={<>Versión {v.number} {v.current ? <Pildora tono="bien">Vigente</Pildora> : null}</>}
                detalle={[aFechaYHora(v.createdAt), v.createdBy, v.note].filter(Boolean).join(" · ")}
                derecha={gestiono && !v.current ? <div className="acc-f"><button type="button" className="btn mini" onClick={() => setAbierta({ volver: v.number })}><Icono n="deshacer" />Volver a esta</button></div> : undefined} />
            ))}
          </ul>
        </Tarjeta>
      </div>

      {p.importReport ? (
        <div className="bloque">
          <Tarjeta titulo="De dónde viene" accion={<Pildora tono="info">{p.source ?? "Importada"}</Pildora>}>
            <p className="apagado" style={{ marginBottom: "var(--e4)" }}>
              Importada del archivo «{p.importReport.file}»{p.license ? `. ${p.license}` : ""}. De él solo se han leído datos: su código no se ha ejecutado ni se ha guardado.
            </p>
            <div className="rejilla a-la-par">
              <div>
                <h3 className="sub-t">Lo que se ha traído</h3>
                <ul className="marcas-f">{p.importReport.understood.map((x) => <li key={x}><Icono n="ok" /><span>{x}</span></li>)}</ul>
              </div>
              {p.importReport.skipped.length > 0 ? (
                <div>
                  <h3 className="sub-t">Lo que se ha quedado fuera</h3>
                  <ul className="marcas-f fuera">{p.importReport.skipped.map((x) => <li key={x}><Icono n="info" /><span>{x}</span></li>)}</ul>
                </div>
              ) : null}
            </div>
          </Tarjeta>
        </div>
      ) : null}

      <div className="bloque acciones sueltas">
        <span className="acc-foto">
          <a className="btn" href={`/api/v1/library/templates/${p.id}/export`} download><Icono n="descarga" />Descargar</a>
          {gestiono ? <button type="button" className="btn" onClick={() => void duplicar()}><Icono n="copiar" />Duplicar</button> : null}
        </span>
        {gestiono ? <button type="button" className="discreto" onClick={() => setAbierta("borrar")}>Borrar la plantilla</button> : null}
      </div>

      <Hoja abierta={abierta === "usar"} alCerrar={cerrar} titulo={`Usar «${p.name}»`} sub="Se guarda como un tema en cada tienda que elijas. Si la tienda ya lo tenía, se actualiza conservando su logotipo y sus fotos.">
        <form onSubmit={(ev) => { ev.preventDefault(); void usar(new FormData(ev.currentTarget)); }} noValidate>
          {accion.problema ? <Alerta>{dicho(accion.problema)}</Alerta> : null}
          <fieldset className="casillas">
            <legend>Tiendas</legend>
            {tiendas.map((t) => {
              const ya = p.usedIn.find((u) => u.storeId === t.id);
              return (
                <label key={t.id} className="casilla">
                  <input type="checkbox" name="storeIds" value={t.id} defaultChecked={tiendas.length === 1} />
                  <span><b>{t.name}</b><small>{ya ? (ya.version !== null && ya.version < p.version ? `Tiene la versión ${ya.version}: se pondrá la ${p.version}` : "Ya la tiene: se vuelve a poner") : "Todavía no la tiene"}</small></span>
                </label>
              );
            })}
          </fieldset>
          <div className="ajuste">
            <div><b>Activarla ya</b><span>{activarYa ? "El público la verá en esas tiendas en cuanto pulses el botón." : "No cambia lo que ve el público: la miras primero con «Ver cómo queda»."}</span></div>
            <Interruptor nombre="Activarla ya en las tiendas elegidas" alCambiar={setActivarYa} />
          </div>
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={accion.ocupado}>{accion.ocupado ? "Poniéndola…" : activarYa ? "Poner y activar" : "Poner en las tiendas"}</button>
          </div>
        </form>
      </Hoja>

      <Hoja abierta={abierta === "nombre"} alCerrar={cerrar} titulo="Nombre de la plantilla">
        <form onSubmit={(ev) => { ev.preventDefault(); void renombrar(new FormData(ev.currentTarget)); }} noValidate>
          {accion.problema && !accion.problema.errors?.length ? <Alerta>{dicho(accion.problema)}</Alerta> : null}
          <Campo id="plantilla-nombre" name="name" etiqueta="Nombre" maxLength={80} defaultValue={p.name} autoComplete="off" error={errorDe(accion.problema, "name")} />
          <Area id="plantilla-descripcion" name="description" etiqueta="Para qué es (opcional)" maxLength={300} rows={2} defaultValue={p.description ?? ""} error={errorDe(accion.problema, "description")} />
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={accion.ocupado}>{accion.ocupado ? "Guardando…" : "Guardar"}</button>
          </div>
        </form>
      </Hoja>

      {typeof abierta === "object" && abierta !== null && "activar" in abierta ? (
        <Hoja abierta alCerrar={cerrar} titulo={`¿Activar en «${abierta.activar.storeName}»?`} sub="El público verá esa tienda con esta plantilla desde ahora. Los productos, los precios y los datos no cambian, y puedes volver a la anterior en su apartado «Aspecto».">
          {accion.problema ? <Alerta>{dicho(accion.problema)}</Alerta> : null}
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="button" className="btn principal" disabled={accion.ocupado} onClick={() => void activar(abierta.activar)}>{accion.ocupado ? "Activando…" : "Activar"}</button>
          </div>
        </Hoja>
      ) : null}

      {typeof abierta === "object" && abierta !== null && "version" in abierta ? (
        <Hoja abierta alCerrar={cerrar} titulo="Guardar una versión nueva" sub={`Con el aspecto que tiene ahora este tema en «${abierta.version.storeName}». Las demás tiendas siguen con su versión hasta que les pongas la nueva.`}>
          <form onSubmit={(ev) => { ev.preventDefault(); void guardarVersion(abierta.version, String(new FormData(ev.currentTarget).get("note") ?? "")); }} noValidate>
            {accion.problema ? <Alerta>{dicho(accion.problema)}</Alerta> : null}
            <Campo id="version-nota" name="note" etiqueta="Qué cambia (opcional)" maxLength={200} autoComplete="off" placeholder="Por ejemplo: colores de invierno" />
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={accion.ocupado}>{accion.ocupado ? "Guardando…" : "Guardar versión"}</button>
            </div>
          </form>
        </Hoja>
      ) : null}

      {typeof abierta === "object" && abierta !== null && "volver" in abierta ? (
        <Hoja abierta alCerrar={cerrar} titulo={`¿Volver a la versión ${abierta.volver}?`} sub="Se guarda como una versión nueva, igual que aquella: no se pierde ninguna. Las tiendas no cambian hasta que les pongas la nueva.">
          {accion.problema ? <Alerta>{dicho(accion.problema)}</Alerta> : null}
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="button" className="btn principal" disabled={accion.ocupado} onClick={() => void volver(abierta.volver)}>{accion.ocupado ? "Guardando…" : "Volver a esa versión"}</button>
          </div>
        </Hoja>
      ) : null}

      <Hoja abierta={abierta === "borrar"} alCerrar={cerrar} titulo={`¿Borrar «${p.name}»?`} sub={p.usedIn.length > 0 ? "Las tiendas que la usan no cambian: se quedan con su tema tal como está, ya sin relación con la biblioteca. La plantilla y sus versiones se borran." : "La plantilla y sus versiones se borran."}>
        {accion.problema ? <Alerta>{dicho(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={accion.ocupado} onClick={() => void borrar()}>{accion.ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>
    </>
  );
}
