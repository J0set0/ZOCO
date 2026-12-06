import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Avisos } from "../../componentes/Interactivas";
import { Marca } from "../../componentes/Marca";
import { Tarjeta } from "../../componentes/piezas";
import { leerInstalacion, leerSesion } from "../servidor";

export const dynamic = "force-dynamic";

/** Las pantallas que ocupan todo (el constructor visual): sin el menú del panel, pero con la misma exigencia de haber entrado. */
export default async function PantallaCompleta({ children }: { children: ReactNode }) {
  const s = await leerSesion();
  if (s.estado === "sin-api") {
    return (
      <main className="acceso">
        <div className="acceso-caja">
          <Marca alto={40} />
          <Tarjeta titulo="ZOCO no puede comprobar tu sesión"><p className="apagado">La API no responde. En cuanto vuelva, recarga esta página.</p></Tarjeta>
        </div>
      </main>
    );
  }
  if (s.estado === "segundo-paso") redirect("/entrar?paso=codigo");
  if (s.estado === "fuera") redirect((await leerInstalacion())?.pending ? "/instalar" : "/entrar");
  return <>{children}<Avisos /></>;
}
