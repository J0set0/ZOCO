// ZOCO · Servicios comunes de la API: base de datos, memoria rápida (Redis), límite de peticiones y correo.
import { Inject, Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { appendFileSync } from "node:fs";
import { Redis } from "ioredis";
import nodemailer, { type Transporter } from "nodemailer";
import { conContexto, crearCliente, type Cliente, type Contexto, type Tx } from "@zoco/database";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { demasiadas, sinServicio } from "./errores.js";

@Injectable()
export class Bd implements OnModuleDestroy {
  readonly cliente: Cliente;
  constructor(@Inject(CONFIGURACION) cfg: Configuracion) { this.cliente = crearCliente(cfg.baseDeDatos, 10); }
  /** Trabaja dentro de una transacción con la organización y la persona fijadas. */
  con<T>(contexto: Contexto, tarea: (tx: Tx) => Promise<T>): Promise<T> { return conContexto(this.cliente, contexto, tarea); }
  async onModuleDestroy(): Promise<void> { await this.cliente.$disconnect(); }
}

@Injectable()
export class Memoria implements OnModuleDestroy {
  readonly redis: Redis;
  constructor(@Inject(CONFIGURACION) cfg: Configuracion) {
    this.redis = new Redis(cfg.redis, { lazyConnect: true, maxRetriesPerRequest: 1, connectTimeout: 2000, enableOfflineQueue: false });
    this.redis.on("error", () => undefined);
  }
  /** Devuelve la conexión lista para usar, o falla si Redis no responde. */
  async lista(): Promise<Redis> {
    if (this.redis.status === "wait" || this.redis.status === "end") await this.redis.connect();
    if (this.redis.status !== "ready") await new Promise<void>((bien, mal) => { this.redis.once("ready", () => bien()); this.redis.once("error", mal); setTimeout(() => mal(new Error("Redis no responde")), 2000); });
    return this.redis;
  }
  onModuleDestroy(): void { this.redis.disconnect(); }
}

export interface Tope { nombre: string; maximo: number; segundos: number; /** Si Redis no responde: «cerrar» rechaza la petición, «abrir» la deja pasar. */ siFalla: "cerrar" | "abrir" }
export const TOPES = {
  entrada: { nombre: "entrada", maximo: 5, segundos: 60, siFalla: "cerrar" },
  publico: { nombre: "publico", maximo: 120, segundos: 60, siFalla: "abrir" },
  // La tienda pública: una página de producto pide la tienda, el producto y varias fotos a la vez.
  escaparate: { nombre: "escaparate", maximo: 900, segundos: 60, siFalla: "abrir" },
  // El carrito: cada cambio es una petición. Comprar, muchas menos: así nadie llena una tienda de pedidos falsos.
  carrito: { nombre: "carrito", maximo: 120, segundos: 60, siFalla: "abrir" },
  compra: { nombre: "compra", maximo: 10, segundos: 600, siFalla: "abrir" },
  // Probar cupones y entrar en «Mi cuenta» tienen su propio tope: probar códigos a ciegas sale caro, pero no le quita intentos a la compra.
  cupon: { nombre: "cupon", maximo: 15, segundos: 600, siFalla: "abrir" },
  cuenta: { nombre: "cuenta", maximo: 20, segundos: 600, siFalla: "abrir" },
  // Ir a pagar abre un intento en el proveedor: cada uno cuesta una llamada. Los avisos de los proveedores llegan de pocas direcciones y a ráfagas.
  pago: { nombre: "pago", maximo: 20, segundos: 600, siFalla: "abrir" },
  aviso: { nombre: "aviso", maximo: 600, segundos: 60, siFalla: "abrir" },
  // Por persona. Una pantalla del panel hace varias lecturas, y el navegador adelanta las de los enlaces a la vista: 300 se quedaba corto.
  panel: { nombre: "panel", maximo: 600, segundos: 60, siFalla: "abrir" },
  claves: { nombre: "claves", maximo: 600, segundos: 60, siFalla: "abrir" },
  // Buscar y pedir actualizaciones del programa: pocas veces, y si no se puede contar, no se deja.
  sistema: { nombre: "sistema", maximo: 12, segundos: 600, siFalla: "cerrar" },
  // Preguntas a la IA, por persona: cada una cuesta dinero. Si no se puede contar, no se deja.
  ia: { nombre: "ia", maximo: 30, segundos: 600, siFalla: "cerrar" },
} as const satisfies Record<string, Tope>;

@Injectable()
export class Limites {
  constructor(private readonly memoria: Memoria) {}

  /** Cuenta una petición. Si se pasa del tope, responde 429 diciendo cuánto esperar. */
  async gastar(tope: Tope, quien: string): Promise<void> {
    let cuenta: number, espera: number;
    try {
      const redis = await this.memoria.lista();
      const clave = `zoco:tope:${tope.nombre}:${quien}`;
      const r = await redis.multi().incr(clave).expire(clave, tope.segundos, "NX").ttl(clave).exec();
      cuenta = Number(r?.[0]?.[1] ?? 0);
      espera = Math.max(1, Number(r?.[2]?.[1] ?? tope.segundos));
    } catch {
      if (tope.siFalla === "abrir") return;
      throw sinServicio("No se puede comprobar el límite de intentos. Inténtalo dentro de un momento.");
    }
    if (cuenta > tope.maximo) throw demasiadas(espera);
  }

  async olvidar(tope: Tope, quien: string): Promise<void> {
    try { await (await this.memoria.lista()).del(`zoco:tope:${tope.nombre}:${quien}`); } catch { /* si Redis no responde, caduca solo */ }
  }
}

export interface Mensaje { para: string; asunto: string; texto: string; /** A quién van las respuestas, si no es al remitente. */ responderA?: string }

/**
 * Correo saliente. Con SMTP_URL configurado, envía de verdad. Sin él, guarda los mensajes en una bandeja
 * en memoria (para desarrollo y pruebas) y avisa en el registro: nunca finge haber enviado.
 */
@Injectable()
export class Correo {
  private readonly registro = new Logger("Correo");
  private readonly transporte: Transporter | null;
  readonly bandejaDePruebas: Mensaje[] = [];
  constructor(@Inject(CONFIGURACION) private readonly cfg: Configuracion) {
    this.transporte = cfg.smtp ? nodemailer.createTransport(cfg.smtp) : null;
  }
  get configurado(): boolean { return this.transporte !== null; }

  async enviar(mensaje: Mensaje): Promise<void> {
    if (!this.transporte) {
      this.bandejaDePruebas.push(mensaje);
      if (this.bandejaDePruebas.length > 50) this.bandejaDePruebas.shift();
      if (this.cfg.bandejaDePruebas) appendFileSync(this.cfg.bandejaDePruebas, JSON.stringify(mensaje) + "\n");
      this.registro.warn(`Correo NO enviado a ${mensaje.para} («${mensaje.asunto}»): falta configurar SMTP_URL.`);
      return;
    }
    await this.transporte.sendMail({ from: this.cfg.remitente, to: mensaje.para, subject: mensaje.asunto, text: mensaje.texto, ...(mensaje.responderA ? { replyTo: mensaje.responderA } : {}) });
  }
}
