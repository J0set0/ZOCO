"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { aFecha, aFechaYHora } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { avisar, Hoja } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "../../../../componentes/pedir";
import { GRUPOS_DE_PERMISOS } from "../../../../componentes/permisos";
import { Alerta, Campo, Casillas, Fila, Pildora, Tarjeta, Vacio } from "../../../../componentes/piezas";

export interface Clave { id: string; name: string; keyPrefix: string; scopes: string[]; createdAt: string; lastUsedAt: string | null; expiresAt: string | null; revokedAt: string | null; createdBy: { name: string } | null }
type Abierta = { tipo: "nueva" } | { tipo: "creada"; clave: string; nombre: string } | { tipo: "anular"; clave: Clave } | null;

export function Claves({ claves, permisos, misPermisos }: { claves: Clave[]; permisos: { key: string; description: string }[]; misPermisos: string[] }) {
  const router = useRouter();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);
  const cerrar = useCallback(() => { setHoja(null); setProblema(null); }, []);
  const descripcion = (clave: string) => permisos.find((p) => p.key === clave)?.description ?? clave;

  async function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setOcupado(true); setProblema(null);
    const r = await pedir<{ key: string; name: string }>("POST", "/api-keys", { name: f.get("name"), scopes: f.getAll("scopes") });
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    setHoja({ tipo: "creada", clave: r.datos.key, nombre: r.datos.name }); router.refresh();
  }
  async function anular(c: Clave) {
    setOcupado(true); setProblema(null);
    const r = await pedir("DELETE", "/api-keys/" + c.id);
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    cerrar(); avisar("Clave anulada"); router.refresh();
  }
  async function copiar(texto: string) {
    try { await navigator.clipboard.writeText(texto); avisar("Clave copiada"); } catch { avisar("No se ha podido copiar: selecciónala a mano"); }
  }
  const estado = (c: Clave) => c.revokedAt ? <Pildora tono="error">Anulada</Pildora> : c.expiresAt && new Date(c.expiresAt) < new Date() ? <Pildora tono="aviso">Caducada</Pildora> : <Pildora tono="bien">Activa</Pildora>;

  const general = problema ? textoDe(problema) : "";
  return (
    <Tarjeta titulo={`Claves de la API (${claves.length})`} accion={<button type="button" className="btn principal" onClick={() => setHoja({ tipo: "nueva" })}><Icono n="mas" />Crear clave</button>}>
      <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Una clave deja que otro programa (el del almacén, una hoja de cálculo, tu web) trabaje con ZOCO sin tu contraseña, y solo con los permisos que le des.</p>
      {claves.length === 0 ? (
        <Vacio titulo="Aún no hay claves" icono="candado">Crea una cuando quieras conectar otro programa.</Vacio>
      ) : (
        <ul className="lista">
          {claves.map((c) => (
            <Fila key={c.id} larga titulo={c.name}
              detalle={<>{c.keyPrefix}… · {c.scopes.length} {c.scopes.length === 1 ? "permiso" : "permisos"} · {c.lastUsedAt ? `usada por última vez el ${aFechaYHora(c.lastUsedAt)}` : "sin usar todavía"} · creada el {aFecha(c.createdAt)}{c.createdBy ? ` por ${c.createdBy.name}` : ""}<span className="extra">{estado(c)}</span></>}
              derecha={c.revokedAt ? undefined : <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "anular", clave: c })}>Anular</button>} />
          ))}
        </ul>
      )}

      <Hoja abierta={hoja?.tipo === "nueva"} alCerrar={cerrar} titulo="Crear una clave" sub="Dale un nombre para reconocerla y marca solo lo que ese programa necesita.">
        <form onSubmit={crear} noValidate>
          {general ? <Alerta>{general}</Alerta> : null}
          <Campo id="name" etiqueta="Nombre" error={errorDe(problema, "name")} placeholder="Por ejemplo: Programa del almacén" autoComplete="off" required />
          <div className="hoja-larga">
            {GRUPOS_DE_PERMISOS.map((g) => (
              <Casillas key={g.nombre} nombre="scopes" etiqueta={g.nombre}
                opciones={g.claves.filter((c) => misPermisos.includes(c) && permisos.some((p) => p.key === c)).map((c) => ({ valor: c, nombre: descripcion(c) }))} />
            ))}
          </div>
          {errorDe(problema, "scopes") ? <Alerta>{errorDe(problema, "scopes")}</Alerta> : null}
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Creando…" : "Crear la clave"}</button>
          </div>
        </form>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "creada"} alCerrar={cerrar} titulo="Clave creada" sub={hoja?.tipo === "creada" ? hoja.nombre : undefined}>
        {hoja?.tipo === "creada" ? (
          <>
            <Alerta tono="aviso">Cópiala ahora y guárdala en un sitio seguro. Es la única vez que se enseña: si la pierdes, habrá que crear otra.</Alerta>
            <p className="copiable">{hoja.clave}</p>
            <div className="pie">
              <button type="button" className="btn" onClick={() => copiar(hoja.clave)}><Icono n="copiar" />Copiar la clave</button>
              <button type="button" className="btn principal" onClick={cerrar}>Ya la he guardado</button>
            </div>
          </>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "anular"} alCerrar={cerrar} titulo="¿Anular esta clave?" sub={hoja?.tipo === "anular" ? `El programa que use «${hoja.clave.name}» dejará de funcionar en el acto. No se puede deshacer.` : undefined}>
        {hoja?.tipo === "anular" ? (
          <>
            {general ? <Alerta>{general}</Alerta> : null}
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="button" className="btn principal" onClick={() => anular(hoja.clave)} disabled={ocupado}>{ocupado ? "Anulando…" : "Anular"}</button>
            </div>
          </>
        ) : null}
      </Hoja>
    </Tarjeta>
  );
}
