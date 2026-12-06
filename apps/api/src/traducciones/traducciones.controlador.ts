import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador } from "../nucleo/comun.js";
import { leer as validar, z } from "../nucleo/validar.js";
import { TraduccionesServicio } from "./traducciones.servicio.js";
import { GRUPOS } from "./textos.js";

const Idioma = z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/, "Ese idioma no existe");
const Grupo = z.enum(GRUPOS, { error: "Ese grupo de textos no existe" });
const Clave = z.string({ error: "Di qué texto" }).min(40, "Ese texto no existe en esta tienda").max(160, "Ese texto no existe en esta tienda");
const Claves = z.array(Clave, { error: "Di qué textos" }).min(1, "Di qué textos").max(200, "Como mucho, 200 textos de una vez");
const Lista = z.object({
  group: Grupo,
  state: z.enum(["missing", "proposed", "reviewed", "stale"], { error: "Ese estado no existe" }).optional(),
  q: z.string().trim().max(100, "La búsqueda es demasiado larga").optional(),
  limit: z.coerce.number({ error: "El límite tiene que ser un número" }).int("El límite tiene que ser un número entero").min(1, "El límite mínimo es 1").max(100, "El límite máximo es 100").default(40),
  cursor: z.string().regex(/^\d{1,7}$/, "Ese punto de la lista no existe").optional(),
});
const Guardar = z.object({ key: Clave, value: z.string({ error: "Escribe la traducción" }).trim().min(1, "Escribe la traducción").max(20000, "La traducción es demasiado larga") });
const Varias = z.object({ keys: Claves.optional(), group: Grupo.optional() });

@ApiTags("Traducciones")
@Controller("stores/:storeId/translations")
export class TraduccionesControlador {
  constructor(private readonly traducciones: TraduccionesServicio) {}

  @Get() @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Cuánto hay traducido, por revisar y sin traducir en cada idioma de la tienda, y si la IA está conectada" })
  resumen(@Llama() q: Quien, @Param("storeId") id: string) { return this.traducciones.resumen(q, validar(Identificador, id)); }

  @Get(":language") @Permiso("tiendas.ver")
  @ApiOperation({ summary: "Los textos de un grupo en un idioma: el original, su traducción y su estado" })
  lista(@Llama() q: Quien, @Param("storeId") id: string, @Param("language") idioma: string, @Query() consulta: unknown) {
    return this.traducciones.lista(q, validar(Identificador, id), validar(Idioma, idioma), validar(Lista, consulta));
  }

  @Put(":language") @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Escribir o corregir una traducción a mano. Queda revisada y se ve en la tienda" })
  guardar(@Llama() q: Quien, @Param("storeId") id: string, @Param("language") idioma: string, @Body() cuerpo: unknown) {
    const d = validar(Guardar, cuerpo);
    return this.traducciones.guardar(q, validar(Identificador, id), validar(Idioma, idioma), d.key, d.value);
  }

  @Post(":language/propose") @HttpCode(200) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Pedir a la IA que proponga traducciones (hasta 60 por petición). Quedan por revisar: no se ven en la tienda" })
  proponer(@Llama() q: Quien, @Param("storeId") id: string, @Param("language") idioma: string, @Body() cuerpo: unknown) {
    return this.traducciones.proponer(q, validar(Identificador, id), validar(Idioma, idioma), validar(Varias, cuerpo ?? {}));
  }

  @Post(":language/review") @HttpCode(200) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Dar por buenas las propuestas de la IA: las que se digan o todas las de un grupo" })
  aprobar(@Llama() q: Quien, @Param("storeId") id: string, @Param("language") idioma: string, @Body() cuerpo: unknown) {
    return this.traducciones.aprobar(q, validar(Identificador, id), validar(Idioma, idioma), validar(Varias, cuerpo ?? {}));
  }

  @Post(":language/remove") @HttpCode(200) @Permiso("tiendas.gestionar")
  @ApiOperation({ summary: "Quitar unas traducciones: esos textos vuelven a verse en el idioma principal" })
  quitar(@Llama() q: Quien, @Param("storeId") id: string, @Param("language") idioma: string, @Body() cuerpo: unknown) {
    return this.traducciones.quitar(q, validar(Identificador, id), validar(Idioma, idioma), validar(z.object({ keys: Claves }), cuerpo).keys);
  }
}
