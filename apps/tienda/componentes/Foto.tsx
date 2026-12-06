// Una foto de producto servida por la propia tienda. Sin foto, un hueco del mismo tamaño con el nombre, para que nada salte.
import type { Foto as DatosDeFoto } from "../lib/api";
import { u } from "../lib/textos";

export function Foto({ foto, nombre, proporcion = "4 / 5", prioridad = false, tamanos = "(min-width: 1100px) 25vw, 50vw" }:
  { foto: DatosDeFoto | null; nombre: string; proporcion?: string; prioridad?: boolean; tamanos?: string }) {
  if (!foto) return <div className="foto sin-foto" style={{ aspectRatio: proporcion }} role="img" aria-label={u("{nombre}, sin foto", { nombre })}><span>{nombre}</span></div>;
  return (
    <div className="foto" style={{ aspectRatio: proporcion }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- las fotos ya llegan del almacén de la tienda con su tamaño */}
      <img src={foto.url} alt={foto.alt ?? nombre} width={foto.width ?? undefined} height={foto.height ?? undefined} loading={prioridad ? "eager" : "lazy"}
        fetchPriority={prioridad ? "high" : undefined} decoding="async" sizes={tamanos} />
    </div>
  );
}
