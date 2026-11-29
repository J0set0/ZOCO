// Escribe el formato de plantillas como esquema JSON en esquema/plantilla-v1.schema.json
import { writeFileSync } from "node:fs";
import { esquemaJson } from "../dist/index.js";
writeFileSync(new URL("../esquema/plantilla-v1.schema.json", import.meta.url), JSON.stringify(esquemaJson(), null, 2) + "\n");
console.log("Esquema JSON escrito.");
