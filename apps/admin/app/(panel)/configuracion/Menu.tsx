"use client";

import { Apartados } from "../../../componentes/Apartados";

export function MenuDeConfiguracion({ enlaces }: { enlaces: { ruta: string; nombre: string }[] }) {
  return <Apartados enlaces={enlaces} nombre="Apartados de la configuración" />;
}
