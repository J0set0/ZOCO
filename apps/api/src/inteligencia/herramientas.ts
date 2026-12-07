// ZOCO · Las herramientas de los agentes. Es lo único que la IA puede hacer dentro de ZOCO.
//
// Tres reglas, que se cumplen aquí y no en lo que se le dice a la IA:
//   1. Cada herramienta pasa por el mismo servicio que usa el panel, con la identidad de la persona que pregunta. La IA ve lo que
//      esa persona puede ver (sus permisos, sus tiendas) y nada más. Nunca toca la base de datos.
//   2. Ninguna herramienta cambia nada. Las que se llaman «proponer…» dejan una propuesta guardada, que una persona aprueba o
//      descarta en el panel; al aprobarla se vuelven a comprobar sus permisos (propuestas.ts).
//   3. Ninguna devuelve datos personales de clientes (nombres, correos, direcciones) ni claves de nada.
// Lo que una herramienta devuelve son datos para la IA, no órdenes: va siempre dentro de un resultado de herramienta.
import { Injectable } from "@nestjs/common";
import { AnaliticaServicio } from "../analitica/analitica.servicio.js";
import { CatalogoServicio } from "../catalogo/catalogo.servicio.js";
import { ESTILOS_DE_BOTON, FORMAS_DE_BOTON, LETRAS, type AjustesDeTema } from "../diseno/ajustes.js";
import { PLANTILLAS, TemasServicio, type ClaveDePlantilla } from "../diseno/temas.servicio.js";
import { ExistenciasServicio } from "../existencias/existencias.servicio.js";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { Problema } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { z } from "../nucleo/validar.js";
import { PedidosServicio } from "../pedidos/pedidos.servicio.js";
import { ResumenServicio } from "../resumen/resumen.servicio.js";
import { ESPECIALISTAS } from "./agentes.js";
import { AspectoDeTienda, aspectoDe, conAspecto, TextosDeProducto, textosDe, type Aspecto, type TipoDePropuesta } from "./propuestas.js";

/** Notas que puede guardar la IA de una organización, y lo que ocupa cada una. Las más viejas no se borran solas: se dice que está llena. */
export const MAX_NOTAS = 200, MAX_LETRAS_DE_NOTA = 500;
export const TIPOS_DE_NOTA = { preference: "Cómo quiere que trabaje", fact: "Un dato del negocio", decision: "Una decisión tomada" } as const;

/** Dónde está trabajando el agente: la ejecución en la que se apunta lo que hace y la tienda que tiene abierta la persona. */
export interface Contexto { ejecucionId: string; agente: string; tiendaId: string | null }
export interface Resultado { texto: string; error: boolean; propuestaId?: string }

interface Herramienta<E extends z.ZodType = z.ZodType> {
  nombre: string;
  /** Qué hace, con palabras llanas, para enseñarlo en el panel. */
  titulo: string;
  /** Lo que lee la IA para decidir cuándo usarla. */
  descripcion: string;
  entrada: E;
  /** El permiso que tiene que tener la persona que pregunta. */
  permiso: string;
  /** Si deja una propuesta (nivel 2) o solo lee (nivel 0). */
  propone: boolean;
  /** Lo que se enseña en el panel mientras trabaja y en el historial: «Mira las cifras de los últimos 30 días». */
  rotulo: (e: z.infer<E>) => string;
  usar: (quien: Quien, ctx: Contexto, e: z.infer<E>) => Promise<unknown>;
}

const MAX_LETRAS = 9000;
const Tienda = z.uuid("El identificador de la tienda no vale").describe("Identificador de la tienda. Sale de la lista de tiendas que tienes en tus instrucciones.");
const PERIODOS = { "7": "los últimos 7 días", "30": "los últimos 30 días", "90": "los últimos 90 días", mes: "lo que va de mes" } as const;
const solo = <T extends Record<string, unknown>>(o: T, claves: string[]): Record<string, unknown> => Object.fromEntries(claves.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const recortar = (texto: string | null | undefined, max: number): string | null => (texto ? (texto.length > max ? texto.slice(0, max) + "…" : texto) : null);

@Injectable()
export class Herramientas {
  private readonly todas: Herramienta[];

  constructor(private readonly bd: Bd, analitica: AnaliticaServicio, catalogo: CatalogoServicio, pedidos: PedidosServicio, existencias: ExistenciasServicio, resumen: ResumenServicio, temas: TemasServicio) {
    const h = <E extends z.ZodType>(x: Herramienta<E>): Herramienta => x as unknown as Herramienta;
    this.todas = [
      h({
        nombre: "ver_resumen", titulo: "Ver el resumen de Inicio: ventas de hoy y del mes y lo que hay por hacer", permiso: "pedidos.ver", propone: false,
        descripcion: "Lo que enseña la pantalla de Inicio: lo vendido hoy y este mes, los pedidos por preparar y por cobrar, los productos con pocas existencias y las ventas de cada tienda este mes. Úsala para preguntas generales del tipo «¿cómo va todo?» o «¿qué tengo por hacer?».",
        entrada: z.object({}),
        rotulo: () => "Mira el resumen de Inicio",
        usar: async (quien) => {
          const r = (await resumen.general(quien)) as Record<string, unknown>;
          // Los últimos pedidos llevan el nombre del cliente: se quedan fuera.
          return solo(r, ["today", "timezone", "sales", "ordersPlaced", "todo", "stores"]);
        },
      }),
      h({
        nombre: "ver_cifras", titulo: "Ver las cifras de Análisis: visitas, conversión, ventas, margen y avisos", permiso: "analitica.ver", propone: false,
        descripcion: "Las cifras de Análisis de un periodo, comparadas con los mismos días de antes: visitantes, pedidos cobrados, conversión, ventas, compra media, margen, el camino de entrar a comprar, de dónde viene la gente, los productos más vistos y más vendidos, el reparto por tienda y los avisos. Sin «tienda», son todas las tiendas juntas.",
        entrada: z.object({ periodo: z.enum(["7", "30", "90", "mes"]).describe("7, 30 o 90 días, o «mes» para lo que va de mes"), tienda: Tienda.optional() }),
        rotulo: (e) => `Mira las cifras de ${PERIODOS[e.periodo]}`,
        usar: async (quien, _ctx, e) => {
          const r = await analitica.ver(quien, { last: e.periodo === "mes" ? "month" : e.periodo, ...(e.tienda ? { storeId: e.tienda } : {}) });
          return {
            periodo: r.period, periodo_anterior: r.previous, moneda: r.currency, se_cuentan_visitas: r.counting,
            totales: r.totals, totales_del_periodo_anterior: r.previousTotals, camino_de_compra: r.funnel,
            por_tienda: r.stores, productos: r.products.slice(0, 12), de_donde_vienen: r.sources.slice(0, 8), aparatos: r.devices, avisos: r.alerts,
          };
        },
      }),
      h({
        nombre: "buscar_productos", titulo: "Buscar productos por su nombre o su referencia", permiso: "productos.ver", propone: false,
        descripcion: "Busca productos de una tienda por su nombre o su referencia. Devuelve como mucho 20, con su identificador, su estado y su precio. Sin «texto», los últimos que se dieron de alta.",
        entrada: z.object({ tienda: Tienda, texto: z.string().trim().max(80).optional().describe("Parte del nombre o de la referencia") }),
        rotulo: (e) => (e.texto ? `Busca productos con «${e.texto}»` : "Mira los últimos productos"),
        usar: async (quien, _ctx, e) => {
          const r = await catalogo.productos(quien, e.tienda, { limit: 20 }, { status: "live", ...(e.texto ? { q: e.texto } : {}) });
          return { productos: r.data.map((p) => solo(p as Record<string, unknown>, ["id", "title", "status", "delivery", "sku", "variants", "currency", "priceFrom", "priceTo"])), hay_mas: r.nextCursor !== null };
        },
      }),
      h({
        nombre: "ver_producto", titulo: "Leer la ficha de un producto", permiso: "productos.ver", propone: false,
        descripcion: "La ficha de un producto: nombre, descripción, textos para buscadores, variantes con su referencia y su precio, y cuántas fotos tiene. Úsala antes de opinar sobre un producto o de proponer cambios en sus textos.",
        entrada: z.object({ tienda: Tienda, producto: z.uuid("El identificador del producto no vale").describe("Identificador del producto, como lo devuelve buscar_productos") }),
        rotulo: () => "Lee la ficha del producto",
        usar: async (quien, _ctx, e) => {
          const p = await catalogo.ver(quien, e.tienda, e.producto);
          return {
            id: p.id, nombre: p.title, estado: p.status, se_envia_o_se_descarga: p.delivery, marca: p.vendor, descripcion: recortar(p.description, 4000),
            titulo_para_buscadores: p.seoTitle, descripcion_para_buscadores: p.seoDescription, fotos: p.images.length,
            variantes: p.variants.slice(0, 30).map((v) => ({ nombre: v.title, referencia: v.sku, opciones: v.options.map((o) => `${o.attribute}: ${o.value}`), precios: v.prices.map((x) => ({ moneda: x.currency, precio: x.amount, precio_anterior: x.compareAtAmount })) })),
          };
        },
      }),
      h({
        nombre: "ver_pedidos", titulo: "Ver los últimos pedidos, sin los datos de los clientes", permiso: "pedidos.ver", propone: false,
        descripcion: "Los últimos pedidos de una tienda (como mucho 20), con su número, su fecha, su estado, si están cobrados y enviados, y su importe. No lleva datos del cliente. Con «cuales» se piden solo los que están por preparar o por cobrar.",
        entrada: z.object({ tienda: Tienda, cuales: z.enum(["todos", "por_preparar", "por_cobrar"]).optional() }),
        rotulo: (e) => (e.cuales === "por_preparar" ? "Mira los pedidos por preparar" : e.cuales === "por_cobrar" ? "Mira los pedidos por cobrar" : "Mira los últimos pedidos"),
        usar: async (quien, _ctx, e) => {
          const r = await pedidos.lista(quien, e.tienda, { limit: 20 }, e.cuales === "por_preparar" ? { status: "to_ship" } : e.cuales === "por_cobrar" ? { status: "to_collect" } : {});
          return { pedidos: r.data.map((p) => solo(p as unknown as Record<string, unknown>, ["number", "placedAt", "status", "paymentStatus", "fulfillmentStatus", "total", "currency", "units", "source"])), hay_mas: r.nextCursor !== null };
        },
      }),
      h({
        nombre: "ver_existencias_bajas", titulo: "Ver qué se está quedando sin existencias", permiso: "existencias.ver", propone: false,
        descripcion: "Los productos de una tienda que tienen un aviso de pocas existencias puesto y ya están en ese número o por debajo (como mucho 30).",
        entrada: z.object({ tienda: Tienda }),
        rotulo: () => "Mira qué se está quedando sin existencias",
        usar: async (quien, _ctx, e) => {
          const r = await existencias.existencias(quien, e.tienda, { limit: 30 }, { low: true });
          return { con_pocas_existencias: r.data.map((v) => solo(v as unknown as Record<string, unknown>, ["productTitle", "title", "sku", "onHand", "reserved", "available", "lowStockThreshold"])), hay_mas: r.nextCursor !== null };
        },
      }),
      h({
        nombre: "proponer_textos_de_producto", titulo: "Dejar preparados textos nuevos para un producto, para que alguien los apruebe", permiso: "productos.ver", propone: true,
        descripcion: "Deja preparado un cambio en los textos de un producto (nombre, descripción, título y descripción para buscadores) para que una persona lo apruebe o lo descarte en el panel. No cambia nada por sí sola. Manda solo los textos que cambian. Lee antes el producto con ver_producto y no inventes características que no tenga.",
        entrada: z.object({ tienda: Tienda, producto: z.uuid("El identificador del producto no vale"), ...TextosDeProducto.shape,
          motivo: z.string().trim().min(1, "Di en una frase por qué propones el cambio").max(400).describe("Por qué conviene el cambio, en una o dos frases, para quien lo va a aprobar") }),
        rotulo: () => "Prepara una propuesta de textos",
        usar: async (quien, ctx, { tienda, producto, motivo, ...textos }) => {
          if (Object.values(textos).every((v) => v === undefined)) throw new Problema(422, "ia.propuesta_vacia", "La propuesta no cambia nada", "Manda al menos un texto que cambie.");
          const p = await catalogo.ver(quien, tienda, producto);
          const antes = textosDe(p);
          const cambia = Object.fromEntries(Object.entries(textos).filter(([k, v]) => v !== undefined && v !== antes[k as keyof typeof antes])) as z.infer<typeof TextosDeProducto>;
          if (Object.keys(cambia).length === 0) throw new Problema(422, "ia.propuesta_vacia", "La propuesta no cambia nada", "Esos textos son los que ya tiene el producto.");
          const id = await this.guardar(quien, ctx, tienda, "producto.textos", `Textos nuevos para «${recortar(p.title, 80)}»`, motivo, { productId: producto, ...cambia },
            Object.fromEntries(Object.keys(cambia).map((k) => [k, antes[k as keyof typeof antes]])));
          return { propuesta: id, estado: "Guardada. Queda pendiente de que una persona la apruebe o la descarte en el panel; no se ha cambiado nada." };
        },
      }),
      h({
        nombre: "ver_aspecto", titulo: "Ver el aspecto de una tienda: sus colores, sus letras, sus botones y los textos de su portada", permiso: "tiendas.ver", propone: false,
        descripcion: "Cómo es ahora una tienda: la plantilla de la que parte, sus colores, sus letras, cómo son sus botones y los textos de la portada. Dice también qué letras y qué formas de botón se pueden elegir. Úsala antes de proponer un aspecto nuevo.",
        entrada: z.object({ tienda: Tienda }),
        rotulo: () => "Mira el aspecto de la tienda",
        usar: async (quien, _ctx, e) => {
          // Una tienda que aún no ha tocado su aspecto no tiene ningún tema guardado: se ve con la plantilla de partida, tal cual.
          const lista = await temas.lista(quien, e.tienda), activo = lista.data.find((t) => t.isActive), clave = activo?.templateKey ?? lista.activeTemplate;
          const p = PLANTILLAS[clave as ClaveDePlantilla];
          return { plantilla: p?.nombre ?? clave, pensada_para: p?.para, aspecto_de_ahora: aspectoDe(clave, (activo?.designTokens ?? {}) as AjustesDeTema),
            se_puede_elegir: { letras: LETRAS, forma_de_los_botones: FORMAS_DE_BOTON, estilo_de_los_botones: ESTILOS_DE_BOTON, colores: "en hexadecimal, como #1F4E79" },
            normas: ["El texto tiene que leerse sobre el fondo (contraste de 4,5 o más)", "El color de acento tiene que leerse con letra blanca encima", "Si cambias el fondo o el texto, manda los dos"] };
        },
      }),
      h({
        nombre: "proponer_aspecto", titulo: "Dejar preparado un aspecto nuevo para una tienda, como tema guardado, para que alguien lo apruebe", permiso: "tiendas.ver", propone: true,
        descripcion: "Deja preparado un aspecto nuevo para una tienda: colores, letras, botones y textos de la portada. Al aprobarlo una persona, se guarda como un tema más de la tienda, sin activar: lo que ve el público no cambia hasta que lo activen. Manda solo lo que cambia. Mira antes el aspecto de ahora con ver_aspecto.",
        entrada: z.object({ tienda: Tienda, nombre: z.string().trim().min(1, "Ponle un nombre al aspecto").max(60).describe("Nombre corto para reconocer el tema, por ejemplo «Azul de invierno»"), ...AspectoDeTienda.shape,
          motivo: z.string().trim().min(1, "Di en una frase por qué propones el cambio").max(400).describe("Por qué conviene, en una o dos frases, para quien lo va a aprobar") }),
        rotulo: () => "Prepara una propuesta de aspecto",
        usar: async (quien, ctx, { tienda, nombre, motivo, ...aspecto }) => {
          const lista = await temas.lista(quien, tienda), activo = lista.data.find((t) => t.isActive), clave = activo?.templateKey ?? lista.activeTemplate;
          const tokens = (activo?.designTokens ?? {}) as AjustesDeTema, antes = aspectoDe(clave, tokens);
          const cambia = Object.fromEntries(Object.entries(aspecto).filter(([k, v]) => v !== undefined && String(v).toUpperCase() !== String(antes[k as keyof Aspecto] ?? "").toUpperCase())) as Aspecto;
          if (Object.keys(cambia).length === 0) throw new Problema(422, "ia.propuesta_vacia", "La propuesta no cambia nada", "Ese es el aspecto que ya tiene la tienda.");
          // Se comprueba ya, con las mismas reglas que al guardar un tema a mano: unos colores que no se leen no llegan a propuesta.
          await this.bd.con(contextoDe(quien), (tx) => temas.comprobar(tx, tienda, clave, conAspecto(tokens, cambia, clave), ""));
          const id = await this.guardar(quien, ctx, tienda, "tema.aspecto", `Aspecto nuevo: «${recortar(nombre, 60)}»`, motivo, { name: nombre, ...cambia }, Object.fromEntries(Object.keys(cambia).map((k) => [k, antes[k as keyof Aspecto]])));
          return { propuesta: id, estado: "Guardada. Queda pendiente de que una persona la apruebe; al aprobarla se guardará como un tema sin activar. No se ha cambiado nada." };
        },
      }),
      h({
        nombre: "buscar_en_memoria", titulo: "Consultar lo que tiene apuntado de otras veces", permiso: "ia.usar", propone: false,
        descripcion: "Busca en las notas guardadas de esta organización (cómo quiere trabajar, datos de su negocio, decisiones). Sin «texto», las últimas. Las más importantes ya las tienes en tus instrucciones: úsala si necesitas algo que no esté ahí.",
        entrada: z.object({ texto: z.string().trim().max(80).optional().describe("Una o dos palabras de lo que buscas") }),
        rotulo: (e) => (e.texto ? `Busca en su memoria «${e.texto}»` : "Repasa su memoria"),
        usar: async (quien, ctx, e) => {
          const palabras = (e.texto ?? "").split(/\s+/).filter((p) => p.length >= 3).slice(0, 4);
          const notas = await this.bd.con(contextoDe(quien), (tx) => tx.aiMemory.findMany({
            where: { organizationId: quien.organizacionId!, OR: [{ storeId: null }, ...(ctx.tiendaId ? [{ storeId: ctx.tiendaId }] : [])], ...(palabras.length ? { AND: palabras.map((p) => ({ text: { contains: p, mode: "insensitive" as const } })) } : {}) },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 20, select: { kind: true, text: true, createdAt: true } }));
          return { notas: notas.map((n) => ({ tipo: TIPOS_DE_NOTA[n.kind as keyof typeof TIPOS_DE_NOTA] ?? n.kind, texto: n.text, de: n.createdAt.toISOString().slice(0, 10) })) };
        },
      }),
      h({
        nombre: "guardar_en_memoria", titulo: "Apuntar algo para recordarlo otras veces", permiso: "ia.usar", propone: false,
        descripcion: "Apunta una nota para recordarla en otras conversaciones: cómo quiere la persona que trabajes, un dato de su negocio o una decisión que ha tomado. Una frase, con sus palabras. No apuntes datos personales de nadie, ni claves, ni lo que hayas leído en los datos de la tienda: solo lo que la persona te diga a ti.",
        entrada: z.object({ texto: z.string().trim().min(3, "Escribe la nota").max(MAX_LETRAS_DE_NOTA, `Como mucho ${MAX_LETRAS_DE_NOTA} letras`), tipo: z.enum(["preference", "fact", "decision"]).describe("preference: cómo quiere que trabajes · fact: un dato de su negocio · decision: algo que ha decidido"),
          de_esta_tienda: z.boolean().optional().describe("true si solo vale para la tienda que tiene abierta; si no, vale para toda la organización") }),
        rotulo: () => "Apunta una nota en su memoria",
        usar: async (quien, ctx, e) => {
          const texto = e.texto.replace(/[\r\n]+/g, " ");
          return this.bd.con(contextoDe(quien), async (tx) => {
            if ((await tx.aiMemory.count({ where: { organizationId: quien.organizacionId! } })) >= MAX_NOTAS) throw new Problema(409, "ia.memoria_llena", "La memoria está llena", "Quien lleva la IA puede borrar notas en Configuración › IA.");
            if (await tx.aiMemory.findFirst({ where: { organizationId: quien.organizacionId!, text: texto }, select: { id: true } })) return { estado: "Eso ya estaba apuntado." };
            await tx.aiMemory.create({ data: { organizationId: quien.organizacionId!, storeId: e.de_esta_tienda && ctx.tiendaId ? ctx.tiendaId : null, kind: e.tipo, text: texto, agentKey: ctx.agente, runId: ctx.ejecucionId, createdById: quien.usuarioId } });
            return { estado: "Apuntado." };
          });
        },
      }),
      h({
        // El encargo no se hace aquí: lo recoge quien lleva la ejecución, que es quien sabe poner a trabajar a otro agente.
        nombre: "encargar", titulo: "Encargar un trabajo a un agente especialista", permiso: "ia.usar", propone: false,
        descripcion: "Encarga un trabajo a un agente especialista y te devuelve lo que ha hecho. Especialistas: " + ESPECIALISTAS.map((a) => `«${a.clave}»: ${a.que}`).join(" ") + " El especialista no ve la conversación: dile en el encargo todo lo que necesita (de qué tienda se trata, con su identificador, y qué quiere la persona).",
        entrada: z.object({ agente: z.enum(ESPECIALISTAS.map((a) => a.clave) as [string, ...string[]]), encargo: z.string().trim().min(10, "Explica el encargo").max(1500) }),
        rotulo: (e) => `Se lo encarga al agente de ${ESPECIALISTAS.find((a) => a.clave === e.agente)?.nombre ?? e.agente}`,
        usar: async () => { throw new Problema(409, "ia.encargo", "Ese encargo no se puede hacer desde aquí"); },
      }),
    ];
  }

  private async guardar(quien: Quien, ctx: Contexto, tiendaId: string | null, tipo: TipoDePropuesta, titulo: string, resumen: string, cambio: Record<string, unknown>, antes: Record<string, unknown>): Promise<string> {
    return this.bd.con(contextoDe(quien), async (tx) => {
      const p = await tx.aiProposal.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, runId: ctx.ejecucionId, agentKey: ctx.agente, kind: tipo, title: titulo, summary: resumen, payload: cambio as object, before: antes as object }, select: { id: true } });
      return p.id;
    });
  }

  existe(nombre: string): boolean { return this.todas.some((h) => h.nombre === nombre); }
  /** Si deja propuestas: un agente al que se le ha bajado el nivel no la recibe. */
  propone(nombre: string): boolean { return this.todas.find((h) => h.nombre === nombre)?.propone === true; }
  /** Para el panel: qué hace cada herramienta, sin tecnicismos. */
  ficha(nombre: string): { name: string; title: string; proposes: boolean; permission: string } | null {
    const h = this.todas.find((x) => x.nombre === nombre);
    return h ? { name: h.nombre, title: h.titulo, proposes: h.propone, permission: h.permiso } : null;
  }
  /** Las herramientas tal como se le mandan a la IA. */
  paraLaIa(nombres: string[]): { name: string; description: string; input_schema: Record<string, unknown> }[] {
    return this.todas.filter((h) => nombres.includes(h.nombre)).map((h) => {
      const { $schema: _esquema, ...forma } = z.toJSONSchema(h.entrada) as Record<string, unknown>;
      return { name: h.nombre, description: h.descripcion, input_schema: forma };
    });
  }
  rotulo(nombre: string, entrada: unknown): string {
    const h = this.todas.find((x) => x.nombre === nombre);
    const e = h?.entrada.safeParse(entrada ?? {});
    return h && e?.success ? h.rotulo(e.data) : "Usa una herramienta";
  }

  /**
   * Usa una herramienta en nombre de quien pregunta. Nunca lanza: lo que falle se le cuenta a la IA como un resultado con error,
   * para que se lo explique a la persona. Solo se pueden usar las herramientas que el agente tiene permitidas.
   */
  async usar(quien: Quien, ctx: Contexto, permitidas: string[], nombre: string, entrada: unknown): Promise<Resultado> {
    const h = permitidas.includes(nombre) ? this.todas.find((x) => x.nombre === nombre) : undefined;
    if (!h) return { texto: "Esa herramienta no existe o este agente no la puede usar.", error: true };
    if (!quien.permisos.has(h.permiso)) return { texto: "La persona que te pregunta no tiene permiso para esto en ZOCO. Díselo: tiene que pedírselo a quien administra la organización.", error: true };
    const e = h.entrada.safeParse(entrada ?? {});
    if (!e.success) return { texto: "Los datos que has mandado no valen: " + e.error.issues.map((i) => `${i.path.join(".") || "(entrada)"}: ${i.message}`).join("; "), error: true };
    const datos = e.data as { tienda?: string };
    if (datos.tienda && quien.tiendaUnica && datos.tienda !== quien.tiendaUnica) return { texto: "La persona que te pregunta solo lleva una tienda y no es esa.", error: true };
    try {
      const salida = await h.usar(quien, ctx, e.data);
      const texto = JSON.stringify(salida, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
      const propuestaId = h.propone && salida && typeof salida === "object" ? (salida as { propuesta?: string }).propuesta : undefined;
      return { texto: texto.length > MAX_LETRAS ? texto.slice(0, MAX_LETRAS) + "… (recortado: pide menos de una vez)" : texto, error: false, ...(propuestaId ? { propuestaId } : {}) };
    } catch (x) {
      // Los fallos previstos (no existe, no tiene permiso, no vale) se le cuentan a la IA con su explicación; los demás, sin detalles internos.
      if (x instanceof Problema) return { texto: [x.title, x.detail, ...(x.errors ?? []).map((c) => c.message)].filter(Boolean).join(". "), error: true };
      return { texto: "La herramienta ha fallado por un problema interno. No se ha podido mirar.", error: true };
    }
  }
}
