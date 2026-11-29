import { crearTrabajador, COLA_SISTEMA } from "./colas.js";

const url = process.env.REDIS_URL ?? "redis://localhost:6379";
const trabajador = crearTrabajador(url);
trabajador.on("failed", (trabajo, error) => console.error(`Trabajo fallido (${trabajo?.name}): ${error.message}`));
console.log(`ZOCO · Trabajador escuchando la cola «${COLA_SISTEMA}»`);

for (const senal of ["SIGINT", "SIGTERM"] as const) {
  process.on(senal, async () => {
    await trabajador.close();
    process.exit(0);
  });
}
