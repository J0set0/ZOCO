// Lo que necesita cualquier página de una tienda: sus datos, su dirección base y la plantilla de su tema activo.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { Contexto } from "../componentes/secciones/Inicio";
import { leerTienda } from "./api";
import { baseDe } from "./base";
import type { Tienda } from "./api";
import { plantillaDe, traducida, type Plantilla } from "./plantilla";
import { diccionario, u } from "./textos";

export async function contexto(params: Promise<{ tienda: string }>): Promise<Contexto> {
  const t = await leerTienda((await params).tienda);
  if (!t) notFound();
  return { t, base: await baseDe(t.id), p: plantillaDeLaTienda(t) };
}

/** La plantilla del tema activo de la tienda, con sus textos de serie en el idioma en el que se está viendo. */
export function plantillaDeLaTienda(t: Tienda): Plantilla {
  const p = plantillaDe(t.theme?.template);
  return Object.keys(diccionario()).length ? traducida(p, u) : p;
}

/** El título de una página de la tienda, en el idioma en el que se está viendo: generateMetadata = (p) => conTitulo(p.params, n("Tu cesta")). */
export async function conTitulo(params: Promise<{ tienda: string }>, titulo: string, resto: Metadata = {}): Promise<Metadata> {
  await leerTienda((await params).tienda); // al leer la tienda se apunta el idioma y sus traducciones
  return { title: u(titulo), ...resto };
}
