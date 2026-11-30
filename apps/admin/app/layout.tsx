import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/inter";
import "@fontsource-variable/plus-jakarta-sans";
import "./estilos.css";
import { Armazon } from "../componentes/Armazon";
import { Trazos } from "../componentes/Icono";

export const metadata: Metadata = {
  title: { default: "ZOCO · Centro de mando", template: "%s · ZOCO" },
  description: "Panel privado para crear y llevar todas tus tiendas.",
  robots: { index: false, follow: false },
};

export default function Raiz({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <Trazos />
        <Armazon>{children}</Armazon>
      </body>
    </html>
  );
}
