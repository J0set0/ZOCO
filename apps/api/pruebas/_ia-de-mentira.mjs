// Una IA de mentira para las pruebas: contesta como la API de mensajes de Anthropic, pero «traduce» poniendo delante el idioma.
// Sirve para comprobar qué se le manda, qué se hace con lo que contesta y qué pasa cuando falla. No es la API de verdad.
//
// Para los agentes (las peticiones que llevan herramientas) sigue un guion: «estado.guion» es una lista de respuestas, una por
// petición. Cada una dice qué texto contesta y qué herramientas pide usar: { texto, usar: [{ name, input }], corte, tokens }.
// Puede ser también una función que recibe la petición y devuelve eso mismo. Sin guion, contesta un texto fijo.
import http from "node:http";

export const CLAVE_BUENA = "sk-ant-clave-de-pruebas";

export async function iaDeMentira(puerto = 0) {
  const estado = { modo: "bien", peticiones: [], guion: [], usos: 0 };
  const servidor = http.createServer((peticion, respuesta) => {
    let cuerpo = "";
    peticion.on("data", (t) => (cuerpo += t));
    peticion.on("end", () => {
      const contesta = (codigo, datos) => { respuesta.writeHead(codigo, { "content-type": "application/json", "request-id": "req_de_pruebas" }); respuesta.end(JSON.stringify(datos)); };
      const error = (codigo, tipo, mensaje) => contesta(codigo, { type: "error", error: { type: tipo, message: mensaje }, request_id: "req_de_pruebas" });
      // Para los recorridos con navegador, que no comparten memoria con esta IA: el guion y el modo se le mandan por aquí.
      if (peticion.method === "POST" && peticion.url === "/_guion") { estado.guion = JSON.parse(cuerpo); return contesta(200, { guion: estado.guion.length }); }
      if (peticion.method === "POST" && peticion.url === "/_modo") { estado.modo = JSON.parse(cuerpo).modo; return contesta(200, { modo: estado.modo }); }
      if (peticion.method !== "POST" || peticion.url !== "/v1/messages") return error(404, "not_found_error", "No existe");
      const datos = JSON.parse(cuerpo);
      estado.peticiones.push({ cabeceras: peticion.headers, cuerpo: datos });
      if (peticion.headers["x-api-key"] !== CLAVE_BUENA) return error(401, "authentication_error", "invalid x-api-key");
      if (estado.modo === "ocupada") return error(529, "overloaded_error", "Overloaded");
      if (estado.modo === "sin-saldo") return error(402, "billing_error", "Your credit balance is too low");
      if (estado.modo === "sin-modelo") return error(404, "not_found_error", "model: " + datos.model);
      if (estado.modo === "lenta") return void setTimeout(() => contesta(200, { type: "message", role: "assistant", model: datos.model, content: [{ type: "text", text: "Ya está." }], stop_reason: "end_turn", usage: { input_tokens: 10, output_tokens: 10 } }), 1500);
      if (Array.isArray(datos.tools) || estado.modo === "agente") {
        if (estado.modo === "se-niega") return contesta(200, { type: "message", role: "assistant", model: datos.model, content: [], stop_reason: "refusal", usage: { input_tokens: 50, output_tokens: 0 } });
        let paso = estado.guion.shift() ?? { texto: "No tengo guion para esta pregunta." };
        if (typeof paso === "function") paso = paso(datos);
        const contenido = [...(paso.piensa ? [{ type: "thinking", thinking: paso.piensa, signature: "firma-de-pruebas" }] : []), ...(paso.texto ? [{ type: "text", text: paso.texto }] : []),
          ...(paso.usar ?? []).map((u) => ({ type: "tool_use", id: "toolu_" + String(++estado.usos).padStart(4, "0"), name: u.name, input: u.input ?? {} }))];
        // «espera» (en milésimas de segundo) hace que tarde, como la de verdad: sirve para ver el «Pensando…» en los recorridos.
        return void setTimeout(() => contesta(200, { id: "msg_de_pruebas", type: "message", role: "assistant", model: datos.model, content: contenido, stop_reason: paso.corte ?? (paso.usar?.length ? "tool_use" : "end_turn"),
          usage: { input_tokens: paso.tokens?.[0] ?? 1000, output_tokens: paso.tokens?.[1] ?? 200 } }), paso.espera ?? 0);
      }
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
  await new Promise((listo) => servidor.listen(puerto, "127.0.0.1", listo));
  return { base: `http://127.0.0.1:${servidor.address().port}`, estado, cerrar: () => new Promise((listo) => servidor.close(listo)) };
}

// «node pruebas/_ia-de-mentira.mjs 4197»: la deja escuchando en ese puerto, para los recorridos con navegador.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop()) && process.argv[2]) {
  const ia = await iaDeMentira(Number(process.argv[2]));
  console.log("IA de mentira en " + ia.base);
}
