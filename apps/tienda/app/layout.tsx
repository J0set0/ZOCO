import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
// Las letras de todas las plantillas, servidas por la propia tienda. El navegador solo descarga las que usa la plantilla de cada tienda.
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/500-italic.css";
import "@fontsource-variable/jost";
import "@fontsource-variable/archivo";
import "@fontsource-variable/manrope";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource-variable/inter-tight";
import "@fontsource/anton/400.css";
import "@fontsource-variable/inter";
import "@fontsource/dm-serif-display/400.css";
import "@fontsource/dm-serif-display/400-italic.css";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/bricolage-grotesque";
import "./base.css";
import "./plantillas/lujo-sereno.css";
import "./plantillas/vende-rapido.css";
import "./plantillas/gran-catalogo.css";
import "./plantillas/moda-editorial.css";
import "./plantillas/imagen-y-movimiento.css";
import "./plantillas/belleza.css";
import "./plantillas/tecnologia.css";
import "./plantillas/alegre-y-de-barrio.css";

export const metadata: Metadata = { title: "Tienda", robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#F5F1EA" };

export default async function Raiz({ children }: { children: ReactNode }) {
  // El idioma que dice la dirección (…/en/…). El de cada tienda lo dice además su propia raíz, por si su idioma principal no es el español.
  const idioma = (await headers()).get("x-zoco-idioma") ?? "es";
  return (
    <html lang={idioma}>
      <body>{children}</body>
    </html>
  );
}
