import type { ReactNode } from "react";

/** Pantallas de antes de entrar: sin menú, con la marca arriba y el formulario centrado. */
export default function Acceso({ children }: { children: ReactNode }) {
  return (
    <main className="acceso">
      <div className="acceso-caja">
        <div className="marca"><i>Z</i>ZOCO</div>
        {children}
      </div>
    </main>
  );
}
