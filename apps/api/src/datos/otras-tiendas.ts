// ZOCO · Entender los archivos de productos que exportan WooCommerce y PrestaShop. No se guarda nada: se pasan a la forma del
// archivo de ZOCO (las mismas columnas, una fila por variante) y a partir de ahí siguen el mismo camino que cualquier otro CSV.
//   · WooCommerce (Productos › Exportar): los productos con variantes vienen en una fila «variable» y una fila «variation» por
//     cada variante, que dice de qué producto es. Los precios, el peso y las fotos van en columnas con nombre propio.
//   · PrestaShop (Catálogo › Productos › Exportar): una fila por producto, sin variantes, con el precio con y sin impuestos.
// Los nombres de las columnas se aceptan en inglés y en español, que es como salen según el idioma de la tienda.
import { comparable } from "./importar.js";

export type OtraTienda = "woocommerce" | "prestashop";
export const COLUMNAS_COMUNES = ["Identificador", "Nombre", "Descripción", "Estado", "Entrega", "Categorías", "Referencia", "Peso (g)", "Opción 1", "Valor 1", "Opción 2", "Valor 2", "Opción 3", "Valor 3",
  "Precio", "Precio anterior", "Unidades", "Fotos"] as const;
export interface Convertido { origen: OtraTienda; cabecera: string[]; filas: string[][]; numeros: number[]; malas: { numero: number; mensaje: string }[]; sobran: string[] }

const trozo = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
const esDireccion = (t: string) => /^https?:\/\/[^\s"'<>]+$/i.test(t);
const fila = (d: Partial<Record<(typeof COLUMNAS_COMUNES)[number], string>>) => COLUMNAS_COMUNES.map((c) => d[c] ?? "");

/** Si la cabecera es de un archivo de productos de WooCommerce o de PrestaShop, lo pasa a la forma común. Si no, null. */
export function deOtraTienda(cabecera: string[], filas: string[][], preciosConIva: boolean): Convertido | null {
  const c = cabecera.map(comparable);
  const donde = (...nombres: (string | RegExp)[]) => c.findIndex((x) => nombres.some((n) => (typeof n === "string" ? x === n : n.test(x))));
  const woo = donde("regular price", "precio normal") >= 0 && donde("type", "tipo") >= 0 && donde("name", "nombre") >= 0;
  const presta = !woo && donde(/^(price|precio) .*incl/) >= 0 && donde("name", "nombre") >= 0 && donde("reference", "referencia") >= 0;
  if (!woo && !presta) return null;
  const usadas = new Set<number>();
  const col = (...nombres: (string | RegExp)[]) => { const i = donde(...nombres); if (i >= 0) usadas.add(i); return i; };
  const malas: Convertido["malas"] = [], salida: string[][] = [], numeros: number[] = [];
  const emitir = (numero: number, d: Parameters<typeof fila>[0]) => { salida.push(fila(d)); numeros.push(numero); };
  const yaUsados = new Map<string, string>();
  /** El identificador del producto: su nombre hecho dirección. Si dos productos distintos se llaman igual, el segundo lleva su número. */
  const identificador = (nombre: string, propio: string) => {
    let id = trozo(nombre) || "producto";
    if (yaUsados.has(id) && yaUsados.get(id) !== propio) id = `${id}-${trozo(propio) || yaUsados.size}`;
    yaUsados.set(id, propio);
    return id;
  };

  if (presta) {
    const I = { id: col("product id", "id"), foto: col("image", "imagen"), nombre: col("name", "nombre"), ref: col("reference", "referencia"), categoria: col("category", "categoria"),
      sin: col(/^(price|precio) .*excl/), con: col(/^(price|precio) .*incl/), unidades: col("quantity", "cantidad"), estado: col("status", "estado") };
    filas.forEach((f, n) => {
      const v = (i: number) => (i >= 0 ? (f[i] ?? "").trim() : "");
      if (f.every((x) => !x.trim())) return;
      const nombre = v(I.nombre);
      if (!nombre) { malas.push({ numero: n + 2, mensaje: "Falta el nombre del producto" }); return; }
      const activo = ["1", "si", "yes", "true", "activado", "enabled", "activo"].includes(comparable(v(I.estado)));
      emitir(n + 2, { Identificador: identificador(nombre, v(I.id) || v(I.ref) || String(n)), Nombre: nombre, Estado: v(I.estado) === "" ? "" : activo ? "A la venta" : "Borrador", Categorías: v(I.categoria), Referencia: v(I.ref),
        // El precio que se trae es el que usa la tienda de ZOCO: con impuestos si sus precios los llevan, sin ellos si no.
        Precio: (preciosConIva ? v(I.con) || v(I.sin) : v(I.sin) || v(I.con)), Unidades: v(I.unidades), Fotos: esDireccion(v(I.foto)) ? v(I.foto) : "" });
    });
    return { origen: "prestashop", cabecera: [...COLUMNAS_COMUNES], filas: salida, numeros, malas, sobran: cabecera.filter((x, i) => !usadas.has(i) && x.trim() !== "") };
  }

  // WooCommerce.
  const I = { id: col("id"), tipo: col("type", "tipo"), sku: col("sku"), nombre: col("name", "nombre"), publicado: col("published", "publicado"), corta: col("short description", "descripcion corta"),
    descripcion: col("description", "descripcion"), unidades: col("stock", "inventario"), peso: col(/^(weight|peso) /), rebajado: col("sale price", "precio rebajado"), normal: col("regular price", "precio normal"),
    categorias: col("categories", "categorias"), fotos: col("images", "imagenes"), superior: col("parent", "superior") };
  const atributos = [1, 2, 3].map((n) => ({ nombre: col(`attribute ${n} name`, `nombre del atributo ${n}`), valor: col(`attribute ${n} value s`, `valor es del atributo ${n}`, `attribute ${n} values`) }));
  // El peso viene en la unidad de la tienda, que va en el título de la columna: «Weight (kg)», «Peso (g)», «Weight (lbs)».
  const unidad = I.peso >= 0 ? c[I.peso]!.split(" ").at(-1)! : "kg";
  const aGramos = (t: string) => { const n = Number(t.replace(",", ".")); if (!t || !Number.isFinite(n) || n < 0) return ""; return String(Math.round(n * ({ kg: 1000, g: 1, lbs: 453.592, lb: 453.592, oz: 28.3495 }[unidad] ?? 1000))); };
  type Leida = { numero: number; f: string[]; v: (i: number) => string; tipo: string };
  const leidas: Leida[] = filas.map((f, n) => { const v = (i: number) => (i >= 0 ? (f[i] ?? "").trim() : ""); return { numero: n + 2, f, v, tipo: comparable(v(I.tipo)) }; }).filter((x) => x.f.some((y) => y.trim()));
  // Las variantes dicen de quién son con «id:123» o con la referencia del producto.
  const hijas = new Map<string, Leida[]>();
  const padres = new Map<string, Leida>();
  for (const x of leidas) if (!x.tipo.includes("variation") && !x.tipo.includes("variacion")) { if (x.v(I.id)) padres.set("id:" + x.v(I.id), x); if (x.v(I.sku)) padres.set(x.v(I.sku), x); }
  for (const x of leidas) {
    if (!x.tipo.includes("variation") && !x.tipo.includes("variacion")) continue;
    const padre = padres.get(x.v(I.superior));
    if (!padre) { malas.push({ numero: x.numero, mensaje: "No se encuentra en el archivo el producto al que pertenece esta variante" }); continue; }
    hijas.set(String(padre.numero), [...(hijas.get(String(padre.numero)) ?? []), x]);
  }
  const precios = (x: Leida) => { const r = x.v(I.rebajado), nrm = x.v(I.normal); return r && nrm ? { Precio: r, "Precio anterior": nrm } : { Precio: nrm || r }; };
  const fotos = (x: Leida) => x.v(I.fotos).split(",").map((u) => u.trim()).filter(esDireccion).slice(0, 10).join(" | ");
  for (const x of leidas) {
    if (x.tipo.includes("variation") || x.tipo.includes("variacion")) continue;
    const nombre = x.v(I.nombre);
    if (!nombre) { malas.push({ numero: x.numero, mensaje: "Falta el nombre del producto" }); continue; }
    if (x.tipo.includes("grouped") || x.tipo.includes("agrupado")) { malas.push({ numero: x.numero, mensaje: "Los productos agrupados no se traen: en ZOCO se hacen como packs, desde la ficha del producto" }); continue; }
    const publicado = x.v(I.publicado);
    const delProducto = { Identificador: identificador(nombre, x.v(I.id) || x.v(I.sku) || String(x.numero)), Nombre: nombre, Descripción: x.v(I.descripcion) || x.v(I.corta), Estado: publicado === "" ? "" : publicado === "1" ? "A la venta" : "Borrador",
      Entrega: x.tipo.includes("downloadable") || x.tipo.includes("descargable") ? "Descarga" : "",
      // «Ropa > Camisetas, Novedades»: de cada rama se toma la última, que es donde está el producto.
      Categorías: [...new Set(x.v(I.categorias).split(",").map((r) => r.split(">").at(-1)!.trim()).filter(Boolean))].join("|") };
    const suyas = hijas.get(String(x.numero)) ?? [];
    if (!x.tipo.includes("variable") || suyas.length === 0) { emitir(x.numero, { ...delProducto, Referencia: x.v(I.sku), "Peso (g)": aGramos(x.v(I.peso)), ...precios(x), Unidades: x.v(I.unidades), Fotos: fotos(x) }); continue; }
    suyas.forEach((h, k) => {
      const opciones: Record<string, string> = {};
      atributos.forEach((a, n) => {
        const valor = h.v(a.valor), nombreDe = h.v(a.nombre) || x.v(a.nombre);
        if (valor && !valor.includes(",")) { opciones[`Opción ${n + 1}`] = nombreDe || `Opción ${n + 1}`; opciones[`Valor ${n + 1}`] = valor; }
      });
      // La primera variante lleva los datos del producto; las demás, solo los suyos. Las fotos del producto van delante de las de la variante.
      emitir(h.numero, { Identificador: delProducto.Identificador, ...(k === 0 ? delProducto : {}), Referencia: h.v(I.sku), "Peso (g)": aGramos(h.v(I.peso) || x.v(I.peso)), ...opciones,
        ...(h.v(I.normal) || h.v(I.rebajado) ? precios(h) : precios(x)), Unidades: h.v(I.unidades), Fotos: [k === 0 ? fotos(x) : "", fotos(h)].filter(Boolean).join(" | ") });
    });
  }
  return { origen: "woocommerce", cabecera: [...COLUMNAS_COMUNES], filas: salida, numeros, malas, sobran: cabecera.filter((x, i) => !usadas.has(i) && x.trim() !== "") };
}
