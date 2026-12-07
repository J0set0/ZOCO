"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { Asistente } from "./Asistente";
import { Icono } from "./Icono";
import { Avisos, Hoja } from "./Interactivas";
import { Marca } from "./Marca";
import { pedir } from "./pedir";
import { SECCIONES } from "./secciones";

/** Sale de ZOCO y vuelve a la pantalla de entrada. */
async function salir(): Promise<void> {
  await pedir("POST", "/auth/logout", {});
  window.location.assign("/entrar");
}

/** El armazón del panel: menú lateral en ordenador y barra inferior en móvil. */
export function Armazon({ children, persona, organizacion, ia = false }: { children: ReactNode; persona: string; organizacion: string; /** Si quien mira puede usar la IA: entonces tiene el asistente en todas las pantallas. */ ia?: boolean }) {
  const ruta = usePathname();
  const [menu, setMenu] = useState(false);
  const [asis, setAsis] = useState(false);
  const cerrar = useCallback(() => setMenu(false), []);
  const cerrarAsis = useCallback(() => setAsis(false), []);
  const actual = (r: string) => (r === "/" ? ruta === "/" : ruta === r || ruta.startsWith(r + "/"));
  const marca = (r: string) => (actual(r) ? ({ "aria-current": "page" } as const) : {});
  const inicial = (organizacion.trim()[0] ?? "Z").toUpperCase();

  // Al cambiar de pantalla se cierra la hoja del menú.
  useEffect(() => setMenu(false), [ruta]);
  // En el móvil el asistente ocupa la pantalla: al ir a otra, se recoge. En el ordenador se queda a un lado.
  useEffect(() => { if (window.innerWidth < 1000) setAsis(false); }, [ruta]);

  return (
    <>
      <div className={ia ? "armazon con-ia" : "armazon"}>
        <aside className="lateral" aria-label="Menú principal">
          <Marca sobre="oscuro" alto={36} />
          <div className="negocio" style={{ cursor: "default" }}>
            <i>{inicial}</i>
            <span className="tx">
              <b>{organizacion}</b>
              <span>{persona}</span>
            </span>
          </div>
          <Link prefetch={false} href="/" {...marca("/")}>
            <Icono n="inicio" />
            Inicio
          </Link>
          {SECCIONES.map((s) => (
            <Link prefetch={false} key={s.ruta} href={`/${s.ruta}`} {...marca(`/${s.ruta}`)}>
              <Icono n={s.icono} />
              {s.nombre}
            </Link>
          ))}
          <div className="fin">
            {ia ? (
              <button type="button" className="asis-lat" onClick={() => setAsis((v) => !v)} aria-haspopup="dialog" aria-expanded={asis}>
                <Icono n="ia" />
                Asistente de IA
              </button>
            ) : null}
            <Link prefetch={false} href="/configuracion" {...marca("/configuracion")}>
              <Icono n="config" />
              Configuración
            </Link>
            <button type="button" className="salir" onClick={salir}>
              <Icono n="salir" />
              Salir
            </button>
          </div>
        </aside>

        <main className="cuerpo">{children}</main>

        <nav className="inferior" aria-label="Menú principal" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
          <Link prefetch={false} href="/" {...marca("/")}>
            <Icono n="inicio" />
            Inicio
          </Link>
          <Link prefetch={false} href="/tiendas" {...marca("/tiendas")}>
            <Icono n="tienda" />
            Tiendas
          </Link>
          <Link prefetch={false} href="/pedidos" {...marca("/pedidos")}>
            <Icono n="pedido" />
            Pedidos
          </Link>
          <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog">
            <Icono n="menu" />
            Más
          </button>
        </nav>
      </div>

      <Hoja abierta={menu} alCerrar={cerrar} titulo="Más" sub={`${organizacion} · ${persona}`}>
        <div className="opciones">
          {[...SECCIONES.filter((s) => s.ruta !== "tiendas" && s.ruta !== "pedidos"), { ruta: "configuracion", nombre: "Configuración", icono: "config" }].map((s) => (
            <Link prefetch={false} key={s.ruta} className="opcion" href={`/${s.ruta}`}>
              <Icono n={s.icono} />
              <div className="tx">
                <b>{s.nombre}</b>
              </div>
              <Icono n="flecha" />
            </Link>
          ))}
          <button type="button" className="opcion" onClick={salir}>
            <Icono n="salir" />
            <div className="tx">
              <b>Salir</b>
            </div>
          </button>
        </div>
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>
            Cerrar
          </button>
        </div>
      </Hoja>
      {ia ? (
        <>
          {asis ? null : (
            <button type="button" className="asis-btn" onClick={() => setAsis(true)} aria-label="Abrir el asistente de IA" aria-haspopup="dialog">
              <Icono n="ia" />
            </button>
          )}
          <Suspense fallback={null}>
            <Asistente abierto={asis} alCerrar={cerrarAsis} />
          </Suspense>
        </>
      ) : null}
      <Avisos />
    </>
  );
}
