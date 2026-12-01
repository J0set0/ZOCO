// ZOCO · Las páginas propias de cada tienda («Sobre nosotros», «Envíos y devoluciones»…). El contenido se guarda en versiones que
// no se cambian nunca: cada vez que se guarda se crea otra, y se puede volver a cualquiera. Lo que ve el público es la publicada.
import { Injectable } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar } from "../nucleo/comun.js";
import { choca, noEncontrado, noValido } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio } from "../tiendas/tiendas.servicio.js";

/** Un bloque de una página: un título opcional y su texto. El texto se pinta siempre como texto, nunca como código. */
export interface Bloque { id: string; type: "texto"; props: { titulo?: string; texto: string } }
export interface Contenido { sections: Bloque[] }
const PAGINA = { id: true, title: true, slug: true, status: true, seoTitle: true, seoDescription: true, publishedVersionId: true, createdAt: true, updatedAt: true } as const;
/** El mismo contenido escrito siempre igual (la base de datos guarda las claves en otro orden), para saber si ha cambiado. */
const canonico = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));
/** «Envíos y devoluciones» → «envios-y-devoluciones». */
/** Deja una dirección escrita a mano en minúsculas, sin tildes ni signos y con guiones: «Quiénes Somos!» → «quienes-somos». */
export const limpiarDireccion = (texto: string): string => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, "");
export const direccionDe = (texto: string): string => limpiarDireccion(texto) || "pagina";

@Injectable()
export class PaginasServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio) {}

  private async pagina(tx: Tx, tiendaId: string, id: string) {
    const p = await tx.page.findFirst({ where: { id, storeId: tiendaId, deletedAt: null, kind: "custom" }, select: PAGINA });
    if (!p) throw noEncontrado("Esa página");
    return p;
  }
  private ultima(tx: Tx, paginaId: string) {
    return tx.pageVersion.findFirst({ where: { pageId: paginaId }, orderBy: { version: "desc" }, select: { id: true, version: true, content: true, note: true, createdAt: true } });
  }
  /** Una dirección libre en la tienda: si ya hay otra igual, se le añade un número. */
  private async libre(tx: Tx, tiendaId: string, base: string, salvo?: string): Promise<string> {
    for (let n = 1; ; n++) {
      const slug = n === 1 ? base : `${base.slice(0, 56)}-${n}`;
      if (!(await tx.page.findFirst({ where: { storeId: tiendaId, language: "es", slug, ...(salvo ? { id: { not: salvo } } : {}) }, select: { id: true } }))) return slug;
    }
  }
  private async ver(tx: Tx, p: Awaited<ReturnType<PaginasServicio["pagina"]>>) {
    const [ultima, publicada] = await Promise.all([this.ultima(tx, p.id), p.publishedVersionId ? tx.pageVersion.findFirst({ where: { id: p.publishedVersionId }, select: { version: true, content: true } }) : null]);
    return { ...p, content: (ultima?.content ?? { sections: [] }) as unknown as Contenido, version: ultima?.version ?? 0, publishedVersion: publicada?.version ?? null,
      // Se compara el contenido, no el número: recuperar justo la versión publicada no deja «cambios sin publicar».
      hasUnpublishedChanges: p.status === "published" && ultima !== null && ultima.id !== p.publishedVersionId && canonico(ultima.content) !== canonico(publicada?.content) };
  }

  async lista(quien: Quien, tiendaId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const paginas = await tx.page.findMany({ where: { storeId: tiendaId, deletedAt: null, kind: "custom" }, orderBy: [{ title: "asc" }, { id: "asc" }], select: PAGINA });
      return { data: await Promise.all(paginas.map(async (p) => { const { content: _c, ...resto } = await this.ver(tx, p); return resto; })) };
    });
  }

  async uno(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => { await this.tiendas.abrir(tx, quien, tiendaId); return this.ver(tx, await this.pagina(tx, tiendaId, id)); });
  }

  async crear(quien: Quien, tiendaId: string, datos: { title: string; slug?: string; content?: Contenido }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      if ((await tx.page.count({ where: { storeId: tiendaId, deletedAt: null } })) >= 100) throw choca("Esta tienda ya tiene 100 páginas", "Borra alguna que no uses.");
      const slug = datos.slug ?? (await this.libre(tx, tiendaId, direccionDe(datos.title)));
      if (datos.slug && (await tx.page.findFirst({ where: { storeId: tiendaId, language: "es", slug }, select: { id: true } }))) throw noValido([{ field: "slug", message: "Ya hay otra página con esa dirección" }]);
      const base = { organizationId: quien.organizacionId!, storeId: tiendaId };
      const p = await tx.page.create({ data: { ...base, kind: "custom", slug, title: datos.title }, select: PAGINA });
      await tx.pageVersion.create({ data: { ...base, pageId: p.id, createdById: quien.usuarioId, version: 1, content: (datos.content ?? { sections: [] }) as object, note: "Página creada" } });
      await anotar(tx, quien, "pagina.crear", "pagina", p.id, { titulo: datos.title }, tiendaId);
      return this.ver(tx, p);
    });
  }

  /** Cambia el título, la dirección o lo de buscadores, y publica o retira la página (publicar es publicar su última versión). */
  async cambiar(quien: Quien, tiendaId: string, id: string, datos: { title?: string; slug?: string; seoTitle?: string | null; seoDescription?: string | null; status?: "draft" | "published" }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const p = await this.pagina(tx, tiendaId, id);
      if (datos.slug && datos.slug !== p.slug && (await tx.page.findFirst({ where: { storeId: tiendaId, language: "es", slug: datos.slug, id: { not: id } }, select: { id: true } })))
        throw noValido([{ field: "slug", message: "Ya hay otra página con esa dirección" }]);
      let publicar: { status: "draft" | "published"; publishedVersionId: string | null } | object = {};
      if (datos.status === "published") {
        const ultima = await this.ultima(tx, id);
        const bloques = ((ultima?.content ?? { sections: [] }) as unknown as Contenido).sections;
        if (!bloques.length || bloques.some((b) => !b.props.texto.trim())) throw noValido([{ field: "content", message: bloques.length ? "Hay algún bloque sin texto: escríbelo o quítalo antes de publicar" : "La página está vacía: escribe algo antes de publicarla" }], "Todavía no se puede publicar");
        publicar = { status: "published", publishedVersionId: ultima!.id };
      } else if (datos.status === "draft") publicar = { status: "draft", publishedVersionId: null };
      const { status: _s, ...resto } = datos;
      const nueva = await tx.page.update({ where: { id }, data: { ...resto, ...publicar, updatedAt: new Date() }, select: PAGINA });
      await anotar(tx, quien, datos.status === "published" ? "pagina.publicar" : datos.status === "draft" ? "pagina.retirar" : "pagina.cambiar", "pagina", id, { titulo: nueva.title }, tiendaId);
      return this.ver(tx, nueva);
    });
  }

  async borrar(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const p = await this.pagina(tx, tiendaId, id);
      // La dirección queda libre para otra página.
      await tx.page.update({ where: { id }, data: { deletedAt: new Date(), status: "draft", publishedVersionId: null, slug: `borrada-${id.slice(0, 8)}-${p.slug}`.slice(0, 80).replace(/-+$/, ""), updatedAt: new Date() } });
      await anotar(tx, quien, "pagina.borrar", "pagina", id, { titulo: p.title }, tiendaId);
    });
  }

  // ───────────── Versiones ─────────────
  async versiones(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const p = await this.pagina(tx, tiendaId, id);
      const filas = await tx.pageVersion.findMany({ where: { pageId: id }, orderBy: { version: "desc" }, take: 100, select: { id: true, version: true, note: true, createdAt: true, createdBy: { select: { name: true } } } });
      return { data: filas.map(({ createdBy, ...v }) => ({ ...v, by: createdBy?.name ?? null, published: v.id === p.publishedVersionId })) };
    });
  }

  async version(quien: Quien, tiendaId: string, id: string, versionId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      await this.pagina(tx, tiendaId, id);
      const v = await tx.pageVersion.findFirst({ where: { id: versionId, pageId: id }, select: { id: true, version: true, content: true, note: true, createdAt: true } });
      if (!v) throw noEncontrado("Esa versión");
      return v;
    });
  }

  /** Guarda el contenido como una versión nueva. Si la página está publicada, el público sigue viendo la anterior hasta publicar. */
  async guardar(quien: Quien, tiendaId: string, id: string, datos: { content: Contenido; note?: string | null }) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const p = await this.pagina(tx, tiendaId, id);
      await tx.$queryRaw`SELECT id FROM pages WHERE id = ${id}::uuid FOR UPDATE`;
      const ultima = await this.ultima(tx, id);
      if (ultima && canonico(ultima.content) === canonico(datos.content)) return this.ver(tx, p); // nada que guardar
      await tx.pageVersion.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, pageId: id, createdById: quien.usuarioId, version: (ultima?.version ?? 0) + 1,
        content: datos.content as object, note: datos.note ?? null } });
      await tx.page.update({ where: { id }, data: { updatedAt: new Date() } });
      return this.ver(tx, p);
    });
  }

  /** Volver a una versión anterior: se guarda como una versión nueva con ese contenido (no se borra nada). */
  async recuperar(quien: Quien, tiendaId: string, id: string, versionId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      await this.pagina(tx, tiendaId, id);
      const v = await tx.pageVersion.findFirst({ where: { id: versionId, pageId: id }, select: { version: true, content: true } });
      if (!v) throw noEncontrado("Esa versión");
      await anotar(tx, quien, "pagina.recuperar", "pagina", id, { version: v.version }, tiendaId);
      return { content: v.content as unknown as Contenido, version: v.version };
    }).then(({ content, version }) => this.guardar(quien, tiendaId, id, { content, note: `Recuperada la versión ${version}` }));
  }
}
