"use client";

import { useRouter } from "next/navigation";
import { Apartados } from "./Apartados";
import type { Tienda } from "./tiendas";

/** Arriba de las pantallas que trabajan sobre una tienda: cuál es (si hay más de una) y los apartados de esa parte del panel. */
export function BarraDeTienda({ tiendas, tienda, enlaces, nombre }: { tiendas: Tienda[]; tienda: Tienda; enlaces: { ruta: string; nombre: string }[]; nombre: string }) {
  const router = useRouter();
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
      <Apartados nombre={nombre} conConsulta enlaces={enlaces.map((e) => ({ ruta: `${e.ruta}?tienda=${tienda.id}`, nombre: e.nombre }))} />
    </>
  );
}
