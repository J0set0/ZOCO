"use server";
// Lo que hace quien compra: añadir a la cesta, cambiarla, ver los envíos de su país y hacer el pedido.
// Todo pasa por aquí (el servidor de la tienda) y de aquí a la API: el navegador nunca ve la clave de su cesta.
import { revalidatePath } from "next/cache";
import { baseDe } from "../../lib/base";
import { redirect } from "next/navigation";
import { claveDeCesta, ES_UUID, guardarCesta, pedir, uDe, type Cesta, type FormaDeEnvio, type Pedido, type Problema } from "../../lib/api";

const ruta = (tiendaId: string, resto = "") => `/storefront/${tiendaId}${resto}`;
const unidades = (valor: FormDataEntryValue | null) => { const n = Number(valor); return Number.isInteger(n) && n >= 1 && n <= 99 ? n : null; };

/** La cesta de quien mira; si no tiene, o la suya ya no vale (pagada o caducada), se le abre una nueva. */
async function cestaAbierta(tiendaId: string, nueva = false): Promise<string | null> {
  const ya = nueva ? null : await claveDeCesta(tiendaId);
  if (ya) return ya;
  const r = await pedir<Cesta>("POST", ruta(tiendaId, "/carts"));
  if (!r.ok || !r.datos.token) return null;
  await guardarCesta(tiendaId, r.datos.token);
  return r.datos.token;
}

export interface EstadoDeAnadir { ok: boolean; mensaje: string; vez: number }
export async function anadirALaCesta(tiendaId: string, antes: EstadoDeAnadir, datos: FormData): Promise<EstadoDeAnadir> {
  const variante = String(datos.get("variante") ?? ""), cantidad = unidades(datos.get("cantidad") ?? "1");
  const vez = antes.vez + 1, u = await uDe(tiendaId);
  if (!ES_UUID.test(tiendaId) || !ES_UUID.test(variante) || !cantidad) return { ok: false, mensaje: u("Elige una opción antes de añadirlo."), vez };
  let clave = await cestaAbierta(tiendaId);
  if (!clave) return { ok: false, mensaje: u("Ahora mismo no se puede añadir nada. Inténtalo dentro de un momento."), vez };
  let r = await pedir<Cesta>("POST", ruta(tiendaId, `/carts/${clave}/items`), { variantId: variante, quantity: cantidad });
  if (!r.ok && (r.problema.status === 404 || r.problema.status === 409)) {
    clave = await cestaAbierta(tiendaId, true); // la que tenía ya no vale: se empieza otra
    r = clave ? await pedir<Cesta>("POST", ruta(tiendaId, `/carts/${clave}/items`), { variantId: variante, quantity: cantidad }) : r;
  }
  if (!r.ok) return { ok: false, mensaje: r.problema.errors?.[0]?.message ?? r.problema.title, vez };
  revalidatePath(`/${tiendaId}`, "layout");
  return { ok: true, mensaje: cantidad === 1 ? u("Añadido a tu cesta.") : u("Añadidas {n} a tu cesta.", { n: cantidad }), vez };
}

export async function cambiarCantidad(tiendaId: string, datos: FormData): Promise<void> {
  const clave = await claveDeCesta(tiendaId), linea = String(datos.get("linea") ?? ""), cantidad = unidades(datos.get("cantidad"));
  if (!clave || !ES_UUID.test(linea)) return;
  if (cantidad === null) await pedir("DELETE", ruta(tiendaId, `/carts/${clave}/items/${linea}`));
  else await pedir("PATCH", ruta(tiendaId, `/carts/${clave}/items/${linea}`), { quantity: cantidad });
  revalidatePath(`/${tiendaId}`, "layout");
}

export async function quitarDeLaCesta(tiendaId: string, datos: FormData): Promise<void> {
  const clave = await claveDeCesta(tiendaId), linea = String(datos.get("linea") ?? "");
  if (!clave || !ES_UUID.test(linea)) return;
  await pedir("DELETE", ruta(tiendaId, `/carts/${clave}/items/${linea}`));
  revalidatePath(`/${tiendaId}`, "layout");
}

export interface EstadoDeCupon { mensaje: string | null; vez: number }
/** Poner un cupón en la cesta. Si no vale, se dice por qué; si vale, la cesta se vuelve a pintar con el descuento. */
export async function ponerCupon(tiendaId: string, antes: EstadoDeCupon, datos: FormData): Promise<EstadoDeCupon> {
  const vez = antes.vez + 1, codigo = String(datos.get("codigo") ?? "").trim(), u = await uDe(tiendaId);
  if (!codigo) return { mensaje: u("Escribe el código."), vez };
  const clave = await claveDeCesta(tiendaId);
  if (!clave) return { mensaje: u("Tu cesta está vacía."), vez };
  const r = await pedir<Cesta>("POST", ruta(tiendaId, `/carts/${clave}/coupon`), { code: codigo.slice(0, 40) });
  if (!r.ok) return { mensaje: r.problema.status === 429 ? u("Demasiados intentos. Espera unos minutos y vuelve a probar.") : r.problema.errors?.[0]?.message ?? r.problema.title, vez };
  revalidatePath(`/${tiendaId}`, "layout");
  return { mensaje: null, vez };
}

/** Usar una tarjeta regalo en la cesta. Si no vale, se dice por qué; si vale, la cesta se vuelve a pintar con lo que paga. */
export async function ponerTarjeta(tiendaId: string, antes: EstadoDeCupon, datos: FormData): Promise<EstadoDeCupon> {
  const vez = antes.vez + 1, codigo = String(datos.get("codigo") ?? "").trim(), u = await uDe(tiendaId);
  if (!codigo) return { mensaje: u("Escribe el código de la tarjeta."), vez };
  const clave = await claveDeCesta(tiendaId);
  if (!clave) return { mensaje: u("Tu cesta está vacía."), vez };
  const r = await pedir<Cesta>("POST", ruta(tiendaId, `/carts/${clave}/gift-card`), { code: codigo.slice(0, 40) });
  if (!r.ok) return { mensaje: r.problema.status === 429 ? u("Demasiados intentos. Espera unos minutos y vuelve a probar.") : r.problema.errors?.[0]?.message ?? r.problema.title, vez };
  revalidatePath(`/${tiendaId}`, "layout");
  return { mensaje: null, vez };
}

export async function quitarTarjeta(tiendaId: string): Promise<void> {
  const clave = await claveDeCesta(tiendaId);
  if (!clave) return;
  await pedir("DELETE", ruta(tiendaId, `/carts/${clave}/gift-card`));
  revalidatePath(`/${tiendaId}`, "layout");
}

export async function quitarCupon(tiendaId: string): Promise<void> {
  const clave = await claveDeCesta(tiendaId);
  if (!clave) return;
  await pedir("DELETE", ruta(tiendaId, `/carts/${clave}/coupon`));
  revalidatePath(`/${tiendaId}`, "layout");
}

export async function formasDeEnvio(tiendaId: string, pais: string): Promise<FormaDeEnvio[]> {
  const clave = await claveDeCesta(tiendaId);
  if (!clave || !/^[A-Z]{2}$/.test(pais)) return [];
  const r = await pedir<{ data: FormaDeEnvio[] }>("GET", ruta(tiendaId, `/carts/${clave}/shipping-options?country=${pais}`));
  return r.ok ? r.datos.data : [];
}

/** Lo que hace falta para mandar a quien compra a la página de su banco (Redsys pide un formulario firmado, no un enlace). */
export interface FormularioDePago { action: string; fields: Record<string, string> }
export interface EstadoDePago { problema: Problema | null; totalNuevo: string | null; vez: number }
type IrAPagar = { type: "redirect"; url: string } | { type: "form"; action: string; fields: Record<string, string> } | { type: "paid" };
const campo = (d: FormData, n: string) => String(d.get(n) ?? "").trim();
const oNulo = (d: FormData, n: string) => campo(d, n) || null;

export async function hacerPedido(tiendaId: string, antes: EstadoDePago, d: FormData): Promise<EstadoDePago> {
  const vez = antes.vez + 1, u = await uDe(tiendaId);
  const clave = await claveDeCesta(tiendaId);
  if (!clave) return { problema: { status: 409, title: u("Tu cesta está vacía"), detail: u("Añade algún producto antes de hacer el pedido.") }, totalNuevo: null, vez };
  const seEnvia = d.get("seEnvia") === "si", empresa = d.get("empresa") === "si";
  const direccion = {
    name: campo(d, "nombre"), company: empresa ? oNulo(d, "razon") : null, taxId: empresa ? oNulo(d, "nif") : null,
    line1: campo(d, "direccion"), line2: oNulo(d, "direccion2"), city: campo(d, "ciudad"), region: oNulo(d, "provincia"),
    postalCode: campo(d, "postal"), country: campo(d, "pais"), phone: oNulo(d, "telefono"),
  };
  const cuerpo = {
    // Sin forma de pago solo se manda cuando una tarjeta regalo lo paga todo (lo decide la API con el total ya calculado).
    email: campo(d, "correo"), phone: oNulo(d, "telefono"), ...(campo(d, "pago") ? { paymentMethodId: campo(d, "pago") } : {}), customerNote: oNulo(d, "nota"), acceptsMarketing: d.get("novedades") === "si",
    ...(seEnvia ? { shippingAddress: direccion, shippingMethodId: campo(d, "envio") || undefined } : empresa ? { billingAddress: direccion } : {}),
    ...(campo(d, "total") ? { expectedTotal: campo(d, "total") } : {}),
    ...(campo(d, "falta") ? { expectedDue: campo(d, "falta") } : {}),
    ...(campo(d, "paisBanco") ? { payerCountry: campo(d, "paisBanco") } : {}),
  };
  const r = await pedir<{ orderToken: string; order: Pedido }>("POST", ruta(tiendaId, `/carts/${clave}/checkout`), cuerpo, { "idempotency-key": campo(d, "repetir") || crypto.randomUUID() });
  if (!r.ok) {
    // Si lo que ha cambiado es el saldo de la tarjeta regalo, la cesta se vuelve a leer para enseñar lo que paga ahora.
    if (r.problema.code === "compra.total_cambiado" && r.problema.errors?.[0]?.field === "expectedDue") { revalidatePath(`/${tiendaId}`, "layout"); return { problema: r.problema, totalNuevo: null, vez }; }
    if (r.problema.code === "compra.total_cambiado") return { problema: r.problema, totalNuevo: r.problema.errors?.[0]?.message ?? null, vez };
    return { problema: r.problema, totalNuevo: null, vez };
  }
  await guardarCesta(tiendaId, null);
  revalidatePath(`/${tiendaId}`, "layout");
  const pedido = `${await baseDe(tiendaId)}/pedido/${r.datos.orderToken}`;
  // Con tarjeta o desde el banco, quien compra va directo a pagar (si la página de pago no se abre, ve su pedido y puede reintentarlo).
  redirect(r.datos.order.payment?.canPay ? `${pedido}/pagar` : `${pedido}?nuevo=1`);
}

/** De qué pedido se habla: el del enlace secreto del correo, o uno de «Mi cuenta» por su número. */
export type PedidoAPagar = { clave: string } | { numero: string };
const rutaDePago = (de: PedidoAPagar) => "clave" in de ? `/orders/${de.clave}/pay` : `/customers/me/orders/${de.numero}/pay`;
async function irAPagar(tiendaId: string, de: PedidoAPagar): Promise<IrAPagar | { type: "error"; problema: Problema }> {
  const r = await pedir<IrAPagar>("POST", ruta(tiendaId, rutaDePago(de)), {}, {}, 40);
  return r.ok ? r.datos : { type: "error", problema: r.problema };
}

export interface EstadoDeIrAPagar { mensaje: string | null; formulario: FormularioDePago | null; vez: number }
/** «Pagar ahora» desde el pedido: abre otro intento de pago (el anterior se cierra) y manda a quien compra a la página del proveedor. */
export async function pagarPedido(tiendaId: string, de: PedidoAPagar, antes: EstadoDeIrAPagar): Promise<EstadoDeIrAPagar> {
  const vez = antes.vez + 1, u = await uDe(tiendaId);
  if ("clave" in de ? !/^[A-Za-z0-9_-]{43}$/.test(de.clave) : !/^\d{1,12}$/.test(de.numero)) return { mensaje: u("Ese pedido no existe."), formulario: null, vez };
  const ir = await irAPagar(tiendaId, de);
  if (ir.type === "redirect") redirect(ir.url);
  if (ir.type === "form") return { mensaje: null, formulario: { action: ir.action, fields: ir.fields }, vez };
  if (ir.type === "paid") { revalidatePath(`/${tiendaId}`, "layout"); return { mensaje: null, formulario: null, vez }; }
  const p = ir.problema;
  if (p.status === 401) return { mensaje: u("Se ha cerrado tu sesión. Vuelve a entrar en tu cuenta para pagar."), formulario: null, vez };
  return { mensaje: p.status === 429 ? u("Demasiados intentos. Espera unos minutos y vuelve a probar.") : [p.title, p.detail].filter(Boolean).join(". "), formulario: null, vez };
}
