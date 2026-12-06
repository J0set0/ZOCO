// ZOCO · Entrada al programa: instalación inicial, contraseñas, sesiones, doble paso y enlaces de un solo uso.
import { Inject, Injectable, Logger } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import {
  CLAVE_DE_NADIE, cifrar, cifrarClave, claveAlAzar, codigoDeRescate, comprobarClave, descifrar, enlaceDeDoblePaso, huella,
  mismoTexto, normalizarRescate, nuevoSecretoDeDoblePaso, tramoDelCodigo,
} from "../nucleo/criptografia.js";
import { choca, noEncontrado, noValido, Problema, sinPermiso, sinServicio } from "../nucleo/errores.js";
import { Bd, Correo, Limites, Memoria, TOPES } from "../nucleo/servicios.js";
import type { Persona as Quien } from "../nucleo/acceso.js";

export interface Origen { ip: string; navegador: string | null }
interface Persona { id: string; email: string; name: string; password_hash: string; is_active: boolean; mfa_secret: string | null; mfa_enabled_at: Date | null }

const DOCE_HORAS = 12 * 3600_000;
const datosIncorrectos = (titulo = "El correo o la contraseña no son correctos") =>
  new Problema(401, "acceso.datos_incorrectos", titulo, "Comprueba lo que has escrito y vuelve a intentarlo.");

/** Convierte un nombre en un trozo de dirección: «Bici Sur, S. L.» → «bici-sur-s-l». */
export function aTrozoDeDireccion(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

@Injectable()
export class AccesoServicio {
  private readonly registro = new Logger("Acceso");
  constructor(
    private readonly bd: Bd,
    private readonly limites: Limites,
    private readonly memoria: Memoria,
    private readonly correo: Correo,
    @Inject(CONFIGURACION) private readonly cfg: Configuracion,
  ) {}

  // ───────────── Piezas internas ─────────────
  private async persona(id: string): Promise<Persona | null> {
    return (await this.bd.cliente.$queryRaw<Persona[]>`SELECT * FROM acceso_usuario(${id}::uuid)`)[0] ?? null;
  }

  /** Apunta un suceso de seguridad. No debe impedir nunca la operación principal. */
  async suceso(tipo: string, gravedad: "info" | "warning" | "critical", origen: Origen | null, datos: { usuarioId?: string | null; organizacionId?: string | null; [extra: string]: unknown } = {}): Promise<void> {
    const { usuarioId = null, organizacionId = null, ...resto } = datos;
    try {
      await this.bd.con({ organizationId: organizacionId ?? undefined, userId: usuarioId ?? undefined }, (tx) =>
        tx.securityEvent.createMany({ data: [{ type: tipo, severity: gravedad, organizationId: organizacionId, userId: usuarioId, ip: origen && isIP(origen.ip) ? origen.ip : null, userAgent: origen?.navegador ?? null, data: resto as object }] }));
    } catch (error) {
      this.registro.error(`No se pudo apuntar el suceso ${tipo}`, error instanceof Error ? error.stack : String(error));
    }
  }

  /** Abre una sesión y devuelve su clave (lo único que viaja en la cookie; en la base de datos solo queda su huella). */
  async abrirSesion(usuarioId: string, origen: Origen, organizacionId?: string): Promise<{ clave: string; sesionId: string }> {
    const clave = claveAlAzar();
    const ip = isIP(origen.ip) ? origen.ip : null;
    const filas = await this.bd.cliente.$queryRaw<{ id: string }[]>`
      SELECT acceso_abrir_sesion(${usuarioId}::uuid, ${huella(clave)}, ${new Date(Date.now() + DOCE_HORAS)}, ${ip}::inet, ${origen.navegador?.slice(0, 300) ?? null}) AS id`;
    const sesionId = filas[0]!.id;
    // Entra directamente en su organización (la primera, si tiene varias; se puede cambiar después).
    await this.bd.con({ userId: usuarioId }, async (tx) => {
      const primera = await tx.membership.findFirst({ where: { userId: usuarioId, ...(organizacionId ? { organizationId: organizacionId } : {}) }, orderBy: { createdAt: "asc" }, select: { organizationId: true } });
      if (primera) await tx.session.update({ where: { id: sesionId }, data: { activeOrganizationId: primera.organizationId } });
    });
    return { clave, sesionId };
  }

  /** Crea una organización con quien la crea como propietario. */
  async crearOrganizacion(usuarioId: string, nombre: string): Promise<{ id: string; name: string; slug: string }> {
    const id = randomUUID();
    const base = aTrozoDeDireccion(nombre) || "organizacion";
    for (let intento = 1; intento <= 30; intento++) {
      const slug = intento === 1 ? base : `${base}-${intento}`;
      try {
        return await this.bd.con({ organizationId: id, userId: usuarioId }, async (tx) => {
          const organizacion = await tx.organization.create({ data: { id, name: nombre, slug }, select: { id: true, name: true, slug: true } });
          const propietario = await tx.role.findFirstOrThrow({ where: { organizationId: null, key: "propietario" }, select: { id: true } });
          await tx.membership.create({ data: { organizationId: id, userId: usuarioId, roleId: propietario.id } });
          await tx.auditLog.create({ data: { organizationId: id, actorUserId: usuarioId, action: "organizacion.crear", entityType: "organizacion", entityId: id, data: { nombre } } });
          return organizacion;
        });
      } catch (error) {
        if ((error as { code?: string }).code !== "P2002") throw error; // ese trozo de dirección ya está cogido: se prueba el siguiente
      }
    }
    throw choca("No se ha podido crear la organización", "Prueba con otro nombre.");
  }

  // ───────────── Instalación inicial ─────────────
  async instalacion(): Promise<{ pending: boolean; codeConfigured: boolean; mailConfigured: boolean }> {
    const hay = (await this.bd.cliente.$queryRaw<{ hay: boolean }[]>`SELECT acceso_hay_personas() AS hay`)[0]!.hay;
    return { pending: !hay, codeConfigured: this.cfg.codigoDeInstalacion !== null, mailConfigured: this.correo.configurado };
  }

  async instalar(datos: { code: string; name: string; email: string; password: string; organization: string }, origen: Origen): Promise<{ clave: string }> {
    if (!this.cfg.codigoDeInstalacion)
      throw sinPermiso("Falta el código de instalación. Pon ZOCO_CODIGO_INSTALACION en el archivo .env y reinicia ZOCO.");
    if (!mismoTexto(datos.code.trim(), this.cfg.codigoDeInstalacion)) {
      await this.suceso("instalacion.codigo_incorrecto", "warning", origen);
      throw noValido([{ field: "code", message: "El código de instalación no es correcto" }]);
    }
    const hash = await cifrarClave(datos.password);
    // Un cerrojo evita que dos personas hagan la instalación a la vez y queden dos administradores.
    const usuarioId = await this.bd.cliente.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('zoco.instalacion'))`;
      if ((await tx.$queryRaw<{ hay: boolean }[]>`SELECT acceso_hay_personas() AS hay`)[0]!.hay) return null;
      return (await tx.$queryRaw<{ id: string }[]>`SELECT acceso_registrar_usuario(${datos.email}::citext, ${datos.name}, ${hash}) AS id`)[0]!.id;
    });
    if (!usuarioId) throw choca("ZOCO ya está instalado", "Entra con tu correo y tu contraseña.");
    await this.bd.cliente.$executeRaw`SELECT acceso_confirmar_correo(${usuarioId}::uuid)`;
    const organizacion = await this.crearOrganizacion(usuarioId, datos.organization);
    await this.suceso("instalacion.hecha", "info", origen, { usuarioId, organizacionId: organizacion.id });
    return this.abrirSesion(usuarioId, origen);
  }

  // ───────────── Entrar y salir ─────────────
  async entrar(datos: { email: string; password: string }, origen: Origen): Promise<{ clave: string; secondStepRequired: boolean }> {
    await this.limites.gastar(TOPES.entrada, "correo:" + datos.email);
    const encontrada = (await this.bd.cliente.$queryRaw<{ id: string; password_hash: string; is_active: boolean }[]>`
      SELECT id, password_hash, is_active FROM acceso_usuario_por_correo(${datos.email}::citext)`)[0];
    // Si el correo no existe se hace el mismo trabajo, para que no se note la diferencia en el tiempo de respuesta.
    const coincide = await comprobarClave(datos.password, encontrada?.password_hash ?? (await CLAVE_DE_NADIE));
    if (!encontrada || !coincide || !encontrada.is_active) {
      await this.suceso("entrada.fallida", "warning", origen, { usuarioId: encontrada?.id ?? null, correo: datos.email });
      throw datosIncorrectos();
    }
    await this.limites.olvidar(TOPES.entrada, "correo:" + datos.email);
    const persona = (await this.persona(encontrada.id))!;
    const { clave } = await this.abrirSesion(encontrada.id, origen);
    return { clave, secondStepRequired: persona.mfa_enabled_at !== null };
  }

  async segundoPaso(quien: Quien, codigo: string, origen: Origen): Promise<void> {
    await this.limites.gastar(TOPES.entrada, "doble-paso:" + quien.usuarioId);
    const persona = await this.persona(quien.usuarioId);
    if (!persona?.mfa_secret || !persona.mfa_enabled_at) throw choca("No tienes activado el doble paso");
    let vale = false;
    const tramo = tramoDelCodigo(descifrar(this.cfg.secreto, persona.mfa_secret), codigo);
    if (tramo !== null) {
      // Un código ya usado no vale otra vez, aunque siga dentro de sus 30 segundos.
      let nuevo: string | null;
      try { nuevo = await (await this.memoria.lista()).set(`zoco:doble-paso:${quien.usuarioId}:${tramo}`, "1", "EX", 120, "NX"); }
      catch { throw sinServicio("No se puede comprobar el código ahora mismo. Inténtalo dentro de un momento."); }
      vale = nuevo === "OK";
    } else {
      vale = (await this.bd.cliente.$queryRaw<{ vale: boolean }[]>`SELECT acceso_gastar_codigo_de_rescate(${quien.usuarioId}::uuid, ${huella(normalizarRescate(codigo))}) AS vale`)[0]!.vale;
      if (vale) await this.suceso("doble_paso.codigo_de_rescate_usado", "warning", origen, { usuarioId: quien.usuarioId, organizacionId: quien.organizacionId });
    }
    if (!vale) {
      await this.suceso("doble_paso.fallido", "warning", origen, { usuarioId: quien.usuarioId, organizacionId: quien.organizacionId });
      throw datosIncorrectos("El código no es correcto");
    }
    await this.limites.olvidar(TOPES.entrada, "doble-paso:" + quien.usuarioId);
    await this.bd.cliente.$executeRaw`SELECT acceso_sesion_verificada(${quien.sesionId}::uuid)`;
  }

  async salir(quien: Quien): Promise<void> {
    await this.bd.con({ userId: quien.usuarioId }, (tx) => tx.session.updateMany({ where: { id: quien.sesionId, userId: quien.usuarioId }, data: { revokedAt: new Date() } }));
  }

  async sesion(quien: Quien) {
    const persona = (await this.persona(quien.usuarioId))!;
    const organizacion = quien.organizacionId
      ? await this.bd.con({ organizationId: quien.organizacionId, userId: quien.usuarioId }, (tx) =>
          tx.organization.findUnique({ where: { id: quien.organizacionId! }, select: { id: true, name: true, slug: true } }))
      : null;
    return {
      user: { id: persona.id, name: persona.name, email: persona.email, mfaEnabled: persona.mfa_enabled_at !== null },
      organization: organizacion, role: quien.rol, permissions: [...quien.permisos].sort(), storeId: quien.tiendaUnica,
      secondStepPending: quien.segundoPasoPendiente, expiresAt: quien.caduca,
      // Quien administra la instalación ve además «Actualizaciones» en la configuración.
      installationAdmin: quien.segundoPasoPendiente ? false : await this.administraLaInstalacion(quien.usuarioId),
    };
  }

  async cambiarDeOrganizacion(quien: Quien, organizacionId: string): Promise<void> {
    await this.bd.con({ userId: quien.usuarioId }, async (tx) => {
      const pertenece = await tx.membership.findFirst({ where: { userId: quien.usuarioId, organizationId: organizacionId }, select: { id: true } });
      if (!pertenece) throw noEncontrado("Esa organización");
      await tx.session.update({ where: { id: quien.sesionId }, data: { activeOrganizationId: organizacionId } });
    });
  }

  // ───────────── Sesiones abiertas ─────────────
  async sesiones(quien: Quien) {
    const filas = await this.bd.con({ userId: quien.usuarioId }, (tx) =>
      tx.session.findMany({ where: { userId: quien.usuarioId, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" },
        select: { id: true, ip: true, userAgent: true, createdAt: true, lastSeenAt: true } }));
    return { data: filas.map((s) => ({ ...s, current: s.id === quien.sesionId })) };
  }

  async cerrarSesion(quien: Quien, sesionId: string): Promise<void> {
    const r = await this.bd.con({ userId: quien.usuarioId }, (tx) =>
      tx.session.updateMany({ where: { id: sesionId, userId: quien.usuarioId, revokedAt: null }, data: { revokedAt: new Date() } }));
    if (r.count === 0) throw noEncontrado("Esa sesión");
  }

  async cerrarLasDemas(quien: Quien): Promise<{ closed: number }> {
    const r = await this.bd.con({ userId: quien.usuarioId }, (tx) =>
      tx.session.updateMany({ where: { userId: quien.usuarioId, revokedAt: null, id: { not: quien.sesionId } }, data: { revokedAt: new Date() } }));
    return { closed: r.count };
  }

  // ───────────── Contraseña ─────────────
  /** Siempre responde igual, exista o no el correo: así nadie puede averiguar quién tiene cuenta. */
  async olvide(correoPedido: string, origen: Origen): Promise<void> {
    await this.limites.gastar(TOPES.entrada, "olvido:" + correoPedido);
    const persona = (await this.bd.cliente.$queryRaw<{ id: string; is_active: boolean }[]>`SELECT id, is_active FROM acceso_usuario_por_correo(${correoPedido}::citext)`)[0];
    if (!persona?.is_active) return;
    const enlace = claveAlAzar();
    await this.bd.cliente.$executeRaw`SELECT acceso_crear_enlace(${persona.id}::uuid, 'password_reset'::token_purpose, ${huella(enlace)}, ${new Date(Date.now() + 3600_000)})`;
    await this.suceso("clave.enlace_pedido", "info", origen, { usuarioId: persona.id });
    // El envío no se espera: tardar más cuando el correo existe delataría que existe.
    void this.correo.enviar({
      para: correoPedido, asunto: "Cambia tu contraseña de ZOCO",
      texto: `Hola:\n\nHas pedido cambiar tu contraseña de ZOCO. Abre este enlace para elegir una nueva. Vale durante una hora y solo una vez.\n\n${this.cfg.urlPanel}/restablecer?clave=${enlace}\n\nSi no lo has pedido tú, no hagas nada: tu contraseña sigue siendo la misma.\n`,
    }).catch((error: unknown) => this.registro.error("No se pudo enviar el correo de cambio de contraseña", error instanceof Error ? error.stack : String(error)));
  }

  async restablecer(datos: { token: string; password: string }, origen: Origen): Promise<void> {
    const hash = await cifrarClave(datos.password);
    const usuarioId = (await this.bd.cliente.$queryRaw<{ de: string | null }[]>`SELECT acceso_usar_enlace(${huella(datos.token)}, 'password_reset'::token_purpose) AS de`)[0]!.de;
    if (!usuarioId) throw noValido([{ field: "token", message: "El enlace no vale o ha caducado. Pide otro." }], "El enlace no vale");
    // Se cierran todas sus sesiones: si alguien había entrado con la contraseña antigua, se queda fuera.
    await this.bd.cliente.$executeRaw`SELECT acceso_cambiar_clave(${usuarioId}::uuid, ${hash}, NULL::uuid)`;
    await this.bd.cliente.$executeRaw`SELECT acceso_confirmar_correo(${usuarioId}::uuid)`;
    await this.suceso("clave.cambiada", "info", origen, { usuarioId, por: "enlace" });
  }

  private async exigirClave(quien: Quien, clave: string, campo: string): Promise<Persona> {
    await this.limites.gastar(TOPES.entrada, "clave:" + quien.usuarioId);
    const persona = (await this.persona(quien.usuarioId))!;
    if (!(await comprobarClave(clave, persona.password_hash))) throw noValido([{ field: campo, message: "La contraseña no es correcta" }]);
    await this.limites.olvidar(TOPES.entrada, "clave:" + quien.usuarioId);
    return persona;
  }

  /** Vuelve a pedir la contraseña antes de algo delicado, aunque la persona ya haya entrado. */
  async confirmarClave(quien: Quien, clave: string, campo = "password"): Promise<void> {
    await this.exigirClave(quien, clave, campo);
  }

  /** Si esta persona administra la instalación: es propietaria de la primera organización, la que se creó al instalar ZOCO. */
  async administraLaInstalacion(usuarioId: string | null): Promise<boolean> {
    if (!usuarioId) return false;
    return (await this.bd.cliente.$queryRaw<{ si: boolean }[]>`SELECT acceso_administra_la_instalacion(${usuarioId}::uuid) AS si`)[0]!.si;
  }

  async cambiarClave(quien: Quien, datos: { currentPassword: string; newPassword: string }, origen: Origen): Promise<void> {
    await this.exigirClave(quien, datos.currentPassword, "currentPassword");
    const hash = await cifrarClave(datos.newPassword);
    await this.bd.cliente.$executeRaw`SELECT acceso_cambiar_clave(${quien.usuarioId}::uuid, ${hash}, ${quien.sesionId}::uuid)`;
    await this.suceso("clave.cambiada", "info", origen, { usuarioId: quien.usuarioId, organizacionId: quien.organizacionId, por: "la persona" });
  }

  // ───────────── Doble paso ─────────────
  async prepararDoblePaso(quien: Quien): Promise<{ secret: string; uri: string }> {
    const persona = (await this.persona(quien.usuarioId))!;
    if (persona.mfa_enabled_at) throw choca("Ya tienes activado el doble paso", "Para cambiar de móvil, desactívalo y vuelve a activarlo.");
    const secreto = nuevoSecretoDeDoblePaso();
    await this.bd.cliente.$executeRaw`SELECT acceso_guardar_doble_paso(${quien.usuarioId}::uuid, ${cifrar(this.cfg.secreto, secreto)})`;
    return { secret: secreto, uri: enlaceDeDoblePaso(secreto, persona.email) };
  }

  private async nuevosCodigosDeRescate(usuarioId: string): Promise<string[]> {
    const codigos = Array.from({ length: 10 }, () => codigoDeRescate());
    await this.bd.con({ userId: usuarioId }, async (tx) => {
      await tx.mfaRecoveryCode.deleteMany({ where: { userId: usuarioId } });
      await tx.mfaRecoveryCode.createMany({ data: codigos.map((c) => ({ userId: usuarioId, codeHash: huella(normalizarRescate(c)) })) });
    });
    return codigos;
  }

  async activarDoblePaso(quien: Quien, codigo: string, origen: Origen): Promise<{ recoveryCodes: string[] }> {
    await this.limites.gastar(TOPES.entrada, "doble-paso:" + quien.usuarioId);
    const persona = (await this.persona(quien.usuarioId))!;
    if (persona.mfa_enabled_at) throw choca("Ya tienes activado el doble paso");
    if (!persona.mfa_secret) throw choca("Primero hay que preparar el doble paso", "Vuelve a empezar la activación.");
    if (tramoDelCodigo(descifrar(this.cfg.secreto, persona.mfa_secret), codigo) === null)
      throw noValido([{ field: "code", message: "El código no es correcto. Comprueba que la hora de tu móvil está bien." }]);
    await this.limites.olvidar(TOPES.entrada, "doble-paso:" + quien.usuarioId);
    await this.bd.cliente.$executeRaw`SELECT acceso_activar_doble_paso(${quien.usuarioId}::uuid)`;
    await this.bd.cliente.$executeRaw`SELECT acceso_sesion_verificada(${quien.sesionId}::uuid)`;
    await this.suceso("doble_paso.activado", "info", origen, { usuarioId: quien.usuarioId, organizacionId: quien.organizacionId });
    return { recoveryCodes: await this.nuevosCodigosDeRescate(quien.usuarioId) };
  }

  async quitarDoblePaso(quien: Quien, clave: string, origen: Origen): Promise<void> {
    await this.exigirClave(quien, clave, "password");
    await this.bd.cliente.$executeRaw`SELECT acceso_quitar_doble_paso(${quien.usuarioId}::uuid)`;
    await this.suceso("doble_paso.desactivado", "warning", origen, { usuarioId: quien.usuarioId, organizacionId: quien.organizacionId });
  }

  async renovarCodigosDeRescate(quien: Quien, clave: string): Promise<{ recoveryCodes: string[] }> {
    const persona = await this.exigirClave(quien, clave, "password");
    if (!persona.mfa_enabled_at) throw choca("No tienes activado el doble paso");
    return { recoveryCodes: await this.nuevosCodigosDeRescate(quien.usuarioId) };
  }
}
