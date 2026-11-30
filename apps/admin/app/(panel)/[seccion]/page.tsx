import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Cabecera, Vacio } from "../../../componentes/piezas";
import { SECCIONES } from "../../../componentes/secciones";

// Solo existen las secciones de la lista: cualquier otra dirección da «no encontrado».
export const dynamicParams = false;
export function generateStaticParams() {
  return SECCIONES.filter((s) => !s.hecha).map((s) => ({ seccion: s.ruta }));
}

type Props = { params: Promise<{ seccion: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { seccion } = await params;
  return { title: SECCIONES.find((s) => s.ruta === seccion)?.titulo ?? "No encontrado" };
}

export default async function PaginaDeSeccion({ params }: Props) {
  const { seccion } = await params;
  const s = SECCIONES.find((x) => x.ruta === seccion && !x.hecha);
  if (!s) notFound();
  return (
    <>
      <Cabecera titulo={s.titulo} />
      <section className="tarjeta">
        <Vacio titulo={s.vacio} icono={s.icono}>
          {s.detalle}
          <br />
          Esta sección se conecta en la fase {s.fase} del proyecto.
        </Vacio>
      </section>
    </>
  );
}
