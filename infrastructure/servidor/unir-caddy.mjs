#!/usr/bin/env node
// ZOCO · Prepara el Caddyfile del servidor para ZOCO sin tocar lo que ya haya de otras webs.
//
//   node unir-caddy.mjs <Caddyfile> <archivo con los sitios de ZOCO> <puerto de la API> [correo]
//
// No escribe sobre el Caddyfile: deja el resultado en «<Caddyfile>.con-zoco» y dice por la salida qué ha hecho, en una línea:
//   nuevo            no había Caddyfile (o era el de muestra que trae Caddy, o uno escrito antes por ZOCO): se escribe entero
//   unido            había otras webs: se les añade lo de ZOCO (el permiso para los dominios propios y la línea que trae sus sitios)
//   igual            lo de ZOCO ya estaba: no hay nada que cambiar
//   a-mano: <motivo> no se puede unir solo sin riesgo; no se propone nada
// Lo llama instalar.sh, que después comprueba el resultado con «caddy validate» antes de ponerlo en su sitio.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const [ruta, sitios, puerto, correo] = process.argv.slice(2);
if (!ruta || !sitios || !/^\d+$/.test(puerto ?? "")) { console.error("Uso: node unir-caddy.mjs <Caddyfile> <sitios de ZOCO> <puerto de la API> [correo]"); process.exit(2); }

export const MARCA = "# ZOCO · escrito por instalar.sh";
const PREGUNTA = `http://127.0.0.1:${puerto}/api/v1/storefront/domains/tls-allowed`;
const permiso = [
  "\t# ZOCO · los dominios propios de las tiendas piden su certificado en la primera visita, y solo si ZOCO dice que el dominio es suyo.",
  "\ton_demand_tls {", `\t\task ${PREGUNTA}`, "\t}",
];
const traer = ["# ZOCO · el panel y las tiendas (no borres esta línea: sin ella ZOCO deja de verse desde fuera).", `import ${sitios}`];
const entero = () => [`${MARCA}. Si lo cambias a mano, quita esta línea para que no se vuelva a escribir encima.`, "{", ...(correo ? [`\temail ${correo}`] : []), ...permiso, "}", "", ...traer, ""].join("\n");

const antes = existsSync(ruta) ? readFileSync(ruta, "utf8") : "";
const lineas = antes.split("\n");
const sinComentario = (l) => l.replace(/(^|\s)#.*$/, "").trim();
const utiles = lineas.map(sinComentario).filter(Boolean);
// El Caddyfile de muestra que trae el paquete de Caddy: un solo sitio «:80» que sirve /usr/share/caddy.
const deMuestra = utiles.length > 0 && utiles.every((l) => /^(:80\s*\{|root \* \/usr\/share\/caddy|file_server|\})$/.test(l));
const decir = (que, texto) => { if (texto !== undefined) writeFileSync(ruta + ".con-zoco", texto); console.log(que); };

if (utiles.length === 0 || deMuestra || antes.includes(MARCA)) {
  const nuevo = entero();
  decir(nuevo === antes ? "igual" : "nuevo", nuevo === antes ? undefined : nuevo);
} else {
  // Hay otras webs. Se busca el bloque general (el primero, si empieza por una llave sola) contando llaves para dar con su final.
  const primera = lineas.findIndex((l) => sinComentario(l) !== "");
  let resultado = [...lineas];
  if (sinComentario(lineas[primera]) === "{") {
    let hondo = 0, fin = -1;
    for (let i = primera; i < lineas.length; i++) {
      const l = sinComentario(lineas[i]).replace(/\{[\w.$-]+\}/g, ""); // las variables de Caddy ({host}, {http.request.uri}) no son bloques
      hondo += (l.match(/\{/g) ?? []).length - (l.match(/\}/g) ?? []).length;
      if (hondo === 0) { fin = i; break; }
    }
    if (fin < 0) { decir("a-mano: el bloque general del Caddyfile no se cierra"); process.exit(0); }
    const general = lineas.slice(primera, fin + 1).map(sinComentario).join("\n");
    if (/\bon_demand_tls\b/.test(general)) {
      if (!general.includes(PREGUNTA)) { decir("a-mano: el Caddyfile ya usa «on_demand_tls» para otra cosa"); process.exit(0); }
    } else resultado.splice(primera + 1, 0, ...permiso);
  } else {
    resultado = ["{", ...permiso, "}", "", ...resultado];
  }
  if (!resultado.some((l) => sinComentario(l) === `import ${sitios}`)) {
    while (resultado.length && resultado.at(-1).trim() === "") resultado.pop();
    resultado.push("", ...traer, "");
  }
  const nuevo = resultado.join("\n");
  decir(nuevo === antes ? "igual" : "unido", nuevo === antes ? undefined : nuevo);
}
