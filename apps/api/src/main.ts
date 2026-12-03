import { crearApi } from "./arranque.js";
import { leerConfiguracion } from "./configuracion.js";

const { puerto, escucha } = leerConfiguracion();
const api = await crearApi();
if (escucha) await api.listen(puerto, escucha); else await api.listen(puerto);
console.log(`ZOCO · API escuchando en http://localhost:${puerto}/api/v1 (documentación en /api/docs)`);
