// ZOCO · «Mi cuenta» en la tienda pública. Quien compra entra con un código de un solo uso que le llega por correo (así también
// se da de alta: demuestra que el correo es suyo) o, si se la ha puesto, con su contraseña. Ve sus pedidos y sus descargas.
// De los códigos y de las sesiones solo se guarda la huella; la sesión vive en una cookie que solo lee el servidor de la tienda.
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { Tx } from "@zoco/database";
import { createHmac, hkdfSync, randomInt, timingSafeEqual } from "node:crypto";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { ArchivosServicio } from "../archivos/archivos.servicio.js";
import { CLAVE_DE_NADIE, cifrarClave, claveAlAzar, comprobarClave, huella } from "../nucleo/criptografia.js";
import { noEncontrado, noValido, Problema } from "../nucleo/errores.js";
import { Correo } from "../nucleo/servicios.js";
import { CarritoServicio } from "./carrito.servicio.js";
import { EscaparateServicio, type Tienda } from "./escaparate.servicio.js";

const MINUTOS_DEL_CODIGO = 10, INTENTOS = 5, CODIGOS_POR_HORA = 5, DIAS_DE_SESION = 30;
const noEntra = (detalle: string) => new Problema(401, "cliente.no_entra", "No se ha podido entrar", detalle);
const CLIENTE = { id: true, email: true, firstName: true, lastName: true, phone: true, passwordHash: true, anonymizedAt: true, deletedAt: true } as const;

@Injectable()
export class CuentasServicio {
  private readonly registro = new Logger("Cuentas");
  constructor(private readonly escaparate: EscaparateServicio, private readonly carrito: CarritoServicio, private readonly archivos: ArchivosServicio,
    private readonly correo: Correo, @Inject(CONFIGURACION) private readonly cfg: Configuracion) {}

  /** La huella de un código lleva el secreto de la instalación: aunque alguien leyera la base de datos, no podría probar el millón de códigos. */
  private huellaDelCodigo(tiendaId: string, correo: string, codigo: string): string {
    return createHmac("sha256", Buffer.from(hkdfSync("sha256", this.cfg.secreto, "zoco", "codigo-de-cliente", 32))).update(`${tiendaId}|${correo.toLowerCase()}|${codigo}`).digest("hex");
  }

  /** Manda un código para entrar. Responde siempre igual, haya o no cuenta con ese correo: no se puede averiguar quién compra. */
  async pedirCodigo(tiendaId: string, correo: string, ip: string | null) {
    const mensaje = await this.escaparate.con(tiendaId, async (tx, t) => {
      const recientes = await tx.customerLoginCode.count({ where: { storeId: t.id, email: correo, createdAt: { gt: new Date(Date.now() - 3_600_000) } } });
      if (recientes >= CODIGOS_POR_HORA) return null; // demasiados: no se manda otro, pero la respuesta es la misma
      const cliente = await tx.customer.findFirst({ where: { storeId: t.id, email: correo }, select: { anonymizedAt: true, deletedAt: true } });
      if (cliente && (cliente.anonymizedAt || cliente.deletedAt)) return null;
      const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");
      // El código nuevo deja sin valor los anteriores de ese correo.
      await tx.customerLoginCode.updateMany({ where: { storeId: t.id, email: correo, usedAt: null }, data: { usedAt: new Date() } });
      await tx.customerLoginCode.create({ data: { organizationId: t.organizationId, storeId: t.id, email: correo, codeHash: this.huellaDelCodigo(t.id, correo, codigo), ip,
        expiresAt: new Date(Date.now() + MINUTOS_DEL_CODIGO * 60_000) } });
      const ajustes = await tx.storeSettings.findUnique({ where: { storeId: t.id }, select: { branding: true } });
      const marca = (ajustes?.branding ?? {}) as { displayName?: string; supportEmail?: string };
      const nombre = marca.displayName || t.name;
      const u = t.tr.u; // el correo va en el idioma en el que se está viendo la tienda
      return { para: correo, asunto: u("Tu código para entrar en {tienda}: {codigo}", { tienda: nombre, codigo }), ...(marca.supportEmail ? { responderA: marca.supportEmail } : {}),
        texto: [u("Tu código para entrar en tu cuenta de {tienda} es:", { tienda: nombre }), "", codigo, "", u("Caduca en {n} minutos y solo vale una vez.", { n: MINUTOS_DEL_CODIGO }),
          u("Si no lo has pedido tú, no hagas nada: nadie puede entrar sin este código."), "", nombre].join("\n") };
    });
    if (mensaje) await this.correo.enviar(mensaje).catch((e: unknown) => this.registro.error(`No se pudo mandar el código de entrada: ${String(e)}`));
    return { sent: true, minutes: MINUTOS_DEL_CODIGO };
  }

  /** Entrar con el código o con la contraseña. Con el código, si aún no era cliente, queda dado de alta. */
  async entrar(tiendaId: string, datos: { email: string; code?: string; password?: string }, ip: string | null, agente: string | null) {
    // Un código equivocado tiene que dejar apuntado el fallo: se devuelve el error en vez de lanzarlo, para que la transacción se guarde.
    const r = await this.escaparate.con(tiendaId, async (tx, t): Promise<{ fallo: string } | { token: string; expiresAt: string; customer: Awaited<ReturnType<CuentasServicio["ficha"]>> }> => {
      let clienteId: string;
      if (datos.code !== undefined) {
        const c = await tx.customerLoginCode.findFirst({ where: { storeId: t.id, email: datos.email, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, select: { id: true, codeHash: true, attempts: true } });
        if (!c) throw noEntra("Ese código no vale o ha caducado. Pide otro.");
        const bueno = Buffer.from(c.codeHash, "hex"), dado = Buffer.from(this.huellaDelCodigo(t.id, datos.email, datos.code), "hex");
        if (!timingSafeEqual(bueno, dado)) {
          // Con cinco fallos el código deja de valer: no se puede probar el millón de combinaciones.
          await tx.customerLoginCode.update({ where: { id: c.id }, data: { attempts: { increment: 1 }, ...(c.attempts + 1 >= INTENTOS ? { usedAt: new Date() } : {}) } });
          return { fallo: c.attempts + 1 >= INTENTOS ? "Demasiados intentos con ese código. Pide otro." : "Ese código no es el que te hemos mandado." };
        }
        await tx.customerLoginCode.update({ where: { id: c.id }, data: { usedAt: new Date() } });
        const [nuevo] = await tx.$queryRaw<{ id: string }[]>`
          INSERT INTO customers (organization_id, store_id, email, locale) VALUES (${t.organizationId}::uuid, ${t.id}::uuid, ${datos.email}, ${t.tr.lengua})
          ON CONFLICT (store_id, email) DO NOTHING RETURNING id`;
        if (nuevo) clienteId = nuevo.id;
        else {
          const ya = await tx.customer.findFirstOrThrow({ where: { storeId: t.id, email: datos.email }, select: { id: true, anonymizedAt: true, deletedAt: true } });
          if (ya.anonymizedAt || ya.deletedAt) throw noEntra("Esta cuenta ya no existe.");
          clienteId = ya.id;
        }
      } else {
        const cliente = await tx.customer.findFirst({ where: { storeId: t.id, email: datos.email, anonymizedAt: null, deletedAt: null }, select: { id: true, passwordHash: true } });
        // Se compara siempre con alguna contraseña, exista o no la cuenta: tarda lo mismo y no delata quién es cliente.
        const bien = await comprobarClave(datos.password ?? "", cliente?.passwordHash ?? (await CLAVE_DE_NADIE));
        if (!cliente?.passwordHash || !bien) throw noEntra("El correo o la contraseña no son correctos. Si no tienes contraseña, entra con un código.");
        clienteId = cliente.id;
      }
      const token = claveAlAzar(32), caduca = new Date(Date.now() + DIAS_DE_SESION * 86_400_000);
      await tx.customerSession.create({ data: { organizationId: t.organizationId, storeId: t.id, customerId: clienteId, tokenHash: huella(token), ip, userAgent: agente?.slice(0, 300) ?? null, expiresAt: caduca } });
      return { token, expiresAt: caduca.toISOString(), customer: await this.ficha(tx, clienteId) };
    });
    if ("fallo" in r) throw noEntra(r.fallo);
    return r;
  }

  private async ficha(tx: Tx, id: string) {
    const c = await tx.customer.findUniqueOrThrow({ where: { id }, select: CLIENTE });
    return { email: c.email, firstName: c.firstName, lastName: c.lastName, phone: c.phone, hasPassword: c.passwordHash !== null };
  }

  /** Quién es el cliente de esta sesión, o «no has entrado». */
  private async cliente(tx: Tx, t: Tienda, token: string) {
    const s = await tx.customerSession.findFirst({ where: { tokenHash: huella(token), storeId: t.id, revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true, customer: { select: CLIENTE } } });
    if (!s || s.customer.anonymizedAt || s.customer.deletedAt) throw new Problema(401, "cliente.sin_sesion", "Tienes que entrar en tu cuenta");
    return { sesion: s.id, ...s.customer };
  }
  private conCliente<T>(tiendaId: string, token: string, tarea: (tx: Tx, t: Tienda, c: Awaited<ReturnType<CuentasServicio["cliente"]>>) => Promise<T>) {
    return this.escaparate.con(tiendaId, async (tx, t) => tarea(tx, t, await this.cliente(tx, t, token)));
  }

  yo(tiendaId: string, token: string) { return this.conCliente(tiendaId, token, (tx, _t, c) => this.ficha(tx, c.id)); }

  cambiarYo(tiendaId: string, token: string, datos: { firstName?: string | null; lastName?: string | null; phone?: string | null }) {
    return this.conCliente(tiendaId, token, async (tx, _t, c) => {
      await tx.customer.update({ where: { id: c.id }, data: { ...datos, updatedAt: new Date() } });
      return this.ficha(tx, c.id);
    });
  }

  /** Poner o cambiar la contraseña. Si ya tenía una, hay que dar la de ahora. Las demás sesiones se cierran. */
  ponerClave(tiendaId: string, token: string, datos: { password: string; currentPassword?: string }) {
    return this.conCliente(tiendaId, token, async (tx, _t, c) => {
      if (c.passwordHash && !(await comprobarClave(datos.currentPassword ?? "", c.passwordHash))) throw noValido([{ field: "currentPassword", message: "La contraseña de ahora no es correcta" }]);
      await tx.customer.update({ where: { id: c.id }, data: { passwordHash: await cifrarClave(datos.password), updatedAt: new Date() } });
      await tx.customerSession.updateMany({ where: { customerId: c.id, id: { not: c.sesion }, revokedAt: null }, data: { revokedAt: new Date() } });
      return this.ficha(tx, c.id);
    });
  }

  salir(tiendaId: string, token: string) {
    return this.escaparate.con(tiendaId, async (tx, t) => {
      await tx.customerSession.updateMany({ where: { tokenHash: huella(token), storeId: t.id, revokedAt: null }, data: { revokedAt: new Date() } });
    }, true);
  }

  misPedidos(tiendaId: string, token: string) {
    return this.conCliente(tiendaId, token, async (tx, _t, c) => {
      const filas = await tx.order.findMany({ where: { customerId: c.id }, orderBy: [{ placedAt: "desc" }, { id: "desc" }], take: 100,
        select: { number: true, placedAt: true, status: true, paymentStatus: true, fulfillmentStatus: true, total: true, currency: true, orderItems: { select: { quantity: true } } } });
      return { data: filas.map((p) => ({ number: Number(p.number), name: `#${p.number}`, placedAt: p.placedAt, status: p.status, paymentStatus: p.paymentStatus, fulfillmentStatus: p.fulfillmentStatus,
        total: p.total.toFixed(2), currency: p.currency, units: p.orderItems.reduce((n, l) => n + l.quantity, 0) })) };
    });
  }

  miPedido(tiendaId: string, token: string, numero: number) {
    return this.conCliente(tiendaId, token, async (tx, t, c) => {
      const p = await tx.order.findFirst({ where: { customerId: c.id, storeId: t.id, number: BigInt(numero) }, select: { id: true } });
      if (!p) throw noEncontrado("Ese pedido");
      return this.carrito.verPedido(tx, t, p.id);
    });
  }

  misDescargas(tiendaId: string, token: string) {
    return this.conCliente(tiendaId, token, async (tx, _t, c) => {
      const filas = await tx.downloadGrant.findMany({ where: { OR: [{ customerId: c.id }, { orderItem: { order: { customerId: c.id } } }] }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 200,
        select: { id: true, downloadsCount: true, downloadLimit: true, expiresAt: true, revokedAt: true, createdAt: true, digitalFile: { select: { name: true } },
          orderItem: { select: { productTitle: true, variantTitle: true, order: { select: { number: true } } } } } });
      const ahora = Date.now();
      return { data: filas.map((g) => ({ id: g.id, title: g.orderItem.variantTitle ? `${g.orderItem.productTitle} · ${g.orderItem.variantTitle}` : g.orderItem.productTitle,
        fileName: g.digitalFile.name, order: `#${g.orderItem.order.number}`, downloads: g.downloadsCount, downloadLimit: g.downloadLimit, expiresAt: g.expiresAt, createdAt: g.createdAt,
        status: g.revokedAt ? "revoked" : g.expiresAt && g.expiresAt.getTime() <= ahora ? "expired" : g.downloadLimit !== null && g.downloadsCount >= g.downloadLimit ? "used_up" : "active" })) };
    });
  }

  /** Un enlace para descargar ahora uno de sus productos digitales (cuenta como una descarga al usarlo). */
  enlaceDeDescarga(tiendaId: string, token: string, id: string) {
    return this.conCliente(tiendaId, token, async (tx, t, c) => {
      const g = await tx.downloadGrant.findFirst({ where: { id, storeId: t.id, OR: [{ customerId: c.id }, { orderItem: { order: { customerId: c.id } } }] }, select: { id: true } });
      if (!g) throw noEncontrado("Esa descarga");
      return { url: await this.archivos.enlaceParaCliente(tx, t.id, g.id) };
    });
  }
}
