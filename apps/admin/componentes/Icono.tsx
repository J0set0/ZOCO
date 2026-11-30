import { TRAZOS } from "./trazos";

/** Un icono del juego común. El nombre es el de la lista de trazos, sin el prefijo «i-». */
export function Icono({ n }: { n: string }) {
  return (
    <svg className="ico" aria-hidden="true">
      <use href={`#i-${n}`} />
    </svg>
  );
}

/** Se coloca una sola vez en la página: contiene los dibujos de todos los iconos. */
export function Trazos() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs dangerouslySetInnerHTML={{ __html: TRAZOS }} />
    </svg>
  );
}
