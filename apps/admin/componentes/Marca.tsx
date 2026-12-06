// El logotipo de ZOCO. Las imágenes salen de docs/marca/logotipo-original.png con scripts/logotipo.py: van al triple del tamaño al
// que se enseñan, para que se vean nítidas en cualquier pantalla.

/** El logotipo entero (la bolsa y el nombre). «oscuro» es para ponerlo sobre el menú lateral: las letras van en blanco. */
export function Marca({ sobre = "claro", alto = 32, className }: { sobre?: "claro" | "oscuro"; alto?: number; className?: string }) {
  return (
    <div className={className ? `marca ${className}` : "marca"}>
      {/* eslint-disable-next-line @next/next/no-img-element -- es un archivo pequeño del propio panel: no hace falta el optimizador */}
      <img src={sobre === "oscuro" ? "/marca/zoco-sobre-oscuro.png" : "/marca/zoco.png"} alt="ZOCO" width={Math.round((alto * 400) / 132)} height={alto} style={{ height: alto }} decoding="async" />
    </div>
  );
}
