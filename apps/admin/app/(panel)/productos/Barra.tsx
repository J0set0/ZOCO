"use client";

import { useRouter } from "next/navigation";
import { Apartados } from "../../../componentes/Apartados";
import type { Tienda } from "../../../componentes/tiendas";

/** Arriba de cada pantalla del catálogo: de qué tienda es (si hay más de una) y sus tres apartados. */
export function BarraDelCatalogo({ tiendas, tienda }: { tiendas: Tienda[]; tienda: Tienda }) {
  const router = useRouter();
  const con = (ruta: string) => `${ruta}?tienda=${tienda.id}`;
  return (
    <>
      {tiendas.length > 1 ? (
        <div className="campo" style={{ maxWidth: 420 }}>
          <label htmlFor="tienda">Tienda</label>
          <select id="tienda" value={tienda.id} onChange={(e) => router.push(`${window.location.pathname}?tienda=${e.target.value}`)}>
            {tiendas.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
      ) : null}
      <Apartados nombre="Apartados del catálogo" conConsulta enlaces={[{ ruta: con("/productos"), nombre: "Productos" }, { ruta: con("/productos/categorias"), nombre: "Categorías" }, { ruta: con("/productos/caracteristicas"), nombre: "Características" }, { ruta: con("/productos/existencias"), nombre: "Existencias" }]} />
    </>
  );
}
