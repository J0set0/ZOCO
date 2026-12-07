"use client";

import { useRouter } from "next/navigation";

/** Qué tienda se mira en Análisis: todas juntas o una sola. Solo sale cuando hay más de una. */
export function ElegirTienda({ tiendas, elegida, periodo }: { tiendas: { id: string; name: string }[]; elegida: string | null; periodo: string }) {
  const router = useRouter();
  return (
    <div className="campo" style={{ maxWidth: 420 }}>
      <label htmlFor="tienda">Tienda</label>
      <select id="tienda" value={elegida ?? ""} onChange={(e) => {
        const c = new URLSearchParams({ ...(periodo !== "30" ? { periodo } : {}), ...(e.target.value ? { tienda: e.target.value } : {}) }).toString();
        router.push("/analisis" + (c ? "?" + c : ""));
      }}>
        <option value="">Todas las tiendas</option>
        {tiendas.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
    </div>
  );
}
