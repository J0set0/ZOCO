// ZOCO · Stripe: quien compra paga en la página de pago de Stripe (Checkout) y Stripe avisa del resultado con un aviso firmado.
// Hecho según la documentación pública de Stripe. Probado contra un Stripe de mentira, no contra Stripe de verdad.
import { createHmac } from "node:crypto";
import { firmaMala, llamar, mismaFirma, proveedorDice, type Claves, type Pasarela, type Resultado, type Suceso } from "./pasarelas.js";

const NOMBRE = "Stripe";
/** Margen para la hora del aviso: uno más viejo se descarta (así no se puede reenviar uno copiado). */
const MARGEN_DEL_AVISO = 300;

/** Stripe recibe los datos como un formulario, con los objetos escritos así: line_items[0][price_data][currency]. */
function formulario(datos: Record<string, string | number | undefined>): string {
  const f = new URLSearchParams();
  for (const [k, v] of Object.entries(datos)) if (v !== undefined) f.append(k, String(v));
  return f.toString();
}
/** Lo que dice Stripe cuando no acepta algo, contado en español. */
function motivo(datos: Record<string, unknown>, status: number): string {
  const e = (datos.error ?? {}) as { code?: string; type?: string };
  if (status === 401) return "La clave secreta no es válida o está revocada. Cópiala otra vez desde el panel de Stripe.";
  if (status === 403) return "La clave no tiene permiso para esto. Usa la clave secreta, o una restringida con permiso de escritura en Checkout y reembolsos.";
  const conocidos: Record<string, string> = {
    charge_already_refunded: "Ese cobro ya está devuelto entero en Stripe.",
    amount_too_large: "Es más de lo que queda por devolver de ese cobro.",
    amount_too_small: "El importe es demasiado pequeño para Stripe (el mínimo suele ser 0,50 €).",
    resource_missing: "Stripe no encuentra ese cobro. Puede que se hiciera con otra cuenta de Stripe.",
    currency_not_supported: "Tu cuenta de Stripe no admite la moneda de la tienda.",
  };
  return (e.code && conocidos[e.code]) || `Stripe ha respondido con el código «${e.code ?? e.type ?? status}». Revisa tu cuenta de Stripe.`;
}

export const stripe = (base: string): Pasarela => {
  const pedir = async (c: Claves, metodo: string, ruta: string, cuerpo?: Record<string, string | number | undefined>, clave?: string) => {
    const cabeceras: Record<string, string> = { authorization: `Bearer ${c.secretKey}`, "stripe-version": "2024-06-20" };
    if (cuerpo) cabeceras["content-type"] = "application/x-www-form-urlencoded";
    if (clave) cabeceras["idempotency-key"] = clave;
    const r = await llamar(NOMBRE, base + ruta, { metodo, cabeceras, cuerpo: cuerpo ? formulario(cuerpo) : undefined });
    if (r.status >= 400) throw proveedorDice(NOMBRE, motivo(r.datos, r.status));
    return r.datos;
  };
  /** Cómo ha quedado una sesión de pago de Stripe. */
  const deSesion = (s: Record<string, unknown>): Resultado => {
    const intento = typeof s.payment_intent === "string" ? s.payment_intent : ((s.payment_intent ?? {}) as { id?: string }).id;
    const importe = typeof s.amount_total === "number" ? s.amount_total : undefined;
    if (s.status === "expired") return { estado: "cancelado", motivo: "La página de pago caducó sin pagar" };
    if (s.status === "complete" && s.payment_status === "paid") return { estado: "cobrado", referencia: intento, importe };
    if (s.status === "complete" && s.payment_status === "no_payment_required") return { estado: "cobrado", referencia: intento, importe };
    return { estado: "pendiente", referencia: intento };
  };
  const consultar = async (c: Claves, referencia: string): Promise<Resultado> => {
    if (referencia.startsWith("cs_")) return deSesion(await pedir(c, "GET", `/v1/checkout/sessions/${encodeURIComponent(referencia)}`));
    const p = await pedir(c, "GET", `/v1/payment_intents/${encodeURIComponent(referencia)}`);
    if (p.status === "succeeded") return { estado: "cobrado", referencia, importe: typeof p.amount_received === "number" ? p.amount_received : undefined };
    if (p.status === "canceled") return { estado: "cancelado", referencia };
    return { estado: "pendiente", referencia };
  };
  return {
    nombre: NOMBRE,
    paraQuienCompra: "Tarjeta",
    monedas: null,
    avisoEnSuPanel: true,
    campos: [
      { clave: "secretKey", etiqueta: "Clave secreta", ayuda: "En Stripe: Desarrolladores › Claves de API. Empieza por sk_test_ (pruebas) o sk_live_ (cobros de verdad).", secreto: true,
        patron: /^(sk|rk)_(test|live)_[A-Za-z0-9]{10,200}$/, mensaje: "Tiene que empezar por sk_test_, sk_live_, rk_test_ o rk_live_" },
      { clave: "webhookSecret", etiqueta: "Secreto de firma de los avisos", ayuda: "Sale al dar de alta la dirección de avisos en Stripe (Desarrolladores › Webhooks). Empieza por whsec_.", secreto: true,
        patron: /^whsec_[A-Za-z0-9+/=]{10,200}$/, mensaje: "Tiene que empezar por whsec_" },
    ],
    enPruebas: (c) => /_test_/.test(c.secretKey ?? ""),
    async probar(c) {
      await pedir(c, "GET", "/v1/balance");
      return "Stripe acepta la clave secreta. El secreto de los avisos se comprobará con el primer aviso que llegue.";
    },
    async empezar(c, d) {
      const s = await pedir(c, "POST", "/v1/checkout/sessions", {
        mode: "payment",
        locale: "es",
        client_reference_id: d.pagoId,
        customer_email: d.correo,
        "metadata[zoco_pago]": d.pagoId,
        "payment_intent_data[metadata][zoco_pago]": d.pagoId,
        "payment_intent_data[description]": `Pedido ${d.pedido} · ${d.tienda}`,
        "line_items[0][quantity]": 1,
        "line_items[0][price_data][currency]": d.moneda.toLowerCase(),
        "line_items[0][price_data][unit_amount]": d.importe,
        "line_items[0][price_data][product_data][name]": `Pedido ${d.pedido} · ${d.tienda}`.slice(0, 250),
        success_url: d.vuelta,
        cancel_url: d.cancelada,
        // La página de pago caduca en una hora (lo mínimo que deja Stripe es media): luego se puede pedir otra.
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      }, d.pagoId);
      if (typeof s.url !== "string" || typeof s.id !== "string") throw proveedorDice(NOMBRE, "Stripe no ha dado la página de pago.");
      return { tipo: "redirigir", url: s.url, referencia: s.id };
    },
    consultar,
    async anular(c, referencia) {
      if (!referencia.startsWith("cs_")) return consultar(c, referencia);
      const s = await pedir(c, "GET", `/v1/checkout/sessions/${encodeURIComponent(referencia)}`);
      if (s.status !== "open") return deSesion(s);
      // Si justo se ha pagado mientras tanto, Stripe no deja anularla: se mira otra vez cómo ha quedado.
      try { return deSesion(await pedir(c, "POST", `/v1/checkout/sessions/${encodeURIComponent(referencia)}/expire`, {})); }
      catch { return deSesion(await pedir(c, "GET", `/v1/checkout/sessions/${encodeURIComponent(referencia)}`)); }
    },
    leerAviso(c, cuerpo, cabeceras, ahora = Date.now()) {
      const firma = cabeceras["stripe-signature"] ?? "";
      const partes = firma.split(",").map((p) => p.split("=")) as [string, string][];
      const t = partes.find(([k]) => k === "t")?.[1];
      const firmas = partes.filter(([k]) => k === "v1").map(([, v]) => v);
      if (!t || !/^\d+$/.test(t) || !firmas.length || !c.webhookSecret) throw firmaMala();
      const esperada = createHmac("sha256", c.webhookSecret).update(`${t}.`).update(cuerpo).digest("hex");
      if (!firmas.some((f) => mismaFirma(f, esperada))) throw firmaMala();
      if (Math.abs(Math.floor(ahora / 1000) - Number(t)) > MARGEN_DEL_AVISO) throw firmaMala();
      let suceso: { id?: string; type?: string; data?: { object?: Record<string, unknown> } };
      try { suceso = JSON.parse(cuerpo.toString("utf8")); } catch { throw firmaMala(); }
      if (typeof suceso.id !== "string" || typeof suceso.type !== "string") throw firmaMala();
      const o = suceso.data?.object ?? {};
      const pagoId = typeof o.client_reference_id === "string" ? o.client_reference_id : undefined;
      const referencia = typeof o.id === "string" ? o.id : undefined;
      const base = { id: suceso.id, tipo: suceso.type, pagoId, referencia } satisfies Omit<Suceso, "resultado">;
      switch (suceso.type) {
        case "checkout.session.completed":
        case "checkout.session.async_payment_succeeded":
          return [{ ...base, resultado: deSesion({ ...o, status: "complete", payment_status: suceso.type === "checkout.session.async_payment_succeeded" ? "paid" : o.payment_status }) }];
        case "checkout.session.async_payment_failed":
          return [{ ...base, resultado: { estado: "fallido", motivo: "El banco no ha confirmado el pago" } }];
        case "checkout.session.expired":
          return [{ ...base, resultado: { estado: "cancelado", motivo: "La página de pago caducó sin pagar" } }];
        default:
          return [{ ...base, resultado: null }];
      }
    },
    async devolver(c, d) {
      const r = await pedir(c, "POST", "/v1/refunds", { payment_intent: d.referencia, amount: d.importe, "metadata[zoco]": d.clave }, d.clave);
      if (r.status === "failed" || r.status === "canceled") throw proveedorDice(NOMBRE, "Stripe no ha podido hacer la devolución. Revisa el cobro en tu panel de Stripe.");
      return { referencia: String(r.id) };
    },
  };
};
