// Configuración de Prisma para ZOCO.
// La dirección de la base de datos se lee de la variable DATABASE_URL (ver .env.example en la raíz).
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env["DATABASE_URL"] ?? "" },
});
