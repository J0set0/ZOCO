// ZOCO · Quién llama a la API y qué puede hacer. Se comprueba en cada petición, siempre en el servidor.
import { CanActivate, ExecutionContext, Injectable, SetMetadata, createParamDecorator } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Inject } from "@nestjs/common";
import type { Request } from "express";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { huella, mismoTexto, selloDeSesion } from "./criptografia.js";
import { hayQueEntrar, noEncontrado, Problema, sinPermiso } from "./errores.js";
import { Bd, Limites, TOPES, type Tope } from "./servicios.js";

export const COOKIE_DE_SESION = "zoco_sesion";
export const COOKIE_DE_SELLO = "zoco_csrf";
export const CABECERA_DE_SELLO = "x-zoco-csrf";

/** Quien llama, tal como lo ve cada petición: una persona que ha entrado o un programa con una clave de la API. */
export interface Quien {
  /** Vacíos cuando llama un programa con una clave de la API. */
  sesionId: string | null;
  usuarioId: string | null;
  /** La clave de la API con la que llama un programa, si es el caso. */
  claveDeApiId: string | null;
  organizacionId: string | null;
  /** Falta el segundo paso: solo puede terminarlo o salir. */
  segundoPasoPendiente: boolean;
  caduca: Date;
  rol: string | null;
  permisos: Set<string>;
  /** Si su acceso está limitado a una sola tienda. */
  tiendaUnica: string | null;
}
/** Una persona que ha entrado con su sesión (nunca una clave de la API). */
export type Persona = Quien & { sesionId: string; usuarioId: string };
export type Peticion = Request & { quien?: Quien; idDePeticion?: string };

type Regla = { tipo: "publico"; tope: Tope } | { tipo: "sesion"; sinSegundoPaso: boolean } | { tipo: "permiso"; permiso: string };
const REGLA = "zoco:regla";
/** Cualquiera puede llamar, sin entrar. */
export const Publico = (tope: Tope = TOPES.publico) => SetMetadata(REGLA, { tipo: "publico", tope } satisfies Regla);
/** Basta con haber entrado. Con «sinSegundoPaso», vale aunque falte el código del móvil. */
export const ConSesion = (opciones: { sinSegundoPaso?: boolean } = {}) => SetMetadata(REGLA, { tipo: "sesion", sinSegundoPaso: opciones.sinSegundoPaso ?? false } satisfies Regla);
/** Hace falta ese permiso en la organización en la que se está. */
export const Permiso = (permiso: string) => SetMetadata(REGLA, { tipo: "permiso", permiso } satisfies Regla);
/** La persona que ha entrado. Solo para direcciones marcadas con @ConSesion: ahí nunca llama una clave de la API. */
export const Yo = createParamDecorator((_: unknown, ctx: ExecutionContext): Persona => ctx.switchToHttp().getRequest<Peticion>().quien as Persona);
/** Quien llama, sea una persona o un programa con clave. Para direcciones marcadas con @Permiso. */
export const Llama = createParamDecorator((_: unknown, ctx: ExecutionContext): Quien => ctx.switchToHttp().getRequest<Peticion>().quien!);
/** Con qué organización y persona se abre la base de datos para quien llama. */
export const contextoDe = (quien: Quien) => ({ organizationId: quien.organizacionId ?? undefined, userId: quien.usuarioId ?? undefined });

export function leerCookie(peticion: Request, nombre: string): string | null {
  for (const trozo of (peticion.headers.cookie ?? "").split(";")) {
    const igual = trozo.indexOf("=");
    if (igual > 0 && trozo.slice(0, igual).trim() === nombre) return decodeURIComponent(trozo.slice(igual + 1).trim());
  }
  return null;
}

export const direccionDe = (peticion: Request): string => peticion.ip ?? "desconocida";

@Injectable()
export class Guardian implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly bd: Bd,
    private readonly limites: Limites,
    @Inject(CONFIGURACION) private readonly cfg: Configuracion,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const peticion = contexto.switchToHttp().getRequest<Peticion>();
    // Sin regla escrita, hace falta haber entrado: lo que se olvide marcar queda cerrado, no abierto.
    const regla = this.reflector.getAllAndOverride<Regla | undefined>(REGLA, [contexto.getHandler(), contexto.getClass()]) ?? { tipo: "sesion", sinSegundoPaso: false };

    if (regla.tipo === "publico") {
      await this.limites.gastar(regla.tope, direccionDe(peticion));
      return true;
    }

    // Un programa con una clave de la API: solo vale para lo que pide un permiso, nunca para la cuenta de una persona.
    const autorizacion = peticion.headers.authorization;
    if (typeof autorizacion === "string" && autorizacion.startsWith("Bearer ")) {
      if (regla.tipo !== "permiso") throw sinPermiso("Esto solo se puede hacer entrando con una cuenta, no con una clave de la API.");
      await this.limites.gastar(TOPES.publico, direccionDe(peticion));
      const fila = (await this.bd.cliente.$queryRaw<{ id: string; organization_id: string; store_id: string | null; scopes: string[] }[]>`
        SELECT id, organization_id, store_id, scopes FROM acceso_clave_de_api(${huella(autorizacion.slice(7).trim())})`)[0];
      if (!fila) throw new Problema(401, "acceso.requerido", "La clave de la API no vale", "Puede que esté anulada o caducada.");
      await this.limites.gastar(TOPES.claves, fila.id);
      const programa: Quien = { sesionId: null, usuarioId: null, claveDeApiId: fila.id, organizacionId: fila.organization_id, segundoPasoPendiente: false,
        caduca: new Date(Date.now() + 60_000), rol: null, permisos: new Set(fila.scopes), tiendaUnica: fila.store_id };
      this.exigirPermiso(programa, regla.permiso, peticion);
      peticion.quien = programa;
      return true;
    }

    const clave = leerCookie(peticion, COOKIE_DE_SESION);
    if (!clave) throw hayQueEntrar();
    const quien = await this.identificar(clave);
    if (!quien) throw new Problema(401, "acceso.sesion_caducada", "La sesión ha caducado", "Vuelve a entrar.");
    await this.limites.gastar(TOPES.panel, quien.usuarioId!);

    // Todo lo que cambia algo debe traer el sello: una web ajena puede provocar la petición, pero no leer la cookie del sello.
    if (!["GET", "HEAD", "OPTIONS"].includes(peticion.method)) {
      const sello = peticion.headers[CABECERA_DE_SELLO];
      if (typeof sello !== "string" || !mismoTexto(sello, selloDeSesion(this.cfg.secreto, clave)))
        throw sinPermiso("La petición no viene del panel. Recarga la página y vuelve a intentarlo.");
    }
    if (quien.segundoPasoPendiente && !(regla.tipo === "sesion" && regla.sinSegundoPaso))
      throw new Problema(403, "acceso.doble_paso_requerido", "Hace falta el segundo paso", "Escribe el código de tu aplicación de códigos.");

    if (regla.tipo === "permiso") this.exigirPermiso(quien, regla.permiso, peticion);
    peticion.quien = quien;
    return true;
  }

  private exigirPermiso(quien: Quien, permiso: string, peticion: Peticion): void {
    if (!quien.organizacionId) throw sinPermiso("Todavía no perteneces a ninguna organización.");
    if (!quien.permisos.has(permiso)) throw sinPermiso();
    // Quien solo tiene acceso a una tienda no puede tocar otra: para él, sencillamente no existe.
    const tienda = peticion.params?.storeId;
    if (quien.tiendaUnica && typeof tienda === "string" && tienda !== quien.tiendaUnica) throw noEncontrado("Esa tienda");
  }

  /** Reconoce la sesión por su clave y carga los permisos de la persona en su organización. */
  async identificar(clave: string): Promise<Persona | null> {
    const filas = await this.bd.cliente.$queryRaw<{ id: string; user_id: string; active_organization_id: string | null; mfa_verified_at: Date | null; expires_at: Date }[]>`
      SELECT * FROM acceso_sesion(${huella(clave)})`;
    const sesion = filas[0];
    if (!sesion) return null;
    const persona = (await this.bd.cliente.$queryRaw<{ mfa_enabled_at: Date | null }[]>`SELECT mfa_enabled_at FROM acceso_usuario(${sesion.user_id}::uuid)`)[0];
    if (!persona) return null;

    // Mientras se usa, la sesión se alarga hasta doce horas más (con el tope de siete días que pone la base de datos).
    const DOCE_HORAS = 12 * 3600_000;
    if (sesion.expires_at.getTime() - Date.now() < DOCE_HORAS / 2)
      await this.bd.cliente.$executeRaw`SELECT acceso_tocar_sesion(${sesion.id}::uuid, ${new Date(Date.now() + DOCE_HORAS)})`;

    const quien: Persona = {
      sesionId: sesion.id, usuarioId: sesion.user_id, claveDeApiId: null, organizacionId: sesion.active_organization_id, caduca: sesion.expires_at,
      segundoPasoPendiente: persona.mfa_enabled_at !== null && sesion.mfa_verified_at === null,
      rol: null, permisos: new Set(), tiendaUnica: null,
    };
    if (quien.organizacionId) {
      const pertenencia = await this.bd.con({ organizationId: quien.organizacionId, userId: quien.usuarioId }, (tx) =>
        tx.membership.findFirst({
          where: { organizationId: quien.organizacionId!, userId: quien.usuarioId },
          select: { storeId: true, role: { select: { key: true, permissions: { select: { permission: { select: { key: true } } } } } } },
        }));
      if (pertenencia) {
        quien.rol = pertenencia.role.key;
        quien.tiendaUnica = pertenencia.storeId;
        quien.permisos = new Set(pertenencia.role.permissions.map((p) => p.permission.key));
      } else quien.organizacionId = null; // ya no pertenece a esa organización
    }
    return quien;
  }
}
