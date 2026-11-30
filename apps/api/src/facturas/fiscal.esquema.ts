// ZOCO · Cómo se comprueban los datos fiscales que llegan a la API.
import { textoCorto, z } from "../nucleo/validar.js";
import { pais } from "../tiendas/tiendas.servicio.js";
import { nifLimpio, nifValido } from "./fiscal.js";

const opcional = (max: number) => z.string().trim().max(max, `Como mucho ${max} caracteres`).nullable().optional();
/** Razón social, NIF y domicilio de quien factura. En España se comprueban el NIF y el código postal. */
export const DatosFiscales = z.object({
  legalName: textoCorto("la razón social", 160),
  taxId: z.string({ error: "Escribe el NIF" }).trim().min(1, "Escribe el NIF").max(20, "Ese NIF es demasiado largo").transform(nifLimpio),
  line1: textoCorto("la dirección", 160), line2: opcional(160), postalCode: textoCorto("el código postal", 16), city: textoCorto("la localidad", 80), region: opcional(80),
  country: z.string({ error: "Elige el país" }).trim().toUpperCase().refine((c) => pais(c) !== null, "Ese país no existe"),
}).strict()
  .refine((d) => d.country !== "ES" || nifValido(d.taxId), { path: ["taxId"], message: "Ese NIF no es válido: revisa las cifras y la letra" })
  .refine((d) => d.country !== "ES" || /^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(d.postalCode), { path: ["postalCode"], message: "En España el código postal tiene cinco cifras, por ejemplo 13240" });
/** Lo que guarda cada tienda: su prefijo de facturas y, si los tiene, sus propios datos fiscales. Un valor vacío (null) lo quita. */
export const FacturacionDeTienda = z.object({
  prefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,6}$/, "El prefijo lleva de 1 a 6 letras o cifras, sin espacios, por ejemplo BS").nullable(),
  own: DatosFiscales.nullable(),
}).partial().strict();
