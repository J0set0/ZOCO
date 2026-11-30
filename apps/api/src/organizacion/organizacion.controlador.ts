import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query, Req, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { COOKIE_DE_SELLO, COOKIE_DE_SESION, ConSesion, direccionDe, Llama, Permiso, Publico, Yo, type Persona, type Peticion, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { selloDeSesion } from "../nucleo/criptografia.js";
import { TOPES } from "../nucleo/servicios.js";
import { claveNueva, correo, leer, textoCorto, z } from "../nucleo/validar.js";
import { DatosFiscales } from "../facturas/fiscal.esquema.js";
import { OrganizacionServicio } from "./organizacion.servicio.js";

const Nombre = z.object({ name: textoCorto("el nombre") });
const CambiarOrganizacion = z.object({ name: textoCorto("el nombre"), billing: DatosFiscales.nullable() }).partial().strict().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");
const tiendaOpcional = z.uuid("Esa tienda no existe").nullable().optional();
const CambiarPersona = z.object({ roleId: z.uuid("Ese rol no existe").optional(), storeId: tiendaOpcional }).refine((d) => d.roleId !== undefined || d.storeId !== undefined, "No hay nada que cambiar");
const Invitar = z.object({ email: correo, roleId: z.uuid("Elige un rol"), storeId: tiendaOpcional });
const Aceptar = z.object({ name: textoCorto("tu nombre").optional(), password: z.string({ error: "Escribe una contraseña" }).min(1, "Escribe una contraseña").max(200) });
const permisos = z.array(z.string().regex(/^[a-z_]+\.[a-z_]+$/, "Ese permiso no existe"), { error: "Elige los permisos" }).max(60);
const CrearRol = z.object({ name: textoCorto("el nombre del rol", 60), permissions: permisos });
const CambiarRol = z.object({ name: textoCorto("el nombre del rol", 60).optional(), permissions: permisos.optional() }).refine((d) => d.name !== undefined || d.permissions !== undefined, "No hay nada que cambiar");
const CrearClave = z.object({ name: textoCorto("un nombre para reconocerla", 60), scopes: permisos.min(1, "Elige al menos un permiso"), storeId: tiendaOpcional,
  expiresAt: z.coerce.date({ error: "Esa fecha no es válida" }).refine((f) => f > new Date(), "La caducidad debe ser una fecha futura").nullable().optional() });
const Actividad = Pagina.extend({ action: z.string().max(60).optional(), actorUserId: z.uuid("Esa persona no existe").optional(),
  from: z.coerce.date({ error: "Esa fecha no es válida" }).optional(), to: z.coerce.date({ error: "Esa fecha no es válida" }).optional() });
const Enlace = z.string().min(20, "La invitación no vale").max(200);

@ApiTags("Organización")
@Controller()
export class OrganizacionControlador {
  constructor(private readonly organizacion: OrganizacionServicio, @Inject(CONFIGURACION) private readonly cfg: Configuracion) {}

  @Get("organizations") @ConSesion()
  @ApiOperation({ summary: "Organizaciones a las que pertenezco" })
  mias(@Yo() yo: Persona) { return this.organizacion.mias(yo); }

  @Post("organizations") @ConSesion()
  @ApiOperation({ summary: "Crear una organización" })
  crear(@Yo() yo: Persona, @Body() cuerpo: unknown) { return this.organizacion.crear(yo, leer(Nombre, cuerpo).name); }

  @Get("organizations/current") @ConSesion()
  @ApiOperation({ summary: "Datos de la organización en la que estoy" })
  actual(@Yo() yo: Persona) { return this.organizacion.actual(yo); }

  @Patch("organizations/current") @Permiso("organizacion.administrar")
  @ApiOperation({ summary: "Cambiar los datos de la organización" })
  cambiar(@Llama() quien: Quien, @Body() cuerpo: unknown) { return this.organizacion.cambiar(quien, leer(CambiarOrganizacion, cuerpo)); }

  @Get("members") @Permiso("usuarios.gestionar")
  @ApiOperation({ summary: "Personas de la organización" })
  personas(@Llama() quien: Quien, @Query() consulta: unknown) { return this.organizacion.personas(quien, leer(Pagina, consulta)); }

  @Patch("members/:memberId") @Permiso("usuarios.gestionar")
  @ApiOperation({ summary: "Cambiar el rol de una persona o su tienda" })
  cambiarPersona(@Llama() quien: Quien, @Param("memberId") id: string, @Body() cuerpo: unknown) { return this.organizacion.cambiarPersona(quien, leer(Identificador, id), leer(CambiarPersona, cuerpo)); }

  @Delete("members/:memberId") @HttpCode(204) @Permiso("usuarios.gestionar")
  @ApiOperation({ summary: "Quitar a una persona de la organización" })
  async quitarPersona(@Llama() quien: Quien, @Param("memberId") id: string) { await this.organizacion.quitarPersona(quien, leer(Identificador, id)); }

  @Get("invitations") @Permiso("usuarios.gestionar")
  @ApiOperation({ summary: "Invitaciones pendientes" })
  invitaciones(@Llama() quien: Quien, @Query() consulta: unknown) { return this.organizacion.invitaciones(quien, leer(Pagina, consulta)); }

  @Post("invitations") @Permiso("usuarios.gestionar")
  @ApiOperation({ summary: "Invitar a una persona" })
  invitar(@Llama() quien: Quien, @Body() cuerpo: unknown) { return this.organizacion.invitar(quien, leer(Invitar, cuerpo)); }

  @Delete("invitations/:invitacionId") @HttpCode(204) @Permiso("usuarios.gestionar")
  @ApiOperation({ summary: "Anular una invitación" })
  async anularInvitacion(@Llama() quien: Quien, @Param("invitacionId") id: string) { await this.organizacion.anularInvitacion(quien, leer(Identificador, id)); }

  @Get("auth/invitations/:token") @Publico()
  @ApiOperation({ summary: "Ver una invitación antes de aceptarla" })
  verInvitacion(@Param("token") enlace: string) { return this.organizacion.verInvitacion(leer(Enlace, enlace)); }

  @Post("auth/invitations/:token/accept") @HttpCode(200) @Publico(TOPES.entrada)
  @ApiOperation({ summary: "Aceptar una invitación" })
  async aceptarInvitacion(@Param("token") enlace: string, @Body() cuerpo: unknown, @Req() peticion: Peticion, @Res({ passthrough: true }) respuesta: Response) {
    const datos = leer(Aceptar, cuerpo);
    const ver = await this.organizacion.verInvitacion(leer(Enlace, enlace));
    if (!ver.accountExists) leer(z.object({ password: claveNueva }), { password: datos.password }); // cuenta nueva: la contraseña debe ser buena
    const { clave } = await this.organizacion.aceptarInvitacion(enlace, datos, { ip: direccionDe(peticion), navegador: typeof peticion.headers["user-agent"] === "string" ? peticion.headers["user-agent"] : null });
    const comunes = { path: "/", sameSite: "lax" as const, secure: this.cfg.urlPanel.startsWith("https://"), maxAge: 7 * 24 * 3600_000 };
    respuesta.cookie(COOKIE_DE_SESION, clave, { ...comunes, httpOnly: true });
    respuesta.cookie(COOKIE_DE_SELLO, selloDeSesion(this.cfg.secreto, clave), { ...comunes, httpOnly: false });
    return { ok: true };
  }

  @Get("permissions") @ConSesion()
  @ApiOperation({ summary: "Catálogo de permisos" })
  permisos() { return this.organizacion.permisos(); }

  @Get("roles") @Permiso("usuarios.gestionar")
  @ApiOperation({ summary: "Roles de sistema y propios" })
  roles(@Llama() quien: Quien) { return this.organizacion.roles(quien); }

  @Post("roles") @Permiso("organizacion.administrar")
  @ApiOperation({ summary: "Crear un rol propio" })
  crearRol(@Llama() quien: Quien, @Body() cuerpo: unknown) { return this.organizacion.crearRol(quien, leer(CrearRol, cuerpo)); }

  @Get("roles/:rolId") @Permiso("usuarios.gestionar")
  @ApiOperation({ summary: "Ver un rol" })
  verRol(@Llama() quien: Quien, @Param("rolId") id: string) { return this.organizacion.verRol(quien, leer(Identificador, id)); }

  @Patch("roles/:rolId") @Permiso("organizacion.administrar")
  @ApiOperation({ summary: "Cambiar un rol propio" })
  cambiarRol(@Llama() quien: Quien, @Param("rolId") id: string, @Body() cuerpo: unknown) { return this.organizacion.cambiarRol(quien, leer(Identificador, id), leer(CambiarRol, cuerpo)); }

  @Delete("roles/:rolId") @HttpCode(204) @Permiso("organizacion.administrar")
  @ApiOperation({ summary: "Borrar un rol propio" })
  async borrarRol(@Llama() quien: Quien, @Param("rolId") id: string) { await this.organizacion.borrarRol(quien, leer(Identificador, id)); }

  @Get("api-keys") @Permiso("claves_api.gestionar")
  @ApiOperation({ summary: "Claves de la API" })
  claves(@Llama() quien: Quien, @Query() consulta: unknown) { return this.organizacion.claves(quien, leer(Pagina, consulta)); }

  @Post("api-keys") @Permiso("claves_api.gestionar")
  @ApiOperation({ summary: "Crear una clave de la API. La clave completa solo se enseña una vez" })
  crearClave(@Llama() quien: Quien, @Body() cuerpo: unknown) { return this.organizacion.crearClave(quien, leer(CrearClave, cuerpo)); }

  @Delete("api-keys/:claveId") @HttpCode(204) @Permiso("claves_api.gestionar")
  @ApiOperation({ summary: "Anular una clave de la API" })
  async anularClave(@Llama() quien: Quien, @Param("claveId") id: string) { await this.organizacion.anularClave(quien, leer(Identificador, id)); }

  @Get("audit-logs") @Permiso("auditoria.ver")
  @ApiOperation({ summary: "Registro de actividad: quién hizo qué y cuándo" })
  actividad(@Llama() quien: Quien, @Query() consulta: unknown) { const { limit, cursor, ...filtros } = leer(Actividad, consulta); return this.organizacion.actividad(quien, { limit, cursor }, filtros); }
}
