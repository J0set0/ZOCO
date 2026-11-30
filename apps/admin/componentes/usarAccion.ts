"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { avisar } from "./Interactivas";
import type { Problema, Resultado } from "./pedir";

/** Lo que se repite en cada botón que cambia algo: marcar que está ocupado, guardar el error, avisar y volver a leer los datos. */
export function useAccion() {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);
  const limpiar = useCallback(() => setProblema(null), []);
  async function hacer<T>(peticion: () => Promise<Resultado<T>>, aviso?: string, alTerminar?: (datos: T) => void): Promise<boolean> {
    setOcupado(true); setProblema(null);
    const r = await peticion();
    setOcupado(false);
    if (!r.ok) { setProblema(r.problema); return false; }
    if (aviso) avisar(aviso);
    alTerminar?.(r.datos);
    router.refresh();
    return true;
  }
  return { ocupado, problema, limpiar, hacer };
}
