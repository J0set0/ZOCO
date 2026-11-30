"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { Icono } from "../../../../componentes/Icono";
import { avisar, Hoja } from "../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "../../../../componentes/pedir";
import { GRUPOS_DE_PERMISOS } from "../../../../componentes/permisos";
import { Alerta, Campo, Casillas, Fila, Pildora, Tarjeta } from "../../../../componentes/piezas";
import type { Rol } from "../personas/Personas";

type Abierta = { tipo: "nuevo" } | { tipo: "ver"; rol: Rol } | { tipo: "cambiar"; rol: Rol } | { tipo: "borrar"; rol: Rol } | null;

export function Roles({ roles, permisos, misPermisos }: { roles: Rol[]; permisos: { key: string; description: string }[]; misPermisos: string[] }) {
  const router = useRouter();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);
  const cerrar = useCallback(() => { setHoja(null); setProblema(null); }, []);
  const puedoAdministrar = misPermisos.includes("organizacion.administrar");
  const descripcion = (clave: string) => permisos.find((p) => p.key === clave)?.description ?? clave;

  async function guardar(e: FormEvent<HTMLFormElement>, rol: Rol | null) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const cuerpo = { name: f.get("name"), permissions: f.getAll("permissions") };
    setOcupado(true); setProblema(null);
    const r = rol ? await pedir("PATCH", "/roles/" + rol.id, cuerpo) : await pedir("POST", "/roles", cuerpo);
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    cerrar(); avisar(rol ? "Rol cambiado" : "Rol creado"); router.refresh();
  }
  async function borrar(rol: Rol) {
    setOcupado(true); setProblema(null);
    const r = await pedir("DELETE", "/roles/" + rol.id);
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return; }
    cerrar(); avisar("Rol borrado"); router.refresh();
  }

  const general = problema ? textoDe(problema) : "";
  const formulario = (rol: Rol | null) => (
    <form onSubmit={(e) => guardar(e, rol)} noValidate>
      {general ? <Alerta>{general}</Alerta> : null}
      <Campo id="name" etiqueta="Nombre del rol" error={errorDe(problema, "name")} defaultValue={rol?.name} placeholder="Por ejemplo: Almacén" autoComplete="off" required />
      <div className="hoja-larga">
        {GRUPOS_DE_PERMISOS.map((g) => (
          <Casillas key={g.nombre} nombre="permissions" etiqueta={g.nombre} marcadas={rol?.permissions}
            opciones={g.claves.filter((c) => permisos.some((p) => p.key === c)).map((c) => ({ valor: c, nombre: descripcion(c), fija: !misPermisos.includes(c) }))} />
        ))}
      </div>
      {errorDe(problema, "permissions") ? <Alerta>{errorDe(problema, "permissions")}</Alerta> : null}
      <div className="pie">
        <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
        <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : rol ? "Guardar" : "Crear el rol"}</button>
      </div>
    </form>
  );

  return (
    <Tarjeta titulo={`Roles (${roles.length})`} accion={puedoAdministrar ? <button type="button" className="btn principal" onClick={() => setHoja({ tipo: "nuevo" })}><Icono n="mas" />Crear rol</button> : undefined}>
      <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Un rol decide qué puede ver y hacer cada persona. Los tres de sistema no se pueden cambiar; puedes crear los tuyos.</p>
      <ul className="lista">
        {roles.map((r) => (
          <Fila key={r.id} larga titulo={r.name}
            detalle={<>{r.permissions.length} {r.permissions.length === 1 ? "permiso" : "permisos"} · {r.members} {r.members === 1 ? "persona" : "personas"}<span className="extra"><Pildora tono={r.system ? "" : "acento"}>{r.system ? "De sistema" : "Propio"}</Pildora></span></>}
            derecha={
              <span className="acc-f">
                <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "ver", rol: r })}>Ver permisos</button>
                {!r.system && puedoAdministrar ? <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "cambiar", rol: r })}>Cambiar</button> : null}
                {!r.system && puedoAdministrar ? <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "borrar", rol: r })}>Borrar</button> : null}
              </span>} />
        ))}
      </ul>

      <Hoja abierta={hoja?.tipo === "nuevo"} alCerrar={cerrar} titulo="Crear un rol" sub="Marca lo que podrán hacer las personas con este rol. Solo puedes dar permisos que tú tengas.">
        {hoja?.tipo === "nuevo" ? formulario(null) : null}
      </Hoja>
      <Hoja abierta={hoja?.tipo === "cambiar"} alCerrar={cerrar} titulo="Cambiar el rol" sub="Los cambios se aplican en el acto a todas las personas que lo tienen.">
        {hoja?.tipo === "cambiar" ? formulario(hoja.rol) : null}
      </Hoja>
      <Hoja abierta={hoja?.tipo === "ver"} alCerrar={cerrar} titulo={hoja?.tipo === "ver" ? hoja.rol.name : ""} sub="Lo que puede hacer quien tiene este rol.">
        {hoja?.tipo === "ver" ? (
          <>
            <div className="hoja-larga">
              {hoja.rol.permissions.length === 0 ? <p className="apagado">Este rol no tiene ningún permiso.</p> : (
                <ul className="lista plana">{hoja.rol.permissions.map((p) => <Fila key={p} plana titulo={descripcion(p)} />)}</ul>
              )}
            </div>
            <div className="pie"><button type="button" className="btn" onClick={cerrar}>Cerrar</button></div>
          </>
        ) : null}
      </Hoja>
      <Hoja abierta={hoja?.tipo === "borrar"} alCerrar={cerrar} titulo="¿Borrar este rol?" sub={hoja?.tipo === "borrar" ? `«${hoja.rol.name}» dejará de existir. Solo se puede borrar si nadie lo tiene.` : undefined}>
        {hoja?.tipo === "borrar" ? (
          <>
            {general ? <Alerta>{general}</Alerta> : null}
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="button" className="btn principal" onClick={() => borrar(hoja.rol)} disabled={ocupado}>{ocupado ? "Borrando…" : "Borrar"}</button>
            </div>
          </>
        ) : null}
      </Hoja>
    </Tarjeta>
  );
}
