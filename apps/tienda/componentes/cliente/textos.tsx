"use client";
// Los textos fijos y los formatos en el idioma de la tienda, para las piezas que se pintan en el navegador. El armazón de la tienda
// (app/[tienda]/layout.tsx) les pasa el idioma y las traducciones una sola vez.
import { createContext, useContext, useMemo, type ReactNode } from "react";
import * as formato from "../../lib/formato";
import { rellenar, type U } from "../../lib/marcar";

interface Textos { idioma: string; dicc: Record<string, string> }
const Contexto = createContext<Textos>({ idioma: "es", dicc: {} });

export function Textos({ idioma, dicc, children }: Textos & { children: ReactNode }) {
  const valor = useMemo(() => ({ idioma, dicc }), [idioma, dicc]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Lo que traduce un texto fijo: const u = useU(); u("Añadir a la cesta"). */
export function useU(): U {
  const { dicc } = useContext(Contexto);
  return useMemo<U>(() => (texto, valores) => rellenar(dicc[texto] ?? texto, valores), [dicc]);
}

/** Precios, fechas, países y plazos como se escriben en el idioma de la tienda. */
export function useFormato() {
  const { idioma } = useContext(Contexto), u = useU();
  return useMemo(() => ({
    idioma,
    euros: (importe: string | number, moneda?: string) => formato.euros(importe, moneda, idioma),
    aFecha: (valor: string | Date) => formato.aFecha(valor, idioma),
    nombreDePais: (codigo: string) => formato.nombreDePais(codigo, idioma),
    plazo: (min: number | null, max: number | null) => formato.plazo(u, min, max),
  }), [idioma, u]);
}
