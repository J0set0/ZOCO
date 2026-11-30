"use client";

import { Icono } from "../../../../../../componentes/Icono";

/** Abre el diálogo de imprimir del navegador, desde el que también se guarda en PDF. */
export function Imprimir() {
  return <button type="button" className="btn principal" onClick={() => window.print()}><Icono n="descarga" />Imprimir o guardar en PDF</button>;
}
