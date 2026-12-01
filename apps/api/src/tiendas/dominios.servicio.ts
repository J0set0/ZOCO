// ZOCO · Dominios propios de cada tienda (tienda.com en vez de la dirección de ZOCO). Se añaden en el panel, se comprueba en el
// DNS de verdad que son de quien los añade (un registro TXT con una clave) y que apuntan a este servidor, y entonces la tienda se ve
// en ellos. El certificado lo pide el servidor web (Caddy) la primera vez que alguien entra, preguntando antes aquí si puede.
import { Inject, Injectable } from "@nestjs/common";
import { promises as dns } from "node:dns";
import { isIP } from "node:net";
import { domainToASCII } from "node:url";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
import { contextoDe, type Quien } from "../nucleo/acceso.js";
import { anotar } from "../nucleo/comun.js";
import { claveAlAzar } from "../nucleo/criptografia.js";
import { choca, noEncontrado, noValido } from "../nucleo/errores.js";
import { Bd } from "../nucleo/servicios.js";
import { TiendasServicio } from "./tiendas.servicio.js";

/** Las preguntas al DNS. Va aparte para poder probarlas sin depender de internet. */
@Injectable()
export class Dns {
  private readonly r = new dns.Resolver({ timeout: 4000, tries: 2 });
  async txt(nombre: string): Promise<string[]> { try { return (await this.r.resolveTxt(nombre)).map((x) => x.join("")); } catch { return []; } }
  async ip(nombre: string): Promise<string[]> { try { return await this.r.resolve4(nombre); } catch { return []; } }
  async alias(nombre: string): Promise<string[]> { try { return (await this.r.resolveCname(nombre)).map((x) => x.toLowerCase().replace(/\.$/, "")); } catch { return []; } }
}

const MAX_DOMINIOS = 10;
export const PREFIJO_TXT = "_zoco";
const DOMINIO = { id: true, hostname: true, isPrimary: true, verificationToken: true, verifiedAt: true, sslStatus: true, createdAt: true } as const;

/** «https://www.Mi-Tienda.es/algo» → «www.mi-tienda.es». Null si no es un nombre de dominio válido. */
export function limpiarDominio(texto: string): string | null {
  let h = texto.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0]!.replace(/:\d+$/, "").replace(/\.$/, "");
  h = domainToASCII(h);
  if (!h || h.length > 253 || isIP(h)) return null;
  const partes = h.split(".");
  if (partes.length < 2 || !/^[a-z]{2,63}$|^xn--[a-z0-9-]{1,59}$/.test(partes.at(-1)!)) return null;
  return partes.every((p) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(p)) ? h : null;
}

@Injectable()
export class DominiosServicio {
  constructor(private readonly bd: Bd, private readonly tiendas: TiendasServicio, private readonly dns: Dns, @Inject(CONFIGURACION) private readonly cfg: Configuracion) {}

  private ver(d: { id: string; hostname: string; isPrimary: boolean; verificationToken: string | null; verifiedAt: Date | null; sslStatus: string; createdAt: Date }) {
    const destino = this.cfg.destinoDeDominios;
    return {
      id: d.id, hostname: d.hostname, isPrimary: d.isPrimary, verified: d.verifiedAt !== null, verifiedAt: d.verifiedAt, createdAt: d.createdAt,
      // Lo que hay que poner en el DNS del dominio, donde se compró (los registros que pide cada proveedor).
      records: [
        { type: "TXT", name: `${PREFIJO_TXT}.${d.hostname}`, value: d.verificationToken ?? "", purpose: "Demuestra que el dominio es tuyo" },
        ...(destino.nombre && d.hostname.split(".").length > 2 ? [{ type: "CNAME", name: d.hostname, value: destino.nombre, purpose: "Lleva el dominio a tu tienda" }]
          : destino.ip ? [{ type: "A", name: d.hostname, value: destino.ip, purpose: "Lleva el dominio a tu tienda" }]
          : destino.nombre ? [{ type: "CNAME", name: d.hostname, value: destino.nombre, purpose: "Lleva el dominio a tu tienda" }] : []),
      ],
    };
  }

  async lista(quien: Quien, tiendaId: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId);
      const filas = await tx.storeDomain.findMany({ where: { storeId: tiendaId }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }, { id: "asc" }], select: DOMINIO });
      return { data: filas.map((d) => this.ver(d)), configured: Boolean(this.cfg.destinoDeDominios.ip || this.cfg.destinoDeDominios.nombre) };
    });
  }

  async crear(quien: Quien, tiendaId: string, texto: string) {
    const host = limpiarDominio(texto);
    if (!host) throw noValido([{ field: "hostname", message: "Escribe un dominio válido, por ejemplo mitienda.es o www.mitienda.es" }]);
    const propios = [this.cfg.urlPanel, this.cfg.urlTienda].map((u) => { try { return new URL(u).hostname; } catch { return ""; } }).filter(Boolean);
    if (host === "localhost" || host.endsWith(".localhost") || propios.some((p) => host === p || host.endsWith("." + p)))
      throw noValido([{ field: "hostname", message: "Ese dominio es de ZOCO: escribe uno tuyo" }]);
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      if ((await tx.storeDomain.count({ where: { storeId: tiendaId } })) >= MAX_DOMINIOS) throw noValido([{ field: "hostname", message: `Una tienda tiene como mucho ${MAX_DOMINIOS} dominios` }]);
      // Un dominio solo puede estar en una tienda. Si ya está en otra (de esta u otra organización) no se dice en cuál.
      const [ya] = await tx.$queryRaw<{ existe: boolean }[]>`SELECT dominio_en_uso(${host}) AS existe`;
      if (ya?.existe) throw noValido([{ field: "hostname", message: "Ese dominio ya está en otra tienda. Si es tuyo, quítalo de allí antes." }]);
      const d = await tx.storeDomain.create({ data: { organizationId: quien.organizacionId!, storeId: tiendaId, hostname: host, verificationToken: `zoco-${claveAlAzar(18)}` }, select: DOMINIO });
      await anotar(tx, quien, "dominio.crear", "dominio", d.id, { dominio: host }, tiendaId);
      return this.ver(d);
    });
  }

  /** Mira en el DNS de verdad que el TXT tiene la clave y que el dominio apunta a este servidor. Dice qué falta si no. */
  async verificar(quien: Quien, tiendaId: string, id: string) {
    const destino = this.cfg.destinoDeDominios;
    if (!destino.ip && !destino.nombre) throw choca("Falta configurar adónde apuntan los dominios", "Quien instala ZOCO tiene que poner ZOCO_TIENDAS_IP o ZOCO_TIENDAS_DESTINO (ver DESPLIEGUE).");
    const d = await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const x = await tx.storeDomain.findFirst({ where: { id, storeId: tiendaId }, select: DOMINIO });
      if (!x) throw noEncontrado("Ese dominio");
      return x;
    });
    // Las preguntas al DNS van fuera de la transacción: pueden tardar unos segundos.
    const [txt, ips, alias] = await Promise.all([this.dns.txt(`${PREFIJO_TXT}.${d.hostname}`), this.dns.ip(d.hostname), this.dns.alias(d.hostname)]);
    const faltan: { field: string; message: string }[] = [];
    if (!txt.includes(d.verificationToken ?? "\u0000")) faltan.push({ field: "TXT", message: `No encuentro el registro TXT «${PREFIJO_TXT}.${d.hostname}» con la clave. Los cambios del DNS pueden tardar hasta unas horas en verse.` });
    const apunta = (destino.nombre !== null && alias.includes(destino.nombre)) || (destino.ip !== null && ips.includes(destino.ip));
    if (!apunta) faltan.push({ field: "destino", message: `El dominio aún no apunta a tu tienda${destino.ip ? ` (registro A a ${destino.ip})` : ""}${destino.nombre ? `${destino.ip ? " o" : ""} (registro CNAME a ${destino.nombre})` : ""}.` });
    if (faltan.length) throw noValido(faltan, "El dominio todavía no está listo");
    return this.bd.con(contextoDe(quien), async (tx) => {
      const primero = !(await tx.storeDomain.findFirst({ where: { storeId: tiendaId, isPrimary: true, verifiedAt: { not: null } }, select: { id: true } }));
      const v = await tx.storeDomain.update({ where: { id }, data: { verifiedAt: d.verifiedAt ?? new Date(), ...(primero ? { isPrimary: true } : {}) }, select: DOMINIO });
      if (primero) await tx.storeDomain.updateMany({ where: { storeId: tiendaId, id: { not: id } }, data: { isPrimary: false } });
      await anotar(tx, quien, "dominio.verificar", "dominio", id, { dominio: d.hostname }, tiendaId);
      return this.ver(v);
    });
  }

  async principal(quien: Quien, tiendaId: string, id: string) {
    return this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const d = await tx.storeDomain.findFirst({ where: { id, storeId: tiendaId }, select: DOMINIO });
      if (!d) throw noEncontrado("Ese dominio");
      if (!d.verifiedAt) throw choca("Ese dominio aún no está comprobado", "Compruébalo antes de hacerlo principal.");
      await tx.storeDomain.updateMany({ where: { storeId: tiendaId }, data: { isPrimary: false } });
      const v = await tx.storeDomain.update({ where: { id }, data: { isPrimary: true }, select: DOMINIO });
      await anotar(tx, quien, "dominio.principal", "dominio", id, { dominio: d.hostname }, tiendaId);
      return this.ver(v);
    });
  }

  async borrar(quien: Quien, tiendaId: string, id: string) {
    await this.bd.con(contextoDe(quien), async (tx) => {
      await this.tiendas.abrir(tx, quien, tiendaId, true);
      const d = await tx.storeDomain.findFirst({ where: { id, storeId: tiendaId }, select: DOMINIO });
      if (!d) throw noEncontrado("Ese dominio");
      await tx.storeDomain.delete({ where: { id } });
      // Si era el principal, pasa a serlo el siguiente comprobado.
      if (d.isPrimary) {
        const otro = await tx.storeDomain.findFirst({ where: { storeId: tiendaId, verifiedAt: { not: null } }, orderBy: { createdAt: "asc" }, select: { id: true } });
        if (otro) await tx.storeDomain.update({ where: { id: otro.id }, data: { isPrimary: true } });
      }
      await anotar(tx, quien, "dominio.borrar", "dominio", id, { dominio: d.hostname }, tiendaId);
    });
  }

  // ───────────── Lo público ─────────────
  /** De qué tienda es un dominio comprobado (para que la tienda pública sepa qué pintar), y si es el principal. */
  async porDominio(texto: string): Promise<{ storeId: string; primary: string | null } | null> {
    const host = limpiarDominio(texto);
    if (!host) return null;
    const [f] = await this.bd.cliente.$queryRaw<{ store_id: string; principal: string | null }[]>`SELECT * FROM tienda_por_dominio(${host})`;
    return f ? { storeId: f.store_id, primary: f.principal } : null;
  }
}
