import { Body, Controller, Delete, Get, Header, Headers, HttpCode, Param, Patch, Post, Put, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { Idempotencia } from "../nucleo/idempotencia.js";
import { correo, leer, textoCorto, z } from "../nucleo/validar.js";
import { FacturacionDeTienda } from "../facturas/fiscal.esquema.js";
import { MONEDAS, PROVEEDORES, TiendasServicio, ZONAS_HORARIAS, pais } from "./tiendas.servicio.js";

// ───────────── Datos que se aceptan ─────────────
const tipo = z.enum(["physical", "dropshipping", "digital", "mixed"], { error: "Elige qué vende la tienda" });
const codigoDePais = z.string({ error: "Elige un país" }).trim().toUpperCase().refine((c) => pais(c) !== null, "Ese país no existe");
const idioma = z.string({ error: "Elige un idioma" }).trim().regex(/^[a-z]{2}(-[A-Z]{2})?$/, "Ese idioma no es válido. Usa su código, por ejemplo «es» o «pt-BR»");
export const moneda = z.string({ error: "Elige una moneda" }).trim().toUpperCase().refine((m) => MONEDAS.has(m), "Esa moneda no existe. Usa su código de tres letras, por ejemplo EUR");
const zonaHoraria = z.string({ error: "Elige una zona horaria" }).trim().refine((z0) => ZONAS_HORARIAS.has(z0), "Esa zona horaria no existe");
/** Un importe como texto decimal con punto y hasta dos decimales: «4.95». */
export const importe = z.union([z.string(), z.number()], { error: "Escribe un importe" }).transform((v) => String(v).trim().replace(",", "."))
  .pipe(z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, "Escribe un importe válido, por ejemplo 4,95"));
export const importeOpcional = importe.nullable().optional();
const dias = z.number({ error: "Escribe un número de días" }).int("Días enteros").min(0, "No puede ser negativo").max(120, "Como mucho 120 días").nullable().optional();
export const gramos = z.number({ error: "Escribe el peso en gramos" }).int("Gramos enteros").min(0, "No puede ser negativo").max(1_000_000, "Como mucho 1.000 kg").nullable().optional();
/** Un porcentaje de impuesto como fracción entre 0 y 1: el 21 % es «0.21». */
const fraccion = z.union([z.string(), z.number()], { error: "Escribe el porcentaje" }).transform((v) => String(v).trim().replace(",", "."))
  .pipe(z.string().regex(/^(0(\.\d{1,4})?|1(\.0{1,4})?)$/, "El porcentaje va como fracción entre 0 y 1: el 21 % es 0.21"));
const direccion = z.string({ error: "Escribe la dirección" }).trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Solo letras minúsculas, números y guiones, por ejemplo «mi-tienda»").max(60, "Como mucho 60 caracteres");

const Envio = z.object({ price: importe, freeOver: importeOpcional, minDays: dias, maxDays: dias })
  .refine((e) => e.minDays == null || e.maxDays == null || e.maxDays >= e.minDays, { path: ["maxDays"], message: "El plazo máximo no puede ser menor que el mínimo" });
const CrearTienda = z.object({
  name: textoCorto("el nombre de la tienda"), kind: tipo, country: codigoDePais.default("ES"), timezone: zonaHoraria.default("Europe/Madrid"),
  defaultLanguage: idioma.default("es"), defaultCurrency: moneda.default("EUR"), pricesIncludeTax: z.boolean({ error: "Di si los precios incluyen impuestos" }).default(true),
  shipping: Envio.nullable().optional(),
});
const CambiarTienda = z.object({ name: textoCorto("el nombre de la tienda"), slug: direccion, kind: tipo, country: codigoDePais, timezone: zonaHoraria, pricesIncludeTax: z.boolean({ error: "Di si los precios incluyen impuestos" }) })
  .partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");
const Lista = Pagina.extend({ status: z.enum(["active", "archived", "all"], { error: "Ese filtro no existe" }).default("active") });
const Duplicar = z.object({ name: textoCorto("el nombre de la tienda nueva").optional() });

const color = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "El color va en formato #RRGGBB, por ejemplo #6C4DF4").nullable();
export const textoLibre = (max: number) => z.string().trim().max(max, `Como mucho ${max} caracteres`).nullable();
const Ajustes = z.object({
  branding: z.object({ displayName: textoLibre(120), primaryColor: color, accentColor: color, supportEmail: correo.nullable(), supportPhone: textoLibre(30) }).partial().strict(),
  seo: z.object({ title: textoLibre(70), description: textoLibre(160), indexable: z.boolean().nullable() }).partial().strict(),
  billing: FacturacionDeTienda,
  ai: z.object({ tone: z.enum(["cercano", "profesional", "divertido", "elegante", "tecnico"], { error: "Ese tono no existe" }).nullable(), audience: textoLibre(300), instructions: textoLibre(1000) }).partial().strict(),
}).partial().strict().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");

const Idiomas = z.object({ languages: z.array(idioma, { error: "Elige los idiomas" }).min(1, "La tienda necesita al menos un idioma").max(20, "Como mucho 20 idiomas"), default: idioma })
  .refine((d) => new Set(d.languages).size === d.languages.length, { path: ["languages"], message: "Hay idiomas repetidos" })
  .refine((d) => d.languages.includes(d.default), { path: ["default"], message: "El idioma principal debe estar en la lista" });
const Monedas = z.object({ currencies: z.array(moneda, { error: "Elige las monedas" }).min(1, "La tienda necesita al menos una moneda").max(20, "Como mucho 20 monedas"), default: moneda })
  .refine((d) => new Set(d.currencies).size === d.currencies.length, { path: ["currencies"], message: "Hay monedas repetidas" })
  .refine((d) => d.currencies.includes(d.default), { path: ["default"], message: "La moneda principal debe estar en la lista" });

const Nombre = z.object({ name: textoCorto("el nombre", 60) });
const region = z.string().trim().min(1, "Escribe la región o déjala sin poner").max(60, "Como mucho 60 caracteres").nullable();
const CrearPorcentaje = z.object({ taxClassId: z.uuid("Elige un tipo de impuesto"), country: codigoDePais, region: region.default(null), name: textoCorto("un nombre, por ejemplo «IVA general»", 60), rate: fraccion });
const CambiarPorcentaje = z.object({ country: codigoDePais, region, name: textoCorto("un nombre", 60), rate: fraccion }).partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");
const DePorcentajes = Pagina.extend({ taxClassId: z.uuid("Ese tipo de impuesto no existe").optional() });

const proveedor = z.string({ error: "Elige una forma de pago" }).refine((p) => p in PROVEEDORES, "Esa forma de pago todavía no está disponible en ZOCO");
/** Lo que se puede guardar de cada forma de pago. Nunca credenciales: esas no viajan por aquí. */
const configuracionDePago = z.object({ instructions: textoLibre(1000), surcharge: importe.nullable(),
  // Pago desde el banco: los países de quien compra en los que se ofrece.
  countries: z.array(codigoDePais).min(1, "Elige al menos un país").max(40, "Demasiados países").refine((l) => new Set(l).size === l.length, "Hay países repetidos") }).partial().strict();
/** Las claves del proveedor solo viajan por aquí, hacia la API: se guardan cifradas y no vuelven nunca. Cada proveedor comprueba las suyas. */
const ConectarFormaDePago = z.object({ credentials: z.record(z.string().regex(/^[a-zA-Z]{1,40}$/), z.string().max(400, "Demasiado largo"), { error: "Faltan las claves" }) }).strict();
const CrearFormaDePago = z.object({ provider: proveedor, displayName: textoCorto("el nombre que verá el cliente", 60).optional(), isEnabled: z.boolean().default(false), config: configuracionDePago.default({}) });
const CambiarFormaDePago = z.object({ displayName: textoCorto("el nombre que verá el cliente", 60), isEnabled: z.boolean(), config: configuracionDePago }).partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");

const paises = z.array(codigoDePais, { error: "Elige los países" }).min(1, "Elige al menos un país").max(250, "Demasiados países").refine((l) => new Set(l).size === l.length, "Hay países repetidos");
const CrearZona = z.object({ name: textoCorto("el nombre de la zona", 60), countries: paises });
const CambiarZona = CrearZona.partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");
const camposDeEnvio = { zoneId: z.uuid("Elige una zona de envío"), name: textoCorto("el nombre del envío", 60), carrier: textoLibre(60).optional(), price: importe, freeOver: importeOpcional,
  minOrderAmount: importeOpcional, maxOrderAmount: importeOpcional, minWeightGrams: gramos, maxWeightGrams: gramos, minDays: dias, maxDays: dias,
  isEnabled: z.boolean().optional(), position: z.number().int().min(0).max(1000).optional() };
const CrearFormaDeEnvio = z.object(camposDeEnvio);
const CambiarFormaDeEnvio = z.object(camposDeEnvio).partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");
const DeEnvios = Pagina.extend({ zoneId: z.uuid("Esa zona no existe").optional() });

const id = (valor: string) => leer(Identificador, valor);

@ApiTags("Tiendas")
@Controller("stores")
export class TiendasControlador {
  constructor(private readonly tiendas: TiendasServicio, private readonly idempotencia: Idempotencia) {}

  @Get() @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Lista de tiendas" })
  lista(@Llama() quien: Quien, @Query() consulta: unknown) { const { status, ...pagina } = leer(Lista, consulta); return this.tiendas.lista(quien, pagina, status); }

  @Post() @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Crear una tienda" })
  crear(@Llama() quien: Quien, @Body() cuerpo: unknown) { return this.tiendas.crear(quien, leer(CrearTienda, cuerpo)); }

  @Get(":storeId") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Ver una tienda" })
  ver(@Llama() quien: Quien, @Param("storeId") tienda: string) { return this.tiendas.ver(quien, id(tienda)); }

  @Patch(":storeId") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Cambiar una tienda" })
  cambiar(@Llama() quien: Quien, @Param("storeId") tienda: string, @Body() cuerpo: unknown) { return this.tiendas.cambiar(quien, id(tienda), leer(CambiarTienda, cuerpo)); }

  @Post(":storeId/duplicate") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Duplicar una tienda como punto de partida de otra" })
  duplicar(@Llama() quien: Quien, @Param("storeId") tienda: string, @Body() cuerpo: unknown, @Headers("idempotency-key") clave?: string) {
    const datos = leer(Duplicar, cuerpo), origen = id(tienda);
    return this.idempotencia.unaVez(quien, "tienda.duplicar:" + origen, clave, datos, () => this.tiendas.duplicar(quien, origen, datos.name));
  }

  @Post(":storeId/archive") @HttpCode(200) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Archivar una tienda" })
  archivar(@Llama() quien: Quien, @Param("storeId") tienda: string) { return this.tiendas.archivar(quien, id(tienda)); }

  @Post(":storeId/restore") @HttpCode(200) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Recuperar una tienda archivada" })
  recuperar(@Llama() quien: Quien, @Param("storeId") tienda: string) { return this.tiendas.recuperar(quien, id(tienda)); }

  @Get(":storeId/settings") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Marca, SEO y configuración de IA de la tienda" })
  ajustes(@Llama() quien: Quien, @Param("storeId") tienda: string) { return this.tiendas.ajustes(quien, id(tienda)); }

  @Patch(":storeId/settings") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Cambiar la marca, el SEO o la configuración de IA" })
  cambiarAjustes(@Llama() quien: Quien, @Param("storeId") tienda: string, @Body() cuerpo: unknown) { return this.tiendas.cambiarAjustes(quien, id(tienda), leer(Ajustes, cuerpo)); }

  @Put(":storeId/languages") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Fijar los idiomas de la tienda" })
  idiomas(@Llama() quien: Quien, @Param("storeId") tienda: string, @Body() cuerpo: unknown) { const d = leer(Idiomas, cuerpo); return this.tiendas.fijarIdiomas(quien, id(tienda), d.languages, d.default); }

  @Put(":storeId/currencies") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Fijar las monedas de la tienda" })
  monedas(@Llama() quien: Quien, @Param("storeId") tienda: string, @Body() cuerpo: unknown) { const d = leer(Monedas, cuerpo); return this.tiendas.fijarMonedas(quien, id(tienda), d.currencies, d.default); }

  // ───────────── Impuestos ─────────────
  @Get(":storeId/tax-classes") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Lista de tipos de impuesto" })
  tipos(@Llama() quien: Quien, @Param("storeId") tienda: string, @Query() consulta: unknown) { return this.tiendas.tiposDeImpuesto(quien, id(tienda), leer(Pagina, consulta)); }

  @Post(":storeId/tax-classes") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Crear un tipo de impuesto" })
  crearTipo(@Llama() quien: Quien, @Param("storeId") tienda: string, @Body() cuerpo: unknown) { return this.tiendas.crearTipoDeImpuesto(quien, id(tienda), leer(Nombre, cuerpo).name); }

  @Patch(":storeId/tax-classes/:tipoId") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Cambiar un tipo de impuesto" })
  cambiarTipo(@Llama() quien: Quien, @Param("storeId") tienda: string, @Param("tipoId") tipoId: string, @Body() cuerpo: unknown) { return this.tiendas.cambiarTipoDeImpuesto(quien, id(tienda), id(tipoId), leer(Nombre, cuerpo).name); }

  @Delete(":storeId/tax-classes/:tipoId") @HttpCode(204) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Borrar un tipo de impuesto" })
  async borrarTipo(@Llama() quien: Quien, @Param("storeId") tienda: string, @Param("tipoId") tipoId: string) { await this.tiendas.borrarTipoDeImpuesto(quien, id(tienda), id(tipoId)); }

  @Get(":storeId/tax-rates") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Lista de porcentajes de impuesto" })
  porcentajes(@Llama() quien: Quien, @Param("storeId") tienda: string, @Query() consulta: unknown) { const { taxClassId, ...pagina } = leer(DePorcentajes, consulta); return this.tiendas.porcentajes(quien, id(tienda), pagina, taxClassId); }

  @Post(":storeId/tax-rates") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Crear un porcentaje de impuesto" })
  crearPorcentaje(@Llama() quien: Quien, @Param("storeId") tienda: string, @Body() cuerpo: unknown) { return this.tiendas.crearPorcentaje(quien, id(tienda), leer(CrearPorcentaje, cuerpo)); }

  @Patch(":storeId/tax-rates/:porcentajeId") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Cambiar un porcentaje de impuesto" })
  cambiarPorcentaje(@Llama() quien: Quien, @Param("storeId") tienda: string, @Param("porcentajeId") porcentajeId: string, @Body() cuerpo: unknown) { return this.tiendas.cambiarPorcentaje(quien, id(tienda), id(porcentajeId), leer(CambiarPorcentaje, cuerpo)); }

  @Delete(":storeId/tax-rates/:porcentajeId") @HttpCode(204) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Borrar un porcentaje de impuesto" })
  async borrarPorcentaje(@Llama() quien: Quien, @Param("storeId") tienda: string, @Param("porcentajeId") porcentajeId: string) { await this.tiendas.borrarPorcentaje(quien, id(tienda), id(porcentajeId)); }

  // ───────────── Formas de pago ─────────────
  @Get(":storeId/payment-methods") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Lista de formas de pago" })
  pagos(@Llama() quien: Quien, @Param("storeId") tienda: string, @Query() consulta: unknown) { return this.tiendas.formasDePago(quien, id(tienda), leer(Pagina, consulta)); }

  @Post(":storeId/payment-methods") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Crear una forma de pago" })
  crearPago(@Llama() quien: Quien, @Param("storeId") tienda: string, @Body() cuerpo: unknown) { return this.tiendas.crearFormaDePago(quien, id(tienda), leer(CrearFormaDePago, cuerpo)); }

  @Patch(":storeId/payment-methods/:formaDePagoId") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Cambiar una forma de pago" })
  cambiarPago(@Llama() quien: Quien, @Param("storeId") tienda: string, @Param("formaDePagoId") forma: string, @Body() cuerpo: unknown) { return this.tiendas.cambiarFormaDePago(quien, id(tienda), id(forma), leer(CambiarFormaDePago, cuerpo)); }

  @Put(":storeId/payment-methods/:formaDePagoId/credentials") @Permiso("tiendas.gestionar") @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Conectar una forma de pago con las claves de su proveedor (se guardan cifradas y no se vuelven a enseñar)" })
  conectarPago(@Llama() quien: Quien, @Param("storeId") tienda: string, @Param("formaDePagoId") forma: string, @Body() cuerpo: unknown) {
    return this.tiendas.conectarFormaDePago(quien, id(tienda), id(forma), leer(ConectarFormaDePago, cuerpo).credentials);
  }

  @Delete(":storeId/payment-methods/:formaDePagoId/credentials") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Desconectar una forma de pago: se borran sus claves y se desactiva" })
  desconectarPago(@Llama() quien: Quien, @Param("storeId") tienda: string, @Param("formaDePagoId") forma: string) { return this.tiendas.desconectarFormaDePago(quien, id(tienda), id(forma)); }

  @Post(":storeId/payment-methods/:formaDePagoId/test") @HttpCode(200) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Comprobar con el proveedor que las claves de una forma de pago valen" })
  probarPago(@Llama() quien: Quien, @Param("storeId") tienda: string, @Param("formaDePagoId") forma: string) { return this.tiendas.probarFormaDePago(quien, id(tienda), id(forma)); }

  @Delete(":storeId/payment-methods/:formaDePagoId") @HttpCode(204) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Borrar una forma de pago" })
  async borrarPago(@Llama() quien: Quien, @Param("storeId") tienda: string, @Param("formaDePagoId") forma: string) { await this.tiendas.borrarFormaDePago(quien, id(tienda), id(forma)); }

  // ───────────── Envíos ─────────────
  @Get(":storeId/shipping-zones") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Lista de zonas de envío" })
  zonas(@Llama() quien: Quien, @Param("storeId") tienda: string, @Query() consulta: unknown) { return this.tiendas.zonas(quien, id(tienda), leer(Pagina, consulta)); }

  @Post(":storeId/shipping-zones") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Crear una zona de envío" })
  crearZona(@Llama() quien: Quien, @Param("storeId") tienda: string, @Body() cuerpo: unknown) { return this.tiendas.crearZona(quien, id(tienda), leer(CrearZona, cuerpo)); }

  @Patch(":storeId/shipping-zones/:zonaId") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Cambiar una zona de envío" })
  cambiarZona(@Llama() quien: Quien, @Param("storeId") tienda: string, @Param("zonaId") zona: string, @Body() cuerpo: unknown) { return this.tiendas.cambiarZona(quien, id(tienda), id(zona), leer(CambiarZona, cuerpo)); }

  @Delete(":storeId/shipping-zones/:zonaId") @HttpCode(204) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Borrar una zona de envío" })
  async borrarZona(@Llama() quien: Quien, @Param("storeId") tienda: string, @Param("zonaId") zona: string) { await this.tiendas.borrarZona(quien, id(tienda), id(zona)); }

  @Get(":storeId/shipping-methods") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Lista de formas de envío" })
  envios(@Llama() quien: Quien, @Param("storeId") tienda: string, @Query() consulta: unknown) { const { zoneId, ...pagina } = leer(DeEnvios, consulta); return this.tiendas.formasDeEnvio(quien, id(tienda), pagina, zoneId); }

  @Post(":storeId/shipping-methods") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Crear una forma de envío" })
  crearEnvio(@Llama() quien: Quien, @Param("storeId") tienda: string, @Body() cuerpo: unknown) { return this.tiendas.crearFormaDeEnvio(quien, id(tienda), leer(CrearFormaDeEnvio, cuerpo)); }

  @Patch(":storeId/shipping-methods/:formaDeEnvioId") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Cambiar una forma de envío" })
  cambiarEnvio(@Llama() quien: Quien, @Param("storeId") tienda: string, @Param("formaDeEnvioId") envio: string, @Body() cuerpo: unknown) { return this.tiendas.cambiarFormaDeEnvio(quien, id(tienda), id(envio), leer(CambiarFormaDeEnvio, cuerpo)); }

  @Delete(":storeId/shipping-methods/:formaDeEnvioId") @HttpCode(204) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Borrar una forma de envío" })
  async borrarEnvio(@Llama() quien: Quien, @Param("storeId") tienda: string, @Param("formaDeEnvioId") envio: string) { await this.tiendas.borrarFormaDeEnvio(quien, id(tienda), id(envio)); }
}
