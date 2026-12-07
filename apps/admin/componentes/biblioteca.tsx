// La biblioteca de plantillas: las formas de sus datos y la muestra en pequeño de cómo se ve una plantilla.
import type { CSSProperties } from "react";

export interface EstiloDePlantilla {
  fondo: string; texto: string; acento: string; titulos: string; letra: string;
  boton: { fondo: string; texto: string; borde: string; forma: "rectas" | "redondeadas" | "pildora"; estilo: "relleno" | "borde"; grosor: number; mayusculas: boolean };
}
/** Lo que se entendió de un archivo importado y lo que se quedó fuera. */
export interface Informe { kind: "zoco" | "shopify" | "web" | "react" | "next"; file: string; understood: string[]; skipped: string[] }
export interface Uso { storeId: string; storeName: string; themeId: string; version: number | null; isActive: boolean }
export interface PlantillaMia {
  id: string; name: string; description: string | null; baseKey: string; baseName: string; origin: "own" | "imported" | "ai"; source: string | null; license: string | null; importReport?: Informe | null; version: number;
  style: EstiloDePlantilla; sections: string[]; usedIn: Uso[]; createdAt: string; updatedAt: string;
}
export interface Version { number: number; note: string | null; createdAt: string; createdBy: string | null; current: boolean }
export interface PlantillaEntera extends PlantillaMia { versions: Version[]; canManage: boolean }
/** Lo que no viaja en una plantilla, porque es de cada tienda. */
export interface Fuera { photos: number; sections: number; categories: number }

const RADIO = { rectas: 0, redondeadas: 8, pildora: 999 } as const;
export const FORMA = { rectas: "Esquinas rectas", redondeadas: "Esquinas redondeadas", pildora: "En píldora" } as const;

/** Dicho en una frase: qué se ha quedado fuera al guardar el aspecto de una tienda. */
export function loQueNoViaja(f: Fuera | undefined): string {
  if (!f || f.photos + f.sections + f.categories === 0) return "";
  const partes = [f.photos > 0 ? "el logotipo y las fotos" : "", f.sections > 0 ? (f.sections === 1 ? "una sección que no existe sin su foto" : `${f.sections} secciones que no existen sin su foto`) : "", f.categories > 0 ? "las categorías a las que apuntaban los productos" : ""].filter(Boolean);
  return `No van en la plantilla, porque son de cada tienda: ${partes.length > 1 ? partes.slice(0, -1).join(", ") + " y " + partes.at(-1) : partes[0]}.`;
}

/** Una tienda en pequeño con los colores y los botones de la plantilla. Las letras se dicen aparte: el panel no las carga. */
export function Muestra({ estilo: e, nombre }: { estilo: EstiloDePlantilla; nombre: string }) {
  const b = e.boton, relleno = b.estilo === "relleno";
  const boton: CSSProperties = { background: relleno ? b.fondo : "transparent", color: relleno ? b.texto : b.fondo, border: `${relleno ? 1 : b.grosor}px solid ${relleno ? b.fondo : b.borde}`, borderRadius: RADIO[b.forma], textTransform: b.mayusculas ? "uppercase" : "none", letterSpacing: b.mayusculas ? ".06em" : 0 };
  return (
    <div className="muestra" style={{ background: e.fondo, color: e.texto }} role="img" aria-label={`Así se ve «${nombre}»: fondo ${e.fondo}, texto ${e.texto} y color de marca ${e.acento}`}>
      <div className="m-cuerpo" aria-hidden="true">
        <b>Tu tienda</b>
        <span className="m-linea" style={{ background: e.texto }} /><span className="m-linea corta" style={{ background: e.texto }} />
        <span className="m-boton" style={boton}>Comprar</span>
      </div>
      <div className="m-tonos" aria-hidden="true"><i style={{ background: e.fondo }} /><i style={{ background: e.texto }} /><i style={{ background: e.acento }} /></div>
    </div>
  );
}
