// Proveedores de pago de mentira para las pruebas: hacen lo justo de Stripe, Redsys y GoCardless, con las formas de sus
// documentaciones públicas, y apuntan todo lo que se les pide. No cobran nada ni salen a internet.
import { createServer } from "node:http";
import { createCipheriv, createHmac } from "node:crypto";

export const CLAVE_REDSYS = "sq7HjrUOBfKmC576ILgskD5srU870gJ7"; // la clave de pruebas que publica Redsys en su guía
export const STRIPE_BUENA = "sk_test_ZocoDePruebas1234567890";
export const GOCARDLESS_BUENO = "sandbox_ZocoDePruebas1234567890";
export const SECRETO_STRIPE = "whsec_ZocoDePruebasSecreto123";
export const SECRETO_GC = "secreto-de-avisos-de-gocardless";

/** Una página de pago de mentira, para recorrer la compra con un navegador. Dice bien claro que no cobra nada. */
const pagina = (titulo, importe, acciones) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;background:#f4f4f6;color:#18182a}main{max-width:420px;margin:48px auto;background:#fff;padding:28px;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.06)}
h1{font-size:20px;margin:0 0 8px}.aviso{background:#fff4dc;padding:10px 12px;border-radius:10px;font-size:14px}.importe{font-size:32px;font-weight:600;margin:18px 0}
button,a.b{display:block;width:100%;min-height:48px;margin:10px 0 0;border:0;border-radius:10px;font:inherit;cursor:pointer;text-align:center;line-height:48px;text-decoration:none}
button{background:#18182a;color:#fff}a.b{background:#eceef2;color:#18182a}</style></head><body><main><h1>${titulo}</h1>
<p class="aviso">Simulador para las pruebas de ZOCO: no es la página del proveedor y no cobra nada.</p><p class="importe">${importe}</p>${acciones}</main></body></html>`;
const euros = (centimos) => (centimos / 100).toFixed(2).replace(".", ",") + " €";
const html = (res, texto) => { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(texto); };
/** Adónde manda el proveedor sus avisos para la tienda de una dirección de vuelta (…/<tienda>/pedido/…). */
const avisosDe = (vuelta, proveedor) => { const u = new URL(vuelta); const tienda = u.pathname.split("/")[1]; return `${u.origin}/api/v1/payments/webhooks/${proveedor}?store=${tienda}`; };
async function mandarAviso(url, cuerpo, cabeceras) {
  try { await fetch(url, { method: "POST", headers: cabeceras, body: cuerpo, signal: AbortSignal.timeout(20_000) }); } catch { /* el proveedor de verdad lo reintentaría */ }
}

/** La firma de Redsys, hecha aquí aparte (no con la de ZOCO) para comprobar la de ZOCO. */
export function firmaRedsys(clave, pedido, parametros) {
  const datos = Buffer.alloc(Math.ceil(pedido.length / 8) * 8, 0); datos.write(pedido);
  const c = createCipheriv("des-ede3-cbc", Buffer.from(clave, "base64"), Buffer.alloc(8, 0)); c.setAutoPadding(false);
  return createHmac("sha256", Buffer.concat([c.update(datos), c.final()])).update(parametros).digest("base64");
}

export async function pasarelasDeMentira(puerto = 0) {
  const s = { peticiones: [], sesiones: new Map(), intentos: new Map(), devoluciones: [], peticionesGc: new Map(), cobrosGc: new Map(), caido: false };
  let n = 0;
  const json = (res, status, datos) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(datos)); };
  const servidor = createServer(async (req, res) => {
    let cuerpo = ""; for await (const trozo of req) cuerpo += trozo;
    const url = new URL(req.url, "http://x"), ruta = url.pathname, auth = req.headers.authorization ?? "";
    s.peticiones.push({ metodo: req.method, ruta, cuerpo, cabeceras: req.headers });
    if (s.caido) return json(res, 503, {});
    // ───── Las páginas de pago, para el recorrido con navegador ─────
    let p = /^\/pagar\/(cs_test_\d+)$/.exec(ruta);
    if (p) {
      const sesion = s.sesiones.get(p[1]);
      if (!sesion) return json(res, 404, {});
      if (req.method === "GET") return html(res, pagina("Pagar con tarjeta (Stripe de pruebas)", euros(sesion.amount_total),
        `<form method="post"><button type="submit">Pagar</button></form><a class="b" href="${sesion.cancel_url}">Volver a la tienda sin pagar</a>`));
      this_.pagarStripe(sesion.id);
      const cuerpo = JSON.stringify({ id: `evt_${++n}`, type: "checkout.session.completed", data: { object: { ...sesion, clave: undefined } } });
      const t = Math.floor(Date.now() / 1000);
      await mandarAviso(avisosDe(sesion.success_url, "stripe"), cuerpo, { "content-type": "application/json", "stripe-signature": `t=${t},v1=${createHmac("sha256", SECRETO_STRIPE).update(`${t}.${cuerpo}`).digest("hex")}` });
      res.writeHead(303, { location: sesion.success_url }); return res.end();
    }
    if (ruta === "/sis/realizarPago" && req.method === "POST") {
      const f = new URLSearchParams(cuerpo), p2 = JSON.parse(Buffer.from(f.get("Ds_MerchantParameters"), "base64").toString());
      if (f.get("Ds_Signature") !== firmaRedsys(CLAVE_REDSYS, p2.DS_MERCHANT_ORDER, f.get("Ds_MerchantParameters"))) return html(res, pagina("Error en la firma", "", "<p>La firma no es válida (SIS0042).</p>"));
      const campos = [...f].map(([k, v]) => `<input type="hidden" name="${k}" value="${v}">`).join("");
      return html(res, pagina("Pagar con tarjeta (Redsys de pruebas)", euros(Number(p2.DS_MERCHANT_AMOUNT)),
        `<form method="post" action="/sis/pagar">${campos}<button type="submit">Pagar</button></form><a class="b" href="${p2.DS_MERCHANT_URLKO}">Cancelar y volver a la tienda</a>`));
    }
    if (ruta === "/sis/pagar" && req.method === "POST") {
      const f = new URLSearchParams(cuerpo), p2 = JSON.parse(Buffer.from(f.get("Ds_MerchantParameters"), "base64").toString());
      const vuelta = Buffer.from(JSON.stringify({ Ds_Date: "01%2F12%2F2026", Ds_Hour: "12%3A00", Ds_Amount: p2.DS_MERCHANT_AMOUNT, Ds_Currency: p2.DS_MERCHANT_CURRENCY, Ds_Order: p2.DS_MERCHANT_ORDER,
        Ds_MerchantCode: p2.DS_MERCHANT_MERCHANTCODE, Ds_Terminal: p2.DS_MERCHANT_TERMINAL, Ds_Response: "0000", Ds_TransactionType: "0", Ds_SecurePayment: "1", Ds_MerchantData: p2.DS_MERCHANT_MERCHANTDATA,
        Ds_Card_Brand: "1", Ds_AuthorisationCode: String(100000 + ++n) })).toString("base64");
      await mandarAviso(p2.DS_MERCHANT_MERCHANTURL, new URLSearchParams({ Ds_SignatureVersion: "HMAC_SHA256_V1", Ds_MerchantParameters: vuelta,
        Ds_Signature: firmaRedsys(CLAVE_REDSYS, p2.DS_MERCHANT_ORDER, vuelta).replace(/\+/g, "-").replace(/\//g, "_") }).toString(), { "content-type": "application/x-www-form-urlencoded" });
      res.writeHead(303, { location: p2.DS_MERCHANT_URLOK }); return res.end();
    }
    p = /^\/flujo\/(BRQ\d+)$/.exec(ruta);
    if (p) {
      const br = s.peticionesGc.get(p[1]);
      if (!br) return json(res, 404, {});
      if (req.method === "GET") return html(res, pagina("Pagar desde tu banco (GoCardless de pruebas)", euros(br.payment_request.amount),
        `<form method="post"><button type="submit">Autorizar el pago</button></form><a class="b" href="${br.salida}">Volver a la tienda sin pagar</a>`));
      const pm = this_.pagarGoCardless(br.id);
      const eventos = JSON.stringify({ events: [{ id: `EV${++n}`, resource_type: "billing_requests", action: "fulfilled", links: { billing_request: br.id, payment_request_payment: pm } },
        { id: `EV${++n}`, resource_type: "payments", action: "confirmed", links: { payment: pm } }] });
      await mandarAviso(avisosDe(br.vuelta, "gocardless"), eventos, { "content-type": "application/json", "webhook-signature": createHmac("sha256", SECRETO_GC).update(eventos).digest("hex") });
      res.writeHead(303, { location: br.vuelta }); return res.end();
    }
    // ───── Stripe ─────
    if (ruta.startsWith("/v1/")) {
      if (auth !== `Bearer ${STRIPE_BUENA}`) return json(res, 401, { error: { type: "invalid_request_error", message: "Invalid API Key" } });
      const f = new URLSearchParams(cuerpo);
      if (req.method === "GET" && ruta === "/v1/balance") return json(res, 200, { object: "balance" });
      if (req.method === "POST" && ruta === "/v1/checkout/sessions") {
        const clave = req.headers["idempotency-key"];
        const ya = [...s.sesiones.values()].find((x) => x.clave === clave);
        if (ya) return json(res, 200, ya);
        const id = `cs_test_${++n}`;
        const sesion = { id, object: "checkout.session", url: `http://${req.headers.host}/pagar/${id}`, status: "open", payment_status: "unpaid", payment_intent: null, clave,
          client_reference_id: f.get("client_reference_id"), amount_total: Number(f.get("line_items[0][price_data][unit_amount]")), currency: f.get("line_items[0][price_data][currency]"),
          success_url: f.get("success_url"), cancel_url: f.get("cancel_url"), customer_email: f.get("customer_email"), metadata: { zoco_pago: f.get("metadata[zoco_pago]") } };
        s.sesiones.set(id, sesion);
        return json(res, 200, sesion);
      }
      let m = /^\/v1\/checkout\/sessions\/([^/]+)(\/expire)?$/.exec(ruta);
      if (m) {
        const sesion = s.sesiones.get(m[1]);
        if (!sesion) return json(res, 404, { error: { code: "resource_missing" } });
        if (m[2]) { if (sesion.status !== "open") return json(res, 400, { error: { code: "checkout_session_not_open" } }); sesion.status = "expired"; }
        return json(res, 200, sesion);
      }
      if (req.method === "POST" && ruta === "/v1/refunds") {
        const intento = f.get("payment_intent"), clave = req.headers["idempotency-key"];
        const ya = s.devoluciones.find((d) => d.clave === clave && d.proveedor === "stripe");
        if (ya) return json(res, 200, ya.respuesta);
        if (!s.intentos.has(intento)) return json(res, 404, { error: { code: "resource_missing" } });
        const respuesta = { id: `re_${++n}`, status: "succeeded", amount: Number(f.get("amount")) };
        s.devoluciones.push({ proveedor: "stripe", referencia: intento, importe: Number(f.get("amount")), clave, respuesta });
        return json(res, 200, respuesta);
      }
      return json(res, 404, { error: { code: "resource_missing" } });
    }
    // ───── Redsys (solo su servicio REST de devoluciones; el pago es un formulario que el navegador manda a Redsys) ─────
    if (ruta === "/sis/rest/trataPeticionREST") {
      const d = JSON.parse(cuerpo);
      const p = JSON.parse(Buffer.from(d.Ds_MerchantParameters, "base64").toString());
      if (d.Ds_Signature !== firmaRedsys(CLAVE_REDSYS, p.DS_MERCHANT_ORDER, d.Ds_MerchantParameters)) return json(res, 200, { errorCode: "SIS0042" });
      s.devoluciones.push({ proveedor: "redsys", referencia: p.DS_MERCHANT_ORDER, importe: Number(p.DS_MERCHANT_AMOUNT), tipo: p.DS_MERCHANT_TRANSACTIONTYPE });
      const vuelta = Buffer.from(JSON.stringify({ Ds_Amount: p.DS_MERCHANT_AMOUNT, Ds_Order: p.DS_MERCHANT_ORDER, Ds_MerchantCode: p.DS_MERCHANT_MERCHANTCODE, Ds_Terminal: p.DS_MERCHANT_TERMINAL,
        Ds_Response: "0900", Ds_AuthorisationCode: "123456", Ds_TransactionType: "3", Ds_Currency: "978" })).toString("base64");
      return json(res, 200, { Ds_SignatureVersion: "HMAC_SHA256_V1", Ds_MerchantParameters: vuelta, Ds_Signature: firmaRedsys(CLAVE_REDSYS, p.DS_MERCHANT_ORDER, vuelta).replace(/\+/g, "-").replace(/\//g, "_") });
    }
    // ───── GoCardless ─────
    if (auth !== `Bearer ${GOCARDLESS_BUENO}`) return json(res, 401, { error: { type: "invalid_api_usage", errors: [{ reason: "unauthorized" }] } });
    const d = cuerpo ? JSON.parse(cuerpo) : {};
    if (req.method === "GET" && ruta === "/creditors") return json(res, 200, { creditors: [] });
    if (req.method === "POST" && ruta === "/billing_requests") {
      const id = `BRQ${String(++n).padStart(6, "0")}`;
      const br = { id, status: "pending", payment_request: d.billing_requests.payment_request, metadata: d.billing_requests.metadata, links: {} };
      s.peticionesGc.set(id, br);
      return json(res, 201, { billing_requests: br });
    }
    if (req.method === "POST" && ruta === "/billing_request_flows")
    { const br = s.peticionesGc.get(d.billing_request_flows.links.billing_request); br.vuelta = d.billing_request_flows.redirect_uri; br.salida = d.billing_request_flows.exit_uri;
      return json(res, 201, { billing_request_flows: { id: `BRF${++n}`, authorisation_url: `http://${req.headers.host}/flujo/${br.id}`, redirect_uri: br.vuelta } }); }
    let m = /^\/billing_requests\/([^/]+)(\/actions\/cancel)?$/.exec(ruta);
    if (m) {
      const br = s.peticionesGc.get(m[1]);
      if (!br) return json(res, 404, { error: { errors: [{ reason: "resource_not_found" }] } });
      if (m[2]) { if (br.status !== "pending") return json(res, 422, { error: { errors: [{ reason: "billing_request_not_cancellable" }] } }); br.status = "cancelled"; }
      return json(res, 200, { billing_requests: br });
    }
    m = /^\/payments\/([^/]+)$/.exec(ruta);
    if (m) { const c = s.cobrosGc.get(m[1]); return c ? json(res, 200, { payments: c }) : json(res, 404, { error: { errors: [{ reason: "resource_not_found" }] } }); }
    if (req.method === "POST" && ruta === "/refunds") {
      const r = d.refunds;
      s.devoluciones.push({ proveedor: "gocardless", referencia: r.links.payment, importe: r.amount, total: r.total_amount_confirmation, clave: req.headers["idempotency-key"] });
      return json(res, 201, { refunds: { id: `RF${++n}`, amount: r.amount } });
    }
    return json(res, 404, {});
  });
  await new Promise((r) => servidor.listen(puerto, "127.0.0.1", r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const this_ = {
    s, base,
    /** Quien compra paga en la página de Stripe: la sesión queda completa y pagada. */
    pagarStripe(id) { const x = s.sesiones.get(id); x.status = "complete"; x.payment_status = "paid"; x.payment_intent = `pi_test_${++n}`; s.intentos.set(x.payment_intent, x); return x; },
    /** Quien compra autoriza el pago en su banco: la petición se completa con un cobro que llega al momento. */
    pagarGoCardless(id, estado = "confirmed") { const br = s.peticionesGc.get(id); const pm = `PM${String(++n).padStart(6, "0")}`; br.status = "fulfilled"; br.links.payment_request_payment = pm;
      s.cobrosGc.set(pm, { id: pm, status: estado, amount: br.payment_request.amount, currency: br.payment_request.currency }); return pm; },
    cerrar: () => new Promise((r) => servidor.close(r)),
  };
  return this_;
}

// Para los recorridos con navegador: «node _pasarelas-de-mentira.mjs <puerto>» deja el simulador escuchando.
if (import.meta.url === `file://${process.argv[1]}`) {
  const x = await pasarelasDeMentira(Number(process.argv[2] ?? 0));
  console.log(x.base);
}
