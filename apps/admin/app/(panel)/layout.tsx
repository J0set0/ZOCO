import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Armazon } from "../../componentes/Armazon";
import { Marca } from "../../componentes/Marca";
import { Fila, Pildora, Tarjeta } from "../../componentes/piezas";
import { leerInstalacion, leerSesion } from "../servidor";

export const dynamic = "force-dynamic";

/** Todo lo que cuelga de aquí exige haber entrado. Se comprueba en el servidor, en cada página. */
export default async function Panel({ children }: { children: ReactNode }) {
  const s = await leerSesion();
  if (s.estado === "sin-api") {
    return (
      <main className="acceso">
        <div className="acceso-caja">
          <Marca alto={40} />
          <Tarjeta titulo="ZOCO no puede comprobar tu sesión">
            <p className="apagado" style={{ marginBottom: "var(--e3)" }}>La API no responde. En cuanto vuelva, recarga esta página.</p>
            <ul className="lista plana">
              <Fila plana titulo="API" detalle="El motor de la plataforma" derecha={<Pildora tono="error">No responde</Pildora>} />
              <Fila plana titulo="Base de datos" detalle="Tiendas, productos y pedidos" derecha={<Pildora tono="error">No responde</Pildora>} />
              <Fila plana titulo="Colas de tareas" detalle="Trabajos en segundo plano" derecha={<Pildora tono="error">No responde</Pildora>} />
            </ul>
            <p className="mini apagado" style={{ marginTop: "var(--e3)" }}>Si estás en tu ordenador, arráncala con «pnpm arrancar».</p>
          </Tarjeta>
        </div>
      </main>
    );
  }
  if (s.estado === "segundo-paso") redirect("/entrar?paso=codigo");
  if (s.estado === "fuera") redirect((await leerInstalacion())?.pending ? "/instalar" : "/entrar");
  return <Armazon persona={s.sesion.user.name} organizacion={s.sesion.organization?.name ?? "Sin organización"} ia={s.sesion.permissions.includes("ia.usar")}>{children}</Armazon>;
}
