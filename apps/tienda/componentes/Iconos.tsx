// Iconos de trazo fino, dibujados para la tienda. Siempre acompañan a un texto o llevan su nombre para los lectores de pantalla.
const TRAZOS: Record<string, string> = {
  menu: "M4 7h16M4 12h16M4 17h16",
  cerrar: "M6 6l12 12M18 6L6 18",
  buscar: "M10.5 17a6.5 6.5 0 110-13 6.5 6.5 0 010 13zM20 20l-4.8-4.8",
  cesta: "M5 8h14l-1.2 11.2a1 1 0 01-1 .8H7.2a1 1 0 01-1-.8zM9 8V6.5a3 3 0 016 0V8",
  flecha: "M5 12h14M13 6l6 6-6 6",
  izquierda: "M15 6l-6 6 6 6",
  abajo: "M6 9l6 6 6-6",
  camion: "M3 7h11v9H3zM14 10h4l3 3v3h-7M7.5 18.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM17 18.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3z",
  pago: "M3 7h18v10H3zM3 11h18M7 15h3",
  paquete: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  mas: "M12 5v14M5 12h14",
  menos: "M5 12h14",
  ok: "M5 12.5l4.5 4.5L19 7.5",
  aviso: "M12 4l9 16H3zM12 10v4M12 17v.5",
  correo: "M3 6h18v12H3zM3.5 6.5L12 13l8.5-6.5",
  persona: "M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20a7.5 7.5 0 0115 0",
  descarga: "M12 4v11M7 10.5l5 5 5-5M5 20h14",
};

export function Icono({ n, tam = 22 }: { n: keyof typeof TRAZOS | string; tam?: number }) {
  return (
    <svg className="ico" width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={TRAZOS[n] ?? ""} />
    </svg>
  );
}
