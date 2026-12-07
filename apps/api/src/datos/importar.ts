// ZOCO · Entender un CSV para importarlo: qué formato es (el que exporta ZOCO, o el de Shopify, WooCommerce o PrestaShop), qué
// columna es cada dato, y convertir cada fila en un producto o un cliente. Aquí no se guarda nada: solo se lee y se comprueba.
// Los archivos de productos de WooCommerce y PrestaShop se pasan antes a la forma del de ZOCO (ver otras-tiendas.ts).

export type Origen = "zoco" | "shopify" | "woocommerce" | "prestashop";
export type Que = "products" | "customers";

/** Una cabecera en forma comparable: minúsculas, sin tildes ni signos. «Código postal» → «codigo postal». */
export const comparable = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Para cada dato, los nombres de columna que se aceptan (ya en forma comparable).
const PRODUCTO = {
  handle: ["identificador", "handle"],
  title: ["nombre", "title"],
  description: ["descripcion", "body html", "body"],
  vendor: ["marca", "vendor"],
  status: ["estado", "status"],
  delivery: ["entrega"],
  categories: ["categorias", "type", "product type"],
  variant: ["variante"],
  sku: ["referencia", "variant sku", "sku"],
  barcode: ["codigo de barras", "variant barcode"],
  weight: ["peso g", "variant grams"],
  opt1n: ["opcion 1", "option1 name"], opt1v: ["valor 1", "option1 value"],
  opt2n: ["opcion 2", "option2 name"], opt2v: ["valor 2", "option2 value"],
  opt3n: ["opcion 3", "option3 name"], opt3v: ["valor 3", "option3 value"],
  price: ["precio", "variant price"],
  compareAt: ["precio anterior", "variant compare at price"],
  cost: ["coste", "cost per item"],
  stock: ["unidades", "variant inventory qty"],
  // Las direcciones de internet de las fotos del producto en la tienda de la que viene (separadas por «|» si hay varias).
  photos: ["fotos", "image src"],
} as const;
const CLIENTE = {
  email: ["correo", "email", "correo electronico", "direccion de correo electronico", "email address", "e mail"],
  firstName: ["nombre", "first name"],
  lastName: ["apellidos", "last name"],
  // WooCommerce da el nombre y los apellidos juntos en una columna.
  fullName: ["name", "nombre completo", "nombre y apellidos"],
  phone: ["telefono", "phone", "default address phone"],
  marketing: ["acepta correos de novedades", "accepts email marketing", "accepts marketing", "newsletter", "boletin de noticias", "boletin"],
  line1: ["direccion", "default address address1", "address1"],
  line2: ["default address address2", "address2"],
  postalCode: ["codigo postal", "default address zip", "zip", "postal code"],
  city: ["localidad", "default address city", "city", "ciudad"],
  region: ["provincia", "default address province code", "province code", "region"],
  country: ["pais", "default address country code", "country code", "country region", "pais region"],
  company: ["default address company", "company"],
} as const;
export type CampoDeProducto = keyof typeof PRODUCTO;
export type CampoDeCliente = keyof typeof CLIENTE;

/** Qué columna es cada dato. Devuelve también el origen y las columnas que no se usan. */
export function columnas(que: Que, cabecera: string[]): { donde: Record<string, number>; origen: Origen; sobran: string[] } {
  const c = cabecera.map(comparable), mapa = que === "products" ? PRODUCTO : CLIENTE, donde: Record<string, number> = {};
  for (const [campo, nombres] of Object.entries(mapa)) {
    const i = c.findIndex((x) => (nombres as readonly string[]).includes(x));
    if (i >= 0) donde[campo] = i;
  }
  const origen: Origen = c.includes("handle") || c.includes("variant price") || c.includes("accepts email marketing") || c.includes("default address address1") ? "shopify"
    : que === "customers" && (c.includes("username") || c.includes("nombre de usuario") || c.includes("total spend") || c.includes("gasto total")) ? "woocommerce"
    : que === "customers" && (c.includes("social title") || c.includes("tratamiento") || c.includes("partner offers") || c.includes("ofertas de asociados")) ? "prestashop"
    : c.includes("first name") ? "shopify" : "zoco";
  const usadas = new Set(Object.values(donde));
  return { donde, origen, sobran: cabecera.filter((_, i) => !usadas.has(i) && cabecera[i]!.trim() !== "") };
}

/** Lo que falta para poder importar: las columnas imprescindibles. */
export function faltan(que: Que, donde: Record<string, number>): string[] {
  if (que === "customers") return "email" in donde ? [] : ["el correo («Correo» o «Email»)"];
  const f: string[] = [];
  if (!("handle" in donde) && !("title" in donde)) f.push("el nombre del producto («Nombre» o «Title»)");
  return f;
}

/** Lee el texto de una celda: sin espacios sobrantes y sin el apóstrofo que ZOCO pone delante de lo que parece una fórmula. */
export function texto(fila: string[], i: number | undefined): string {
  if (i === undefined) return "";
  const t = (fila[i] ?? "").trim();
  return /^'[=+\-@]/.test(t) ? t.slice(1) : t;
}

/** Un importe escrito en español («1.234,50») o en inglés («1234.50»). Null si está vacío; NaN si no es un número. */
export function importe(t: string): number | null {
  const limpio = t.replace(/[€$\s]/g, "").replace(/^EUR|EUR$/i, "");
  if (limpio === "") return null;
  let n: string;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(limpio)) n = limpio.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(limpio)) n = limpio.replace(/,/g, "");
  else n = limpio.replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(n) ? Number(n) : NaN;
}

/** Un número entero (unidades, gramos). Null si está vacío; NaN si no lo es. */
export function entero(t: string): number | null {
  if (t.trim() === "") return null;
  const n = importe(t);
  return n === null ? null : Number.isInteger(n) ? n : NaN;
}

/** Sí o no: «Sí», «si», «yes», «true», «1», «subscribed»… */
export function siONo(t: string): boolean | null {
  const c = comparable(t);
  if (c === "") return null;
  if (["si", "yes", "true", "1", "subscribed", "verdadero", "x"].includes(c)) return true;
  if (["no", "false", "0", "unsubscribed", "not subscribed", "falso", "pending"].includes(c)) return false;
  return null;
}

/** La descripción de Shopify viene en HTML: se pasa a texto, conservando los párrafos y los saltos de línea. */
export function deHtml(html: string): string {
  if (!/<[a-z!/]/i.test(html)) return html;
  return html.replace(/<\s*br\s*\/?>/gi, "\n").replace(/<\/\s*(p|div|li|h[1-6])\s*>/gi, "\n").replace(/<li[^>]*>/gi, "• ").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** El estado de un producto, venga en español (el de ZOCO) o en inglés (el de Shopify). */
export function estado(t: string): "draft" | "active" | "archived" | null {
  const c = comparable(t);
  if (c === "") return null;
  if (["a la venta", "active", "activo"].includes(c)) return "active";
  if (["borrador", "draft"].includes(c)) return "draft";
  if (["archivado", "archived"].includes(c)) return "archived";
  return null;
}

export interface Opcion { nombre: string; valor: string }
export interface FilaDeProducto {
  numero: number; handle: string; title: string; description: string | null; vendor: string | null; status: "draft" | "active" | "archived" | null;
  delivery: "shipped" | "download" | null; categories: string[]; variant: string; sku: string | null; barcode: string | null; weight: number | null;
  options: Opcion[]; price: number | null; compareAt: number | null; cost: number | null; stock: number | null;
  /** Las direcciones de las fotos del producto en la tienda de la que viene. */
  photos: string[];
}
/** Las direcciones de fotos de una celda: una o varias, separadas por «|» o por espacios. Solo las que son de una web. */
export const direccionesDeFotos = (t: string): string[] => [...new Set(t.split(/\s*\|\s*|\s+/).map((x) => x.trim()).filter((x) => /^https?:\/\/[^\s"'<>|]+$/i.test(x) && x.length <= 2000))];
export interface FilaDeCliente {
  numero: number; email: string; firstName: string | null; lastName: string | null; phone: string | null; marketing: boolean | null;
  address: { line1: string; line2: string | null; postalCode: string; city: string; region: string | null; country: string; company: string | null } | null;
}

/**
 * Convierte una fila en un producto (o dice qué tiene mal). Shopify pone cada foto de más en una fila aparte, solo con el
 * identificador del producto y la dirección de la foto: esas filas no son una variante, y se devuelven como «foto».
 */
export function filaDeProducto(fila: string[], numero: number, donde: Record<string, number>): FilaDeProducto | { salta: true } | { foto: { handle: string; direcciones: string[] } } | { error: string } {
  const t = (campo: CampoDeProducto) => texto(fila, donde[campo]);
  const handle = t("handle"), title = t("title");
  const opciones: Opcion[] = [];
  for (const [n, v] of [["opt1n", "opt1v"], ["opt2n", "opt2v"], ["opt3n", "opt3v"]] as const) {
    const nombre = t(n), valor = t(v);
    // Shopify solo pone el nombre de la opción en la primera fila de cada producto: si falta, se toma de ahí al agrupar.
    if (valor && !(nombre === "Title" && valor === "Default Title")) opciones.push({ nombre, valor });
  }
  const hayVariante = t("sku") || t("price") || opciones.length > 0 || t("variant") || title;
  if (!hayVariante) { const sueltas = direccionesDeFotos(t("photos")); return handle && sueltas.length ? { foto: { handle: handle.toLowerCase(), direcciones: sueltas } } : { salta: true }; }
  if (!handle && !title) return { error: "Falta el nombre del producto" };
  const precio = importe(t("price")), anterior = importe(t("compareAt")), coste = importe(t("cost")), peso = entero(t("weight")), unidades = entero(t("stock"));
  for (const [valor, que] of [[precio, "el precio"], [anterior, "el precio anterior"], [coste, "el coste"]] as const)
    if (Number.isNaN(valor) || (valor !== null && valor < 0)) return { error: `No se entiende ${que}: escribe un importe, por ejemplo 19,90` };
  if (Number.isNaN(peso) || (peso !== null && peso < 0)) return { error: "El peso va en gramos, sin decimales" };
  if (Number.isNaN(unidades) || (unidades !== null && unidades < 0)) return { error: "Las unidades tienen que ser un número entero, sin decimales" };
  const st = t("status");
  const est = estado(st);
  if (st && !est) return { error: `El estado «${st}» no existe: usa «A la venta», «Borrador» o «Archivado»` };
  const ent = t("delivery");
  const entrega = ent ? (comparable(ent).includes("descarga") || comparable(ent) === "download" ? "download" : "shipped") : null;
  return {
    numero, handle: handle.toLowerCase(), title, description: t("description") ? deHtml(t("description")) : null, vendor: t("vendor") || null, status: est, delivery: entrega,
    categories: t("categories") ? t("categories").split("|").map((x) => x.trim()).filter(Boolean) : [],
    variant: t("variant") || opciones.map((o) => o.valor).join(" · "), sku: t("sku") || null, barcode: t("barcode") || null, weight: peso,
    options: opciones, price: precio, compareAt: anterior, cost: coste, stock: unidades, photos: direccionesDeFotos(t("photos")),
  };
}

/** Convierte una fila en un cliente (o dice qué tiene mal). */
export function filaDeCliente(fila: string[], numero: number, donde: Record<string, number>): FilaDeCliente | { error: string } {
  const t = (campo: CampoDeCliente) => texto(fila, donde[campo]);
  const email = t("email").toLowerCase();
  if (!email) return { error: "Falta el correo" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: `El correo «${email}» no es válido` };
  const linea = t("line1"), ciudad = t("city"), cp = t("postalCode"), pais = t("country").toUpperCase();
  // Si el archivo no trae columna de calle (el de clientes de WooCommerce solo da la ciudad), no hay dirección que guardar: no es un error.
  const conDireccion = "line1" in donde && Boolean(linea || ciudad || cp);
  if (conDireccion && !(linea && ciudad && cp)) return { error: "La dirección está a medias: hacen falta la calle, el código postal y la localidad" };
  // El nombre y los apellidos juntos: la primera palabra es el nombre y el resto, los apellidos.
  const junto = t("fullName").replace(/\s+/g, " "), corte = junto.indexOf(" ");
  const nombre = t("firstName") || (corte > 0 ? junto.slice(0, corte) : junto), apellidos = t("lastName") || (t("firstName") || corte <= 0 ? "" : junto.slice(corte + 1));
  return {
    numero, email, firstName: nombre || null, lastName: apellidos || null, phone: t("phone") || null, marketing: siONo(t("marketing")),
    address: conDireccion ? { line1: linea, line2: t("line2") || null, postalCode: cp, city: ciudad, region: t("region") || null, country: pais.length === 2 ? pais : "ES", company: t("company") || null } : null,
  };
}
