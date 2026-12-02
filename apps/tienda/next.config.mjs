/** Configuración de la aplicación que pinta las tiendas públicas de ZOCO. */
const config = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Quién puede meter la tienda en un marco se decide en cada petición (proxy.ts): nadie de fuera, salvo el panel de ZOCO y solo
  // para la dirección del constructor visual.
  async headers() {
    return [{
      source: "/:ruta*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};
export default config;
