import { crearApi } from "./arranque.js";
import { leerConfiguracion } from "./configuracion.js";

const { puerto } = leerConfiguracion();
const api = await crearApi();
await api.listen(puerto);
console.log(`ZOCO · API escuchando en http://localhost:${puerto}/api/v1 (documentación en /api/docs)`);
