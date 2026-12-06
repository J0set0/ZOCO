// ZOCO · Los menús de cada tienda: el de arriba («principal») y el del pie («pie»). Mientras una tienda no tiene el suyo, la tienda
// pinta el de siempre (sus categorías). Cada enlace lleva a una página propia, un producto, una categoría o una dirección.
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar } from "../nucleo/comun.js";
import { noValido } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio } from "../tiendas/tiendas.servicio.js";

export const MENUS = {
  principal: { nombre: "Menú de arriba", maximo: 8 },
  pie: { nombre: "Menú del pie", maximo: 12 },
} as const;
export type ClaveDeMenu = keyof typeof MENUS;
export type TipoDeEnlace = "page" | "product" | "category" | "url";
export interface EnlaceNuevo { label: string; kind: TipoDeEnlace; pageId?: string; productId?: string; categoryId?: string; url?: string }

const ENLACE = {
  id: true, label: true, linkKind: true, url: true, pageId: true, productId: true, categoryId: true,
  page: { select: { title: true, slug: true, status: true, deletedAt: true } },
  product: { select: { title: true, slug: true, status: true, deletedAt: true } },
  category: { select: { name: true, slug: true } },
} as const;

type Fila = { id: string; label: string; linkKind: TipoDeEnlace; url: string | null; page: { title: string; slug: string; status: string; deletedAt: Date | null } | null;
  product: { title: string; slug: string; status: string; deletedAt: Date | null } | null; category: { name: string; slug: string } | null };
/** Si el público puede llegar a donde lleva el enlace: una página publicada, un producto a la venta, una categoría o una dirección. */
const llega = (f: Fila): boolean =>
  f.linkKind === "url" ? !!f.url : f.linkKind === "page" ? !!f.page && f.page.status === "published" && !f.page.deletedAt
    : f.linkKind === "product" ? !!f.product && f.product.status === "active" && !f.product.deletedAt : !!f.category;

@Injectable()
export class MenusServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio) {}

  private async ver(tx: Tx, tiendaId: string, clave: ClaveDeMenu) {
    const m = await tx.navigationMenu.findUnique({ where: { storeId_key: { storeId: tiendaId, key: clave } },
      select: { updatedAt: true, navigationItems: { where: { parentId: null }, orderBy: [{ position: "asc" }, { id: "asc" }], select: ENLACE } } });
    return {
      key: clave, name: MENUS[clave].nombre, max: MENUS[clave].maximo, custom: !!m, updatedAt: m?.updatedAt ?? null,
      items: (m?.navigationItems ?? []).map((f) => ({
        id: f.id, label: f.label, kind: f.linkKind, pageId: f.pageId, productId: f.productId, categoryId: f.categoryId, url: f.url,
        // A dónde lleva, para enseñarlo en el panel, y si el público puede llegar (una página retirada o un producto archivado no se pinta).
        target: f.page?.title ?? f.product?.title ?? f.category?.name ?? f.url, visible: llega(f as Fila),
      })),
    };
  }

  async lista(quien: Quien, tiendaId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      return { data: [await this.ver(tx, tiendaId, "principal"), await this.ver(tx, tiendaId, "pie")] };
    });
  }

  async uno(quien: Quien, tiendaId: string, clave: ClaveDeMenu) {
    return this.bd.con(contextoDe(quien), async (tx) => { await this.tiendas.abrir(tx, quien, tiendaId); return this.ver(tx, tiendaId, clave); });
  }

  /** Guarda el menú entero de una vez, en el orden en que llega. Cada enlace tiene que llevar a algo de esta misma tienda. */
  async cambiar(quien: Quien, tiendaId: string, clave: ClaveDeMenu, enlaces: EnlaceNuevo[]) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      if (enlaces.length > MENUS[clave].maximo) throw noValido([{ field: "items", message: `Este menú lleva como mucho ${MENUS[clave].maximo} enlaces` }]);
      const errores: { field: string; message: string }[] = [];
      for (const [i, e] of enlaces.entries()) {
        const existe = e.kind === "page" ? await tx.page.findFirst({ where: { id: e.pageId!, storeId: tiendaId, kind: "custom", deletedAt: null }, select: { id: true } })
          : e.kind === "product" ? await tx.product.findFirst({ where: { id: e.productId!, storeId: tiendaId, deletedAt: null }, select: { id: true } })
          : e.kind === "category" ? await tx.productCategory.findFirst({ where: { id: e.categoryId!, storeId: tiendaId }, select: { id: true } }) : true;
        if (!existe) errores.push({ field: `items.${i}.${e.kind === "page" ? "pageId" : e.kind === "product" ? "productId" : "categoryId"}`, message: e.kind === "page" ? "Esa página ya no existe" : e.kind === "product" ? "Ese producto ya no existe" : "Esa categoría ya no existe" });
      }
      if (errores.length) throw noValido(errores);
      const m = await tx.navigationMenu.upsert({ where: { storeId_key: { storeId: tiendaId, key: clave } }, create: { organizationId: quien.organizacionId!, storeId: tiendaId, key: clave, name: MENUS[clave].nombre },
        update: { updatedAt: new Date() }, select: { id: true } });
      await tx.navigationItem.deleteMany({ where: { menuId: m.id } });
      if (enlaces.length) await tx.navigationItem.createMany({ data: enlaces.map((e, posicion) => ({
        organizationId: quien.organizacionId!, storeId: tiendaId, menuId: m.id, label: e.label, linkKind: e.kind, position: posicion,
        pageId: e.kind === "page" ? e.pageId! : null, productId: e.kind === "product" ? e.productId! : null, categoryId: e.kind === "category" ? e.categoryId! : null, url: e.kind === "url" ? e.url! : null,
      })) });
      await anotar(tx, quien, "menu.cambiar", "menu", m.id, { menu: clave, enlaces: enlaces.length }, tiendaId);
      return this.ver(tx, tiendaId, clave);
    });
  }

  /** Quita el menú propio: la tienda vuelve a pintar el de siempre. */
  async quitar(quien: Quien, tiendaId: string, clave: ClaveDeMenu) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const m = await tx.navigationMenu.findUnique({ where: { storeId_key: { storeId: tiendaId, key: clave } }, select: { id: true } });
      if (m) {
        await tx.navigationMenu.delete({ where: { id: m.id } });
        await anotar(tx, quien, "menu.quitar", "menu", m.id, { menu: clave }, tiendaId);
      }
      return this.ver(tx, tiendaId, clave);
    });
  }

  /** Lo que ve el público: los enlaces a los que puede llegar, con su dirección dentro de la tienda. Sin menú propio, null. */
  static async publico(tx: Tx, tiendaId: string, clave: ClaveDeMenu, rotulo: (id: string, label: string) => string = (_id, label) => label) {
    const m = await tx.navigationMenu.findUnique({ where: { storeId_key: { storeId: tiendaId, key: clave } },
      select: { navigationItems: { where: { parentId: null }, orderBy: [{ position: "asc" }, { id: "asc" }], select: ENLACE } } });
    if (!m) return null;
    return (m.navigationItems as unknown as Fila[]).filter(llega).map((f) => ({
      label: rotulo(f.id, f.label), kind: f.linkKind,
      // Las direcciones de la tienda van sin el número de la tienda delante: la tienda pública se lo pone.
      path: f.linkKind === "page" ? `/pagina/${f.page!.slug}` : f.linkKind === "product" ? `/producto/${f.product!.slug}` : f.linkKind === "category" ? `/coleccion/${f.category!.slug}`
        : f.url!.startsWith("/") ? f.url! : null,
      url: f.linkKind === "url" && f.url!.startsWith("https://") ? f.url! : null,
    }));
  }
}
