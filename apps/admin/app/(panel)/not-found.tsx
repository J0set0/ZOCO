import Link from "next/link";
import { Cabecera, Vacio } from "../../componentes/piezas";

export default function NoEncontradoEnElPanel() {
  return (
    <>
      <Cabecera titulo="Página no encontrada" />
      <section className="tarjeta">
        <Vacio titulo="Esta dirección no existe" icono="buscar" accion={<Link className="btn principal" href="/">Volver al inicio</Link>}>
          Puede que el enlace esté mal escrito o que la página se haya movido.
        </Vacio>
      </section>
    </>
  );
}
