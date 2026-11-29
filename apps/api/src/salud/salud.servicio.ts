import { Inject, Injectable, OnModuleDestroy } from "@nestjs/common";
import { Redis } from "ioredis";
import pg from "pg";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";

export type Estado = "bien" | "caido";

export interface InformeDeSalud {
  estado: Estado;
  version: string;
  hora: string;
  servicios: { baseDeDatos: Estado; colas: Estado };
}

@Injectable()
export class SaludServicio implements OnModuleDestroy {
  private readonly conexion: pg.Pool;
  private readonly redis: Redis;

  constructor(@Inject(CONFIGURACION) private readonly cfg: Configuracion) {
    this.conexion = new pg.Pool({ connectionString: cfg.baseDeDatos, max: 2, connectionTimeoutMillis: 2000 });
    this.conexion.on("error", () => undefined);
    this.redis = new Redis(cfg.redis, { lazyConnect: true, maxRetriesPerRequest: 1, connectTimeout: 2000, retryStrategy: () => null });
    this.redis.on("error", () => undefined);
  }

  private async probar(tarea: () => Promise<unknown>): Promise<Estado> {
    try {
      await tarea();
      return "bien";
    } catch {
      return "caido";
    }
  }

  async informe(): Promise<InformeDeSalud> {
    const [baseDeDatos, colas] = await Promise.all([
      this.probar(() => this.conexion.query("SELECT 1")),
      this.probar(async () => {
        if (this.redis.status !== "ready") await this.redis.connect();
        await this.redis.ping();
      }),
    ]);
    return {
      estado: baseDeDatos === "bien" && colas === "bien" ? "bien" : "caido",
      version: this.cfg.version,
      hora: new Date().toISOString(),
      servicios: { baseDeDatos, colas },
    };
  }

  async onModuleDestroy(): Promise<void> {
    await this.conexion.end().catch(() => undefined);
    this.redis.disconnect();
  }
}
