// ZOCO · Tareas en segundo plano.
// Aquí vivirán los trabajos que no deben frenar a quien usa la plataforma:
// importar plantillas, enviar correos, ejecutar agentes de IA, etc.
import { Queue, Worker, type ConnectionOptions, type Job } from "bullmq";

export const COLA_SISTEMA = "sistema";

export function conexionDesde(url: string): ConnectionOptions {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    ...(u.password ? { password: decodeURIComponent(u.password) } : {}),
    // Exigido por BullMQ para los trabajadores: las órdenes de espera no deben caducar.
    maxRetriesPerRequest: null,
  };
}

export function crearColaSistema(url: string) {
  return new Queue(COLA_SISTEMA, {
    connection: conexionDesde(url),
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: { count: 1000 },
      // Lo que falla del todo se conserva para revisarlo (cola de fallidos).
      removeOnFail: false,
    },
  });
}

export async function procesar(trabajo: Job): Promise<unknown> {
  switch (trabajo.name) {
    case "latido":
      return { bien: true, hora: new Date().toISOString() };
    default:
      throw new Error(`Trabajo desconocido: «${trabajo.name}»`);
  }
}

export function crearTrabajador(url: string) {
  return new Worker(COLA_SISTEMA, procesar, { connection: conexionDesde(url), concurrency: 4 });
}
