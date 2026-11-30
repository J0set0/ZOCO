"use client";

import { useState } from "react";

/** Interruptor accesible. Avisa del cambio con «alCambiar». */
export function Interruptor({ nombre, inicial = false, alCambiar }: { nombre: string; inicial?: boolean; alCambiar?: (activo: boolean) => void }) {
  const [activo, setActivo] = useState(inicial);
  return (
    <button
      type="button"
      className="interruptor"
      role="switch"
      aria-checked={activo}
      aria-label={nombre}
      onClick={() => {
        setActivo(!activo);
        alCambiar?.(!activo);
      }}
    />
  );
}

/** Pestañas subrayadas. Enseña el contenido de la pestaña elegida. */
export function Pestanas({ pestanas }: { pestanas: { clave: string; nombre: string; contenido: React.ReactNode }[] }) {
  const [clave, setClave] = useState(pestanas[0]?.clave);
  return (
    <>
      <div className="pestanas" role="tablist">
        {pestanas.map((p) => (
          <button key={p.clave} type="button" role="tab" aria-selected={p.clave === clave} onClick={() => setClave(p.clave)}>
            {p.nombre}
          </button>
        ))}
      </div>
      {pestanas.find((p) => p.clave === clave)?.contenido}
    </>
  );
}
