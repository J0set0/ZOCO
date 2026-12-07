// ZOCO · Lo que cuesta cada vez que la IA trabaja. Anthropic cobra por «tokens» (trozos de palabra) de lo que se le manda y de
// lo que contesta, en dólares. ZOCO lo apunta en millonésimas de dólar para poder sumar sin decimales.
//
// Los precios son los que Anthropic publica (dólares por millón de tokens, a diciembre de 2026). Si cambian, o si se usa un modelo
// que no está aquí, se ponen a mano con ZOCO_IA_PRECIO. Un modelo desconocido se cuenta al precio más caro de la lista: así el
// tope de gasto se queda corto antes que largo. Es una estimación para no pasarse: la factura de verdad es la de Anthropic.
interface Precio { entrada: number; salida: number; largo?: { desde: number; entrada: number; salida: number } }

const PRECIOS: [RegExp, Precio][] = [
  // Haiku 5.5 cobra cinco veces más cuando lo que se le manda pasa de 100.000 tokens.
  [/^claude-haiku-5-5/, { entrada: 0.1, salida: 0.5, largo: { desde: 100_000, entrada: 0.5, salida: 2.5 } }],
  [/^claude-haiku-4-5/, { entrada: 1, salida: 5 }],
  [/^claude-sonnet-5-5/, { entrada: 2, salida: 10 }],
  [/^claude-opus-5-5/, { entrada: 4, salida: 20 }],
];
const EL_MAS_CARO: Precio = { entrada: 10, salida: 50 };

/** Coste estimado de una llamada, en millonésimas de dólar. */
export function coste(modelo: string, entrada: number, salida: number, fijado: { entrada: number; salida: number } | null = null): number {
  const p: Precio = fijado ?? PRECIOS.find(([forma]) => forma.test(modelo))?.[1] ?? EL_MAS_CARO;
  const largo = p.largo && entrada > p.largo.desde ? p.largo : null;
  // Un token cuesta «precio por millón» millonésimas de dólar: no hay que dividir nada.
  return Math.ceil(entrada * (largo?.entrada ?? p.entrada) + salida * (largo?.salida ?? p.salida));
}
/** Si ZOCO conoce el precio de ese modelo (o se ha puesto a mano). */
export const precioConocido = (modelo: string, fijado: { entrada: number; salida: number } | null = null): boolean => fijado !== null || PRECIOS.some(([forma]) => forma.test(modelo));
