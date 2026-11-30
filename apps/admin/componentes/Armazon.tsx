"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icono } from "./Icono";
import { SECCIONES } from "./secciones";

const MENU = SECCIONES.filter((s) => s.ruta !== "configuracion");

/** El armazón del panel: menú lateral en ordenador y barra inferior en móvil. */
export function Armazon({ children }: { children: ReactNode }) {
  const ruta = usePathname();
  const [menu, setMenu] = useState(false);
  const actual = (r: string) => (r === "/" ? ruta === "/" : ruta === r || ruta.startsWith(r + "/"));
  const marca = (r: string) => (actual(r) ? ({ "aria-current": "page" } as const) : {});

  // Al cambiar de pantalla se cierra la hoja; con la hoja abierta no se mueve el fondo y Escape la cierra.
  useEffect(() => setMenu(false), [ruta]);
  useEffect(() => {
    document.body.style.overflow = menu ? "hidden" : "";
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [menu]);

  return (
    <>
      <div className="armazon">
        <aside className="lateral" aria-label="Menú principal">
          <div className="marca">
            <i>Z</i>ZOCO
          </div>
          <div className="negocio" style={{ cursor: "default" }}>
            <i>Z</i>
            <span className="tx">
              <b>Mi negocio</b>
              <span>Plan privado</span>
            </span>
          </div>
          <Link href="/" {...marca("/")}>
            <Icono n="inicio" />
            Inicio
          </Link>
          {MENU.map((s) => (
            <Link key={s.ruta} href={`/${s.ruta}`} {...marca(`/${s.ruta}`)}>
              <Icono n={s.icono} />
              {s.nombre}
            </Link>
          ))}
          <div className="fin">
            <Link href="/configuracion" {...marca("/configuracion")}>
              <Icono n="config" />
              Configuración
            </Link>
          </div>
        </aside>

        <main className="cuerpo">{children}</main>

        <nav className="inferior" aria-label="Menú principal" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
          <Link href="/" {...marca("/")}>
            <Icono n="inicio" />
            Inicio
          </Link>
          <Link href="/tiendas" {...marca("/tiendas")}>
            <Icono n="tienda" />
            Tiendas
          </Link>
          <Link href="/pedidos" {...marca("/pedidos")}>
            <Icono n="pedido" />
            Pedidos
          </Link>
          <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog">
            <Icono n="menu" />
            Más
          </button>
        </nav>
      </div>

      <div className={menu ? "velo ver" : "velo"} onClick={(e) => e.target === e.currentTarget && setMenu(false)}>
        {menu && (
          <div className="hoja" role="dialog" aria-modal="true" aria-labelledby="hoja-tit">
            <h2 id="hoja-tit">Más</h2>
            <p className="sub">Todas las secciones.</p>
            <div className="opciones">
              {SECCIONES.filter((s) => s.ruta !== "tiendas" && s.ruta !== "pedidos").map((s) => (
                <Link key={s.ruta} className="opcion" href={`/${s.ruta}`}>
                  <Icono n={s.icono} />
                  <div className="tx">
                    <b>{s.nombre}</b>
                  </div>
                  <Icono n="flecha" />
                </Link>
              ))}
            </div>
            <div className="pie">
              <button type="button" className="btn" onClick={() => setMenu(false)}>
                Cerrar
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
