// Prepara una base de datos de prueba limpia y le aplica todas las migraciones.
import { execFileSync } from "node:child_process";
import pg from "pg";

const admin = process.env.ZOCO_PRUEBAS_ADMIN_URL ?? "postgresql://zoco:zoco@localhost:5432/postgres";
const nombre = "zoco_prueba";
const cliente = new pg.Client({ connectionString: admin });
await cliente.connect();
await cliente.query(`DROP DATABASE IF EXISTS ${nombre} WITH (FORCE)`);
await cliente.query(`CREATE DATABASE ${nombre}`);
await cliente.end();

const url = new URL(admin);
url.pathname = "/" + nombre;
execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
  env: { ...process.env, DATABASE_URL: url.toString() },
  stdio: ["ignore", "ignore", "inherit"],
});

// En pruebas, el usuario de la aplicación entra con una contraseña fija que solo vale aquí.
const c2 = new pg.Client({ connectionString: url.toString() });
await c2.connect();
await c2.query("ALTER ROLE zoco_app LOGIN PASSWORD 'zoco_app_pruebas'");
await c2.end();
console.log("Base de datos de prueba lista:", nombre);
