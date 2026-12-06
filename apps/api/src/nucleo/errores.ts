// ZOCO · Errores de la API. Todos salen con la misma forma y en español (ver docs/API.md).
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from "@nestjs/common";
import type { Request, Response } from "express";
import { peticionPublica } from "./vista-previa.js";

export interface CampoConError { field: string; message: string }

export class Problema extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly title: string,
    readonly detail?: string,
    readonly errors?: CampoConError[],
    readonly cabeceras?: Record<string, string>,
  ) { super(title); }
}

export const hayQueEntrar = () => new Problema(401, "acceso.requerido", "Hay que entrar", "Entra con tu correo y tu contraseña.");
export const sinPermiso = (detalle = "Pide a quien administra la organización que te dé este permiso.") =>
  new Problema(403, "acceso.sin_permiso", "No tienes permiso para hacer esto", detalle);
export const noEncontrado = (que = "Lo que buscas") => new Problema(404, "no_encontrado", `${que} no existe`, "Puede que se haya borrado o que no sea de tu organización.");
export const noValido = (errores: CampoConError[], titulo = "Algún dato no es válido") => new Problema(422, "validacion", titulo, "Revisa los campos señalados.", errores);
export const choca = (titulo: string, detalle?: string) => new Problema(409, "conflicto", titulo, detalle);
export const demasiadas = (segundos: number) =>
  new Problema(429, "demasiadas_peticiones", "Demasiados intentos", `Espera ${segundos} segundos y vuelve a intentarlo.`, undefined, { "Retry-After": String(segundos) });
export const sinServicio = (detalle: string) => new Problema(503, "servicio_no_disponible", "Ahora mismo no se puede", detalle);

@Catch()
export class FiltroDeErrores implements ExceptionFilter {
  private readonly registro = new Logger("Errores");

  catch(error: unknown, anfitrion: ArgumentsHost): void {
    const http = anfitrion.switchToHttp();
    const peticion = http.getRequest<Request & { idDePeticion?: string }>();
    const respuesta = http.getResponse<Response>();
    const problema = this.traducir(error, peticion);
    if (problema.cabeceras) for (const [nombre, valor] of Object.entries(problema.cabeceras)) respuesta.setHeader(nombre, valor);
    // A quien compra en una tienda que se ve en otro idioma, el aviso se le dice en ese idioma (si se sabe cómo).
    const tr = peticionPublica.getStore()?.traductor, dice = (texto: string): string => (tr ? tr.aviso(texto) : texto);
    respuesta.status(problema.status).type("application/problem+json").send(JSON.stringify({
      type: "about:blank", status: problema.status, code: problema.code, title: dice(problema.title),
      ...(problema.detail ? { detail: dice(problema.detail) } : {}), ...(problema.errors ? { errors: problema.errors.map((e) => ({ ...e, message: dice(e.message) })) } : {}),
      requestId: peticion.idDePeticion,
    }));
  }

  private traducir(error: unknown, peticion: Request & { idDePeticion?: string }): Problema {
    if (error instanceof Problema) return error;
    if (error instanceof HttpException) {
      const estado = error.getStatus();
      if (estado === 404) return new Problema(404, "no_encontrado", "Esa dirección no existe");
      if (estado === 413) return new Problema(413, "peticion.invalida", "La petición es demasiado grande");
      if (estado >= 400 && estado < 500) return new Problema(estado, "peticion.invalida", "La petición no se entiende", "Revisa los datos enviados.");
    }
    // Errores de la base de datos que tienen una explicación para quien usa el programa.
    const codigo = (error as { code?: string } | null)?.code;
    if (codigo === "P2002" || codigo === "23505") return choca("Ya existe algo con esos mismos datos");
    if (codigo === "P2025") return noEncontrado();
    if (codigo === "P2003" || codigo === "23503") return choca("No se puede: hay otros datos que dependen de este");
    if (codigo === "23514") return noValido([], "Algún importe o cantidad no es posible");
    this.registro.error(`[${peticion.idDePeticion}] ${peticion.method} ${peticion.originalUrl}`, error instanceof Error ? error.stack : String(error));
    return new Problema(500, "error_interno", "Algo ha fallado en el servidor", `Si se repite, da este código a quien mantiene ZOCO: ${peticion.idDePeticion}`);
  }
}
