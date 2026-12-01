// ZOCO · Lo común a los proveedores de pago en línea (Stripe, Redsys y GoCardless): qué sabe hacer cada uno y cómo se le llama.
// Quien compra paga siempre en la página del proveedor: ZOCO nunca ve ni guarda el número de la tarjeta ni su código.
import { timingSafeEqual } from "node:crypto";
import { Problema } from "../nucleo/errores.js";

/** Un dato que pide el proveedor para conectar la tienda. Los secretos se guardan cifrados y nunca vuelven a la pantalla. */
export interface CampoDeClave {
  clave: string;
  etiqueta: string;
  ayuda: string;
  secreto: boolean;
  /** Para las listas cerradas (el entorno de Redsys). */
  opciones?: { valor: string; etiqueta: string }[];
  patron: RegExp;
  mensaje: string;
}
export type Claves = Record<string, string>;

/** Todo lo que el proveedor necesita para cobrar un pedido. Los importes, en céntimos. */
export interface DatosDeCobro {
  pagoId: string;
  pedido: string;
  tienda: string;
  importe: number;
  moneda: string;
  correo: string;
  /** Adónde vuelve quien compra al terminar y al cancelar. */
  vuelta: string;
  cancelada: string;
  /** Adónde manda el proveedor el aviso del resultado (Redsys lo recibe en cada cobro; Stripe y GoCardless lo tienen configurado). */
  aviso: string;
}
/** Cómo se manda a quien compra a pagar: a una dirección, o con un formulario que se envía solo (Redsys). */
export type Inicio =
  | { tipo: "redirigir"; url: string; referencia: string }
  | { tipo: "formulario"; accion: string; campos: Record<string, string>; referencia: string };
export type Estado = "cobrado" | "pendiente" | "fallido" | "cancelado";
export interface Resultado {
  estado: Estado;
  /** La referencia con la que el proveedor conoce el cobro desde ahora (Stripe pasa de la sesión al pago; GoCardless, de la petición al cobro). */
  referencia?: string;
  marca?: string;
  ultimos4?: string;
  motivo?: string;
  /** Lo que dice el proveedor que se ha cobrado, en céntimos, para comprobar que cuadra. */
  importe?: number;
}
/** Un aviso del proveedor, ya con la firma comprobada. Puede traer varios sucesos (GoCardless los manda en grupo). */
export interface Suceso {
  id: string;
  tipo: string;
  /** Cómo encontrar el cobro: por su número en ZOCO o por la referencia del proveedor. */
  pagoId?: string;
  referencia?: string;
  resultado: Resultado | null;
}
export interface Devolucion { referencia: string; importe: number; moneda: string; clave: string; yaDevuelto: number }

export interface Pasarela {
  nombre: string;
  /** Lo que se le enseña a quien compra al elegir cómo pagar. */
  paraQuienCompra: string;
  campos: CampoDeClave[];
  monedas: string[] | null;
  /** Si el proveedor manda sus avisos a una dirección que hay que dar de alta en su panel (Stripe, GoCardless). */
  avisoEnSuPanel: boolean;
  enPruebas(c: Claves): boolean;
  /** Comprueba las claves con el proveedor. Devuelve lo que se ha podido comprobar, para decírselo a quien lleva la tienda. */
  probar(c: Claves): Promise<string>;
  empezar(c: Claves, d: DatosDeCobro): Promise<Inicio>;
  /** Pregunta al proveedor cómo va un cobro. Sin esto (Redsys), solo cuenta su aviso. */
  consultar?(c: Claves, referencia: string): Promise<Resultado>;
  /** Anula un intento que se ha quedado a medias, para que no se pueda pagar dos veces. Devuelve cómo ha quedado. */
  anular?(c: Claves, referencia: string): Promise<Resultado>;
  leerAviso(c: Claves, cuerpo: Buffer, cabeceras: Record<string, string | undefined>, ahora?: number): Suceso[];
  devolver(c: Claves, d: Devolucion): Promise<{ referencia: string }>;
}

// ───────────── Errores que se le cuentan a quien lleva la tienda o a quien compra ─────────────
export const firmaMala = () => new Problema(400, "pago.firma_no_valida", "El aviso no viene firmado por el proveedor", "Se ha descartado sin tocar nada.");
export const proveedorCaido = (nombre: string) =>
  new Problema(502, "pago.proveedor_no_responde", `${nombre} no responde`, "Inténtalo dentro de un momento. No se ha cobrado ni devuelto nada.");
export const proveedorDice = (nombre: string, detalle: string, codigo = "pago.proveedor_rechaza") => new Problema(502, codigo, `${nombre} no lo ha aceptado`, detalle);

/** Compara dos firmas sin dar pistas por el tiempo que tarda. */
export function mismaFirma(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Llama al proveedor con un tiempo máximo. Si no responde, el error lo dice claro y no se da nada por hecho. */
export async function llamar(nombre: string, url: string, opciones: { metodo?: string; cabeceras?: Record<string, string>; cuerpo?: string; segundos?: number } = {}) {
  let r: Response;
  try {
    r = await fetch(url, { method: opciones.metodo ?? "GET", headers: opciones.cabeceras, body: opciones.cuerpo, signal: AbortSignal.timeout((opciones.segundos ?? 15) * 1000), redirect: "error" });
  } catch {
    throw proveedorCaido(nombre);
  }
  const texto = await r.text();
  let datos: unknown = null;
  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = null; }
  if (r.status >= 500) throw proveedorCaido(nombre);
  return { status: r.status, datos: (datos ?? {}) as Record<string, unknown> };
}

/** Los céntimos de un importe con dos decimales ("12.30" → 1230). */
export const centimos = (importe: string | { toFixed(n: number): string }): number => Math.round(Number(typeof importe === "string" ? importe : importe.toFixed(2)) * 100);
