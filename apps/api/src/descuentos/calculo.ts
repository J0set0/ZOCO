// ZOCO · Cuánto rebaja un descuento en un pedido. Es cálculo puro (sin base de datos) para poder probarlo a fondo: lo usan el
// carrito, para enseñar lo que se ahorra, y el pedido, que lo guarda. Todo va en céntimos y con los impuestos dentro.

export type TipoDeDescuento = "percentage" | "fixed_amount" | "free_shipping" | "buy_x_get_y";

export interface ReglaDeDescuento {
  tipo: TipoDeDescuento;
  /** Fracción entre 0 y 1 (0,15 = 15 %), en los de porcentaje. */
  porcentaje?: number | null;
  /** Céntimos, en los de importe fijo. */
  importe?: number | null;
  /** En «lleva X y paga Y»: cuántas se pagan y cuántas salen gratis de cada grupo (3x2: paga 2, gratis 1). */
  pagadas?: number | null;
  gratis?: number | null;
  /** Céntimos: el pedido (sus productos, con impuestos y sin envío) tiene que llegar a esto. */
  minimo?: number | null;
  /** A qué se aplica: si no hay ni productos ni categorías, a todo. */
  productos?: string[];
  categorias?: string[];
}

export interface LineaParaDescuento { clave: string; producto: string; categorias: string[]; importe: number; cantidad?: number }

export type ResultadoDeDescuento =
  | { aplica: true; porLinea: Map<string, number>; envioGratis: boolean; ahorroEnProductos: number }
  | { aplica: false; motivo: string };

const dinero = (c: number) => `${(c / 100).toFixed(2).replace(".", ",")} €`;

/**
 * Reparte un importe entre unas líneas en proporción a lo que vale cada una, sin pasarse de lo que vale ninguna y sin perder
 * un céntimo por redondeo (lo que sobra va a la línea que más vale).
 */
export function repartir(importe: number, lineas: { clave: string; importe: number }[]): Map<string, number> {
  const total = lineas.reduce((n, l) => n + l.importe, 0), cuanto = Math.min(Math.max(0, Math.round(importe)), total);
  const r = new Map<string, number>();
  if (cuanto === 0 || total === 0) { for (const l of lineas) r.set(l.clave, 0); return r; }
  let puesto = 0;
  for (const l of lineas) { const parte = Math.floor((cuanto * l.importe) / total); r.set(l.clave, parte); puesto += parte; }
  // Los céntimos que faltan por el redondeo, uno a uno, a las líneas que más valen y que aún tienen margen.
  const orden = [...lineas].sort((a, b) => b.importe - a.importe || a.clave.localeCompare(b.clave));
  for (let i = 0; puesto < cuanto; i = (i + 1) % orden.length) {
    const l = orden[i]!;
    if (r.get(l.clave)! < l.importe) { r.set(l.clave, r.get(l.clave)! + 1); puesto++; }
  }
  return r;
}

/** Lo que rebaja una regla en unas líneas. No decide si el descuento está vigente: eso se mira antes (fechas, usos, cupón). */
export function calcular(regla: ReglaDeDescuento, lineas: LineaParaDescuento[]): ResultadoDeDescuento {
  const subtotal = lineas.reduce((n, l) => n + l.importe, 0);
  if (regla.minimo && subtotal < regla.minimo) return { aplica: false, motivo: `Vale para pedidos desde ${dinero(regla.minimo)}: te faltan ${dinero(regla.minimo - subtotal)}` };
  const productos = new Set(regla.productos ?? []), categorias = new Set(regla.categorias ?? []);
  const todo = productos.size === 0 && categorias.size === 0;
  const entran = lineas.filter((l) => l.importe > 0 && (todo || productos.has(l.producto) || l.categorias.some((c) => categorias.has(c))));
  const cero = () => new Map(lineas.map((l) => [l.clave, 0]));
  if (regla.tipo === "free_shipping") return { aplica: true, porLinea: cero(), envioGratis: true, ahorroEnProductos: 0 };
  if (!entran.length) return { aplica: false, motivo: "No hay en el pedido nada a lo que se aplique" };
  let porLinea: Map<string, number>;
  if (regla.tipo === "percentage") {
    const p = Math.min(Math.max(regla.porcentaje ?? 0, 0), 1);
    porLinea = new Map(entran.map((l) => [l.clave, Math.min(l.importe, Math.round(l.importe * p))]));
  } else if (regla.tipo === "fixed_amount") {
    porLinea = repartir(regla.importe ?? 0, entran);
  } else if (regla.tipo === "buy_x_get_y") {
    // «Lleva 3 y paga 2»: por cada grupo completo de unidades (de lo que entra, aunque sean productos distintos), las más baratas
    // salen gratis. Se cuentan las unidades, no las líneas.
    const pagadas = Math.max(1, regla.pagadas ?? 0), gratis = Math.max(1, regla.gratis ?? 0);
    const unidades = entran.flatMap((l) => { const n = Math.max(1, l.cantidad ?? 1); return Array.from({ length: n }, (_, i) => ({ clave: l.clave, precio: Math.floor(l.importe / n) + (i < l.importe % n ? 1 : 0) })); });
    const regaladas = Math.floor(unidades.length / (pagadas + gratis)) * gratis;
    if (regaladas === 0) return { aplica: false, motivo: `Lleva ${pagadas + gratis} y paga ${pagadas}: añade ${pagadas + gratis - unidades.length} más de lo que entra` };
    porLinea = new Map();
    for (const u of [...unidades].sort((a, b) => a.precio - b.precio || a.clave.localeCompare(b.clave)).slice(0, regaladas)) porLinea.set(u.clave, (porLinea.get(u.clave) ?? 0) + u.precio);
  } else return { aplica: false, motivo: "Ese tipo de descuento aún no se puede usar" };
  const r = cero();
  for (const [clave, c] of porLinea) r.set(clave, c);
  const ahorro = [...r.values()].reduce((n, c) => n + c, 0);
  if (ahorro === 0) return { aplica: false, motivo: "No rebaja nada en este pedido" };
  return { aplica: true, porLinea: r, envioGratis: false, ahorroEnProductos: ahorro };
}
