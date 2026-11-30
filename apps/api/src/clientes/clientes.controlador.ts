import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { Idempotencia } from "../nucleo/idempotencia.js";
import { correo, leer, textoCorto, z } from "../nucleo/validar.js";
import { textoLibre } from "../tiendas/tiendas.controlador.js";
import { pais } from "../tiendas/tiendas.servicio.js";
import { ClientesServicio } from "./clientes.servicio.js";

const codigoDePais = z.string({ error: "Elige un país" }).trim().toUpperCase().refine((c) => pais(c) !== null, "Ese país no existe");
const telefono = z.string().trim().regex(/^\+?[\d\s().-]{6,30}$/, "Escribe un teléfono válido, por ejemplo 926 000 000").nullable();
const idioma = z.string().trim().regex(/^[a-z]{2}(-[A-Z]{2})?$/, "Ese idioma no es válido. Usa su código, por ejemplo «es»").nullable();
const grupos = z.array(z.uuid("Alguno de esos grupos no existe"), { error: "Elige los grupos" }).max(50, "Demasiados grupos").refine((l) => new Set(l).size === l.length, "Hay grupos repetidos");
const camposDeCliente = { email: correo, firstName: textoLibre(80).optional(), lastName: textoLibre(120).optional(), phone: telefono.optional(), locale: idioma.optional(), notes: textoLibre(2000).optional(), segmentIds: grupos.optional() };
const CrearCliente = z.object({ ...camposDeCliente, marketingEmail: z.boolean().optional() });
const CambiarCliente = z.object(camposDeCliente).partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar");
const DeClientes = Pagina.extend({ q: z.string().trim().max(100).optional(), segmentId: z.uuid("Ese grupo no existe").optional() });

export const camposDeDireccion = { name: textoCorto("el nombre de quien recibe", 120), company: textoLibre(120).optional(), taxId: textoLibre(30).optional(), line1: textoCorto("la calle y el número", 160), line2: textoLibre(160).optional(),
  city: textoCorto("la localidad", 80), region: textoLibre(80).optional(), postalCode: textoCorto("el código postal", 16), country: codigoDePais, phone: telefono.optional(), isDefaultShipping: z.boolean().optional(), isDefaultBilling: z.boolean().optional() };
/** En España el código postal son cinco cifras y las dos primeras dicen la provincia (01 a 52). */
export const conCodigoPostal = <T extends { postalCode?: string; country?: string }>(d: T) => d.country !== "ES" || d.postalCode === undefined || /^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(d.postalCode);
export const mensajeDeCodigoPostal = { path: ["postalCode"], message: "En España el código postal tiene cinco cifras, por ejemplo 13300" };
const CrearDireccion = z.object(camposDeDireccion).refine(conCodigoPostal, mensajeDeCodigoPostal);
const CambiarDireccion = z.object(camposDeDireccion).partial().refine((d) => Object.keys(d).length > 0, "No hay nada que cambiar").refine(conCodigoPostal, mensajeDeCodigoPostal);

const Permitir = z.object({ purpose: z.enum(["terms", "privacy", "marketing_email", "marketing_sms", "analytics"], { error: "Esa finalidad no existe" }), granted: z.boolean({ error: "Di si lo da o lo retira" }),
  source: z.string().trim().min(1).max(60).default("panel"), policyVersion: textoLibre(40).optional() });
const Nombre = z.object({ name: textoCorto("el nombre del grupo", 80) });
const id = (valor: string) => leer(Identificador, valor);
const K = "stores/:storeId/customers/:customerId";

@ApiTags("Clientes")
@Controller()
export class ClientesControlador {
  constructor(private readonly clientes: ClientesServicio, private readonly idempotencia: Idempotencia) {}

  @Get("stores/:storeId/customers") @Permiso("clientes.ver")
  @ApiOperation({ summary: "Lista de clientes" })
  lista(@Llama() q: Quien, @Param("storeId") t: string, @Query() consulta: unknown) { const { q: busca, segmentId, ...pagina } = leer(DeClientes, consulta); return this.clientes.lista(q, id(t), pagina, { q: busca || undefined, segmentId }); }

  @Post("stores/:storeId/customers") @Permiso("clientes.gestionar")
  @ApiOperation({ summary: "Crear un cliente" })
  crear(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown) { return this.clientes.crear(q, id(t), leer(CrearCliente, cuerpo)); }

  @Get(K) @Permiso("clientes.ver")
  @ApiOperation({ summary: "Ver un cliente" })
  ver(@Llama() q: Quien, @Param("storeId") t: string, @Param("customerId") c: string) { return this.clientes.ver(q, id(t), id(c)); }

  @Patch(K) @Permiso("clientes.gestionar")
  @ApiOperation({ summary: "Cambiar un cliente" })
  cambiar(@Llama() q: Quien, @Param("storeId") t: string, @Param("customerId") c: string, @Body() cuerpo: unknown) { return this.clientes.cambiar(q, id(t), id(c), leer(CambiarCliente, cuerpo)); }

  @Get(K + "/addresses") @Permiso("clientes.ver")
  @ApiOperation({ summary: "Lista de direcciones de un cliente" })
  direcciones(@Llama() q: Quien, @Param("storeId") t: string, @Param("customerId") c: string, @Query() consulta: unknown) { return this.clientes.direcciones(q, id(t), id(c), leer(Pagina, consulta)); }

  @Post(K + "/addresses") @Permiso("clientes.gestionar")
  @ApiOperation({ summary: "Crear una dirección" })
  crearDireccion(@Llama() q: Quien, @Param("storeId") t: string, @Param("customerId") c: string, @Body() cuerpo: unknown) { return this.clientes.crearDireccion(q, id(t), id(c), leer(CrearDireccion, cuerpo)); }

  @Patch(K + "/addresses/:addressId") @Permiso("clientes.gestionar")
  @ApiOperation({ summary: "Cambiar una dirección" })
  cambiarDireccion(@Llama() q: Quien, @Param("storeId") t: string, @Param("customerId") c: string, @Param("addressId") d: string, @Body() cuerpo: unknown) { return this.clientes.cambiarDireccion(q, id(t), id(c), id(d), leer(CambiarDireccion, cuerpo)); }

  @Delete(K + "/addresses/:addressId") @HttpCode(204) @Permiso("clientes.gestionar")
  @ApiOperation({ summary: "Borrar una dirección" })
  async borrarDireccion(@Llama() q: Quien, @Param("storeId") t: string, @Param("customerId") c: string, @Param("addressId") d: string) { await this.clientes.borrarDireccion(q, id(t), id(c), id(d)); }

  @Get(K + "/consents") @Permiso("clientes.ver")
  @ApiOperation({ summary: "Permisos que ha dado y retirado un cliente" })
  permisos(@Llama() q: Quien, @Param("storeId") t: string, @Param("customerId") c: string) { return this.clientes.permisos(q, id(t), id(c)); }

  @Post(K + "/consents") @Permiso("clientes.gestionar")
  @ApiOperation({ summary: "Apuntar un permiso dado o retirado" })
  apuntarPermiso(@Llama() q: Quien, @Param("storeId") t: string, @Param("customerId") c: string, @Body() cuerpo: unknown) { return this.clientes.apuntarPermiso(q, id(t), id(c), leer(Permitir, cuerpo)); }

  @Post(K + "/anonymize") @HttpCode(200) @Permiso("clientes.gestionar")
  @ApiOperation({ summary: "Borrar los datos personales de un cliente (derecho al olvido)" })
  olvidar(@Llama() q: Quien, @Param("storeId") t: string, @Param("customerId") c: string, @Headers("idempotency-key") clave?: string) {
    const tienda = id(t), cliente = id(c);
    return this.idempotencia.unaVez(q, "cliente.olvidar:" + cliente, clave, {}, () => this.clientes.olvidar(q, tienda, cliente));
  }

  @Get(K + "/export") @Permiso("clientes.exportar")
  @ApiOperation({ summary: "Todos los datos de un cliente, para entregárselos" })
  exportar(@Llama() q: Quien, @Param("storeId") t: string, @Param("customerId") c: string) { return this.clientes.exportar(q, id(t), id(c)); }

  @Get("stores/:storeId/segments") @Permiso("clientes.ver")
  @ApiOperation({ summary: "Lista de grupos de clientes" })
  grupos(@Llama() q: Quien, @Param("storeId") t: string, @Query() consulta: unknown) { return this.clientes.grupos(q, id(t), leer(Pagina, consulta)); }

  @Post("stores/:storeId/segments") @Permiso("clientes.gestionar")
  @ApiOperation({ summary: "Crear un grupo de clientes" })
  crearGrupo(@Llama() q: Quien, @Param("storeId") t: string, @Body() cuerpo: unknown) { return this.clientes.crearGrupo(q, id(t), leer(Nombre, cuerpo).name); }

  @Get("stores/:storeId/segments/:segmentId") @Permiso("clientes.ver")
  @ApiOperation({ summary: "Ver un grupo de clientes" })
  grupo(@Llama() q: Quien, @Param("storeId") t: string, @Param("segmentId") g: string) { return this.clientes.grupo(q, id(t), id(g)); }

  @Patch("stores/:storeId/segments/:segmentId") @Permiso("clientes.gestionar")
  @ApiOperation({ summary: "Cambiar un grupo de clientes" })
  cambiarGrupo(@Llama() q: Quien, @Param("storeId") t: string, @Param("segmentId") g: string, @Body() cuerpo: unknown) { return this.clientes.cambiarGrupo(q, id(t), id(g), leer(Nombre, cuerpo).name); }

  @Delete("stores/:storeId/segments/:segmentId") @HttpCode(204) @Permiso("clientes.gestionar")
  @ApiOperation({ summary: "Borrar un grupo de clientes" })
  async borrarGrupo(@Llama() q: Quien, @Param("storeId") t: string, @Param("segmentId") g: string) { await this.clientes.borrarGrupo(q, id(t), id(g)); }
}
