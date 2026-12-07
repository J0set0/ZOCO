import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { leer, z } from "../nucleo/validar.js";
import { InteligenciaServicio } from "./inteligencia.servicio.js";

const Cambiar = z.object({
  paused: z.boolean({ error: "Di si la IA se para o se reanuda" }).optional(),
  // En céntimos de dólar, que es como cobra Anthropic. Como mucho 1.000 dólares al mes: más es casi seguro un error al escribir.
  monthlyLimitCents: z.number({ error: "Escribe el tope en céntimos" }).int("Sin decimales").min(0, "No puede ser negativo").max(100_000, "Como mucho 1.000 dólares al mes").optional(),
}).strict();
const CambiarAgente = z.object({
  isEnabled: z.boolean({ error: "Di si el agente se enciende o se apaga" }).optional(),
  autonomy: z.number().int().min(0, "El nivel va de 0 a 2").max(2, "El nivel va de 0 a 2").optional(),
  extraInstructions: z.string().trim().max(2000, "Como mucho 2.000 letras").nullable().optional(),
}).strict();
const Preguntar = z.object({
  message: z.string({ error: "Escribe lo que quieres preguntar" }).trim().min(1, "Escribe lo que quieres preguntar").max(4000, "Como mucho 4.000 letras de una vez"),
  // La dirección de la pantalla del panel desde la que se pregunta. Solo sirve para decirle a la IA dónde está la persona.
  screen: z.string().max(200).regex(/^\/[^\s]*$/, "La pantalla es una dirección del panel").nullable().optional(),
  storeId: z.uuid("Esa tienda no existe").nullable().optional(),
  conversationId: z.uuid("Esa conversación no existe").optional(),
}).strict();
const Apuntar = z.object({
  text: z.string({ error: "Escribe la nota" }).trim().min(3, "Escribe la nota").max(500, "Como mucho 500 letras"),
  kind: z.enum(["preference", "fact", "decision"], { error: "Di de qué tipo es la nota" }),
  storeId: z.uuid("Esa tienda no existe").nullable().optional(),
}).strict();
const Estado = Pagina.extend({ status: z.enum(["pending", "applied", "discarded", "all"]).default("pending") });
const AGENTE = z.string().regex(/^[a-z][a-z-]{1,40}$/, "Ese agente no existe");
const id = (valor: string) => leer(Identificador, valor);

@ApiTags("Inteligencia")
@Controller("ai")
export class InteligenciaControlador {
  constructor(private readonly inteligencia: InteligenciaServicio) {}

  @Get() @Permiso("ia.usar")
  @ApiOperation({ summary: "Cómo está la IA: si está conectada, si está parada, cuánto ha gastado este mes y cuántas propuestas esperan" })
  estado(@Llama() q: Quien) { return this.inteligencia.estado(q); }

  @Patch() @Permiso("ia.gestionar")
  @ApiOperation({ summary: "Parar o reanudar la IA de la organización, o cambiar su tope de gasto del mes" })
  cambiar(@Llama() q: Quien, @Body() cuerpo: unknown) { return this.inteligencia.cambiar(q, leer(Cambiar, cuerpo)); }

  @Get("agents") @Permiso("ia.usar")
  @ApiOperation({ summary: "Los agentes: de qué se ocupa cada uno, qué herramientas tiene y hasta dónde puede llegar" })
  agentes(@Llama() q: Quien) { return this.inteligencia.agentes(q); }

  @Patch("agents/:agentKey") @Permiso("ia.gestionar")
  @ApiOperation({ summary: "Encender o apagar un agente, bajarle el nivel o darle instrucciones propias" })
  cambiarAgente(@Llama() q: Quien, @Param("agentKey") clave: string, @Body() cuerpo: unknown) { return this.inteligencia.cambiarAgente(q, leer(AGENTE, clave), leer(CambiarAgente, cuerpo)); }

  @Post("runs") @Permiso("ia.usar")
  @ApiOperation({ summary: "Preguntar al asistente. Contesta enseguida con la ejecución; cómo avanza se mira aparte" })
  preguntar(@Llama() q: Quien, @Body() cuerpo: unknown) { return this.inteligencia.preguntar(q, leer(Preguntar, cuerpo)); }

  @Get("runs") @Permiso("ia.usar")
  @ApiOperation({ summary: "Lo que ha trabajado la IA: cada pregunta con su respuesta y lo que costó. Quien lleva la IA ve las de todos" })
  ejecuciones(@Llama() q: Quien, @Query() consulta: unknown) { return this.inteligencia.ejecuciones(q, leer(Pagina, consulta)); }

  @Get("runs/:runId") @Permiso("ia.usar")
  @ApiOperation({ summary: "Una ejecución, con los pasos que ha dado y las propuestas que ha dejado" })
  ejecucion(@Llama() q: Quien, @Param("runId") e: string) { return this.inteligencia.ejecucion(q, id(e)); }

  @Post("runs/:runId/stop") @HttpCode(200) @Permiso("ia.usar")
  @ApiOperation({ summary: "Parar una ejecución que está trabajando" })
  parar(@Llama() q: Quien, @Param("runId") e: string) { return this.inteligencia.parar(q, id(e)); }

  @Get("memories") @Permiso("ia.usar")
  @ApiOperation({ summary: "Lo que la IA tiene apuntado de la organización: cómo quiere que trabaje, datos del negocio y decisiones" })
  memoria(@Llama() q: Quien, @Query() consulta: unknown) { return this.inteligencia.memoria(q, leer(Pagina, consulta)); }

  @Post("memories") @Permiso("ia.gestionar")
  @ApiOperation({ summary: "Apuntar a mano una nota en la memoria de la IA" })
  apuntar(@Llama() q: Quien, @Body() cuerpo: unknown) { return this.inteligencia.apuntar(q, leer(Apuntar, cuerpo)); }

  @Delete("memories/:memoryId") @HttpCode(204) @Permiso("ia.gestionar")
  @ApiOperation({ summary: "Borrar una nota de la memoria de la IA" })
  olvidar(@Llama() q: Quien, @Param("memoryId") n: string) { return this.inteligencia.olvidar(q, id(n)); }

  @Get("proposals") @Permiso("ia.usar")
  @ApiOperation({ summary: "Los cambios que la IA ha dejado preparados" })
  propuestas(@Llama() q: Quien, @Query() consulta: unknown) { const { status, ...pagina } = leer(Estado, consulta); return this.inteligencia.propuestas(q, pagina, status); }

  @Post("proposals/:proposalId/approve") @HttpCode(200) @Permiso("ia.usar")
  @ApiOperation({ summary: "Aprobar una propuesta: se hace el cambio, con los permisos de quien la aprueba" })
  aprobar(@Llama() q: Quien, @Param("proposalId") p: string) { return this.inteligencia.aprobar(q, id(p)); }

  @Post("proposals/:proposalId/discard") @HttpCode(200) @Permiso("ia.usar")
  @ApiOperation({ summary: "Descartar una propuesta: no se cambia nada" })
  descartar(@Llama() q: Quien, @Param("proposalId") p: string) { return this.inteligencia.descartar(q, id(p)); }
}
