"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Icono } from "../../../../../componentes/Icono";
import { avisar, Hoja } from "../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "../../../../../componentes/pedir";
import { Alerta, Area, Pildora, Tarjeta, Vacio, type Tono } from "../../../../../componentes/piezas";
import type { Tienda } from "../../../../../componentes/tiendas";

type Estado = "missing" | "proposed" | "reviewed" | "stale";
interface Cuenta { total: number; reviewed: number; proposed: number; missing: number; stale: number }
export interface Grupo extends Cuenta { group: string }
export interface Idioma extends Cuenta { language: string; name: string; isDefault: boolean; groups: Grupo[] }
export interface Resumen { defaultLanguage: string; defaultLanguageName: string; ai: { connected: boolean; model: string | null }; languages: Idioma[] }
export interface Texto { key: string; group: string; of: string; what: string; source: string; value: string | null; state: Estado; isMachine: boolean; builtIn?: boolean }
export interface Lista { data: Texto[]; nextCursor: string | null; total: number }

const GRUPOS: Record<string, { nombre: string; que: string }> = {
  productos: { nombre: "Productos", que: "Títulos, descripciones y variantes" },
  categorias: { nombre: "Categorías", que: "Nombres y descripciones" },
  opciones: { nombre: "Opciones", que: "Tallas, colores y sus valores" },
  menus: { nombre: "Menús", que: "Los enlaces de la cabecera y del pie" },
  paginas: { nombre: "Páginas", que: "Lo que dicen tus páginas publicadas" },
  portada: { nombre: "Portada y tema", que: "Los textos de la portada y de los buscadores" },
  compra: { nombre: "Envíos y pagos", que: "Los nombres de las formas de envío y de pago" },
  fijos: { nombre: "Botones y avisos de la tienda", que: "«Añadir a la cesta», «Tu pedido»… Iguales en todas las tiendas" },
  correos: { nombre: "Correos a quien compra", que: "El del pedido, el del pago, el del paquete y el del código" },
};
const ESTADOS: Record<Estado, { nombre: string; tono: Tono }> = {
  reviewed: { nombre: "Revisado", tono: "bien" }, proposed: { nombre: "Por revisar", tono: "aviso" },
  missing: { nombre: "Sin traducir", tono: "" }, stale: { nombre: "Por actualizar", tono: "error" },
};
const FILTROS: { clave: "" | Estado; nombre: string }[] = [{ clave: "", nombre: "Todos" }, { clave: "missing", nombre: "Sin traducir" }, { clave: "proposed", nombre: "Por revisar" }, { clave: "stale", nombre: "Por actualizar" }, { clave: "reviewed", nombre: "Revisados" }];
const cuantos = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n.toLocaleString("es-ES")} ${varios}`);
const porCiento = (c: Cuenta) => (c.total ? Math.round((c.reviewed / c.total) * 100) : 100);

/** Lo que queda por hacer en un idioma o en un grupo, en píldoras. Si no queda nada, lo dice. */
function Pendiente({ c }: { c: Cuenta }) {
  if (!c.proposed && !c.missing && !c.stale) return <Pildora tono="bien" punto>Todo traducido</Pildora>;
  return (
    <>
      {c.proposed ? <Pildora tono="aviso" punto>{cuantos(c.proposed, "por revisar", "por revisar")}</Pildora> : null}
      {c.missing ? <Pildora punto>{cuantos(c.missing, "sin traducir", "sin traducir")}</Pildora> : null}
      {c.stale ? <Pildora tono="error" punto>{cuantos(c.stale, "por actualizar", "por actualizar")}</Pildora> : null}
    </>
  );
}

/** Las traducciones de una tienda: en cada idioma, qué hay traducido y qué falta; la IA propone y quien lleva la tienda revisa. */
export function Traducciones({ tienda: t, resumen, idioma, grupo, estado, q, lista, puedo }: { tienda: Tienda; resumen: Resumen | null; idioma: Idioma | null; grupo: Grupo | null; estado: string; q: string; lista: Lista | null; puedo: boolean }) {
  const router = useRouter();
  const raiz = `/tiendas/${t.id}/traducciones`;
  const [textos, setTextos] = useState<Texto[]>(lista?.data ?? []);
  const [sigue, setSigue] = useState<string | null>(lista?.nextCursor ?? null);
  const [ocupado, setOcupado] = useState<string | null>(null); // la clave del texto (o «grupo») con el que se está haciendo algo
  const [problema, setProblema] = useState<Problema | null>(null);
  const [editando, setEditando] = useState<Texto | null>(null);
  const [quitando, setQuitando] = useState<Texto | null>(null);
  const [alGuardar, setAlGuardar] = useState<Problema | null>(null);
  const [avance, setAvance] = useState<string | null>(null);

  if (!resumen) return <Alerta>No se han podido leer las traducciones. Vuelve a cargar la página.</Alerta>;
  if (!idioma) {
    return (
      <Tarjeta titulo="Traducciones">
        <Vacio titulo="La tienda está en un solo idioma" icono="mundo" accion={<Link className="btn principal" href={`/tiendas/${t.id}`}><Icono n="mundo" />Añadir idiomas</Link>}>
          {`Ahora mismo solo está en ${resumen.defaultLanguageName.toLowerCase()}. Añade otro idioma en «General» y aquí podrás traducir sus textos: la IA propone y tú revisas.`}
        </Vacio>
      </Tarjeta>
    );
  }
  const ia = resumen.ai.connected, donde = `/stores/${t.id}/translations/${idioma.language}`;
  const con = (extra: Record<string, string>) => `${raiz}?${new URLSearchParams({ idioma: idioma.language, ...extra }).toString()}`;

  /** Vuelve a leer los textos que hay a la vista (los mismos, con lo que haya cambiado) y las cifras de arriba. */
  async function releer(): Promise<void> {
    if (!grupo) { router.refresh(); return; }
    const juntos: Texto[] = [];
    let cursor = "";
    for (;;) {
      const consulta: Record<string, string> = { group: grupo.group, limit: "100", ...(estado ? { state: estado } : {}), ...(q ? { q } : {}), ...(cursor ? { cursor } : {}) };
      const r = await pedir<Lista>("GET", `${donde}?${new URLSearchParams(consulta).toString()}`);
      if (!r.ok) break;
      juntos.push(...r.datos.data); cursor = r.datos.nextCursor ?? "";
      if (!cursor || juntos.length >= textos.length) break;
    }
    setTextos(juntos); setSigue(cursor || null);
    router.refresh();
  }
  async function hacer(clave: string, peticion: () => ReturnType<typeof pedir>, aviso: string): Promise<boolean> {
    setOcupado(clave); setProblema(null);
    const r = await peticion();
    setOcupado(null);
    if (!r.ok) { setProblema(r.problema); return false; }
    avisar(aviso);
    await releer();
    return true;
  }
  const aprobar = (x: Texto) => void hacer(x.key, () => pedir("POST", `${donde}/review`, { keys: [x.key] }), "Traducción dada por buena");
  const proponer = (x: Texto) => void hacer(x.key, () => pedir("POST", `${donde}/propose`, { keys: [x.key] }), "La IA ha propuesto una traducción");
  const aprobarTodas = () => grupo && void hacer("grupo", () => pedir("POST", `${donde}/review`, { group: grupo.group }), "Propuestas dadas por buenas");
  const quitar = async () => { if (quitando && (await hacer(quitando.key, () => pedir("POST", `${donde}/remove`, { keys: [quitando.key] }), "Traducción quitada"))) setQuitando(null); };

  /** La IA propone lo que falta en el grupo, por tandas, hasta que no quede nada (o hasta que una tanda no avance). */
  async function proponerTodo() {
    if (!grupo) return;
    setOcupado("grupo"); setProblema(null);
    let hechas = 0, quedan = grupo.missing + grupo.stale;
    for (let vuelta = 0; vuelta < 50 && quedan > 0; vuelta++) {
      setAvance(`La IA está traduciendo… quedan ${quedan.toLocaleString("es-ES")}`);
      const r = await pedir<{ proposed: number; failed: number; remaining: number }>("POST", `${donde}/propose`, { group: grupo.group });
      if (!r.ok) { setProblema(r.problema); break; }
      hechas += r.datos.proposed; quedan = r.datos.remaining;
      if (!r.datos.proposed) break;
    }
    setAvance(null); setOcupado(null);
    if (hechas) avisar(`La IA ha propuesto ${cuantos(hechas, "traducción", "traducciones")}. Revísalas antes de darlas por buenas.`);
    await releer();
  }
  async function verMas() {
    if (!grupo || !sigue) return;
    setOcupado("mas");
    const r = await pedir<Lista>("GET", `${donde}?${new URLSearchParams({ group: grupo.group, limit: "40", cursor: sigue, ...(estado ? { state: estado } : {}), ...(q ? { q } : {}) }).toString()}`);
    setOcupado(null);
    if (r.ok) { setTextos((antes) => [...antes, ...r.datos.data]); setSigue(r.datos.nextCursor); } else setProblema(r.problema);
  }
  async function guardar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!editando) return;
    const value = String(new FormData(ev.currentTarget).get("traduccion") ?? "");
    setOcupado(editando.key); setAlGuardar(null);
    const r = await pedir("PUT", donde, { key: editando.key, value });
    setOcupado(null);
    if (!r.ok) { setAlGuardar(r.problema); return; }
    avisar("Traducción guardada");
    setEditando(null);
    await releer();
  }

  return (
    <>
      {!ia ? <Alerta tono="info">La IA no está conectada, así que no puede proponer traducciones. Puedes escribirlas a mano; para conectarla, quien instaló ZOCO tiene que poner su clave de Anthropic en el servidor.</Alerta> : null}
      {problema ? <Alerta>{textoDe(problema) || problema.errors?.[0]?.message}</Alerta> : null}

      <Tarjeta titulo="Traducciones">
        <nav className="pestanas" aria-label="Idiomas de la tienda">
          {resumen.languages.map((l) => <Link prefetch={false} key={l.language} href={`${raiz}?idioma=${l.language}`} aria-current={l.language === idioma.language ? "page" : undefined}>{l.name}</Link>)}
        </nav>
        <p className="apagado" style={{ margin: "0 0 var(--e3)" }}>
          {idioma.isDefault
            ? `El ${idioma.name.toLowerCase()} es el idioma principal de la tienda. Lo que has escrito tú ya está en él; aquí se traducen los botones, avisos y correos, que vienen en español.`
            : `Lo que se ve en ${idioma.name.toLowerCase()} es solo lo revisado. Lo que falte se ve en ${resumen.defaultLanguageName.toLowerCase()}.`}
        </p>
        <div className="avance-trad">
          <div className="barra" role="img" aria-label={`${porCiento(idioma)} % traducido`}><span style={{ width: `${porCiento(idioma)}%` }} /></div>
          <b>{porCiento(idioma)} %</b>
        </div>
        <div className="pildoras" style={{ marginTop: "var(--e3)" }}>
          <span className="apagado mini">{`${idioma.reviewed.toLocaleString("es-ES")} de ${cuantos(idioma.total, "texto", "textos")}`}</span>
          <Pendiente c={idioma} />
        </div>
      </Tarjeta>

      {!grupo ? (
        <Tarjeta titulo="Qué traducir">
          <ul className="lista plana enlaces">
            {idioma.groups.map((g) => (
              <li key={g.group}>
                <Link prefetch={false} className="fila plana larga" href={con({ grupo: g.group })}>
                  <span className="txt"><b>{GRUPOS[g.group]?.nombre ?? g.group}</b><span>{GRUPOS[g.group]?.que ?? ""}</span>
                    <span className="extra"><span className="apagado mini">{`${g.reviewed.toLocaleString("es-ES")} de ${g.total.toLocaleString("es-ES")}`}</span><Pendiente c={g} /></span></span>
                  <Icono n="chev" />
                </Link>
              </li>
            ))}
          </ul>
        </Tarjeta>
      ) : (
        <Tarjeta titulo={GRUPOS[grupo.group]?.nombre ?? grupo.group} accion={<Link prefetch={false} className="btn mini" href={con({})}><Icono n="izq" />Todos los grupos</Link>}>
          {puedo && (grupo.missing + grupo.stale > 0 || grupo.proposed > 0) ? (
            <div className="barra-f">
              {ia && grupo.missing + grupo.stale > 0 ? <button type="button" className="btn principal" onClick={() => void proponerTodo()} disabled={ocupado !== null}><Icono n="ia" />{avance ?? `Traducir con IA lo que falta (${(grupo.missing + grupo.stale).toLocaleString("es-ES")})`}</button> : null}
              {grupo.proposed > 0 ? <button type="button" className="btn" onClick={aprobarTodas} disabled={ocupado !== null}><Icono n="ok" />{`Dar por buenas las ${grupo.proposed.toLocaleString("es-ES")} por revisar`}</button> : null}
            </div>
          ) : null}
          <nav className="pestanas" aria-label="Qué textos ver">
            {FILTROS.map((f) => <Link prefetch={false} key={f.clave} href={con({ grupo: grupo.group, ...(f.clave ? { estado: f.clave } : {}) })} aria-current={f.clave === estado && !q ? "page" : undefined}>{f.nombre}{f.clave ? ` (${grupo[f.clave].toLocaleString("es-ES")})` : ""}</Link>)}
          </nav>
          <form className="barra-f" action={raiz} role="search">
            <input type="hidden" name="idioma" value={idioma.language} /><input type="hidden" name="grupo" value={grupo.group} />
            {estado ? <input type="hidden" name="estado" value={estado} /> : null}
            <div className="buscador"><Icono n="buscar" /><input type="search" name="q" defaultValue={q} placeholder="Buscar un texto" aria-label="Buscar un texto" maxLength={100} /></div>
            <button type="submit" className="btn">Buscar</button>
          </form>

          {textos.length === 0 ? (
            <Vacio titulo={q ? "No hay ningún texto así" : estado ? "Aquí no hay nada" : "No hay textos en este grupo"} icono="ok">
              {q ? `Ningún texto de este grupo dice «${q}».` : estado ? "Ningún texto de este grupo está en ese estado ahora mismo." : "Cuando la tienda tenga textos de este grupo, aparecerán aquí."}
            </Vacio>
          ) : (
            <ul className="traducciones">
              {textos.map((x) => (
                <li key={x.key} className="traduccion">
                  <div className="cab-trad">
                    <span className="de-trad"><b>{x.of}</b><span className="apagado"> · {x.what}</span></span>
                    <Pildora tono={ESTADOS[x.state].tono} punto>{ESTADOS[x.state].nombre}</Pildora>
                  </div>
                  <p className="original">{x.source}</p>
                  {x.value !== null ? <p className="traducido" lang={idioma.language}>{x.value}</p> : <p className="traducido sin">Sin traducir todavía</p>}
                  {x.builtIn ? <p className="apagado mini" style={{ margin: 0 }}>Es el inglés que trae ZOCO de serie. Si lo cambias, se usa el tuyo.</p>
                    : x.state === "stale" ? <p className="apagado mini" style={{ margin: 0 }}>El original ha cambiado desde que se tradujo: mientras no se actualice, en la tienda se ve el original.</p>
                    : x.state === "proposed" ? <p className="apagado mini" style={{ margin: 0 }}>Lo ha propuesto la IA. No se ve en la tienda hasta que lo des por bueno.</p> : null}
                  {puedo ? (
                    <div className="acc-trad">
                      {x.state === "proposed" ? <button type="button" className="btn mini" onClick={() => aprobar(x)} disabled={ocupado !== null}><Icono n="ok" />Dar por buena</button> : null}
                      <button type="button" className="btn mini" onClick={() => { setAlGuardar(null); setEditando(x); }} disabled={ocupado !== null}><Icono n="editar" />{x.value !== null ? "Corregir" : "Escribir"}</button>
                      {ia && x.state !== "reviewed" ? <button type="button" className="btn mini" onClick={() => proponer(x)} disabled={ocupado !== null}><Icono n="ia" />{ocupado === x.key ? "Traduciendo…" : x.state === "proposed" ? "Otra propuesta" : "Traducir con IA"}</button> : null}
                      {x.value !== null && !x.builtIn ? <button type="button" className="discreto" onClick={() => { setProblema(null); setQuitando(x); }} disabled={ocupado !== null}>Quitar</button> : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {sigue ? <div style={{ marginTop: "var(--e4)", textAlign: "center" }}><button type="button" className="btn" onClick={() => void verMas()} disabled={ocupado !== null}>{ocupado === "mas" ? "Cargando…" : "Ver más"}</button></div> : null}
        </Tarjeta>
      )}

      <Hoja abierta={editando !== null} alCerrar={() => setEditando(null)} titulo={`Traducción al ${idioma.name.toLowerCase()}`} sub={editando ? `${editando.of} · ${editando.what}` : undefined}>
        {editando ? (
          <form onSubmit={(ev) => void guardar(ev)} noValidate key={editando.key}>
            {alGuardar && !alGuardar.errors?.length ? <Alerta>{textoDe(alGuardar)}</Alerta> : null}
            <div className="campo"><span className="etq-trad">Original</span><p className="original caja">{editando.source}</p></div>
            <Area id="traduccion" etiqueta={`En ${idioma.name.toLowerCase()}`} defaultValue={editando.value ?? ""} rows={Math.min(12, Math.max(3, Math.ceil(editando.source.length / 45)))} lang={idioma.language} maxLength={20000}
              error={errorDe(alGuardar, "value")} ayuda="Al guardarla queda revisada: es lo que se verá en la tienda." />
            <div className="pie">
              <button type="button" className="btn" onClick={() => setEditando(null)}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado !== null}>{ocupado === editando.key ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>
      <Hoja abierta={quitando !== null} alCerrar={() => setQuitando(null)} titulo="¿Quitar esta traducción?" sub={`Ese texto volverá a verse en ${idioma.isDefault ? "español" : resumen.defaultLanguageName.toLowerCase()} hasta que se traduzca otra vez.`}>
        {problema ? <Alerta>{textoDe(problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={() => setQuitando(null)}>Cancelar</button>
          <button type="button" className="btn principal" onClick={() => void quitar()} disabled={ocupado !== null}>{ocupado ? "Quitando…" : "Quitar"}</button>
        </div>
      </Hoja>
    </>
  );
}
