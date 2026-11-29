import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./estilos.css";

export const metadata: Metadata = {
  title: "ZOCO · Centro de mando",
  description: "Panel privado para crear y llevar todas tus tiendas.",
  robots: { index: false, follow: false },
};

export default function Armazon({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
