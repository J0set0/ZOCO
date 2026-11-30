import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Req, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { COOKIE_DE_SELLO, COOKIE_DE_SESION, ConSesion, direccionDe, Publico, Yo, type Peticion, type Persona as Quien } from "../nucleo/acceso.js";
import { selloDeSesion } from "../nucleo/criptografia.js";
import { TOPES } from "../nucleo/servicios.js";
import { claveNueva, correo, leer, textoCorto, z } from "../nucleo/validar.js";
import { AccesoServicio, type Origen } from "./acceso.servicio.js";

const Instalar = z.object({ code: z.string({ error: "Escribe el código de instalación" }).min(1, "Escribe el código de instalación"), name: textoCorto("tu nombre"), email: correo, password: claveNueva, organization: textoCorto("el nombre de tu empresa o marca") });
const Entrar = z.object({ email: correo, password: z.string({ error: "Escribe tu contraseña" }).min(1, "Escribe tu contraseña").max(200) });
const Codigo = z.object({ code: z.string({ error: "Escribe el código" }).trim().min(6, "Escribe el código").max(20) });
const Olvide = z.object({ email: correo });
const Restablecer = z.object({ token: z.string().min(20, "El enlace no vale").max(200), password: claveNueva });
const CambiarClave = z.object({ currentPassword: z.string({ error: "Escribe tu contraseña actual" }).min(1, "Escribe tu contraseña actual").max(200), newPassword: claveNueva });
const ConClave = z.object({ password: z.string({ error: "Escribe tu contraseña" }).min(1, "Escribe tu contraseña").max(200) });
const CambiarOrganizacion = z.object({ organizationId: z.uuid("Esa organización no existe") });
const Uuid = z.uuid("Ese identificador no es válido");

const origenDe = (peticion: Peticion): Origen => ({ ip: direccionDe(peticion), navegador: typeof peticion.headers["user-agent"] === "string" ? peticion.headers["user-agent"] : null });

@ApiTags("Acceso")
@Controller("auth")
export class AccesoControlador {
  constructor(private readonly acceso: AccesoServicio, @Inject(CONFIGURACION) private readonly cfg: Configuracion) {}

  /** La clave de sesión va en una cookie que el navegador no deja leer a ningún programa; el sello, en otra que el panel sí lee. */
  private ponerCookies(respuesta: Response, clave: string): void {
    const comunes = { path: "/", sameSite: "lax" as const, secure: this.cfg.urlPanel.startsWith("https://"), maxAge: 7 * 24 * 3600_000 };
    respuesta.cookie(COOKIE_DE_SESION, clave, { ...comunes, httpOnly: true });
    respuesta.cookie(COOKIE_DE_SELLO, selloDeSesion(this.cfg.secreto, clave), { ...comunes, httpOnly: false });
  }
  private quitarCookies(respuesta: Response): void {
    respuesta.clearCookie(COOKIE_DE_SESION, { path: "/" });
    respuesta.clearCookie(COOKIE_DE_SELLO, { path: "/" });
  }

  @Get("setup") @Publico()
  @ApiOperation({ summary: "Si falta hacer la instalación inicial" })
  instalacion() { return this.acceso.instalacion(); }

  @Post("setup") @Publico(TOPES.entrada)
  @ApiOperation({ summary: "Instalación inicial: crea la primera cuenta y su organización" })
  async instalar(@Body() cuerpo: unknown, @Req() peticion: Peticion, @Res({ passthrough: true }) respuesta: Response) {
    const { clave } = await this.acceso.instalar(leer(Instalar, cuerpo), origenDe(peticion));
    this.ponerCookies(respuesta, clave);
    return { ok: true };
  }

  @Post("login") @HttpCode(200) @Publico(TOPES.entrada)
  @ApiOperation({ summary: "Entrar con correo y contraseña" })
  async entrar(@Body() cuerpo: unknown, @Req() peticion: Peticion, @Res({ passthrough: true }) respuesta: Response) {
    const { clave, secondStepRequired } = await this.acceso.entrar(leer(Entrar, cuerpo), origenDe(peticion));
    this.ponerCookies(respuesta, clave);
    return { secondStepRequired };
  }

  @Post("mfa/verify") @HttpCode(200) @ConSesion({ sinSegundoPaso: true })
  @ApiOperation({ summary: "Segundo paso: comprobar el código del móvil o uno de rescate" })
  async segundoPaso(@Yo() quien: Quien, @Body() cuerpo: unknown, @Req() peticion: Peticion) {
    await this.acceso.segundoPaso(quien, leer(Codigo, cuerpo).code, origenDe(peticion));
    return { ok: true };
  }

  @Post("logout") @HttpCode(200) @ConSesion({ sinSegundoPaso: true })
  @ApiOperation({ summary: "Salir" })
  async salir(@Yo() quien: Quien, @Res({ passthrough: true }) respuesta: Response) {
    await this.acceso.salir(quien);
    this.quitarCookies(respuesta);
    return { ok: true };
  }

  @Get("session") @ConSesion({ sinSegundoPaso: true })
  @ApiOperation({ summary: "Quién ha entrado, en qué organización y con qué permisos" })
  sesion(@Yo() quien: Quien) { return this.acceso.sesion(quien); }

  @Post("switch-organization") @HttpCode(200) @ConSesion()
  @ApiOperation({ summary: "Cambiar de organización" })
  async cambiarDeOrganizacion(@Yo() quien: Quien, @Body() cuerpo: unknown) {
    await this.acceso.cambiarDeOrganizacion(quien, leer(CambiarOrganizacion, cuerpo).organizationId);
    return { ok: true };
  }

  @Get("sessions") @ConSesion()
  @ApiOperation({ summary: "Mis sesiones abiertas" })
  sesiones(@Yo() quien: Quien) { return this.acceso.sesiones(quien); }

  @Post("sessions/revoke-others") @HttpCode(200) @ConSesion()
  @ApiOperation({ summary: "Cerrar todas mis sesiones menos esta" })
  cerrarLasDemas(@Yo() quien: Quien) { return this.acceso.cerrarLasDemas(quien); }

  @Delete("sessions/:sessionId") @HttpCode(204) @ConSesion()
  @ApiOperation({ summary: "Cerrar una de mis sesiones" })
  async cerrarSesion(@Yo() quien: Quien, @Param("sessionId") sesionId: string) { await this.acceso.cerrarSesion(quien, leer(Uuid, sesionId)); }

  @Post("password/forgot") @HttpCode(200) @Publico(TOPES.entrada)
  @ApiOperation({ summary: "Pedir el enlace para cambiar la contraseña" })
  async olvide(@Body() cuerpo: unknown, @Req() peticion: Peticion) {
    await this.acceso.olvide(leer(Olvide, cuerpo).email, origenDe(peticion));
    return { ok: true };
  }

  @Post("password/reset") @HttpCode(200) @Publico(TOPES.entrada)
  @ApiOperation({ summary: "Cambiar la contraseña con el enlace recibido" })
  async restablecer(@Body() cuerpo: unknown, @Req() peticion: Peticion) {
    await this.acceso.restablecer(leer(Restablecer, cuerpo), origenDe(peticion));
    return { ok: true };
  }

  @Post("password/change") @HttpCode(200) @ConSesion()
  @ApiOperation({ summary: "Cambiar mi contraseña" })
  async cambiarClave(@Yo() quien: Quien, @Body() cuerpo: unknown, @Req() peticion: Peticion) {
    await this.acceso.cambiarClave(quien, leer(CambiarClave, cuerpo), origenDe(peticion));
    return { ok: true };
  }

  @Post("mfa/setup") @HttpCode(200) @ConSesion()
  @ApiOperation({ summary: "Empezar a activar el doble paso" })
  prepararDoblePaso(@Yo() quien: Quien) { return this.acceso.prepararDoblePaso(quien); }

  @Post("mfa/enable") @HttpCode(200) @ConSesion()
  @ApiOperation({ summary: "Confirmar el doble paso con un código" })
  activarDoblePaso(@Yo() quien: Quien, @Body() cuerpo: unknown, @Req() peticion: Peticion) {
    return this.acceso.activarDoblePaso(quien, leer(Codigo, cuerpo).code, origenDe(peticion));
  }

  @Post("mfa/disable") @HttpCode(200) @ConSesion()
  @ApiOperation({ summary: "Desactivar el doble paso" })
  async quitarDoblePaso(@Yo() quien: Quien, @Body() cuerpo: unknown, @Req() peticion: Peticion) {
    await this.acceso.quitarDoblePaso(quien, leer(ConClave, cuerpo).password, origenDe(peticion));
    return { ok: true };
  }

  @Post("mfa/recovery-codes") @HttpCode(200) @ConSesion()
  @ApiOperation({ summary: "Generar códigos de rescate nuevos" })
  renovarCodigos(@Yo() quien: Quien, @Body() cuerpo: unknown) { return this.acceso.renovarCodigosDeRescate(quien, leer(ConClave, cuerpo).password); }
}
