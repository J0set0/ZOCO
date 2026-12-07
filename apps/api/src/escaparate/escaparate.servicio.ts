// ZOCO · Lo que ve el público de una tienda publicada: sus datos, sus categorías, sus productos a la venta y sus fotos.
// Quien visita no ha entrado en ningún sitio: la tienda se abre con su número y solo si está publicada. Aquí no se cambia nada.
import { Inject, Injectable } from "@nestjs/common";
import { Modelos, type Tx } from "@zoco/database";
const { Prisma } = Modelos;
import { ordenDeOpciones } from "../catalogo/catalogo.servicio.js";
import { packsQueSalen, partesDe } from "../catalogo/packs.js";
import { ALMACEN, type Almacen } from "../archivos/almacen.js";
import { noEncontrado } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { leerClaveDeVista, peticionPublica } from "../nucleo/vista-previa.js";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { PLANTILLA_DE_PARTIDA } from "../diseno/temas.servicio.js";
import { fotosDe, type AjustesDeTema } from "../diseno/ajustes.js";
import { MenusServicio, type ClaveDeMenu } from "../diseno/menus.servicio.js";
import { envia, PROVEEDORES, type TipoDeTienda } from "../tiendas/tiendas.servicio.js";
import { TraduccionesServicio, type Traductor } from "../traducciones/traducciones.servicio.js";

/** Pocas unidades: a partir de aquí la tienda puede decir «quedan pocas». */
const POCAS = 3;
const centimos = (d: { toFixed(n: number): string }): number => Math.round(Number(d.toFixed(2)) * 100);
const euros = (c: number): string => (c / 100).toFixed(2);
export const ORDENES = ["destacados", "novedades", "precio_asc", "precio_desc", "nombre"] as const;
export type Orden = (typeof ORDENES)[number];
export interface Busqueda { limit: number; cursor?: string; q?: string; category?: string; sort?: Orden }
/** La dirección pública de una tienda: su dominio principal, si tiene uno comprobado; si no, la de ZOCO con su número. */
export async function direccionPublica(tx: Tx, tiendaId: string, urlTienda: string): Promise<string> {
  const dominio = await tx.storeDomain.findFirst({ where: { storeId: tiendaId, isPrimary: true, verifiedAt: { not: null } }, select: { hostname: true } });
  return dominio ? `https://${dominio.hostname}` : `${urlTienda}/${tiendaId}`;
}
export type Tienda = { id: string; organizationId: string; name: string; slug: string; kind: TipoDeTienda; country: string; defaultLanguage: string; defaultCurrency: string; pricesIncludeTax: boolean; timezone: string; enVista?: boolean; publicada?: boolean;
  /** Con lo que se traducen los textos al idioma en el que se está viendo la tienda (si es el principal, no cambia nada). */
  tr: Traductor };

@Injectable()
export class EscaparateServicio {
  constructor(private readonly bd: Bd, @Inject(ALMACEN) private readonly almacen: Almacen, @Inject(CONFIGURACION) private readonly cfg: Configuracion, private readonly traducciones: TraduccionesServicio) {}

  // ───────────── Abrir la tienda ─────────────
  /**
   * Abre una tienda publicada dentro de su organización. Si no existe o no está publicada, responde igual: no existe.
   * Con «aunqueRetirada», también una tienda que ya no está publicada: quien compró puede seguir viendo su pedido.
   */
  async con<T>(tiendaId: string, tarea: (tx: Tx, t: Tienda) => Promise<T>, aunqueRetirada = false): Promise<T> {
    const [fila] = await this.bd.cliente.$queryRaw<{ organization_id: string; publicada: boolean }[]>`SELECT * FROM tienda_publica(${tiendaId}::uuid)`;
    if (!fila) throw noEncontrado("Esa tienda");
    return this.bd.con({ organizationId: fila.organization_id }, async (tx) => {
      // Una tienda en borrador solo se ve con un enlace de vista previa válido (firmado, sin caducar y sin anular). Una publicada
      // con ese enlace enseña los cambios del constructor que aún no ha visto el público.
      const vista = !aunqueRetirada && (await this.vistaValida(tx, tiendaId));
      if (!fila.publicada && !aunqueRetirada && !vista) throw noEncontrado("Esa tienda");
      const t = await tx.store.findFirst({ where: { id: tiendaId, deletedAt: null, ...(aunqueRetirada ? {} : { status: fila.publicada ? ("published" as const) : ("draft" as const) }) },
        select: { id: true, organizationId: true, name: true, slug: true, kind: true, country: true, defaultLanguage: true, defaultCurrency: true, pricesIncludeTax: true, timezone: true } });
      if (!t) throw noEncontrado("Esa tienda");
      if (vista) {
        // Lo que se ve en vista previa es privado: que ningún almacén intermedio lo guarde.
        const p = peticionPublica.getStore();
        if (p) { p.usada = true; p.respuesta.setHeader("Cache-Control", "private, no-store"); }
      }
      const tr = peticionPublica.getStore()?.traductor ?? (await this.traducciones.para(tx, t, null));
      return tarea(tx, { ...(t as Omit<Tienda, "tr">), enVista: vista, publicada: fila.publicada, tr });
    });
  }

  /**
   * Una tienda con lo que hace falta para escribir a quien compró en su idioma (el que usó al comprar), fuera de una visita: los
   * avisos de pago recibido y de paquete enviado salen solos, sin que nadie esté mirando la tienda.
   */
  async paraAvisar(tx: Tx, tiendaId: string, idioma: string | null | undefined): Promise<Tienda | null> {
    const t = await tx.store.findFirst({ where: { id: tiendaId }, select: { id: true, organizationId: true, name: true, slug: true, kind: true, country: true, defaultLanguage: true, defaultCurrency: true, pricesIncludeTax: true, timezone: true } });
    return t ? { ...(t as Omit<Tienda, "tr">), tr: await this.traducciones.para(tx, t, idioma) } : null;
  }

  private async vistaValida(tx: Tx, tiendaId: string): Promise<boolean> {
    const datos = leerClaveDeVista(this.cfg.secreto, peticionPublica.getStore()?.vista, tiendaId);
    if (!datos) return false;
    const ajustes = await tx.storeSettings.findUnique({ where: { storeId: tiendaId }, select: { previewsValidFrom: true } });
    return !ajustes?.previewsValidFrom || datos.emitida >= ajustes.previewsValidFrom;
  }

  /** El tipo de impuesto de cada clase en el país de la tienda, para enseñar los precios con impuestos incluidos. */
  async tipos(tx: Tx, t: Tienda): Promise<Map<string | null, number>> {
    const filas = await tx.taxRate.findMany({ where: { storeId: t.id, country: t.country, region: null }, select: { taxClassId: true, rate: true } });
    return new Map(filas.map((f) => [f.taxClassId, Number(f.rate.toFixed(4))]));
  }
  /** Lo que paga el cliente por una unidad: si la tienda guarda los precios sin impuestos, se le suman. */
  bruto(t: Tienda, importe: number, tipo: number): number { return t.pricesIncludeTax ? importe : Math.round(importe * (1 + tipo)); }

  // ───────────── La tienda ─────────────
  async tienda(tiendaId: string) {
    return this.con(tiendaId, async (tx, t) => {
      const [ajustes, idiomas, monedas, org, formas, envios, categorias, tema, paginas] = await Promise.all([
        tx.storeSettings.findUnique({ where: { storeId: t.id }, select: { branding: true, seo: true, billing: true } }),
        tx.storeLanguage.findMany({ where: { storeId: t.id }, orderBy: [{ isDefault: "desc" }, { language: "asc" }], select: { language: true } }),
        tx.storeCurrency.findMany({ where: { storeId: t.id }, orderBy: [{ isDefault: "desc" }, { currency: "asc" }], select: { currency: true } }),
        tx.organization.findUnique({ where: { id: t.organizationId }, select: { billing: true } }),
        tx.paymentMethod.findMany({ where: { storeId: t.id, isEnabled: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, provider: true, displayName: true, config: true, credentialsRef: true } }),
        envia(t.kind) ? tx.shippingZone.findMany({ where: { storeId: t.id }, select: { countries: true, shippingMethods: { where: { isEnabled: true }, select: { freeOver: true, minDays: true, maxDays: true } } } }) : Promise.resolve([]),
        tx.productCategory.count({ where: { storeId: t.id } }),
        this.temaQueSeVe(tx, t),
        tx.page.findMany({ where: { storeId: t.id, kind: "custom", status: "published", deletedAt: null }, orderBy: [{ title: "asc" }, { id: "asc" }], take: 30, select: { id: true, title: true, slug: true } }),
      ]);
      const rotulo = (id: string, label: string) => t.tr.de("menu_item", id, "label", label);
      const [arriba, abajo] = [await MenusServicio.publico(tx, t.id, "principal", rotulo), await MenusServicio.publico(tx, t.id, "pie", rotulo)];
      // Lo que la tienda ha escrito en su tema (el titular de la portada, sus secciones), en el idioma en el que se ve.
      const tokens = tema ? t.tr.json("theme", tema.id, (t.enVista && tema.draftTokens ? tema.draftTokens : tema.designTokens) ?? {}) : {};
      const marca = (ajustes?.branding ?? {}) as { displayName?: string; primaryColor?: string; accentColor?: string; supportEmail?: string; supportPhone?: string };
      const seo = (ajustes?.seo ?? {}) as { title?: string; description?: string };
      // El aviso legal sale de los datos fiscales con los que factura la tienda: los suyos propios o los de la organización.
      const propios = ((ajustes?.billing ?? {}) as { own?: Record<string, string> }).own;
      const fiscales = (propios ?? org?.billing ?? {}) as { legalName?: string; taxId?: string; line1?: string; line2?: string; postalCode?: string; city?: string; region?: string; country?: string };
      return {
        id: t.id, name: marca.displayName || t.name, slug: t.slug,
        // Vista previa de una tienda sin publicar: se ve con un enlace privado, pero aún no se puede comprar.
        preview: t.enVista === true, published: t.publicada === true, kind: t.kind, country: t.country, timezone: t.timezone,
        // El idioma en el que va esta respuesta (el pedido, si la tienda lo tiene), el principal y todos los que tiene.
        language: t.tr.lengua, defaultLanguage: t.defaultLanguage, languages: idiomas.map((i) => i.language),
        // Los textos fijos de la tienda (botones, avisos) que tienen traducción a ese idioma.
        ...(Object.keys(t.tr.fijos).length ? { ui: t.tr.fijos } : {}), currency: t.defaultCurrency, currencies: monedas.map((m) => m.currency),
        pricesIncludeTax: true, // los precios que da esta API llevan siempre los impuestos dentro
        branding: { primaryColor: marca.primaryColor ?? null, accentColor: marca.accentColor ?? null },
        contact: { email: marca.supportEmail ?? null, phone: marca.supportPhone ?? null },
        seo: { title: t.tr.de("store", t.id, "seoTitle", seo.title ?? null), description: t.tr.de("store", t.id, "seoDescription", seo.description ?? null) },
        legal: { name: fiscales.legalName ?? null, taxId: fiscales.taxId ?? null,
          address: [fiscales.line1, fiscales.line2, [fiscales.postalCode, fiscales.city].filter(Boolean).join(" "), fiscales.region].filter(Boolean).join(", ") || null },
        // Las formas de pago de prueba no se ofrecen al público: con ellas se daría por cobrado un pedido sin cobrar nada.
        // Las de tarjeta o banco, solo si están conectadas con sus claves.
        paymentMethods: formas.filter((f) => !PROVEEDORES[f.provider]?.soloPruebas && (!PROVEEDORES[f.provider]?.enLinea || f.credentialsRef)).map((f) => {
          // El recargo (el del contra reembolso) se suma a los gastos de envío del pedido: quien compra lo ve antes de elegir.
          const recargo = PROVEEDORES[f.provider]?.conEnvio ? (f.config as { surcharge?: string } | null)?.surcharge : undefined;
          // El pago desde el banco solo vale con bancos de algunos países: quien compra los ve antes de elegir.
          const paises = f.provider === "gocardless" ? ((f.config ?? {}) as { countries?: string[] }).countries ?? [] : null;
          return { id: f.id, provider: f.provider, name: t.tr.de("payment_method", f.id, "displayName", f.displayName), surcharge: recargo && Number(recargo) > 0 ? Number(recargo).toFixed(2) : null, online: Boolean(PROVEEDORES[f.provider]?.enLinea), countries: paises };
        }),
        shipsTo: [...new Set(envios.filter((z) => z.shippingMethods.length > 0).flatMap((z) => z.countries))].sort(),
        shipping: promesaDeEnvio(envios.filter((z) => z.countries.includes(t.country)).flatMap((z) => z.shippingMethods), t.pricesIncludeTax),
        hasCategories: categorias > 0,
        // Las páginas propias publicadas, para el pie de la tienda.
        pages: paginas.map((p) => ({ title: t.tr.de("page", p.id, "title", p.title), slug: p.slug })),
        // Los menús propios de la tienda; null en el que no tiene, para que la tienda pinte el de siempre.
        menus: { principal: arriba, pie: abajo },
        // La plantilla con la que se pinta: la del tema activo o, si no hay ninguno, la de partida.
        // La vista previa enseña el borrador del constructor, si lo hay; el público, lo publicado.
        theme: { template: tema?.templateKey ?? PLANTILLA_DE_PARTIDA, tokens: tokens as Record<string, unknown>, images: await this.fotosDelTema(tx, t.id, tokens), draft: Boolean(t.enVista && tema?.draftTokens),
          // Si lo que se está viendo es un tema guardado que no es el que ve el público, su nombre: la tienda lo avisa arriba.
          previewing: tema && t.enVista && !tema.isActive ? tema.name : null },
      };
    });
  }

  /** Las fotos del tema (el logo, la de portada y las de las secciones del constructor), con su dirección pública y su tamaño. */
  private async fotosDelTema(tx: Tx, tiendaId: string, tokens: unknown) {
    const a = (tokens ?? {}) as AjustesDeTema;
    const ids = fotosDe(a).map((f) => f.id);
    const filas = ids.length ? await tx.asset.findMany({ where: { id: { in: ids }, storeId: tiendaId, kind: "image", deletedAt: null, uploadedAt: { not: null } }, select: { id: true, width: true, height: true } }) : [];
    const ver = (id?: string | null) => { const f = filas.find((x) => x.id === id); return f ? { id: f.id, url: `/api/v1/storefront/${tiendaId}/images/${f.id}`, alt: null, width: f.width, height: f.height, variantId: null } : null; };
    return { logo: ver(a.logo), hero: ver(a.portada?.foto), all: Object.fromEntries(filas.map((f) => [f.id, ver(f.id)])) };
  }

  /** Un menú de la tienda («principal» o «pie»): sus enlaces, o null si no tiene uno propio. */
  async menu(tiendaId: string, clave: ClaveDeMenu) {
    return this.con(tiendaId, async (tx, t) => ({ key: clave, items: await MenusServicio.publico(tx, t.id, clave, (id, label) => t.tr.de("menu_item", id, "label", label)) }));
  }

  /** Una página propia publicada: su título y su contenido publicado. */
  async pagina(tiendaId: string, slug: string) {
    return this.con(tiendaId, async (tx, t) => {
      const p = await tx.page.findFirst({ where: { storeId: t.id, slug, kind: "custom", status: "published", deletedAt: null }, select: { id: true, title: true, slug: true, seoTitle: true, seoDescription: true, publishedVersion: { select: { content: true, createdAt: true } } } });
      if (!p?.publishedVersion) throw noEncontrado("Esa página");
      const titulo = t.tr.de("page", p.id, "title", p.title);
      return { title: titulo, slug: p.slug, seo: { title: p.seoTitle ? t.tr.de("page", p.id, "seoTitle", p.seoTitle) : titulo, description: t.tr.de("page", p.id, "seoDescription", p.seoDescription) },
        updatedAt: p.publishedVersion.createdAt, content: t.tr.json("page", p.id, p.publishedVersion.content) };
    });
  }

  // ───────────── Categorías ─────────────
  async categorias(tiendaId: string) {
    return this.con(tiendaId, async (tx, t) => {
      const filas = await tx.productCategory.findMany({ where: { storeId: t.id }, orderBy: [{ position: "asc" }, { name: "asc" }],
        select: { id: true, parentId: true, name: true, slug: true, description: true } });
      const cuantos = await this.cuantosPorCategoria(tx, t.id);
      // En orden de árbol: cada categoría seguida de las suyas, para pintar el menú tal cual.
      const enArbol: typeof filas = [];
      const poner = (padre: string | null) => { for (const c of filas.filter((x) => x.parentId === padre)) { enArbol.push(c); poner(c.id); } };
      poner(null);
      return { data: enArbol.map(({ id, ...c }) => ({ id, ...c, name: t.tr.de("category", id, "name", c.name), description: t.tr.de("category", id, "description", c.description), productCount: cuantos.get(id) ?? 0 })) };
    });
  }
  private async cuantosPorCategoria(tx: Tx, tiendaId: string): Promise<Map<string, number>> {
    const filas = await tx.$queryRaw<{ category_id: string; n: bigint }[]>`
      SELECT l.category_id, count(*) AS n FROM product_category_links l JOIN products p ON p.id = l.product_id
       WHERE l.store_id = ${tiendaId}::uuid AND p.status = 'active' AND p.deleted_at IS NULL GROUP BY l.category_id`;
    return new Map(filas.map((f) => [f.category_id, Number(f.n)]));
  }

  async categoria(tiendaId: string, slug: string, busqueda: Busqueda) {
    return this.con(tiendaId, async (tx, t) => {
      const c = await tx.productCategory.findFirst({ where: { storeId: t.id, slug }, select: { id: true, parentId: true, name: true, slug: true, description: true, seoTitle: true, seoDescription: true } });
      if (!c) throw noEncontrado("Esa categoría");
      const hijas = await tx.productCategory.findMany({ where: { storeId: t.id, parentId: c.id }, orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true, slug: true } });
      const de = (campo: string, original: string | null) => t.tr.de("category", c.id, campo, original);
      return { category: { ...c, name: de("name", c.name)!, description: de("description", c.description), seoTitle: de("seoTitle", c.seoTitle), seoDescription: de("seoDescription", c.seoDescription),
        children: hijas.map((h) => ({ name: t.tr.de("category", h.id, "name", h.name), slug: h.slug })) }, ...(await this.lista(tx, t, { ...busqueda, category: c.id })) };
    });
  }

  // ───────────── Productos ─────────────
  async productos(tiendaId: string, busqueda: Busqueda) {
    return this.con(tiendaId, async (tx, t) => {
      let categoria: string | undefined;
      if (busqueda.category) {
        categoria = (await tx.productCategory.findFirst({ where: { storeId: t.id, slug: busqueda.category }, select: { id: true } }))?.id;
        if (!categoria) return { data: [], nextCursor: null };
      }
      return this.lista(tx, t, { ...busqueda, category: categoria });
    });
  }

  /**
   * Los productos a la venta, en el orden pedido. Solo entran los activos que tienen precio en la moneda de la tienda.
   * El orden se calcula en la base de datos sobre los números de producto; después se piden los datos de la página que toca.
   */
  private async lista(tx: Tx, t: Tienda, b: Busqueda) {
    const texto = b.q?.trim() ? `%${b.q.trim().replace(/[\\%_]/g, (c) => "\\" + c)}%` : null;
    const orden = {
      // Hasta que se pueda ordenar a mano (llega con el constructor), lo destacado es lo último que se ha puesto a la venta.
      destacados: Prisma.sql`p.published_at DESC NULLS LAST, p.created_at DESC, p.id`,
      novedades: Prisma.sql`p.published_at DESC NULLS LAST, p.created_at DESC, p.id`,
      precio_asc: Prisma.sql`min(pr.amount) ASC, p.id`,
      precio_desc: Prisma.sql`min(pr.amount) DESC, p.id`,
      nombre: Prisma.sql`lower(p.title) ASC, p.id`,
    }[b.sort ?? "destacados"];
    const ids = await tx.$queryRaw<{ id: string }[]>`
      WITH pr AS (
        SELECT DISTINCT ON (pp.variant_id) pp.variant_id, pp.amount FROM product_prices pp
         WHERE pp.store_id = ${t.id}::uuid AND pp.currency = ${t.defaultCurrency} AND pp.valid_from <= now()
         ORDER BY pp.variant_id, pp.valid_from DESC, pp.created_at DESC),
      lp AS (SELECT l.product_id FROM product_category_links l WHERE ${b.category ?? null}::uuid IS NOT NULL AND l.category_id = ${b.category ?? null}::uuid)
      SELECT p.id FROM products p
        JOIN product_variants v ON v.product_id = p.id AND v.deleted_at IS NULL
        JOIN pr ON pr.variant_id = v.id
        LEFT JOIN lp ON lp.product_id = p.id
       WHERE p.store_id = ${t.id}::uuid AND p.status = 'active' AND p.deleted_at IS NULL
         AND (${b.category ?? null}::uuid IS NULL OR lp.product_id IS NOT NULL)
         AND (${texto}::text IS NULL OR p.title ILIKE ${texto} OR p.vendor ILIKE ${texto} OR v.sku ILIKE ${texto})
       GROUP BY p.id ORDER BY ${orden}`;
    const todos = ids.map((f) => f.id);
    const desde = b.cursor ? todos.indexOf(b.cursor) + 1 : 0;
    if (b.cursor && desde === 0) return { data: [], nextCursor: null };
    const pagina = todos.slice(desde, desde + b.limit);
    const fichas = await this.resumenes(tx, t, pagina);
    return { data: pagina.map((id) => fichas.get(id)!).filter(Boolean), nextCursor: desde + b.limit < todos.length ? pagina[pagina.length - 1]! : null, total: todos.length };
  }

  /** Lo que hace falta para pintar un producto en una lista: nombre, foto, precio desde y si queda. */
  private async resumenes(tx: Tx, t: Tienda, ids: string[]) {
    const mapa = new Map<string, ReturnType<EscaparateServicio["resumen"]>>();
    if (!ids.length) return mapa;
    const [productos, tipos] = await Promise.all([
      tx.product.findMany({ where: { id: { in: ids } }, select: { id: true, slug: true, title: true, vendor: true, delivery: true, isGiftCard: true, taxClassId: true,
        productVariants: { where: { deletedAt: null }, select: { id: true, trackInventory: true } } } }),
      this.tipos(tx, t),
    ]);
    const variantes = productos.flatMap((p) => p.productVariants.map((v) => v.id));
    const [precios, existencias, fotos] = await Promise.all([this.precios(tx, t, variantes), this.existencias(tx, variantes), this.fotos(tx, t.id, ids)]);
    for (const p of productos) mapa.set(p.id, this.resumen(t, p, precios, existencias, tipos.get(p.taxClassId) ?? 0, fotos.get(p.id) ?? []));
    return mapa;
  }
  private resumen(t: Tienda, p: { id: string; slug: string; title: string; vendor: string | null; delivery: string; isGiftCard: boolean; productVariants: { id: string; trackInventory: boolean }[] },
    precios: Map<string, { amount: number; compareAt: number | null }>, existencias: Map<string, number>, tipo: number, fotos: FotoPublica[]) {
    const conPrecio = p.productVariants.filter((v) => precios.has(v.id));
    const importes = conPrecio.map((v) => this.bruto(t, precios.get(v.id)!.amount, tipo));
    const anteriores = conPrecio.map((v) => precios.get(v.id)!.compareAt).filter((c): c is number => c !== null).map((c) => this.bruto(t, c, tipo));
    const quedan = (v: { id: string; trackInventory: boolean }) => p.delivery === "download" || !v.trackInventory || (existencias.get(v.id) ?? 0) > 0;
    const min = Math.min(...importes), max = Math.max(...importes);
    return { id: p.id, slug: p.slug, title: t.tr.de("product", p.id, "title", p.title), vendor: p.vendor, delivery: p.delivery, giftCard: p.isGiftCard,
      price: euros(min), priceMax: max > min ? euros(max) : null, compareAtPrice: anteriores.length ? euros(Math.max(...anteriores)) : null, currency: t.defaultCurrency,
      available: conPrecio.some(quedan), image: fotos[0] ?? null, secondImage: fotos[1] ?? null, variantCount: conPrecio.length };
  }

  /** Un producto a la venta con sus variantes, opciones, fotos y categorías. */
  async producto(tiendaId: string, slug: string) {
    return this.con(tiendaId, async (tx, t) => {
      const p = await tx.product.findFirst({ where: { storeId: t.id, slug, status: "active", deletedAt: null },
        select: { id: true, slug: true, title: true, description: true, vendor: true, delivery: true, isGiftCard: true, taxClassId: true, seoTitle: true, seoDescription: true, publishedAt: true } });
      if (!p) throw noEncontrado("Ese producto");
      const variantes = await tx.productVariant.findMany({ where: { productId: p.id, deletedAt: null }, orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        select: { id: true, title: true, sku: true, isDefault: true, trackInventory: true,
          variantAttributeValues: { orderBy: ordenDeOpciones(), select: { attributeValue: { select: { id: true, value: true, attribute: { select: { id: true, name: true } } } } } } } });
      const ids = variantes.map((v) => v.id);
      const [precios, existencias, tipos, fotos, categorias, relacionados] = await Promise.all([
        this.precios(tx, t, ids), this.existencias(tx, ids), this.tipos(tx, t), this.fotos(tx, t.id, [p.id], true),
        tx.productCategoryLink.findMany({ where: { productId: p.id }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { category: { select: { id: true, name: true, slug: true } } } }),
        tx.productRelation.findMany({ where: { productId: p.id, relatedProduct: { status: "active", deletedAt: null } }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], take: 12, select: { relatedProductId: true } }),
      ]);
      const tipo = tipos.get(p.taxClassId) ?? 0;
      const aLaVenta = variantes.filter((v) => precios.has(v.id));
      if (!aLaVenta.length) throw noEncontrado("Ese producto");
      // Las opciones que se pueden elegir (Talla: S, M, L…), en el orden de sus características y de las variantes.
      const opciones: { name: string; values: string[] }[] = [];
      // El nombre de cada opción y de cada valor, en el idioma en el que se ve la tienda (igual en la lista de opciones y en cada variante).
      const opcion = (o: (typeof variantes)[number]["variantAttributeValues"][number]) => ({ nombre: t.tr.de("attribute", o.attributeValue.attribute.id, "name", o.attributeValue.attribute.name), valor: t.tr.de("attribute_value", o.attributeValue.id, "value", o.attributeValue.value) });
      for (const v of aLaVenta) for (const o of v.variantAttributeValues) {
        const nombre = opcion(o).nombre;
        let lista = opciones.find((x) => x.name === nombre);
        if (!lista) opciones.push((lista = { name: nombre, values: [] }));
        if (!lista.values.includes(opcion(o).valor)) lista.values.push(opcion(o).valor);
      }
      const verVariante = (v: (typeof aLaVenta)[number]) => {
        const precio = precios.get(v.id)!, quedan = existencias.get(v.id) ?? 0;
        const sinLimite = p.delivery === "download" || !v.trackInventory;
        return { id: v.id, title: v.title === "Única" ? null : t.tr.de("variant", v.id, "title", v.title), sku: v.sku, isDefault: v.isDefault,
          options: Object.fromEntries(v.variantAttributeValues.map((o) => [opcion(o).nombre, opcion(o).valor])),
          price: euros(this.bruto(t, precio.amount, tipo)), compareAtPrice: precio.compareAt !== null ? euros(this.bruto(t, precio.compareAt, tipo)) : null,
          available: sinLimite || quedan > 0, lowStock: !sinLimite && quedan > 0 && quedan <= POCAS, imageId: fotos.get(p.id)?.find((f) => f.variantId === v.id)?.id ?? null };
      };
      const otros = relacionados.length ? await this.resumenes(tx, t, relacionados.map((r) => r.relatedProductId)) : new Map();
      const lleva = (await partesDe(tx, aLaVenta.map((v) => v.id))).get(aLaVenta[0]!.id) ?? null;
      const de = (campo: string, original: string | null) => t.tr.de("product", p.id, campo, original);
      const titulo = de("title", p.title)!, descripcion = de("description", p.description);
      return { id: p.id, slug: p.slug, title: titulo, description: descripcion, vendor: p.vendor, delivery: p.delivery, giftCard: p.isGiftCard, currency: t.defaultCurrency,
        seo: { title: p.seoTitle ? de("seoTitle", p.seoTitle)! : titulo, description: p.seoDescription ? de("seoDescription", p.seoDescription) : descripcion ? descripcion.slice(0, 160) : null },
        taxRate: tipo.toFixed(4), images: fotos.get(p.id) ?? [], options: opciones, variants: aLaVenta.map(verVariante),
        categories: categorias.map((c) => ({ name: t.tr.de("category", c.category.id, "name", c.category.name), slug: c.category.slug })), related: relacionados.map((r) => otros.get(r.relatedProductId)).filter(Boolean),
        // Si es un pack, lo que lleva (con cuántas de cada cosa).
        bundle: lleva ? lleva.map((p) => ({ title: p.title, quantity: p.quantity })) : null };
    });
  }

  // ───────────── Piezas de las lecturas ─────────────
  /** El precio vigente de cada variante en la moneda de la tienda, en céntimos. */
  async precios(tx: Tx, t: Tienda, variantes: string[]): Promise<Map<string, { amount: number; compareAt: number | null }>> {
    const mapa = new Map<string, { amount: number; compareAt: number | null }>();
    if (!variantes.length) return mapa;
    const filas = await tx.productPrice.findMany({ where: { variantId: { in: variantes }, currency: t.defaultCurrency, validFrom: { lte: new Date() } },
      orderBy: [{ validFrom: "desc" }, { createdAt: "desc" }], select: { variantId: true, amount: true, compareAtAmount: true } });
    for (const f of filas) if (!mapa.has(f.variantId)) mapa.set(f.variantId, { amount: centimos(f.amount), compareAt: f.compareAtAmount ? centimos(f.compareAtAmount) : null });
    return mapa;
  }
  /** Lo que queda libre de cada variante sumando todos los almacenes (lo que hay menos lo apartado para pedidos). */
  async existencias(tx: Tx, variantes: string[]): Promise<Map<string, number>> {
    if (!variantes.length) return new Map();
    // Un pack no tiene existencias propias: quedan tantos como salgan de lo que lleva.
    const packs = await partesDe(tx, variantes);
    const partes = [...new Set([...packs.values()].flat().map((p) => p.variantId))];
    const filas = await tx.stockItem.groupBy({ by: ["variantId"], where: { variantId: { in: [...new Set([...variantes, ...partes])] } }, _sum: { onHand: true, reserved: true } });
    const libres = new Map(filas.map((f) => [f.variantId, Math.max(0, (f._sum.onHand ?? 0) - (f._sum.reserved ?? 0))]));
    for (const [pack, lleva] of packs) libres.set(pack, packsQueSalen(lleva, libres));
    return libres;
  }
  /** Las fotos de cada producto, en su orden, con la dirección pública desde la que se ven. */
  async fotos(tx: Tx, tiendaId: string, productos: string[], todas = false): Promise<Map<string, FotoPublica[]>> {
    const mapa = new Map<string, FotoPublica[]>();
    if (!productos.length) return mapa;
    const filas = await tx.productImage.findMany({ where: { productId: { in: productos }, asset: { deletedAt: null, uploadedAt: { not: null } } }, orderBy: [{ position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      select: { productId: true, alt: true, variantId: true, asset: { select: { id: true, width: true, height: true } } } });
    for (const f of filas) {
      const lista = mapa.get(f.productId) ?? [];
      if (!todas && lista.length >= 2) continue;
      lista.push({ id: f.asset.id, url: `/api/v1/storefront/${tiendaId}/images/${f.asset.id}`, alt: f.alt, width: f.asset.width, height: f.asset.height, variantId: f.variantId });
      mapa.set(f.productId, lista);
    }
    return mapa;
  }

  /**
   * El tema con el que se pinta la tienda: el activo. En una vista previa se puede pedir otro de los guardados de la tienda, para
   * verlo antes de activarlo; si ese no existe (o no es de esta tienda), se enseña el activo.
   */
  private async temaQueSeVe(tx: Tx, t: Tienda) {
    const TEMA = { id: true, name: true, templateKey: true, designTokens: true, draftTokens: true, isActive: true } as const;
    const pedido = t.enVista ? peticionPublica.getStore()?.tema : null;
    return (pedido ? await tx.theme.findFirst({ where: { id: pedido, storeId: t.id }, select: TEMA }) : null) ?? tx.theme.findFirst({ where: { storeId: t.id, isActive: true }, select: TEMA });
  }

  /** Una foto de un producto a la venta, o el logo o la foto de portada de la tienda. Solo de una tienda publicada. */
  async foto(tiendaId: string, archivoId: string) {
    const a = await this.con(tiendaId, async (tx, t) => {
      const ARCHIVO = { storageKey: true, mimeType: true, originalName: true, byteSize: true, checksumSha256: true, uploadedAt: true, deletedAt: true } as const;
      const foto = await tx.productImage.findFirst({ where: { storeId: t.id, assetId: archivoId, product: { status: "active", deletedAt: null } }, select: { asset: { select: ARCHIVO } } });
      // También las fotos que usa el tema que ve el público (en la vista previa, las de su borrador); ninguna otra foto de la tienda.
      const deTema = foto ? null : await this.temaQueSeVe(tx, t)
        .then((x) => (x && [x.designTokens, t.enVista ? x.draftTokens : null].some((k) => k && fotosDe(k as AjustesDeTema).some((f) => f.id === archivoId)) ? x : null));
      const a = foto?.asset ?? (deTema ? await tx.asset.findFirst({ where: { id: archivoId, storeId: t.id, kind: "image" }, select: ARCHIVO }) : null);
      if (!a || !a.uploadedAt || a.deletedAt) throw noEncontrado("Esa foto");
      return a;
    });
    return { flujo: await this.almacen.leer(a.storageKey), mime: a.mimeType, nombre: a.originalName, bytes: Number(a.byteSize), huella: a.checksumSha256 };
  }
}

/**
 * Lo que una tienda puede prometer de sus envíos al país donde está: desde cuánto es gratis (solo si sus precios llevan los impuestos
 * dentro, que es como lo ve el público) y en cuántos días llega, de la forma más rápida a la más lenta. Sin formas de envío, nada.
 */
function promesaDeEnvio(formas: { freeOver: { toFixed(n: number): string } | null; minDays: number | null; maxDays: number | null }[], conImpuestos: boolean) {
  if (!formas.length) return null;
  const gratis = formas.flatMap((f) => (f.freeOver ? [Number(f.freeOver.toFixed(2))] : []));
  const desde = formas.flatMap((f) => (f.minDays !== null ? [f.minDays] : [])), hasta = formas.flatMap((f) => (f.maxDays !== null ? [f.maxDays] : []));
  return { freeOver: conImpuestos && gratis.length ? Math.min(...gratis).toFixed(2) : null, minDays: desde.length ? Math.min(...desde) : null, maxDays: hasta.length ? Math.max(...hasta) : null };
}

export interface FotoPublica { id: string; url: string; alt: string | null; width: number | null; height: number | null; variantId: string | null }
