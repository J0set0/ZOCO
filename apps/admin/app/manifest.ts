import type { MetadataRoute } from "next";

/** Para poner el panel en la pantalla de inicio del móvil como una aplicación, con su icono. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ZOCO · Centro de mando", short_name: "ZOCO", description: "Panel privado para crear y llevar todas tus tiendas.", lang: "es",
    start_url: "/", scope: "/", display: "standalone", background_color: "#FFFFFF", theme_color: "#18182A",
    icons: [
      { src: "/marca/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/marca/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/marca/icono-recortable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
