// ZOCO · Redsys (el TPV virtual de los bancos españoles): quien compra va a la página de pago de su banco con un formulario firmado,
// y Redsys avisa del resultado con otro mensaje firmado. Las devoluciones van por su servicio REST.
// Hecho según la guía pública de integración por redirección (firma HMAC SHA256). Probado contra un Redsys de mentira, no contra Redsys de verdad.
import { createCipheriv, createHmac, randomInt } from "node:crypto";
import { firmaMala, llamar, mismaFirma, proveedorDice, type Claves, type Pasarela, type Resultado } from "./pasarelas.js";

const NOMBRE = "Redsys";
const VERSION = "HMAC_SHA256_V1";
const LETRAS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
/** Las monedas con su número de la norma ISO 4217, que es como las pide Redsys. */
const MONEDAS: Record<string, string> = { EUR: "978" };
const MARCAS: Record<string, string> = { "1": "visa", "2": "mastercard", "6": "diners", "8": "amex", "9": "jcb" };

/** Número de pedido para Redsys: 12 caracteres, los 4 primeros cifras. Uno nuevo por cada intento de pago. */
export function numeroDeRedsys(): string {
  let n = String(randomInt(0, 10_000)).padStart(4, "0");
  for (let i = 0; i < 8; i++) n += LETRAS[randomInt(0, LETRAS.length)];
  return n;
}
const aBase64 = (texto: string): string => texto.replace(/-/g, "+").replace(/_/g, "/");

/**
 * La firma de Redsys: la clave del comercio cifra el número de pedido (3DES, sin relleno salvo ceros) y lo que sale es la clave
 * con la que se firman los parámetros (HMAC SHA256). Devuelve la firma en base64.
 */
export function firmaDeRedsys(claveDelComercio: string, pedido: string, parametros: string): string {
  const clave = Buffer.from(claveDelComercio, "base64");
  const datos = Buffer.alloc(Math.ceil(Buffer.byteLength(pedido) / 8) * 8, 0);
  datos.write(pedido, "utf8");
  const c = createCipheriv("des-ede3-cbc", clave, Buffer.alloc(8, 0));
  c.setAutoPadding(false);
  const diversificada = Buffer.concat([c.update(datos), c.final()]);
  return createHmac("sha256", diversificada).update(parametros).digest("base64");
}
/** Los parámetros que manda Redsys, ya leídos. Algunos valores llegan codificados como en una dirección web (la fecha: 01%2F12%2F2026). */
export function leerParametros(parametros: string): Record<string, string> {
  let datos: Record<string, unknown>;
  try { datos = JSON.parse(Buffer.from(aBase64(parametros), "base64").toString("utf8")) as Record<string, unknown>; } catch { throw firmaMala(); }
  const leidos: Record<string, string> = {};
  for (const [k, v] of Object.entries(datos ?? {})) {
    const texto = String(v ?? "");
    try { leidos[k.toUpperCase()] = decodeURIComponent(texto); } catch { leidos[k.toUpperCase()] = texto; }
  }
  return leidos;
}
/** El resultado según el código de respuesta de Redsys (de 0000 a 0099, autorizado). */
function deRespuesta(codigo: string): Resultado {
  const n = Number(codigo);
  if (/^\d{1,4}$/.test(codigo) && n >= 0 && n <= 99) return { estado: "cobrado" };
  if (n === 9915) return { estado: "cancelado", motivo: "Se canceló en la página del banco" };
  const motivos: Record<number, string> = {
    101: "Tarjeta caducada", 116: "Sin saldo suficiente", 118: "Tarjeta no registrada", 129: "Código de seguridad (CVV) incorrecto",
    180: "Tarjeta no admitida", 184: "No se ha podido comprobar que la tarjeta es de quien paga", 190: "El banco ha denegado el pago", 191: "Fecha de caducidad incorrecta",
  };
  return { estado: "fallido", motivo: motivos[n] ?? `El banco ha respondido con el código ${codigo}` };
}

export const redsys = (base: { pruebas: string; real: string }): Pasarela => {
  const direccion = (c: Claves) => (c.environment === "real" ? base.real : base.pruebas);
  const parametros = (datos: Record<string, string>) => Buffer.from(JSON.stringify(datos), "utf8").toString("base64");
  return {
    nombre: NOMBRE,
    paraQuienCompra: "Tarjeta",
    monedas: Object.keys(MONEDAS),
    avisoEnSuPanel: false,
    campos: [
      { clave: "merchantCode", etiqueta: "Número de comercio (FUC)", ayuda: "Te lo da tu banco al contratar el TPV virtual. Son 9 cifras.", secreto: false, patron: /^\d{9}$/, mensaje: "Son 9 cifras" },
      { clave: "terminal", etiqueta: "Terminal", ayuda: "Normalmente 1. Te lo dice tu banco.", secreto: false, patron: /^\d{1,3}$/, mensaje: "Es un número de 1 a 3 cifras" },
      { clave: "secretKey", etiqueta: "Clave de firma (SHA-256)", ayuda: "En el portal de administración de Redsys, en los datos del comercio. Es distinta en pruebas y en real.", secreto: true,
        patron: /^[A-Za-z0-9+/]{32}$/, mensaje: "Son 32 caracteres, tal como salen en el portal de Redsys" },
      { clave: "environment", etiqueta: "Entorno", ayuda: "Empieza en pruebas. Cuando tu banco te dé el paso a real, cámbialo y pon la clave de real.", secreto: false,
        opciones: [{ valor: "pruebas", etiqueta: "Pruebas" }, { valor: "real", etiqueta: "Cobros de verdad" }], patron: /^(pruebas|real)$/, mensaje: "Elige pruebas o real" },
    ],
    enPruebas: (c) => c.environment !== "real",
    async probar(c) {
      // Redsys no tiene una forma de comprobar las claves sin hacer un cobro: se comprueba que la clave se pueda usar para firmar.
      if (Buffer.from(c.secretKey ?? "", "base64").length !== 24) throw proveedorDice(NOMBRE, "La clave de firma no tiene el formato de Redsys. Cópiala otra vez del portal.", "pago.claves_no_validas");
      firmaDeRedsys(c.secretKey!, "0000prueba01", parametros({ DS_MERCHANT_ORDER: "0000prueba01" }));
      return "Las claves tienen el formato de Redsys. Redsys no deja comprobarlas sin cobrar: haz una compra de prueba para terminar de comprobarlas.";
    },
    async empezar(c, d) {
      const moneda = MONEDAS[d.moneda];
      if (!moneda) throw proveedorDice(NOMBRE, "Redsys solo cobra en euros.");
      const pedido = numeroDeRedsys();
      const p = parametros({
        DS_MERCHANT_AMOUNT: String(d.importe), DS_MERCHANT_ORDER: pedido, DS_MERCHANT_MERCHANTCODE: c.merchantCode!, DS_MERCHANT_CURRENCY: moneda,
        DS_MERCHANT_TRANSACTIONTYPE: "0", DS_MERCHANT_TERMINAL: c.terminal!, DS_MERCHANT_MERCHANTURL: d.aviso, DS_MERCHANT_URLOK: d.vuelta, DS_MERCHANT_URLKO: d.cancelada,
        DS_MERCHANT_CONSUMERLANGUAGE: "001", DS_MERCHANT_PRODUCTDESCRIPTION: `Pedido ${d.pedido}`.slice(0, 125), DS_MERCHANT_MERCHANTNAME: d.tienda.slice(0, 25), DS_MERCHANT_MERCHANTDATA: d.pagoId,
      });
      return { tipo: "formulario", accion: `${direccion(c)}/sis/realizarPago`, referencia: pedido,
        campos: { Ds_SignatureVersion: VERSION, Ds_MerchantParameters: p, Ds_Signature: firmaDeRedsys(c.secretKey!, pedido, p) } };
    },
    leerAviso(c, cuerpo) {
      const f = new URLSearchParams(cuerpo.toString("utf8"));
      const version = f.get("Ds_SignatureVersion"), p = f.get("Ds_MerchantParameters"), firma = f.get("Ds_Signature");
      if (version !== VERSION || !p || !firma || !c.secretKey) throw firmaMala();
      const datos = leerParametros(p);
      const pedido = datos.DS_ORDER;
      if (!pedido || !/^[0-9A-Za-z]{4,12}$/.test(pedido)) throw firmaMala();
      if (!mismaFirma(aBase64(firma), firmaDeRedsys(c.secretKey, pedido, p))) throw firmaMala();
      // Un aviso bien firmado pero de otro comercio o terminal no es de esta tienda.
      if (datos.DS_MERCHANTCODE !== c.merchantCode || Number(datos.DS_TERMINAL) !== Number(c.terminal)) throw firmaMala();
      const respuesta = datos.DS_RESPONSE ?? "", tipo = datos.DS_TRANSACTIONTYPE ?? "0";
      const id = `${datos.DS_MERCHANTCODE}-${pedido}-${tipo}-${respuesta}`;
      // Solo los avisos de un cobro (tipo 0) cambian un pago; los de las devoluciones (tipo 3) ya se apuntaron al hacerlas.
      if (tipo !== "0") return [{ id, tipo: `redsys.${tipo}`, referencia: pedido, resultado: null }];
      const resultado = deRespuesta(respuesta);
      const numero = datos.DS_CARD_NUMBER ?? "";
      return [{ id, tipo: "redsys.0", referencia: pedido, pagoId: datos.DS_MERCHANTDATA || undefined, resultado: {
        ...resultado, referencia: pedido, importe: /^\d+$/.test(datos.DS_AMOUNT ?? "") ? Number(datos.DS_AMOUNT) : undefined,
        marca: MARCAS[datos.DS_CARD_BRAND ?? ""], ultimos4: /\d{4}$/.test(numero) ? numero.slice(-4) : undefined,
      } }];
    },
    async devolver(c, d) {
      const moneda = MONEDAS[d.moneda];
      if (!moneda) throw proveedorDice(NOMBRE, "Redsys solo devuelve en euros.");
      const p = parametros({ DS_MERCHANT_AMOUNT: String(d.importe), DS_MERCHANT_ORDER: d.referencia, DS_MERCHANT_MERCHANTCODE: c.merchantCode!, DS_MERCHANT_CURRENCY: moneda,
        DS_MERCHANT_TRANSACTIONTYPE: "3", DS_MERCHANT_TERMINAL: c.terminal! });
      const r = await llamar(NOMBRE, `${direccion(c)}/sis/rest/trataPeticionREST`, { metodo: "POST", cabeceras: { "content-type": "application/json" },
        cuerpo: JSON.stringify({ Ds_SignatureVersion: VERSION, Ds_MerchantParameters: p, Ds_Signature: firmaDeRedsys(c.secretKey!, d.referencia, p) }) });
      if (typeof r.datos.errorCode === "string") throw proveedorDice(NOMBRE, `Redsys no ha hecho la devolución (código ${r.datos.errorCode}). Revisa la operación en el portal de Redsys.`);
      const vuelta = r.datos.Ds_MerchantParameters, firma = r.datos.Ds_Signature;
      if (typeof vuelta !== "string" || typeof firma !== "string") throw proveedorDice(NOMBRE, "Redsys ha respondido algo que no se entiende. Revisa la operación en su portal antes de repetirla.");
      const datos = leerParametros(vuelta);
      if (!mismaFirma(aBase64(firma), firmaDeRedsys(c.secretKey!, datos.DS_ORDER ?? "", vuelta))) throw proveedorDice(NOMBRE, "La respuesta de Redsys no viene bien firmada. Revisa la operación en su portal antes de repetirla.");
      if (datos.DS_RESPONSE !== "0900") throw proveedorDice(NOMBRE, `Redsys no ha hecho la devolución (respuesta ${datos.DS_RESPONSE ?? "sin código"}).`);
      return { referencia: `${d.referencia}-${datos.DS_AUTHORISATIONCODE ?? "devolucion"}` };
    },
  };
};
