// ZOCO · GoCardless, «Pago desde tu banco» (Instant Bank Pay): quien compra elige su banco en la página de GoCardless y autoriza
// la transferencia desde su banca. GoCardless avisa con mensajes firmados: primero que el pago se ha pedido y luego que ha llegado.
// Hecho según la documentación pública de GoCardless (Billing Requests). Probado contra un GoCardless de mentira, no contra el de verdad.
import { createHmac } from "node:crypto";
import { firmaMala, llamar, mismaFirma, proveedorDice, type Claves, type Pasarela, type Resultado, type Suceso } from "./pasarelas.js";

const NOMBRE = "GoCardless";
/** Países donde GoCardless documenta hoy el pago desde el banco en euros. La tienda puede cambiarlos cuando GoCardless abra otros. */
export const PAISES_DE_GOCARDLESS = ["DE", "FR", "IE"];

function motivo(datos: Record<string, unknown>, status: number): string {
  const e = (datos.error ?? {}) as { type?: string; errors?: { reason?: string }[] };
  if (status === 401) return "El token de acceso no es válido o está revocado. Cópialo otra vez desde el panel de GoCardless.";
  if (status === 403) return "El token no tiene permiso para esto. Hace falta un token con acceso de lectura y escritura.";
  const razon = e.errors?.[0]?.reason;
  const conocidos: Record<string, string> = {
    refund_payment_invalid_state: "Ese cobro todavía no se puede devolver en GoCardless (aún no ha llegado del todo).",
    total_amount_confirmation_invalid: "Lo devuelto no cuadra con GoCardless. Revisa el cobro en su panel.",
    number_of_refunds_exceeded: "GoCardless no deja hacer más devoluciones de ese cobro.",
    available_refund_amount_insufficient: "No hay saldo suficiente en GoCardless para hacer la devolución.",
    refunds_not_enabled: "Tu cuenta de GoCardless no tiene activadas las devoluciones. Pídeselo a GoCardless.",
  };
  return (razon && conocidos[razon]) || `GoCardless ha respondido «${razon ?? e.type ?? status}». Revisa tu cuenta de GoCardless.`;
}
const deCobro = (p: Record<string, unknown>, referencia: string): Resultado => {
  const importe = typeof p.amount === "number" ? p.amount : undefined;
  if (p.status === "confirmed" || p.status === "paid_out") return { estado: "cobrado", referencia, importe };
  if (p.status === "failed" || p.status === "charged_back") return { estado: "fallido", referencia, motivo: "El banco no ha hecho la transferencia" };
  if (p.status === "cancelled" || p.status === "customer_approval_denied") return { estado: "cancelado", referencia };
  return { estado: "pendiente", referencia };
};

export const gocardless = (base: { pruebas: string; real: string }): Pasarela => {
  const pedir = async (c: Claves, metodo: string, ruta: string, cuerpo?: unknown, clave?: string) => {
    const cabeceras: Record<string, string> = { authorization: `Bearer ${c.accessToken}`, "gocardless-version": "2015-07-06", accept: "application/json" };
    if (cuerpo !== undefined) cabeceras["content-type"] = "application/json";
    if (clave) cabeceras["idempotency-key"] = clave;
    const r = await llamar(NOMBRE, (c.accessToken?.startsWith("live_") ? base.real : base.pruebas) + ruta, { metodo, cabeceras, cuerpo: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
    if (r.status >= 400) throw proveedorDice(NOMBRE, motivo(r.datos, r.status));
    return r.datos;
  };
  const consultar = async (c: Claves, referencia: string): Promise<Resultado> => {
    if (referencia.startsWith("PM")) return deCobro(((await pedir(c, "GET", `/payments/${encodeURIComponent(referencia)}`)).payments ?? {}) as Record<string, unknown>, referencia);
    const br = ((await pedir(c, "GET", `/billing_requests/${encodeURIComponent(referencia)}`)).billing_requests ?? {}) as { status?: string; links?: { payment_request_payment?: string } };
    if (br.status === "fulfilled" && br.links?.payment_request_payment) return consultar(c, br.links.payment_request_payment);
    if (br.status === "cancelled" || br.status === "failed") return { estado: br.status === "failed" ? "fallido" : "cancelado", referencia };
    return { estado: "pendiente", referencia };
  };
  return {
    nombre: NOMBRE,
    paraQuienCompra: "Pago desde tu banco",
    monedas: ["EUR", "GBP"],
    avisoEnSuPanel: true,
    campos: [
      { clave: "accessToken", etiqueta: "Token de acceso", ayuda: "En GoCardless: Desarrolladores › Crear › Token de acceso, con lectura y escritura. Empieza por sandbox_ (pruebas) o live_.", secreto: true,
        patron: /^(sandbox|live)_[A-Za-z0-9_-]{10,300}$/, mensaje: "Tiene que empezar por sandbox_ o live_" },
      { clave: "webhookSecret", etiqueta: "Secreto de los avisos", ayuda: "El que escribes al dar de alta la dirección de avisos en GoCardless (Desarrolladores › Webhooks).", secreto: true,
        patron: /^[\x21-\x7e]{8,200}$/, mensaje: "Entre 8 y 200 caracteres, sin espacios" },
    ],
    enPruebas: (c) => !(c.accessToken ?? "").startsWith("live_"),
    async probar(c) {
      await pedir(c, "GET", "/creditors?limit=1");
      return "GoCardless acepta el token de acceso. El secreto de los avisos se comprobará con el primer aviso que llegue.";
    },
    async empezar(c, d) {
      const br = ((await pedir(c, "POST", "/billing_requests", {
        billing_requests: { payment_request: { description: `Pedido ${d.pedido} · ${d.tienda}`.slice(0, 140), amount: d.importe, currency: d.moneda }, metadata: { zoco_pago: d.pagoId } },
      }, d.pagoId)).billing_requests ?? {}) as { id?: string };
      if (!br.id) throw proveedorDice(NOMBRE, "GoCardless no ha creado la petición de pago.");
      const flujo = ((await pedir(c, "POST", "/billing_request_flows", {
        billing_request_flows: { redirect_uri: d.vuelta, exit_uri: d.cancelada, links: { billing_request: br.id }, prefilled_customer: { email: d.correo } },
      })).billing_request_flows ?? {}) as { authorisation_url?: string };
      if (!flujo.authorisation_url) throw proveedorDice(NOMBRE, "GoCardless no ha dado la página de pago.");
      return { tipo: "redirigir", url: flujo.authorisation_url, referencia: br.id };
    },
    consultar,
    async anular(c, referencia) {
      if (referencia.startsWith("PM")) return consultar(c, referencia);
      try {
        const br = ((await pedir(c, "POST", `/billing_requests/${encodeURIComponent(referencia)}/actions/cancel`, { data: { metadata: {} } })).billing_requests ?? {}) as { status?: string };
        if (br.status === "cancelled") return { estado: "cancelado", referencia };
      } catch { /* ya pagada o ya cerrada: se mira cómo ha quedado */ }
      return consultar(c, referencia);
    },
    leerAviso(c, cuerpo, cabeceras) {
      const firma = cabeceras["webhook-signature"] ?? "";
      if (!c.webhookSecret || !/^[0-9a-f]{64}$/.test(firma)) throw firmaMala();
      if (!mismaFirma(firma, createHmac("sha256", c.webhookSecret).update(cuerpo).digest("hex"))) throw firmaMala();
      let datos: { events?: { id?: string; action?: string; resource_type?: string; links?: Record<string, string>; details?: { description?: string } }[] };
      try { datos = JSON.parse(cuerpo.toString("utf8")); } catch { throw firmaMala(); }
      if (!Array.isArray(datos.events)) throw firmaMala();
      return datos.events.filter((e) => typeof e.id === "string").map((e): Suceso => {
        const tipo = `${e.resource_type}.${e.action}`, l = e.links ?? {};
        if (e.resource_type === "billing_requests") {
          const referencia = l.billing_request;
          // La petición se ha completado: el cobro está pedido al banco y desde ahora se le conoce por su número (PM…).
          if (e.action === "fulfilled") return { id: e.id!, tipo, referencia, resultado: { estado: "pendiente", referencia: l.payment_request_payment } };
          if (e.action === "cancelled") return { id: e.id!, tipo, referencia, resultado: { estado: "cancelado", motivo: "Se canceló en la página de GoCardless" } };
          if (e.action === "failed") return { id: e.id!, tipo, referencia, resultado: { estado: "fallido", motivo: e.details?.description ? "El banco no ha autorizado el pago" : undefined } };
          return { id: e.id!, tipo, referencia, resultado: null };
        }
        if (e.resource_type === "payments") {
          const referencia = l.payment;
          if (e.action === "confirmed" || e.action === "paid_out") return { id: e.id!, tipo, referencia, resultado: { estado: "cobrado", referencia } };
          if (e.action === "failed" || e.action === "cancelled") return { id: e.id!, tipo, referencia, resultado: { estado: e.action === "failed" ? "fallido" : "cancelado", referencia, motivo: "El banco no ha hecho la transferencia" } };
          return { id: e.id!, tipo, referencia, resultado: null };
        }
        return { id: e.id!, tipo, resultado: null };
      });
    },
    async devolver(c, d) {
      const r = ((await pedir(c, "POST", "/refunds", {
        refunds: { amount: d.importe, total_amount_confirmation: d.yaDevuelto + d.importe, links: { payment: d.referencia }, metadata: { zoco: d.clave.slice(0, 50) } },
      }, d.clave)).refunds ?? {}) as { id?: string };
      return { referencia: String(r.id ?? "") };
    },
  };
};
