// Una IA de mentira para las pruebas: contesta como la API de mensajes de Anthropic, pero «traduce» poniendo delante el idioma.
// Sirve para comprobar qué se le manda, qué se hace con lo que contesta y qué pasa cuando falla. No es la API de verdad.
import http from "node:http";

export const CLAVE_BUENA = "sk-ant-clave-de-pruebas";

export async function iaDeMentira() {
  const estado = { modo: "bien", peticiones: [] };
  const servidor = http.createServer((peticion, respuesta) => {
    let cuerpo = "";
    peticion.on("data", (t) => (cuerpo += t));
    peticion.on("end", () => {
      const contesta = (codigo, datos) => { respuesta.writeHead(codigo, { "content-type": "application/json", "request-id": "req_de_pruebas" }); respuesta.end(JSON.stringify(datos)); };
      const error = (codigo, tipo, mensaje) => contesta(codigo, { type: "error", error: { type: tipo, message: mensaje }, request_id: "req_de_pruebas" });
      if (peticion.method !== "POST" || peticion.url !== "/v1/messages") return error(404, "not_found_error", "No existe");
      const datos = JSON.parse(cuerpo);
      estado.peticiones.push({ cabeceras: peticion.headers, cuerpo: datos });
      if (peticion.headers["x-api-key"] !== CLAVE_BUENA) return error(401, "authentication_error", "invalid x-api-key");
      if (estado.modo === "ocupada") return error(529, "overloaded_error", "Overloaded");
      if (estado.modo === "sin-saldo") return error(402, "billing_error", "Your credit balance is too low");
      if (estado.modo === "sin-modelo") return error(404, "not_found_error", "model: " + datos.model);
      const pedidos = JSON.parse(datos.messages[0].content);
      const idioma = /into ([A-Za-z ]+?)[,(]/.exec(datos.system)?.[1]?.trim() ?? "?";
      const texto = (t) => ({ id: "msg_de_pruebas", type: "message", role: "assistant", model: datos.model, content: [{ type: "text", text: t }], stop_reason: "end_turn", usage: { input_tokens: 10, output_tokens: 10 } });
      if (estado.modo === "se-niega") return contesta(200, { ...texto(""), stop_reason: "refusal" });
      if (estado.modo === "no-se-entiende") return contesta(200, texto("Claro, aquí tienes las traducciones que me pides."));
      // Con más de dos textos, «se corta»: quien llama tiene que partir el lote y volver a pedir.
      if (estado.modo === "cortada" && Object.keys(pedidos).length > 2) return contesta(200, { ...texto('{"1": "A medi'), stop_reason: "max_tokens" });
      const traducidos = Object.fromEntries(Object.entries(pedidos).map(([k, v]) => [k, `[${idioma}] ${v}`]));
      // «A medias»: deja uno sin contestar, otro vacío y otro que no es un texto.
      if (estado.modo === "a-medias") { const claves = Object.keys(traducidos); delete traducidos[claves[0]]; if (claves[1]) traducidos[claves[1]] = "   "; if (claves[2]) traducidos[claves[2]] = { no: "es un texto" }; }
      // «Desmedida»: devuelve un texto cien veces más largo de lo que se pidió.
      if (estado.modo === "desmedida") for (const k of Object.keys(traducidos)) traducidos[k] = "x".repeat(5000);
      contesta(200, texto("```json\n" + JSON.stringify(traducidos) + "\n```"));
    });
  });
  await new Promise((listo) => servidor.listen(0, "127.0.0.1", listo));
  return { base: `http://127.0.0.1:${servidor.address().port}`, estado, cerrar: () => new Promise((listo) => servidor.close(listo)) };
}
