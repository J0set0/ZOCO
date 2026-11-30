"use client";
// Las fotos de un producto: subir varias a la vez (eligiéndolas o soltándolas encima), ver cómo suben, ponerlas en orden,
// describirlas y quitarlas (desde «Editar», con confirmación). La primera es la portada: la que se ve en las listas y, más adelante, en la tienda.
import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent, type FormEvent } from "react";
import type { Foto, Variante } from "./catalogo";
import { Icono } from "./Icono";
import { avisar, Hoja } from "./Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "./pedir";
import { Alerta, Area, Seleccion, Tarjeta } from "./piezas";
import { ACEPTA, subirArchivo, TOPE } from "./subir";
import { useAccion } from "./usarAccion";

type Subiendo = { clave: string; nombre: string; parte: number };

export function Fotos({ tiendaId, productoId, fotos: iniciales, variantes, puedo }: { tiendaId: string; productoId: string; fotos: Foto[]; variantes: Variante[]; puedo: boolean }) {
  const router = useRouter();
  const [fotos, setFotos] = useState(iniciales);
  const [antes, setAntes] = useState(iniciales);
  if (antes !== iniciales) { setAntes(iniciales); setFotos(iniciales); }
  const [subiendo, setSubiendo] = useState<Subiendo[]>([]);
  const [fallos, setFallos] = useState<string[]>([]);
  const [encima, setEncima] = useState(false);
  const [describir, setDescribir] = useState<Foto | null>(null);
  const [quitar, setQuitar] = useState<Foto | null>(null);
  const elegir = useRef<HTMLInputElement>(null);
  const accion = useAccion();
  const raiz = `/stores/${tiendaId}/products/${productoId}/images`;

  async function subir(lista: File[]) {
    if (!lista.length) return;
    setFallos([]);
    const malos: string[] = [];
    let bien = 0;
    // De una en una: así el orden es el de la elección y no se satura una conexión lenta del móvil.
    for (const archivo of lista) {
      const clave = crypto.randomUUID();
      setSubiendo((s) => [...s, { clave, nombre: archivo.name, parte: 0 }]);
      const r = await subirArchivo(tiendaId, archivo, "image", (parte) => setSubiendo((s) => s.map((x) => (x.clave === clave ? { ...x, parte } : x))));
      if (r.ok) {
        const puesta = await pedir<{ images: Foto[] }>("POST", raiz, { assetId: r.datos.id });
        if (puesta.ok) { setFotos(puesta.datos.images); bien++; } else malos.push(textoDe(puesta.problema));
      } else malos.push(textoDe(r.problema));
      setSubiendo((s) => s.filter((x) => x.clave !== clave));
    }
    setFallos(malos);
    if (bien) { avisar(bien === 1 ? "Foto añadida" : `${bien} fotos añadidas`); router.refresh(); }
  }
  const alSoltar = (e: DragEvent) => { e.preventDefault(); setEncima(false); if (puedo) void subir([...e.dataTransfer.files]); };
  const mover = (i: number, paso: -1 | 1) => {
    const orden = fotos.map((f) => f.id);
    [orden[i], orden[i + paso]] = [orden[i + paso]!, orden[i]!];
    setFotos(orden.map((id) => fotos.find((f) => f.id === id)!));
    void accion.hacer(() => pedir<{ images: Foto[] }>("PUT", raiz + "/order", { imageIds: orden }), undefined, (d) => setFotos(d.images));
  };
  function guardarDescripcion(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!describir) return;
    const f = new FormData(e.currentTarget);
    const alt = String(f.get("alt") ?? "").trim();
    const cuerpo: Record<string, string | null> = { alt: alt || null };
    if (f.has("variantId")) cuerpo.variantId = String(f.get("variantId")) || null;
    void accion.hacer(() => pedir<{ images: Foto[] }>("PATCH", `${raiz}/${describir.id}`, cuerpo), "Foto guardada", (d) => { setFotos(d.images); setDescribir(null); });
  }
  /** Quita la foto del producto y, si ya no la usa ningún otro, la borra del almacén (si otro la usa, se queda). */
  async function quitarYBorrar(f: Foto) {
    const r = await pedir<{ images: Foto[] }>("DELETE", `${raiz}/${f.id}`);
    if (r.ok) await pedir("DELETE", `/stores/${tiendaId}/assets/${f.assetId}`);
    return r;
  }
  const varianteDe = (f: Foto) => (f.variantId ? variantes.find((v) => v.id === f.variantId)?.title : null);
  const problema: Problema | null = describir || quitar ? null : accion.problema;

  return (
    <Tarjeta titulo={`Fotos (${fotos.length})`} accion={puedo && (fotos.length > 0 || subiendo.length > 0) ? (
      <button type="button" className="btn" onClick={() => elegir.current?.click()} disabled={subiendo.length > 0}><Icono n="subir" />{subiendo.length ? "Subiendo…" : "Subir fotos"}</button>
    ) : undefined}>
      <input ref={elegir} type="file" accept={ACEPTA.image} multiple hidden aria-label="Elegir fotos" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; void subir(l); }} />
      <div className={encima ? "zona-fotos encima" : "zona-fotos"} onDragOver={(e) => { if (puedo) { e.preventDefault(); setEncima(true); } }} onDragLeave={() => setEncima(false)} onDrop={alSoltar}>
        {problema ? <Alerta>{textoDe(problema)}</Alerta> : null}
        {fallos.map((f) => <Alerta key={f}>{f}</Alerta>)}
        {fotos.length === 0 && subiendo.length === 0 ? (
          <div className="vacio compacto">
            <span className="ic-l" style={{ margin: "0 auto var(--e3)" }}><Icono n="foto" /></span>
            <b>Todavía no tiene fotos</b>
            <p>La primera será la portada del producto. JPEG, PNG, WebP, AVIF o GIF, hasta {TOPE.image.texto} cada una.{puedo ? " En el ordenador también puedes soltarlas aquí." : ""}</p>
            {puedo ? <button type="button" className="btn" onClick={() => elegir.current?.click()}><Icono n="subir" />Subir fotos</button> : null}
          </div>
        ) : (
          <ul className="fotos" aria-label="Fotos del producto">
            {fotos.map((f, i) => (
              <li key={f.id} className="foto">
                <div className="marco">
                  {/* eslint-disable-next-line @next/next/no-img-element -- la foto viene del almacén de ZOCO, con la sesión */}
                  <img src={f.url} alt={f.alt ?? ""} loading="lazy" width={f.width ?? undefined} height={f.height ?? undefined} />
                  {i === 0 ? <span className="sello">Portada</span> : null}
                </div>
                <p className={f.alt ? "alt" : "alt apagado"}>{f.alt ?? "Sin descripción"}{varianteDe(f) ? <span className="mini apagado"> · {varianteDe(f)}</span> : null}</p>
                {puedo ? (
                  <div className="acc-foto">
                    <button type="button" className="btn mini describir" onClick={() => { accion.limpiar(); setDescribir(f); }}><Icono n="editar" />Editar</button>
                    <button type="button" className="btn mini icono" aria-label="Poner antes" title="Poner antes" disabled={i === 0 || accion.ocupado} onClick={() => mover(i, -1)}><Icono n="izq" /></button>
                    <button type="button" className="btn mini icono" aria-label="Poner después" title="Poner después" disabled={i === fotos.length - 1 || accion.ocupado} onClick={() => mover(i, 1)}><Icono n="der" /></button>
                  </div>
                ) : null}
              </li>
            ))}
            {subiendo.map((s) => (
              <li key={s.clave} className="foto subiendo" aria-live="polite">
                <div className="marco"><Icono n="foto" /></div>
                <p className="alt">{s.nombre}</p>
                <div className="barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.parte * 100)} aria-label={`Subiendo ${s.nombre}`}><span style={{ width: `${Math.round(s.parte * 100)}%` }} /></div>
                <p className="mini apagado">{s.parte < 1 ? `Subiendo… ${Math.round(s.parte * 100)} %` : "Comprobando…"}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Hoja abierta={describir !== null} alCerrar={() => setDescribir(null)} titulo="Editar la foto" sub="Describe lo que se ve: lo leen los buscadores y las personas que no pueden verla.">
        {describir ? (
          <form onSubmit={guardarDescripcion} noValidate>
            {accion.problema && !errorDe(accion.problema, "alt") && !errorDe(accion.problema, "variantId") ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="vista-foto" src={describir.url} alt="" />
            <Area id="alt" etiqueta="Descripción" defaultValue={describir.alt ?? ""} error={errorDe(accion.problema, "alt")} maxLength={300} rows={3} placeholder="Por ejemplo: maillot rojo visto de frente" />
            {variantes.length > 1 ? (
              <Seleccion id="variantId" etiqueta="Variante que enseña" defaultValue={describir.variantId ?? ""} error={errorDe(accion.problema, "variantId")}
                opciones={[{ valor: "", nombre: "Todas" }, ...variantes.map((v) => ({ valor: v.id, nombre: v.title }))]} ayuda="Al elegir esa variante en la tienda, se enseñará esta foto." />
            ) : null}
            <div className="pie">
              <button type="button" className="btn" onClick={() => setDescribir(null)}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={accion.ocupado}>{accion.ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
            <div className="acciones sueltas" style={{ marginTop: "var(--e3)", justifyContent: "flex-end" }}>
              <button type="button" className="discreto" onClick={() => { const f = describir; setDescribir(null); accion.limpiar(); setQuitar(f); }}>Quitar esta foto</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={quitar !== null} alCerrar={() => setQuitar(null)} titulo="¿Quitar esta foto del producto?" sub="Se quita de este producto y se borra, salvo que la use otro producto.">
        {accion.problema && quitar ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={() => setQuitar(null)}>Cancelar</button>
          <button type="button" className="btn principal" disabled={accion.ocupado} onClick={() => quitar && void accion.hacer(() => quitarYBorrar(quitar), "Foto quitada", (d) => { setFotos(d.images); setQuitar(null); })}>
            {accion.ocupado ? "Quitando…" : "Quitar"}</button>
        </div>
      </Hoja>
    </Tarjeta>
  );
}
