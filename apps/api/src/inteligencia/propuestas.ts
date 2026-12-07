// ZOCO · Las propuestas de la IA: los cambios que un agente deja preparados. Aquí está qué tipos de cambio hay, cómo se comprueba
// cada uno y cómo se aplica cuando una persona lo aprueba.
//
// Aplicar una propuesta es hacer el cambio como lo haría esa persona a mano: por el mismo servicio, con sus permisos y sus tiendas,
// y queda apuntado a su nombre en el registro de actividad, diciendo que lo preparó un agente. Lo que guardó la IA se vuelve a
// comprobar entero antes de aplicarlo: no se confía en lo que hay en la tabla.
import { Injectable } from "@nestjs/common";
import { CatalogoServicio } from "../catalogo/catalogo.servicio.js";
import type { Quien } from "../nucleo/acceso.js";
import { choca, sinPermiso } from "../nucleo/errores.js";
import { leer, z } from "../nucleo/validar.js";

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

export const TIPOS = {
  "producto.textos": { nombre: "Textos de un producto", permiso: "productos.gestionar" },
} as const;
export type TipoDePropuesta = keyof typeof TIPOS;
export const esTipo = (t: string): t is TipoDePropuesta => t in TIPOS;

const CambioDeTextos = TextosDeProducto.extend({ productId: z.uuid() }).strict();

@Injectable()
export class Propuestas {
  constructor(private readonly catalogo: CatalogoServicio) {}

  /** El permiso que hace falta para aplicar una propuesta de ese tipo: el mismo que para hacer el cambio a mano. */
  permiso(tipo: string): string | null { return esTipo(tipo) ? TIPOS[tipo].permiso : null; }

  /**
   * Hace el cambio. Si lo que había cuando se preparó ya no es lo que hay (alguien lo ha tocado entretanto), no se aplica:
   * la persona aprobó un «antes y después» que ya no es verdad.
   */
  async aplicar(quien: Quien, p: { kind: string; storeId: string | null; payload: unknown; before: unknown }): Promise<Record<string, unknown>> {
    if (!esTipo(p.kind)) throw choca("Esa propuesta es de un tipo que este ZOCO no sabe aplicar", "Descártala.");
    if (!quien.permisos.has(TIPOS[p.kind].permiso)) throw sinPermiso("Para aprobar esta propuesta hace falta poder hacer ese cambio a mano. Pide a quien administra la organización que te dé el permiso, o que la apruebe.");
    if (!p.storeId) throw choca("Esa propuesta no dice de qué tienda es", "Descártala.");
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
