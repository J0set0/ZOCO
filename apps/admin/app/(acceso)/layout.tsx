import type { ReactNode } from "react";
import { Marca } from "../../componentes/Marca";

/** Pantallas de antes de entrar: sin menú, con la marca arriba y el formulario centrado. */
export default function Acceso({ children }: { children: ReactNode }) {
  return (
    <main className="acceso">
      <div className="acceso-caja">
        <Marca alto={40} />
        {children}
      </div>
    </main>
  );
}
