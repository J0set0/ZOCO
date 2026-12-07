// ZOCO · Las propuestas de la IA: los cambios que un agente deja preparados. Aquí está qué tipos de cambio hay, cómo se comprueba
// cada uno y cómo se aplica cuando una persona lo aprueba.
//
// Aplicar una propuesta es hacer el cambio como lo haría esa persona a mano: por el mismo servicio, con sus permisos y sus tiendas,
// y queda apuntado a su nombre en el registro de actividad, diciendo que lo preparó un agente. Lo que guardó la IA se vuelve a
// comprobar entero antes de aplicarlo: no se confía en lo que hay en la tabla.
import { Injectable } from "@nestjs/common";
import { CatalogoServicio } from "../catalogo/catalogo.servicio.js";
import { ESTILOS_DE_BOTON, FORMAS_DE_BOTON, LETRAS, type AjustesDeTema } from "../diseno/ajustes.js";
import { BibliotecaServicio } from "../diseno/biblioteca.servicio.js";
import { PLANTILLAS, TemasServicio, type ClaveDePlantilla } from "../diseno/temas.servicio.js";
import type { Quien } from "../nucleo/acceso.js";
import { choca, sinPermiso } from "../nucleo/errores.js";
import { leer, z } from "../nucleo/validar.js";
import { agente as agenteDe } from "./agentes.js";

/** Un texto opcional de un producto: si viene, no puede venir vacío salvo que se quiera quitar (null). */
const texto = (max: number, que: string) => z.string().trim().min(1).max(max, `Como mucho ${max} letras`).nullable().optional().describe(que);
export const TextosDeProducto = z.object({
  title: z.string().trim().min(1).max(200, "Como mucho 200 letras").optional().describe("Nombre nuevo del producto"),
  description: texto(20000, "Descripción nueva, en texto sin etiquetas HTML"),
  seoTitle: texto(70, "Título para buscadores, de 70 letras como mucho"),
  seoDescription: texto(160, "Descripción para buscadores, de 160 letras como mucho"),
});
type Textos = z.infer<typeof TextosDeProducto>;
/** Los textos que tiene ahora un producto, con los mismos nombres que la propuesta. */
export const textosDe = (p: { title: string; description: string | null; seoTitle: string | null; seoDescription: string | null }): Required<Textos> =>
  ({ title: p.title, description: p.description, seoTitle: p.seoTitle, seoDescription: p.seoDescription });

const color = (que: string) => z.string().regex(/^#[0-9a-fA-F]{6}$/, "Los colores se escriben como #1F4E79").optional().describe(que);
/**
 * Lo que un agente puede proponer del aspecto de una tienda: colores, letras, botones y los textos de la portada. No toca las
 * fotos, el logotipo ni las secciones. Los nombres son llanos y sin anidar para que la IA no se equivoque de sitio.
 */
export const AspectoDeTienda = z.object({
  acento: color("Color de acento (enlaces y detalles). Oscuro: tiene que leerse con letra blanca encima"),
  fondo: color("Color del fondo de la tienda. Si lo cambias, manda también «texto»"),
  texto: color("Color del texto. Si lo cambias, manda también «fondo»"),
  titulos: z.enum(LETRAS).optional().describe("Letra de los títulos"),
  letra: z.enum(LETRAS).optional().describe("Letra del texto"),
  botonForma: z.enum(FORMAS_DE_BOTON).optional().describe("Esquinas de los botones"),
  botonEstilo: z.enum(ESTILOS_DE_BOTON).optional().describe("Botones rellenos o solo con borde"),
  botonFondo: color("Color de los botones"),
  botonTexto: color("Color de la letra de los botones"),
  titular: z.string().trim().min(1).max(80, "Como mucho 80 letras").optional().describe("Titular de la portada"),
  boton: z.string().trim().min(1).max(30, "Como mucho 30 letras").optional().describe("Texto del botón de la portada"),
  intro: z.string().trim().min(1).max(300, "Como mucho 300 letras").optional().describe("Frase de presentación de la portada"),
});
export type Aspecto = z.infer<typeof AspectoDeTienda>;
const CLAVES_DE_ASPECTO = Object.keys(AspectoDeTienda.shape) as (keyof Aspecto)[];

/** El aspecto que se ve ahora con un tema: lo que tiene puesto o, si no, lo que trae su plantilla. Con los nombres de la propuesta. */
export function aspectoDe(plantilla: string, a: AjustesDeTema): Record<keyof Aspecto, string | null> {
  const p = PLANTILLAS[plantilla as ClaveDePlantilla] ?? PLANTILLAS["lujo-sereno"];
  return {
    acento: a.acento ?? p.acento, fondo: a.colores?.fondo ?? p.fondo, texto: a.colores?.texto ?? p.texto, titulos: a.letras?.titulos ?? p.titulos, letra: a.letras?.texto ?? p.letra,
    botonForma: a.botones?.forma ?? null, botonEstilo: a.botones?.estilo ?? null, botonFondo: a.botones?.fondo ?? p.botonFondo, botonTexto: a.botones?.texto ?? p.botonTexto,
    titular: a.portada?.titular ?? null, boton: a.portada?.boton ?? p.boton, intro: a.intro ?? null,
  };
}
/** Los ajustes de un tema con el aspecto propuesto puesto encima. Lo que la propuesta no dice se queda como estaba. */
export function conAspecto(a: AjustesDeTema, c: Aspecto, plantilla: string): AjustesDeTema {
  const ahora = aspectoDe(plantilla, a);
  const r: AjustesDeTema = JSON.parse(JSON.stringify(a ?? {}));
  if (c.acento) r.acento = c.acento;
  // El fondo y el texto van siempre juntos, para que se lean.
  if (c.fondo || c.texto) r.colores = { fondo: c.fondo ?? ahora.fondo, texto: c.texto ?? ahora.texto };
  if (c.titulos || c.letra) r.letras = { ...(r.letras ?? {}), ...(c.titulos ? { titulos: c.titulos } : {}), ...(c.letra ? { texto: c.letra } : {}) };
  if (c.botonForma || c.botonEstilo || c.botonFondo || c.botonTexto) r.botones = { ...(r.botones ?? {}), ...(c.botonForma ? { forma: c.botonForma } : {}), ...(c.botonEstilo ? { estilo: c.botonEstilo } : {}),
    ...(c.botonFondo ? { fondo: c.botonFondo } : {}), ...(c.botonTexto ? { texto: c.botonTexto } : {}) };
  if (c.titular || c.boton) r.portada = { ...(r.portada ?? {}), ...(c.titular ? { titular: c.titular } : {}), ...(c.boton ? { boton: c.boton } : {}) };
  if (c.intro) r.intro = c.intro;
  return r;
}

export const TIPOS = {
  "producto.textos": { nombre: "Textos de un producto", permiso: "productos.gestionar" },
  "tema.aspecto": { nombre: "Aspecto de una tienda", permiso: "diseno.editar" },
} as const;
export type TipoDePropuesta = keyof typeof TIPOS;
export const esTipo = (t: string): t is TipoDePropuesta => t in TIPOS;

const CambioDeTextos = TextosDeProducto.extend({ productId: z.uuid() }).strict();
const CambioDeAspecto = AspectoDeTienda.extend({ name: z.string().trim().min(1).max(80) }).strict();

@Injectable()
export class Propuestas {
  constructor(private readonly catalogo: CatalogoServicio, private readonly temas: TemasServicio, private readonly biblioteca: BibliotecaServicio) {}

  /**
   * El aspecto nuevo se guarda como una plantilla de la biblioteca (con origen «IA») y se pone en la tienda como tema guardado,
   * sin activar: lo que ve el público no cambia. Quien lo aprueba lo mira después en «Aspecto» con «Ver cómo queda» y lo activa
   * si quiere; y, como está en la biblioteca, lo puede poner también en otras tiendas.
   */
  private async aplicarAspecto(quien: Quien, tiendaId: string, cambio: unknown, antes: Record<string, unknown>, resumen: string, agente: string): Promise<Record<string, unknown>> {
    const { name, ...aspecto } = leer(CambioDeAspecto, cambio);
    // Se parte del tema que ve el público o, si la tienda aún no tiene ninguno guardado, de su plantilla de partida tal cual.
    const lista = await this.temas.lista(quien, tiendaId), activo = lista.data.find((t) => t.isActive), clave = activo?.templateKey ?? lista.activeTemplate;
    const tokens = (activo?.designTokens ?? {}) as AjustesDeTema;
    const ahora = aspectoDe(clave, tokens);
    for (const k of CLAVES_DE_ASPECTO) if (aspecto[k] !== undefined && (antes[k] ?? null) !== (ahora[k] ?? null)) throw choca("El aspecto de la tienda ha cambiado desde que se preparó la propuesta", "Alguien lo ha tocado después. Descarta esta propuesta y pide otra.");
    const plantilla = await this.biblioteca.guardarDeLaIa(quien, { name, description: resumen.slice(0, 300), baseKey: clave, design: conAspecto(tokens, aspecto, clave), agente: agenteDe(agente)?.nombre ?? agente });
    try {
      const puesta = await this.biblioteca.aplicar(quien, plantilla.id, { storeIds: [tiendaId], activate: false });
      return { templateId: plantilla.id, themeId: puesta.data[0]?.themeId ?? null, themeName: name, storeId: tiendaId };
    } catch (x) {
      // Si no se puede poner en la tienda, no se deja una plantilla suelta en la biblioteca.
      await this.biblioteca.borrar(quien, plantilla.id).catch(() => undefined);
      throw x;
    }
  }

  /** El permiso que hace falta para aplicar una propuesta de ese tipo: el mismo que para hacer el cambio a mano. */
  permiso(tipo: string): string | null { return esTipo(tipo) ? TIPOS[tipo].permiso : null; }

  /**
   * Hace el cambio. Si lo que había cuando se preparó ya no es lo que hay (alguien lo ha tocado entretanto), no se aplica:
   * la persona aprobó un «antes y después» que ya no es verdad.
   */
  async aplicar(quien: Quien, p: { kind: string; storeId: string | null; payload: unknown; before: unknown; summary: string; agentKey: string }): Promise<Record<string, unknown>> {
    if (!esTipo(p.kind)) throw choca("Esa propuesta es de un tipo que este ZOCO no sabe aplicar", "Descártala.");
    if (!quien.permisos.has(TIPOS[p.kind].permiso)) throw sinPermiso("Para aprobar esta propuesta hace falta poder hacer ese cambio a mano. Pide a quien administra la organización que te dé el permiso, o que la apruebe.");
    if (!p.storeId) throw choca("Esa propuesta no dice de qué tienda es", "Descártala.");
    if (p.kind === "tema.aspecto") return this.aplicarAspecto(quien, p.storeId, p.payload, (p.before ?? {}) as Record<string, unknown>, p.summary, p.agentKey);
    const { productId, ...textos } = leer(CambioDeTextos, p.payload);
    const ahora = textosDe(await this.catalogo.ver(quien, p.storeId, productId));
    const antes = (p.before ?? {}) as Record<string, unknown>;
    for (const k of Object.keys(textos) as (keyof Textos)[]) {
      if ((antes[k] ?? null) !== (ahora[k] ?? null)) throw choca("El producto ha cambiado desde que se preparó la propuesta", "Alguien ha tocado esos textos después. Descarta esta propuesta y pide otra.");
    }
    const cambiado = await this.catalogo.cambiar(quien, p.storeId, productId, textos);
    return { productId: cambiado.id, title: cambiado.title };
  }
}
