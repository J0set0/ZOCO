import Link from "next/link";
import { Vacio } from "../componentes/piezas";

export default function NoEncontrado() {
  return (
    <main className="acceso">
      <div className="acceso-caja">
        <div className="marca"><i>Z</i>ZOCO</div>
        <section className="tarjeta">
          <h1>Página no encontrada</h1>
          <Vacio titulo="Esta dirección no existe" icono="buscar" accion={<Link className="btn principal" href="/">Volver al inicio</Link>}>
            Puede que el enlace esté mal escrito o que la página se haya movido.
          </Vacio>
        </section>
      </div>
    </main>
  );
}
