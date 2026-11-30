// Prepara una base de datos limpia para las pruebas de la API, con todas las migraciones aplicadas.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import pg from "pg";

const admin = process.env.ZOCO_PRUEBAS_ADMIN_URL ?? "postgresql://zoco:zoco@localhost:5432/postgres";
const nombre = process.env.ZOCO_PRUEBAS_BD ?? "zoco_api"; // otras pruebas (las del panel) piden la suya
const cliente = new pg.Client({ connectionString: admin });
await cliente.connect();
await cliente.query(`DROP DATABASE IF EXISTS ${nombre} WITH (FORCE)`);
await cliente.query(`CREATE DATABASE ${nombre}`);
await cliente.end();

const url = new URL(admin);
url.pathname = "/" + nombre;
execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
  cwd: fileURLToPath(new URL("../../../packages/database", import.meta.url)),
  env: { ...process.env, DATABASE_URL: url.toString() },
  stdio: ["ignore", "ignore", "inherit"],
});
const bd = new pg.Client({ connectionString: url.toString() });
await bd.connect();
await bd.query("ALTER ROLE zoco_app LOGIN PASSWORD 'zoco_app_pruebas'");
await bd.end();
console.log("Base de datos de pruebas lista:", nombre);
