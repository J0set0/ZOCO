// Prepara una base de datos aparte con el DISEÑO de las fases 1 a 3:
// parte de las migraciones reales, aplica el paso que lleva del esquema actual al diseñado
// y después las reglas (permisos, separación y comprobaciones).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";

const admin = process.env.ZOCO_PRUEBAS_ADMIN_URL ?? "postgresql://zoco:zoco@localhost:5432/postgres";
const nombre = "zoco_diseno";
const cliente = new pg.Client({ connectionString: admin });
await cliente.connect();
await cliente.query(`DROP DATABASE IF EXISTS ${nombre} WITH (FORCE)`);
await cliente.query(`CREATE DATABASE ${nombre}`);
await cliente.end();

const url = new URL(admin);
url.pathname = "/" + nombre;
const entorno = { ...process.env, DATABASE_URL: url.toString() };
const prisma = (args) => execFileSync("pnpm", ["exec", "prisma", ...args], { env: entorno, stdio: ["ignore", "ignore", "inherit"] });
prisma(["migrate", "deploy"]);

const paso = join(mkdtempSync(join(tmpdir(), "zoco-diseno-")), "paso.sql");
prisma(["migrate", "diff", "--from-schema", "prisma/schema.prisma", "--to-schema", "diseno/fases-1-3.prisma", "--script", "-o", paso]);

const bd = new pg.Client({ connectionString: url.toString() });
await bd.connect();
await bd.query(readFileSync(paso, "utf8"));
await bd.query(readFileSync("diseno/fases-1-3.reglas.sql", "utf8"));
await bd.query("ALTER ROLE zoco_app LOGIN PASSWORD 'zoco_app_pruebas'");
await bd.end();
console.log("Base de datos del diseño lista:", nombre);
