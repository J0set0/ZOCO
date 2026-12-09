// Lo que la tienda pública pregunta a la API de ZOCO. Siempre desde el servidor: el navegador de quien compra solo habla con esta aplicación.
import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import type { U } from "./marcar";
import { conDiccionario, ponerTextos } from "./textos";
import { u } from "./textos";

const BASE = process.env.API_URL ?? "http://localhost:4000";
/** La cabecera con el idioma en el que se ve la tienda. Solo la pone proxy.ts: nadie de fuera puede fingirla. */
export const CABECERA_DE_IDIOMA = "x-zoco-idioma";
export const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ───────────── Lo que devuelve la API pública ─────────────
export interface Foto { id: string; url: string; alt: string | null; width: number | null; height: number | null; variantId: string | null }
export interface Tienda {
  /** Vista previa de una tienda sin publicar: se ve con un enlace privado, pero aún no se puede comprar. */
  preview?: boolean;
  /** Si la tienda ya está publicada (en la vista previa, para decir si se ven cambios sin publicar o la tienda entera). */
  published?: boolean;
  id: string; name: string; slug: string; kind: string; country: string; currency: string;
  /** El idioma en el que viene esta respuesta, el principal de la tienda y todos los que tiene. */
  language: string; defaultLanguage?: string; languages?: string[];
  /** Las traducciones de los textos fijos de la tienda (botones, avisos) al idioma de esta respuesta: de su texto en español al traducido. */
  ui?: Record<string, string>;
  branding: { primaryColor: string | null; accentColor: string | null }; contact: { email: string | null; phone: string | null };
  seo: { title: string | null; description: string | null }; legal: { name: string | null; taxId: string | null; address: string | null };
  /** Las de tarjeta o banco («online») se pagan en la página del proveedor; el pago desde el banco, solo con bancos de «countries». */
  paymentMethods: { id: string; provider: string; name: string; surcharge: string | null; online: boolean; countries: string[] | null }[]; shipsTo: string[]; hasCategories: boolean;
  shipping: { freeOver: string | null; minDays: number | null; maxDays: number | null } | null;
  /** «draft»: en la vista previa se está enseñando el borrador del constructor visual. «all»: todas las fotos del tema, por su número. */
  theme: { template: string; tokens: AjustesDeTema; images: { logo: Foto | null; hero: Foto | null; all?: Record<string, Foto | null> }; draft?: boolean; previewing?: string | null };
  pages: { title: string; slug: string }[];
  /** Los menús propios de la tienda: null en el que no tiene, y entonces se pinta el de siempre. */
  menus?: { principal: EnlaceDeMenu[] | null; pie: EnlaceDeMenu[] | null };
}
/** Lo que cada tienda ajusta de su plantilla desde el apartado «Aspecto» del panel. */
export interface AjustesDeTema {
  acento?: string; logo?: string; intro?: string; anuncio?: boolean; portada?: { titular?: string; boton?: string; foto?: string };
  /** La portada hecha con el constructor visual: sus secciones en orden (las ocultas, con visible a false). */
  inicio?: { id: string; tipo: string; visible: boolean; props: Record<string, unknown> }[];
  colores?: { fondo?: string; texto?: string };
  letras?: { titulos?: string; texto?: string };
  /** Cómo son los botones, si la tienda no quiere los de la plantilla. */
  botones?: { forma?: "rectas" | "redondeadas" | "pildora"; estilo?: "relleno" | "borde"; grosor?: number; fondo?: string; texto?: string; borde?: string; mayusculas?: boolean };
  /** Lo que se mueve, zona por zona. Lo que falta va como de costumbre (lib/plantilla.ts, animacionesDe). */
  animaciones?: { botones?: string; fotos?: string; secciones?: string; cesta?: string };
  /** El aire entre secciones y a los lados del texto: «amplio» o el de costumbre. */
  espaciado?: string | null;
}
export interface Categoria { id: string; parentId: string | null; name: string; slug: string; description: string | null; productCount: number }
export interface Resumen { id: string; slug: string; title: string; vendor: string | null; delivery: string; giftCard?: boolean; price: string; priceMax: string | null; compareAtPrice: string | null; currency: string; available: boolean; image: Foto | null; secondImage: Foto | null; variantCount: number }
export interface Lista { data: Resumen[]; nextCursor: string | null; total?: number }
export interface Variante { id: string; title: string | null; isDefault: boolean; options: Record<string, string>; price: string; compareAtPrice: string | null; available: boolean; lowStock: boolean; imageId: string | null }
export interface Producto {
  /** «giftCard»: es una tarjeta regalo (al pagar el pedido llega su código; ni se envía ni se descarga). */
  id: string; slug: string; title: string; description: string | null; vendor: string | null; delivery: string; giftCard?: boolean; currency: string; seo: { title: string; description: string | null };
  images: Foto[]; options: { name: string; values: string[] }[]; variants: Variante[]; categories: { name: string; slug: string }[]; related: Resumen[];
  /** Si es un pack, lo que lleva. */
  bundle: { title: string; quantity: number }[] | null;
}
export interface LineaDeCesta { id: string; variantId: string; productSlug: string; title: string; variantTitle: string | null; delivery: string; giftCard?: boolean; options: Record<string, string>; image: Foto | null; quantity: number; unitPrice: string; compareAtPrice: string | null; total: string; maxQuantity: number; problem: string | null }
export interface Cesta {
  token?: string; currency: string; items: LineaDeCesta[]; itemCount: number; subtotal: string; taxIncluded: string; requiresShipping: boolean;
  /** Lo que se ahorra y el total de los productos ya rebajado (sin envío). */
  discountTotal?: string; total?: string;
  discount?: { name: string; code: string | null; amount: string; freeShipping: boolean } | null;
  /** El cupón puesto y, si no vale ahora, por qué. */
  coupon?: { code: string; problem: string | null } | null;
  /**
   * La tarjeta regalo puesta: lo que le queda, lo que paga de los productos («applied»; el envío se suma al pagar), lo que no puede
   * pagar («notCovered»: otras tarjetas regalo que se estén comprando) y, si ya no vale, por qué. «amountDue» es lo que queda por pagar.
   */
  giftCard?: { last4: string; balance: string; applied: string; notCovered: string; problem: string | null } | null; amountDue?: string;
}
export interface FormaDeEnvio { id: string; name: string; carrier: string | null; price: string; minDays: number | null; maxDays: number | null; free: boolean }
export interface Direccion { name: string; company: string | null; line1: string; line2: string | null; city: string; region: string | null; postalCode: string; country: string; phone: string | null }
export interface Pedido {
  number: number; name: string; email: string; placedAt: string; cancelledAt: string | null; status: string; paymentStatus: string; fulfillmentStatus: string; currency: string;
  items: { title: string; variantTitle: string | null; productSlug: string | null; delivery: string; giftCard?: boolean; quantity: number; unitPrice: string; total: string; bundle?: { title: string; quantity: number }[] | null }[];
  /** Lo que pagó una tarjeta regalo y lo que queda (o quedaba) por pagar con la otra forma de pago. */
  giftCard?: { last4: string; amount: string } | null; amountDue?: string;
  /** Las tarjetas regalo compradas en este pedido, con su código en cuanto está cobrado (sin él si se han anulado). */
  giftCards?: { code: string | null; last4: string; amount: string; balance: string; status: string; expiresAt: string | null }[];
  subtotal: string; shippingTotal: string; taxTotal: string; total: string; shippingMethodName: string | null; customerNote: string | null;
  discountTotal?: string; discount?: { name: string; code: string | null } | null;
  shippingAddress: Direccion | null; billingAddress: Direccion | null;
  /** «canPay»: se paga con tarjeta o desde el banco y todavía se puede (volver a) pagar desde la tienda. */
  payment: { provider: string; name: string; status: string; instructions: string | null; online?: boolean; canPay?: boolean } | null;
  shipments: { carrier: string | null; trackingNumber: string | null; trackingUrl: string | null; status: string; shippedAt: string | null; deliveredAt: string | null }[];
}
export interface Problema { status: number; code?: string; title: string; detail?: string; errors?: { field: string; message: string }[] }
export type Respuesta<T> = { ok: true; datos: T } | { ok: false; problema: Problema };

// ───────────── Pedir ─────────────
/**
 * Pide algo a la API. Pasa la dirección de internet de quien compra, para que los límites de la API cuenten a cada persona
 * y no a esta aplicación (la API solo se la cree a quien llama desde el mismo servidor).
 */
/** Pide algo a la API. Lo normal es que responda enseguida; ir a pagar puede tardar más, porque la API habla con el proveedor de pagos. */
export async function pedir<T>(metodo: string, ruta: string, cuerpo?: unknown, extra: Record<string, string> = {}, segundos = 8): Promise<Respuesta<T>> {
  const cabeceras: Record<string, string> = { accept: "application/json", ...extra };
  const deQuien = await headers(), origen = deQuien.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (origen) cabeceras["x-forwarded-for"] = origen;
  // Para la analítica: el navegador de quien visita (con la dirección, sirve para no contarlo dos veces en un día; no se guarda)
  // y si ha pedido en su navegador que no se le siga (entonces no se le cuenta).
  const navegador = deQuien.get("user-agent");
  if (navegador) cabeceras["x-zoco-navegador"] = navegador.slice(0, 300);
  if (deQuien.get("dnt") === "1" || deQuien.get("sec-gpc") === "1") cabeceras["x-zoco-no-seguir"] = "1";
  // El idioma en el que se está viendo la tienda (lo pone proxy.ts a partir de la dirección): la API contesta con sus textos en ese idioma.
  const idioma = deQuien.get(CABECERA_DE_IDIOMA);
  if (idioma) cabeceras[CABECERA_DE_IDIOMA] = idioma;
  if (cuerpo !== undefined) cabeceras["content-type"] = "application/json";
  // Quien abrió un enlace de vista previa de esta tienda lleva su clave en una cookie: se pasa a la API para ver la tienda sin publicar.
  const tienda = /^\/storefront\/([0-9a-f-]{36})(\/|$)/i.exec(ruta)?.[1];
  const vista = tienda ? await claveDeVista(tienda) : null;
  if (vista) cabeceras["x-zoco-vista"] = vista;
  // Con el enlace de vista previa se puede pedir ver un tema guardado de la tienda en lugar del que ve el público.
  const tema = vista && tienda ? await temaDeVista(tienda) : null;
  if (tema) cabeceras["x-zoco-tema"] = tema;
  // La sesión de «Mi cuenta» solo viaja a las direcciones de la cuenta de cliente.
  if (tienda && /^\/storefront\/[0-9a-f-]{36}\/customers\//i.test(ruta)) { const sesion = await claveDeCliente(tienda); if (sesion) cabeceras["x-zoco-cliente"] = sesion; }
  let r: Response;
  try {
    r = await fetch(`${BASE}/api/v1${ruta}`, { method: metodo, headers: cabeceras, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), cache: "no-store", signal: AbortSignal.timeout(segundos * 1000) });
  } catch {
    return { ok: false, problema: { status: 503, title: u("La tienda no responde"), detail: u("Inténtalo dentro de un momento.") } };
  }
  const datos = await r.json().catch(() => null);
  if (!r.ok) return { ok: false, problema: (datos as Problema | null) ?? { status: r.status, title: u("Algo no ha ido bien") } };
  return { ok: true, datos: datos as T };
}

/** Lee algo de la API. La misma dirección se pide una sola vez por página. Si no existe o falla, devuelve null. */
const leerUnaVez = cache(async (ruta: string): Promise<unknown> => { const r = await pedir("GET", ruta); return r.ok ? r.datos : null; });
export const leer = <T>(ruta: string): Promise<T | null> => leerUnaVez(ruta) as Promise<T | null>;

/** Los datos de la tienda. Al leerlos se apunta en qué idioma se pinta la página y las traducciones de sus textos fijos. */
export async function leerTienda(id: string): Promise<Tienda | null> {
  if (!ES_UUID.test(id)) return null;
  const t = await leer<Tienda>(`/storefront/${id}`);
  if (!t) return null;
  // Si la dirección pide un idioma (…/en/…), tiene que ser uno de los de la tienda y no el principal, que va sin código: si no, la página no existe.
  const pedido = (await headers()).get(CABECERA_DE_IDIOMA);
  if (pedido && (t.language !== pedido || pedido === t.defaultLanguage)) return null;
  ponerTextos(t.language, t.ui);
  return t;
}
/** Lo que traduce los textos fijos en una acción del servidor (que no pinta ninguna página): const u = await uDe(tiendaId). */
export async function uDe(tiendaId: string): Promise<U> { return conDiccionario((await leerTienda(tiendaId))?.ui); }
export const leerCategorias = (id: string) => leer<{ data: Categoria[] }>(`/storefront/${id}/categories`).then((r) => r?.data ?? []);

// ───────────── La vista previa ─────────────
/** La clave del enlace privado de vista previa: va en una cookie que solo lee el servidor, una por tienda. */
export const COOKIE_DE_VISTA = "zoco_vista";
export const CLAVE_DE_VISTA = /^[0-9a-f]{32}\.[0-9a-z]{1,10}\.[0-9a-z]{1,10}\.[A-Za-z0-9_-]{43}$/;
export async function claveDeVista(tiendaId: string): Promise<string | null> {
  // Dentro del constructor visual del panel la clave viene en la dirección (proxy.ts la pasa en esta cabecera, que nadie de fuera puede poner).
  const deConstructor = await claveDelConstructor(tiendaId);
  if (deConstructor) return deConstructor;
  const valor = (await cookies()).get(`${COOKIE_DE_VISTA}_${tiendaId.replaceAll("-", "")}`)?.value ?? null;
  return valor && CLAVE_DE_VISTA.test(valor) ? valor : null;
}
/** El tema guardado que se quiere ver con el enlace de vista previa (va en otra cookie de la tienda, que pone el propio enlace). */
export const COOKIE_DE_TEMA = "zoco_tema";
export async function temaDeVista(tiendaId: string): Promise<string | null> {
  const valor = (await cookies()).get(`${COOKIE_DE_TEMA}_${tiendaId.replaceAll("-", "")}`)?.value ?? null;
  return valor && ES_UUID.test(valor) ? valor.toLowerCase() : null;
}
/** La clave con la que el constructor visual del panel está enseñando esta tienda, si esta petición es suya. */
export async function claveDelConstructor(tiendaId: string): Promise<string | null> {
  const [tienda, clave] = ((await headers()).get("x-zoco-constructor") ?? "").split(" ");
  return tienda === tiendaId.toLowerCase() && clave && CLAVE_DE_VISTA.test(clave) ? clave : null;
}

// ───────────── «Mi cuenta» ─────────────
/** La sesión del cliente va en una cookie que solo lee el servidor, una por tienda. */
export const COOKIE_DE_CLIENTE = "zoco_cliente";
export interface Cliente { email: string; firstName: string | null; lastName: string | null; phone: string | null; hasPassword: boolean }
export interface PedidoEnCuenta { number: number; name: string; placedAt: string; status: string; paymentStatus: string; fulfillmentStatus: string; total: string; currency: string; units: number }
export interface DescargaEnCuenta { id: string; title: string; fileName: string; order: string; downloads: number; downloadLimit: number | null; expiresAt: string | null; status: "active" | "expired" | "used_up" | "revoked" }
export async function claveDeCliente(tiendaId: string): Promise<string | null> {
  const valor = (await cookies()).get(`${COOKIE_DE_CLIENTE}_${tiendaId.replaceAll("-", "")}`)?.value ?? null;
  return valor && /^[A-Za-z0-9_-]{43}$/.test(valor) ? valor : null;
}
export async function guardarCliente(tiendaId: string, token: string | null, caduca?: string): Promise<void> {
  const nombre = `${COOKIE_DE_CLIENTE}_${tiendaId.replaceAll("-", "")}`, jar = await cookies();
  if (!token) { jar.delete(nombre); return; }
  const segura = (await headers()).get("x-forwarded-proto") === "https" || process.env.ZOCO_URL_TIENDA?.startsWith("https://") === true;
  const segundos = caduca ? Math.max(60, Math.floor((new Date(caduca).getTime() - Date.now()) / 1000)) : 30 * 86_400;
  jar.set(nombre, token, { httpOnly: true, sameSite: "lax", secure: segura, path: "/", maxAge: segundos });
}

// ───────────── La cesta de quien mira ─────────────
/** La cesta va en una cookie que solo lee el servidor, una por tienda. */
export const COOKIE_DE_CESTA = "zoco_cesta";
export async function claveDeCesta(tiendaId: string): Promise<string | null> {
  const valor = (await cookies()).get(`${COOKIE_DE_CESTA}_${tiendaId.replaceAll("-", "")}`)?.value ?? null;
  return valor && /^[A-Za-z0-9_-]{43}$/.test(valor) ? valor : null;
}
export async function guardarCesta(tiendaId: string, clave: string | null): Promise<void> {
  const nombre = `${COOKIE_DE_CESTA}_${tiendaId.replaceAll("-", "")}`, jar = await cookies();
  if (!clave) { jar.delete(nombre); return; }
  const segura = (await headers()).get("x-forwarded-proto") === "https" || process.env.ZOCO_URL_TIENDA?.startsWith("https://") === true;
  jar.set(nombre, clave, { httpOnly: true, sameSite: "lax", secure: segura, path: "/", maxAge: 30 * 86_400 });
}
export const leerCesta = cache(async (tiendaId: string): Promise<Cesta | null> => {
  const clave = await claveDeCesta(tiendaId);
  if (!clave) return null;
  const r = await pedir<Cesta>("GET", `/storefront/${tiendaId}/carts/${clave}`);
  return r.ok ? r.datos : null;
});

/** Un enlace de un menú propio: o una dirección de la tienda («/coleccion/bolsos») o una de fuera, siempre con https. */
export interface EnlaceDeMenu { label: string; kind: "page" | "product" | "category" | "url"; path: string | null; url: string | null }
