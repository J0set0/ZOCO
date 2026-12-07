// ZOCO · Contar las visitas de una tienda sin guardar nada de quien la visita.
//
// No hay cookies ni se guarda la dirección de internet. De cada visitante queda una huella: una cuenta hecha con su dirección,
// su navegador, la tienda, el día y el secreto de la instalación. Sirve para no contar dos veces a la misma persona en un día
// y para saber si quien miró acabó comprando. Al día siguiente la huella es otra: no se puede seguir a nadie de un día a otro,
// ni saber quién fue ni desde dónde.
//
// No se cuenta: a los robots, a quien mira una tienda sin publicar o con un enlace de vista previa, ni a quien ha pedido en su
// navegador que no se le siga.
import { createHmac } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import type { Tx } from "@zoco/database";
import { Bd } from "../nucleo/servicios.js";
import { peticionPublica } from "../nucleo/vista-previa.js";

export const CLASES_DE_PAGINA = ["inicio", "producto", "categoria", "pagina", "carrito", "pago", "otra"] as const;
export type ClaseDePagina = (typeof CLASES_DE_PAGINA)[number];
export interface PaginaVista { kind: ClaseDePagina; productId?: string | null; referrer?: string | null }

const ROBOTS = /^node\b|bot\b|bot\/|crawl|spider|slurp|preview|monitor|headless|lighthouse|pingdom|uptime|curl\/|wget|python|okhttp|node-fetch|undici|axios|postman|scrapy|facebookexternalhit|whatsapp|telegram|go-http|java\//i;

/** Con qué aparato se visita, por lo que dice el navegador. */
export const aparatoDe = (navegador: string): "movil" | "tableta" | "ordenador" =>
  /ipad|tablet|kindle|silk|playbook/i.test(navegador) || (/android/i.test(navegador) && !/mobile/i.test(navegador)) ? "tableta" : /mobi|iphone|ipod|android/i.test(navegador) ? "movil" : "ordenador";

/** De qué web vino: solo el nombre del sitio (sin la dirección entera, que puede llevar datos de quien visita). */
export function sitioDe(referencia: string | null | undefined): string | null {
  if (!referencia) return null;
  try {
    const u = new URL(referencia);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const sitio = u.hostname.toLowerCase().replace(/^www\./, "");
    return /^[a-z0-9.-]{1,120}$/.test(sitio) && sitio.includes(".") ? sitio : null;
  } catch { return null; }
}

@Injectable()
export class VisitasServicio {
  constructor(private readonly bd: Bd, @Inject(CONFIGURACION) private readonly cfg: Configuracion) {}

  /** La huella de quien hace esta petición, para esta tienda y este día. Sin huella, no se cuenta. */
  private quien(tiendaId: string, dia: string): { huella: string; aparato: string } | null {
    const p = peticionPublica.getStore();
    const navegador = p?.visitante?.navegador?.trim(), ip = p?.visitante?.ip;
    if (!p || p.vista || p.visitante?.noSeguir || !navegador || !ip || ROBOTS.test(navegador)) return null;
    const huella = createHmac("sha256", this.cfg.secreto).update(["visita", dia, tiendaId, ip, navegador].join("\n")).digest("hex").slice(0, 32);
    return { huella, aparato: aparatoDe(navegador) };
  }

  private async dia(tx: Tx, tiendaId: string): Promise<string | null> {
    return (await tx.$queryRaw<{ dia: string }[]>`SELECT to_char(now() AT TIME ZONE s.timezone, 'YYYY-MM-DD') AS dia FROM stores s WHERE s.id = ${tiendaId}::uuid AND s.deleted_at IS NULL`)[0]?.dia ?? null;
  }

  /** Apunta una página vista en una tienda publicada. Nunca falla hacia fuera: una visita sin contar no es un error para quien visita. */
  async vista(tiendaId: string, pagina: PaginaVista): Promise<void> {
    const [fila] = await this.bd.cliente.$queryRaw<{ organization_id: string; publicada: boolean }[]>`SELECT * FROM tienda_publica(${tiendaId}::uuid)`;
    if (!fila?.publicada) return;
    await this.bd.con({ organizationId: fila.organization_id }, async (tx) => {
      const dia = await this.dia(tx, tiendaId);
      const v = dia ? this.quien(tiendaId, dia) : null;
      if (!dia || !v) return;
      const producto = pagina.kind === "producto", pago = pagina.kind === "pago";
      // Por dónde entró y de dónde vino se apuntan la primera vez; el resto se va sumando.
      const entrada = pagina.kind === "pago" ? "carrito" : pagina.kind;
      // Si viene de la propia tienda (pasar de una página a otra), no es «de dónde vino».
      const origen = sitioDe(pagina.referrer);
      await tx.$executeRaw`
        INSERT INTO store_visits (organization_id, store_id, date, visitor, page_views, saw_product, began_checkout, source, device, landing)
        VALUES (${fila.organization_id}::uuid, ${tiendaId}::uuid, ${dia}::date, ${v.huella}, 1, ${producto}, ${pago}, ${origen}, ${v.aparato}, ${entrada})
        ON CONFLICT (store_id, date, visitor) DO UPDATE SET page_views = store_visits.page_views + 1, saw_product = store_visits.saw_product OR EXCLUDED.saw_product,
          began_checkout = store_visits.began_checkout OR EXCLUDED.began_checkout, updated_at = now()`;
      if (producto && pagina.productId) {
        await tx.$executeRaw`
          INSERT INTO product_views (organization_id, store_id, product_id, date, views)
          SELECT p.organization_id, p.store_id, p.id, ${dia}::date, 1 FROM products p WHERE p.id = ${pagina.productId}::uuid AND p.store_id = ${tiendaId}::uuid AND p.deleted_at IS NULL
          ON CONFLICT (product_id, date) DO UPDATE SET views = product_views.views + 1, updated_at = now()`;
      }
    });
  }

  /**
   * Marca algo que ha hecho quien ya está contado hoy: añadir al carrito o comprar. Si no estaba contado (pidió que no se le
   * siga, o es un robot), no se apunta nada. Va dentro de la operación del carrito, y está hecho para no poder estropearla.
   */
  async marcar(tx: Tx, tienda: { id: string; organizationId: string }, que: "carrito" | "compra", productoId?: string): Promise<void> {
    const dia = await this.dia(tx, tienda.id);
    const v = dia ? this.quien(tienda.id, dia) : null;
    if (!dia || !v) return;
    const tocadas = que === "carrito"
      ? await tx.$executeRaw`UPDATE store_visits SET added_to_cart = true, updated_at = now() WHERE store_id = ${tienda.id}::uuid AND date = ${dia}::date AND visitor = ${v.huella}`
      : await tx.$executeRaw`UPDATE store_visits SET purchased = true, began_checkout = true, updated_at = now() WHERE store_id = ${tienda.id}::uuid AND date = ${dia}::date AND visitor = ${v.huella}`;
    if (tocadas && que === "carrito" && productoId) {
      await tx.$executeRaw`
        INSERT INTO product_views (organization_id, store_id, product_id, date, add_to_carts)
        SELECT p.organization_id, p.store_id, p.id, ${dia}::date, 1 FROM products p WHERE p.id = ${productoId}::uuid AND p.store_id = ${tienda.id}::uuid AND p.deleted_at IS NULL
        ON CONFLICT (product_id, date) DO UPDATE SET add_to_carts = product_views.add_to_carts + 1, updated_at = now()`;
    }
  }
}
