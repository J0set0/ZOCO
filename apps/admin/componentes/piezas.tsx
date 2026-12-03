// ZOCO · Piezas comunes del panel. Las pantallas se montan solo con estas piezas.
import type { ReactNode } from "react";
import { Icono } from "./Icono";

// Los campos de formulario llevan estado propio (el error se quita al corregir) y viven en su archivo.
export { Area, Campo, Seleccion } from "./campos";

export type Tono = "bien" | "aviso" | "error" | "info" | "acento" | "";

/** Cabecera de pantalla: título, subtítulo opcional y acciones a la derecha. */
export function Cabecera({ titulo, sub, children }: { titulo: ReactNode; sub?: string; children?: ReactNode }) {
  return (
    <div className="cabecera">
      <div className="tit">
        <div className="marca solo-movil" style={{ marginBottom: 10 }}>
          <i>Z</i>ZOCO
        </div>
        <h1>{titulo}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
      {children ? <div className="acc">{children}</div> : null}
    </div>
  );
}

/** Píldora de estado: siempre con texto, nunca solo color. */
export function Pildora({ tono = "", punto = false, children }: { tono?: Tono; punto?: boolean; children: ReactNode }) {
  return <span className={["pildora", tono, punto ? "punto" : ""].filter(Boolean).join(" ")}>{children}</span>;
}

export function Tarjeta({ titulo, accion, children, estilo }: { titulo?: ReactNode; accion?: ReactNode; children: ReactNode; estilo?: React.CSSProperties }) {
  return (
    <section className="tarjeta" style={estilo}>
      {titulo ? (
        <header>
          <h2>{titulo}</h2>
          {accion}
        </header>
      ) : null}
      {children}
    </section>
  );
}

/** Tarjeta de cifra: icono, etiqueta, valor y, si la hay, su variación. */
export function Cifra({ icono, etiqueta, valor, nota, sube, baja }: { icono: string; etiqueta: string; valor: string; nota?: string; sube?: string; baja?: string }) {
  return (
    <div className="tarjeta cifra">
      <span className="ic">
        <Icono n={icono} />
      </span>
      <div>
        <div className="et">{etiqueta}</div>
        <div className="val">
          <b className="num">{valor}</b>
          {sube ? <span className="sube">↑ {sube}</span> : null}
          {baja ? <span className="baja">↓ {baja}</span> : null}
          {nota ? <span className="apagado">{nota}</span> : null}
        </div>
      </div>
    </div>
  );
}

/** Estado vacío: dice qué aparecerá y, si se puede, ofrece el botón para crear lo primero. */
export function Vacio({ titulo, children, accion, icono }: { titulo: string; children: ReactNode; accion?: ReactNode; icono?: string }) {
  return (
    <div className="vacio">
      {icono ? (
        <span className="ic-l" style={{ margin: "0 auto var(--e3)" }}>
          <Icono n={icono} />
        </span>
      ) : null}
      <b>{titulo}</b>
      {children}
      {accion ? <div>{accion}</div> : null}
    </div>
  );
}

/** Fila de lista con texto principal, texto secundario y algo a la derecha. */
export function Fila({ titulo, detalle, icono, derecha, plana = false, larga = false }: { titulo: ReactNode; detalle?: ReactNode; icono?: ReactNode; derecha?: ReactNode; plana?: boolean; larga?: boolean }) {
  return (
    <li className={["fila", plana ? "plana" : "", larga ? "larga" : ""].filter(Boolean).join(" ")}>
      {icono}
      <div className="txt">
        <b>{titulo}</b>
        {detalle ? <span>{detalle}</span> : null}
      </div>
      {derecha}
    </li>
  );
}

/** Una comprobación de una lista de requisitos: marca de hecho o pendiente, qué es y lo que hay o lo que falta. Va dentro de <ul className="lista plana">. */
export function Comprobacion({ hecho, titulo, detalle }: { hecho: boolean; titulo: string; detalle: string }) {
  return (
    <li className="fila plana larga comprobacion">
      <span className={`marca-req ${hecho ? "bien" : "aviso"}`}><Icono n={hecho ? "ok" : "aviso"} /></span>
      <div className="txt">
        <b>{titulo}</b>
        <span><span className="oculto">{hecho ? "Hecho: " : "Pendiente: "}</span>{detalle}</span>
      </div>
    </li>
  );
}

/** Mensaje destacado dentro de una pantalla: un error del formulario, un aviso o una confirmación. */
export function Alerta({ tono = "error", children }: { tono?: "error" | "aviso" | "bien" | "info"; children: ReactNode }) {
  return (
    <div className={`alerta ${tono}`} role={tono === "error" ? "alert" : "status"}>
      <Icono n={tono === "bien" ? "ok" : tono === "info" ? "info" : "aviso"} />
      <div>{children}</div>
    </div>
  );
}

/** Grupo de casillas para marcar varias opciones, cada una con su explicación. */
export function Casillas({ nombre, etiqueta, opciones, marcadas, error, compactas = false }: { nombre: string; etiqueta: string; opciones: { valor: string; nombre: string; detalle?: string; fija?: boolean }[]; marcadas?: string[]; error?: string; compactas?: boolean }) {
  return (
    <fieldset className={compactas ? "casillas compactas" : "casillas"}>
      <legend>{etiqueta}</legend>
      {opciones.map((o) => (
        <label key={o.valor} className="casilla">
          <input type="checkbox" name={nombre} value={o.valor} defaultChecked={marcadas?.includes(o.valor)} disabled={o.fija} />
          <span><b>{o.nombre}</b>{o.detalle ? <small>{o.detalle}</small> : null}</span>
        </label>
      ))}
      {error ? <div className="err" role="alert">{error}</div> : null}
    </fieldset>
  );
}

/** Lo que ve quien abre por su dirección una pantalla para la que no tiene permiso. */
export function SinPermiso() {
  return (
    <section className="tarjeta">
      <Vacio titulo="No tienes permiso para ver esto" icono="candado">Pide a quien administra la organización que te lo dé.</Vacio>
    </section>
  );
}
