"use client";

// Un test corto: una pregunta cada vez, con sus respuestas como botones. Cada respuesta apunta a un resultado y, al acabar, se
// recomienda el más alto de los elegidos (el que cubre la necesidad mayor). No guarda nada ni manda nada a ningún sitio.
import { useState } from "react";
import { useU } from "./textos";

export interface PreguntaDeTest { pregunta: string; respuestas: { texto: string; resultado: number }[] }
export interface ResultadoDeTest { nombre: string; texto: string; boton: string | null; enlace: string | null; fuera: boolean }

export function Test({ preguntas, resultados }: { preguntas: PreguntaDeTest[]; resultados: ResultadoDeTest[] }) {
  const u = useU();
  const [elegidas, poner] = useState<number[]>([]);
  const paso = elegidas.length, actual = preguntas[paso];
  const ganador = actual ? null : resultados[Math.max(1, ...elegidas) - 1] ?? resultados[0]!;
  return (
    <div className="test-caja" aria-live="polite">
      <ol className="test-pasos" aria-hidden="true">{preguntas.map((_, i) => <li key={i} className={i < paso ? "hecho" : i === paso ? "ahora" : ""} />)}</ol>
      {actual ? (
        <div className="test-pregunta" key={paso}>
          <p className="test-cuenta">{u("Pregunta {n} de {total}", { n: paso + 1, total: preguntas.length })}</p>
          <h3 className="serif">{actual.pregunta}</h3>
          <div className="test-respuestas">
            {actual.respuestas.map((r, i) => <button key={i} type="button" className="test-respuesta" onClick={() => poner([...elegidas, r.resultado])}>{r.texto}</button>)}
          </div>
          {paso > 0 ? <button type="button" className="test-atras" onClick={() => poner(elegidas.slice(0, -1))}>{u("Volver a la pregunta anterior")}</button> : null}
        </div>
      ) : ganador ? (
        <div className="test-resultado" key="fin">
          <p className="test-cuenta">{u("Te recomendamos")}</p>
          <h3 className="serif">{ganador.nombre}</h3>
          <p>{ganador.texto}</p>
          {ganador.boton && ganador.enlace ? <a className="boton" href={ganador.enlace} {...(ganador.fuera ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{ganador.boton}</a> : null}
          <button type="button" className="test-atras" onClick={() => poner([])}>{u("Volver a empezar")}</button>
        </div>
      ) : null}
    </div>
  );
}
