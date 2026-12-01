import { Body, Controller, Delete, Get, Header, HttpCode, Param, Post, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, Publico, type Quien } from "../nucleo/acceso.js";
import { Identificador } from "../nucleo/comun.js";
import { noEncontrado } from "../nucleo/errores.js";
import { TOPES } from "../nucleo/servicios.js";
import { leer, z } from "../nucleo/validar.js";
import { DominiosServicio } from "./dominios.servicio.js";

const id = (valor: string) => leer(Identificador, valor);
const Crear = z.object({ hostname: z.string({ error: "Escribe el dominio" }).trim().min(1, "Escribe el dominio").max(300, "Ese dominio es demasiado largo") }).strict();
const Dominio = z.object({ host: z.string().max(300).optional(), domain: z.string().max(300).optional() });
const D = "stores/:storeId/domains";

@ApiTags("Tiendas")
@Controller()
export class DominiosControlador {
  constructor(private readonly dominios: DominiosServicio) {}

  @Get(D) @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Lista de dominios" })
  lista(@Llama() q: Quien, @Param("storeId") t: string) { return this.dominios.lista(q, id(t)); }

  @Post(D) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Crear un dominio" })
  crear(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown) { return this.dominios.crear(q, id(t), leer(Crear, cuerpo).hostname); }

  @Post(D + "/:dominioId/verify") @HttpCode(200) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Comprobar que el dominio apunta a la tienda" })
  verificar(@Llama() q: Quien, @Param("storeId") t: string, @Param("dominioId") d: string) { return this.dominios.verificar(q, id(t), id(d)); }

  @Post(D + "/:dominioId/primary") @HttpCode(200) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Hacer principal un dominio" })
  principal(@Llama() q: Quien, @Param("storeId") t: string, @Param("dominioId") d: string) { return this.dominios.principal(q, id(t), id(d)); }

  @Delete(D + "/:dominioId") @HttpCode(204) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Borrar un dominio" })
  async borrar(@Llama() q: Quien, @Param("storeId") t: string, @Param("dominioId") d: string) { await this.dominios.borrar(q, id(t), id(d)); }

  // ───────────── Lo público ─────────────
  @Get("storefront/domains/lookup") @Publico(TOPES.escaparate) @Header("Cache-Control", "public, max-age=30")
  @ApiOperation({ summary: "De qué tienda es un dominio comprobado (lo usa la tienda pública)" })
  async porDominio(@Query() consulta: unknown) {
    const r = await this.dominios.porDominio(leer(Dominio, consulta).host ?? "");
    if (!r) throw noEncontrado("Ese dominio");
    return r;
  }

  /** El servidor web (Caddy, con certificados «on demand») pregunta aquí antes de pedir un certificado: solo para dominios comprobados. */
  @Get("storefront/domains/tls-allowed") @Publico(TOPES.escaparate) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Si se puede pedir un certificado para un dominio" })
  async permitido(@Query() consulta: unknown) {
    if (!(await this.dominios.porDominio(leer(Dominio, consulta).domain ?? ""))) throw noEncontrado("Ese dominio");
    return { ok: true };
  }
}
