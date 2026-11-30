// ZOCO · La organización: sus personas, invitaciones, roles, claves de la API y registro de actividad.
import { Inject, Injectable, Logger } from "@nestjs/common";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { AccesoServicio, aTrozoDeDireccion, type Origen } from "../acceso/acceso.servicio.js";
import { contextoDe, type Persona, type Quien } from "../nucleo/acceso.js";
import { anotar, enPagina, trozo, type Pagina } from "../nucleo/comun.js";
import { cifrarClave, claveAlAzar, comprobarClave, huella } from "../nucleo/criptografia.js";
import { choca, noEncontrado, noValido, sinPermiso } from "../nucleo/errores.js";
import { Bd, Correo, Limites, TOPES } from "../nucleo/servicios.js";
import type { Tx } from "@zoco/database";

const SIETE_DIAS = 7 * 24 * 3600_000;
const ROL = { select: { id: true, key: true, name: true, organizationId: true, permissions: { select: { permission: { select: { key: true } } } } } } as const;
type RolConPermisos = { id: string; key: string; name: string; organizationId: string | null; permissions: { permission: { key: string } }[] };
const permisosDe = (rol: RolConPermisos): string[] => rol.permissions.map((p) => p.permission.key).sort();
const verRol = (rol: RolConPermisos) => ({ id: rol.id, key: rol.key, name: rol.name, system: rol.organizationId === null, permissions: permisosDe(rol) });

@Injectable()
export class OrganizacionServicio {
  private readonly registro = new Logger("Organizacion");
  constructor(
    private readonly bd: Bd,
    private readonly acceso: AccesoServicio,
    private readonly limites: Limites,
    private readonly correo: Correo,
    @Inject(CONFIGURACION) private readonly cfg: Configuracion,
  ) {}

  /** Nadie puede dar más de lo que tiene: así quien gestiona personas no puede hacerse (ni hacer a otro) propietario. */
  private exigirQueLosTenga(quien: Quien, permisos: string[], que: string): void {
    const faltan = permisos.filter((p) => !quien.permisos.has(p));
    if (faltan.length) throw sinPermiso(`No puedes ${que}: incluye permisos que tú no tienes (${faltan.join(", ")}).`);
  }

  private async rol(tx: Tx, id: string): Promise<RolConPermisos> {
    const rol = await tx.role.findUnique({ where: { id }, ...ROL });
    if (!rol) throw noValido([{ field: "roleId", message: "Ese rol no existe" }]);
    return rol;
  }

  private async tienda(tx: Tx, id: string | null | undefined): Promise<void> {
    if (id && !(await tx.store.findUnique({ where: { id }, select: { id: true } }))) throw noValido([{ field: "storeId", message: "Esa tienda no existe" }]);
  }

  // ───────────── Organizaciones ─────────────
  async mias(persona: Persona) {
    const pertenencias = await this.bd.con({ userId: persona.usuarioId }, (tx) =>
      tx.membership.findMany({ where: { userId: persona.usuarioId }, orderBy: { createdAt: "asc" }, select: { organizationId: true, role: { select: { key: true, name: true } } } }));
    const data = [];
    for (const p of pertenencias) {
      // El nombre de cada organización solo se puede leer estando dentro de ella.
      const o = await this.bd.con({ organizationId: p.organizationId, userId: persona.usuarioId }, (tx) =>
        tx.organization.findUnique({ where: { id: p.organizationId }, select: { id: true, name: true, slug: true, deletedAt: true } }));
      if (o && !o.deletedAt) data.push({ id: o.id, name: o.name, slug: o.slug, role: p.role, current: o.id === persona.organizacionId });
    }
    return { data };
  }

  crear(persona: Persona, nombre: string) { return this.acceso.crearOrganizacion(persona.usuarioId, nombre); }

  async actual(quien: Quien) {
    if (!quien.organizacionId) throw noEncontrado("Tu organización");
    const o = await this.bd.con(contextoDe(quien), (tx) => tx.organization.findUnique({ where: { id: quien.organizacionId! }, select: { id: true, name: true, slug: true, createdAt: true, billing: true } }));
    if (!o) throw noEncontrado("Tu organización");
    return o;
  }

  /** Cambia el nombre y los datos fiscales. Los datos fiscales nuevos solo valen para las facturas que se emitan desde ahora. */
  async cambiar(quien: Quien, datos: { name?: string; billing?: object | null }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const o = await tx.organization.update({ where: { id: quien.organizacionId! }, data: { ...(datos.name ? { name: datos.name } : {}), ...(datos.billing !== undefined ? { billing: datos.billing ?? {} } : {}), updatedAt: new Date() },
        select: { id: true, name: true, slug: true, createdAt: true, billing: true } });
      if (datos.name) await anotar(tx, quien, "organizacion.cambiar", "organizacion", o.id, { nombre: datos.name });
      if (datos.billing !== undefined) await anotar(tx, quien, "organizacion.facturacion", "organizacion", o.id, {});
      return o;
    });
  }

  // ───────────── Personas ─────────────
  async personas(quien: Quien, pagina: Pagina) {
    const filas = await this.bd.con(contextoDe(quien), (tx) =>
      tx.membership.findMany({
        where: { organizationId: quien.organizacionId! }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], ...trozo(pagina),
        select: { id: true, createdAt: true, storeId: true, store: { select: { name: true } }, role: { select: { id: true, key: true, name: true } },
          user: { select: { id: true, name: true, email: true, lastLoginAt: true, mfaEnabledAt: true } } },
      }));
    return enPagina(filas.map((m) => ({ id: m.id, joinedAt: m.createdAt, role: m.role, storeId: m.storeId, storeName: m.store?.name ?? null,
      user: { id: m.user.id, name: m.user.name, email: m.user.email, lastLoginAt: m.user.lastLoginAt, mfaEnabled: m.user.mfaEnabledAt !== null }, you: m.user.id === quien.usuarioId })), pagina);
  }

  /** Comprueba que quien llama puede tocar esa pertenencia, y que no se deja a la organización sin propietario. */
  private async pertenenciaTocable(tx: Tx, quien: Quien, id: string, dejaDeSerPropietario: boolean) {
    const m = await tx.membership.findUnique({ where: { id }, select: { id: true, userId: true, role: ROL } });
    if (!m) throw noEncontrado("Esa persona");
    this.exigirQueLosTenga(quien, permisosDe(m.role), "cambiar a esta persona");
    if (m.role.key === "propietario" && m.role.organizationId === null && dejaDeSerPropietario) {
      const propietarios = await tx.membership.count({ where: { organizationId: quien.organizacionId!, role: { key: "propietario", organizationId: null } } });
      if (propietarios <= 1) throw choca("La organización no puede quedarse sin propietario", "Antes, haz propietaria a otra persona.");
    }
    return m;
  }

  async cambiarPersona(quien: Quien, id: string, datos: { roleId?: string; storeId?: string | null }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const nuevo = datos.roleId ? await this.rol(tx, datos.roleId) : null;
      const sigueSiendoPropietario = !nuevo || (nuevo.key === "propietario" && nuevo.organizationId === null);
      const m = await this.pertenenciaTocable(tx, quien, id, !sigueSiendoPropietario);
      if (nuevo) this.exigirQueLosTenga(quien, permisosDe(nuevo), "dar ese rol");
      await this.tienda(tx, datos.storeId);
      const hecho = await tx.membership.update({ where: { id }, data: { ...(nuevo ? { roleId: nuevo.id } : {}), ...(datos.storeId !== undefined ? { storeId: datos.storeId } : {}) },
        select: { id: true, storeId: true, role: { select: { id: true, key: true, name: true } } } });
      await anotar(tx, quien, "persona.cambiar", "persona", m.userId, { rol: hecho.role.key, tienda: hecho.storeId });
      return hecho;
    });
  }

  async quitarPersona(quien: Quien, id: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      const m = await this.pertenenciaTocable(tx, quien, id, true);
      await tx.membership.delete({ where: { id } });
      await anotar(tx, quien, "persona.quitar", "persona", m.userId);
    });
  }

  // ───────────── Invitaciones ─────────────
  async invitaciones(quien: Quien, pagina: Pagina) {
    const filas = await this.bd.con(contextoDe(quien), (tx) =>
      tx.invitation.findMany({ where: { organizationId: quien.organizacionId!, acceptedAt: null, revokedAt: null }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...trozo(pagina),
        select: { id: true, email: true, createdAt: true, expiresAt: true, storeId: true, role: { select: { id: true, key: true, name: true } }, invitedBy: { select: { name: true } } } }));
    return enPagina(filas.map((i) => ({ ...i, expired: i.expiresAt < new Date() })), pagina);
  }

  async invitar(quien: Quien, datos: { email: string; roleId: string; storeId?: string | null }) {
    const enlace = claveAlAzar();
    const invitacion = await this.bd.con(contextoDe(quien), async (tx) => {
      const rol = await this.rol(tx, datos.roleId);
      this.exigirQueLosTenga(quien, permisosDe(rol), "invitar con ese rol");
      await this.tienda(tx, datos.storeId);
      if (await tx.membership.findFirst({ where: { organizationId: quien.organizacionId!, user: { email: datos.email } }, select: { id: true } }))
        throw choca("Esa persona ya está en la organización");
      // Una invitación caducada deja sitio a una nueva.
      await tx.invitation.updateMany({ where: { organizationId: quien.organizacionId!, email: datos.email, acceptedAt: null, revokedAt: null, expiresAt: { lt: new Date() } }, data: { revokedAt: new Date() } });
      if (await tx.invitation.findFirst({ where: { organizationId: quien.organizacionId!, email: datos.email, acceptedAt: null, revokedAt: null }, select: { id: true } }))
        throw choca("Ya hay una invitación pendiente para ese correo", "Anúlala si quieres enviar otra.");
      const creada = await tx.invitation.create({
        data: { organizationId: quien.organizacionId!, email: datos.email, roleId: rol.id, storeId: datos.storeId ?? null, invitedById: quien.usuarioId, tokenHash: huella(enlace), expiresAt: new Date(Date.now() + SIETE_DIAS) },
        select: { id: true, email: true, expiresAt: true, role: { select: { id: true, key: true, name: true } }, organization: { select: { name: true } } } });
      await anotar(tx, quien, "invitacion.crear", "invitacion", creada.id, { correo: datos.email, rol: rol.key });
      return creada;
    });
    const direccion = `${this.cfg.urlPanel}/invitacion?clave=${enlace}`;
    let enviada = false;
    if (this.correo.configurado) {
      try {
        await this.correo.enviar({ para: invitacion.email, asunto: `Te invitan a ${invitacion.organization.name} en ZOCO`,
          texto: `Hola:\n\nTe han invitado a entrar en «${invitacion.organization.name}» en ZOCO, como ${invitacion.role.name}.\n\nAbre este enlace para aceptar. Vale durante siete días.\n\n${direccion}\n\nSi no esperabas esta invitación, no hagas nada.\n` });
        enviada = true;
      } catch (error) { this.registro.error("No se pudo enviar la invitación por correo", error instanceof Error ? error.stack : String(error)); }
    }
    // El enlace se devuelve una sola vez, para poder pasarlo a mano si el correo no está configurado o falla.
    return { id: invitacion.id, email: invitacion.email, role: invitacion.role, expiresAt: invitacion.expiresAt, link: direccion, emailed: enviada };
  }

  async anularInvitacion(quien: Quien, id: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      const r = await tx.invitation.updateMany({ where: { id, organizationId: quien.organizacionId!, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
      if (r.count === 0) throw noEncontrado("Esa invitación");
      await anotar(tx, quien, "invitacion.anular", "invitacion", id);
    });
  }

  private async invitacionViva(enlace: string) {
    const i = (await this.bd.cliente.$queryRaw<{ id: string; organization_id: string; organization_name: string; email: string; role_id: string; role_name: string;
      store_id: string | null; expires_at: Date; accepted_at: Date | null; revoked_at: Date | null; user_id: string | null }[]>`SELECT * FROM acceso_invitacion(${huella(enlace)})`)[0];
    if (!i || i.accepted_at || i.revoked_at || i.expires_at < new Date()) throw noValido([{ field: "token", message: "La invitación ya no vale. Pide que te envíen otra." }], "La invitación no vale");
    return i;
  }

  async verInvitacion(enlace: string) {
    const i = await this.invitacionViva(enlace);
    return { organizationName: i.organization_name, email: i.email, roleName: i.role_name, accountExists: i.user_id !== null, expiresAt: i.expires_at };
  }

  async aceptarInvitacion(enlace: string, datos: { name?: string; password: string }, origen: Origen): Promise<{ clave: string }> {
    const i = await this.invitacionViva(enlace);
    await this.limites.gastar(TOPES.entrada, "invitacion:" + i.id);
    let usuarioId = i.user_id;
    if (usuarioId) {
      // Ya tiene cuenta: tiene que demostrar que es suya con su contraseña.
      const persona = (await this.bd.cliente.$queryRaw<{ password_hash: string; is_active: boolean }[]>`SELECT password_hash, is_active FROM acceso_usuario(${usuarioId}::uuid)`)[0];
      if (!persona?.is_active || !(await comprobarClave(datos.password, persona.password_hash))) throw noValido([{ field: "password", message: "La contraseña no es correcta" }]);
    } else {
      if (!datos.name) throw noValido([{ field: "name", message: "Escribe tu nombre" }]);
      const hash = await cifrarClave(datos.password);
      usuarioId = (await this.bd.cliente.$queryRaw<{ id: string }[]>`SELECT acceso_registrar_usuario(${i.email}::citext, ${datos.name}, ${hash}) AS id`)[0]!.id;
      // Ha llegado por un enlace enviado a ese correo: queda confirmado.
      await this.bd.cliente.$executeRaw`SELECT acceso_confirmar_correo(${usuarioId}::uuid)`;
    }
    const id = usuarioId;
    await this.bd.con({ organizationId: i.organization_id, userId: id }, async (tx) => {
      const gastada = await tx.invitation.updateMany({ where: { id: i.id, acceptedAt: null, revokedAt: null }, data: { acceptedAt: new Date() } });
      if (gastada.count === 0) throw noValido([{ field: "token", message: "La invitación ya no vale. Pide que te envíen otra." }], "La invitación no vale");
      if (!(await tx.membership.findFirst({ where: { organizationId: i.organization_id, userId: id }, select: { id: true } })))
        await tx.membership.create({ data: { organizationId: i.organization_id, userId: id, roleId: i.role_id, storeId: i.store_id } });
      await tx.auditLog.create({ data: { organizationId: i.organization_id, actorUserId: id, action: "invitacion.aceptar", entityType: "invitacion", entityId: i.id, data: { correo: i.email } } });
    });
    await this.limites.olvidar(TOPES.entrada, "invitacion:" + i.id);
    return this.acceso.abrirSesion(id, origen, i.organization_id);
  }

  // ───────────── Roles y permisos ─────────────
  async permisos() {
    return { data: await this.bd.cliente.permission.findMany({ orderBy: { key: "asc" }, select: { key: true, description: true } }) };
  }

  async roles(quien: Quien) {
    const roles = await this.bd.con(contextoDe(quien), (tx) =>
      tx.role.findMany({ orderBy: [{ organizationId: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }], select: { ...ROL.select, _count: { select: { memberships: true } } } }));
    return { data: roles.map((r) => ({ ...verRol(r), members: r._count.memberships })) };
  }

  private async permisosValidos(tx: Tx, quien: Quien, claves: string[]): Promise<{ id: string }[]> {
    const unicos = [...new Set(claves)];
    const encontrados = await tx.permission.findMany({ where: { key: { in: unicos } }, select: { id: true, key: true } });
    const desconocidos = unicos.filter((k) => !encontrados.some((p) => p.key === k));
    if (desconocidos.length) throw noValido([{ field: "permissions", message: `Estos permisos no existen: ${desconocidos.join(", ")}` }]);
    this.exigirQueLosTenga(quien, unicos, "crear un rol con esos permisos");
    return encontrados.map((p) => ({ id: p.id }));
  }

  async crearRol(quien: Quien, datos: { name: string; permissions: string[] }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const permisos = await this.permisosValidos(tx, quien, datos.permissions);
      const clave = aTrozoDeDireccion(datos.name) || "rol";
      if (await tx.role.findFirst({ where: { key: clave, OR: [{ organizationId: quien.organizacionId! }, { organizationId: null }] }, select: { id: true } }))
        throw choca("Ya hay un rol con ese nombre");
      const rol = await tx.role.create({ data: { organizationId: quien.organizacionId!, key: clave, name: datos.name }, select: { id: true } });
      await tx.rolePermission.createMany({ data: permisos.map((p) => ({ roleId: rol.id, permissionId: p.id })) });
      await anotar(tx, quien, "rol.crear", "rol", rol.id, { nombre: datos.name, permisos: datos.permissions });
      return verRol(await this.rol(tx, rol.id));
    });
  }

  private async rolPropio(tx: Tx, id: string): Promise<RolConPermisos> {
    const rol = await tx.role.findUnique({ where: { id }, ...ROL });
    if (!rol) throw noEncontrado("Ese rol");
    if (rol.organizationId === null) throw sinPermiso("Los roles de sistema no se pueden cambiar ni borrar. Crea uno propio a partir de ellos.");
    return rol;
  }

  async verRol(quien: Quien, id: string) {
    const rol = await this.bd.con(contextoDe(quien), (tx) => tx.role.findUnique({ where: { id }, ...ROL }));
    if (!rol) throw noEncontrado("Ese rol");
    return verRol(rol);
  }

  async cambiarRol(quien: Quien, id: string, datos: { name?: string; permissions?: string[] }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const rol = await this.rolPropio(tx, id);
      this.exigirQueLosTenga(quien, permisosDe(rol), "cambiar este rol");
      if (datos.name) await tx.role.update({ where: { id }, data: { name: datos.name } });
      if (datos.permissions) {
        const permisos = await this.permisosValidos(tx, quien, datos.permissions);
        await tx.rolePermission.deleteMany({ where: { roleId: id } });
        await tx.rolePermission.createMany({ data: permisos.map((p) => ({ roleId: id, permissionId: p.id })) });
      }
      await anotar(tx, quien, "rol.cambiar", "rol", id, datos);
      return verRol(await this.rol(tx, id));
    });
  }

  async borrarRol(quien: Quien, id: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      const rol = await this.rolPropio(tx, id);
      const [enUso, invitando] = await Promise.all([tx.membership.count({ where: { roleId: id } }), tx.invitation.count({ where: { roleId: id, acceptedAt: null, revokedAt: null } })]);
      if (enUso || invitando) throw choca("Ese rol está en uso", "Cambia antes de rol a las personas e invitaciones que lo tienen.");
      await tx.invitation.deleteMany({ where: { roleId: id } });
      await tx.role.delete({ where: { id } });
      await anotar(tx, quien, "rol.borrar", "rol", id, { nombre: rol.name });
    });
  }

  // ───────────── Claves de la API ─────────────
  async claves(quien: Quien, pagina: Pagina) {
    const filas = await this.bd.con(contextoDe(quien), (tx) =>
      tx.apiKey.findMany({ where: { organizationId: quien.organizacionId! }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...trozo(pagina),
        select: { id: true, name: true, keyPrefix: true, scopes: true, storeId: true, createdAt: true, lastUsedAt: true, expiresAt: true, revokedAt: true, createdBy: { select: { name: true } } } }));
    return enPagina(filas, pagina);
  }

  async crearClave(quien: Quien, datos: { name: string; scopes: string[]; storeId?: string | null; expiresAt?: Date | null }) {
    const secreta = `zoco_${claveAlAzar(6)}_${claveAlAzar(32)}`;
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.permisosValidos(tx, quien, datos.scopes);
      await this.tienda(tx, datos.storeId);
      const creada = await tx.apiKey.create({
        data: { organizationId: quien.organizacionId!, storeId: datos.storeId ?? null, name: datos.name, keyPrefix: secreta.slice(0, 13), keyHash: huella(secreta), scopes: [...new Set(datos.scopes)].sort(), expiresAt: datos.expiresAt ?? null, createdById: quien.usuarioId },
        select: { id: true, name: true, keyPrefix: true, scopes: true, storeId: true, createdAt: true, expiresAt: true } });
      await anotar(tx, quien, "clave_api.crear", "clave_api", creada.id, { nombre: datos.name, permisos: creada.scopes });
      // La clave completa solo se enseña ahora: después no hay forma de recuperarla.
      return { ...creada, key: secreta };
    });
  }

  async anularClave(quien: Quien, id: string): Promise<void> {
    await this.bd.con(contextoDe(quien), async (tx) => {
      const r = await tx.apiKey.updateMany({ where: { id, organizationId: quien.organizacionId!, revokedAt: null }, data: { revokedAt: new Date(), updatedAt: new Date() } });
      if (r.count === 0) throw noEncontrado("Esa clave");
      await anotar(tx, quien, "clave_api.anular", "clave_api", id);
    });
  }

  // ───────────── Registro de actividad ─────────────
  async actividad(quien: Quien, pagina: Pagina, filtros: { action?: string; actorUserId?: string; from?: Date; to?: Date }) {
    const filas = await this.bd.con(contextoDe(quien), (tx) =>
      tx.auditLog.findMany({
        where: { organizationId: quien.organizacionId!, ...(quien.tiendaUnica ? { storeId: quien.tiendaUnica } : {}), ...(filtros.action ? { action: { startsWith: filtros.action } } : {}),
          ...(filtros.actorUserId ? { actorUserId: filtros.actorUserId } : {}), ...(filtros.from || filtros.to ? { createdAt: { ...(filtros.from ? { gte: filtros.from } : {}), ...(filtros.to ? { lte: filtros.to } : {}) } } : {}) },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...trozo(pagina),
        select: { id: true, createdAt: true, action: true, entityType: true, entityId: true, actorType: true, storeId: true, data: true, actor: { select: { id: true, name: true } } } }));
    return enPagina(filas, pagina);
  }
}
