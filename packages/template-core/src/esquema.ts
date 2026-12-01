// ZOCO · Formato propio de plantillas, versión 1.
// Una plantilla es un JSON estructurado: páginas → secciones → componentes.
// No contiene código ejecutable: solo tipos de pieza y propiedades.
import { z } from "zod";

export const VERSION_FORMATO = "1.0";
export const NOMBRE_FORMATO = "zoco.plantilla";

const identificador = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usa minúsculas, números y guiones (por ejemplo: cabecera-principal)")
  .max(64);

const semver = z.string().regex(/^\d+\.\d+\.\d+$/, "Escribe la versión como 1.0.0");
const colorHex = z.string().regex(/^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, "Escribe el color como #RRGGBB");
const ruta = z.string().regex(/^\/[a-z0-9\-/:]*$/, "La ruta empieza por / y usa minúsculas (por ejemplo: /producto/:slug)");

// Valores permitidos en las propiedades: texto, número, sí/no, nada, listas y objetos de lo anterior.
export type Valor = string | number | boolean | null | Valor[] | { [clave: string]: Valor };
const valor: z.ZodType<Valor> = z.lazy(() =>
  z.union([z.string().max(20000), z.number(), z.boolean(), z.null(), z.array(valor).max(200), z.record(z.string(), valor)]),
);
const propiedades = z.record(z.string(), valor);

// Enlace de una pieza con datos de la tienda (un producto, una colección…).
const vinculo = z.strictObject({
  source: z.enum(["product", "collection", "cart", "store"]),
  // «page»: el de la página que se está viendo. «fixed»: uno concreto, indicado en «ref».
  mode: z.enum(["page", "fixed"]),
  ref: z.string().max(200).optional(),
});

const adaptable = z.strictObject({
  mobile: propiedades.optional(),
  tablet: propiedades.optional(),
});

const componente = z.strictObject({
  id: identificador,
  type: identificador,
  props: propiedades.default({}),
  binding: vinculo.optional(),
  responsive: adaptable.optional(),
});

const seccion = z.strictObject({
  id: identificador,
  type: identificador,
  props: propiedades.default({}),
  binding: vinculo.optional(),
  responsive: adaptable.optional(),
  components: z.array(componente).max(100).default([]),
});

const seo = z.strictObject({
  title: z.string().max(70).optional(),
  description: z.string().max(170).optional(),
  noindex: z.boolean().optional(),
});

const pagina = z.strictObject({
  id: identificador,
  type: z.enum(["home", "product", "collection", "cart", "checkout", "content", "legal", "not-found"]),
  path: ruta,
  title: z.string().min(1).max(120),
  seo: seo.optional(),
  sections: z.array(seccion).max(60),
});

const enlaceMenu = z.strictObject({
  label: z.string().min(1).max(60),
  // Ruta de una página de la plantilla o una dirección https externa.
  to: z.string().max(500),
});

const recurso = z.strictObject({
  id: identificador,
  kind: z.enum(["image", "video", "font", "other"]),
  path: z.string().regex(/^assets\/[A-Za-z0-9._\-/]+$/, "Los archivos van dentro de assets/"),
  alt: z.string().max(200).optional(),
  license: z.string().max(200).optional(),
});

export const esquemaPlantilla = z.strictObject({
  format: z.literal(NOMBRE_FORMATO),
  formatVersion: z.string().regex(/^1\.\d+$/, "Esta versión de ZOCO entiende plantillas de formato 1.x"),
  metadata: z.strictObject({
    id: identificador,
    name: z.string().min(1).max(80),
    description: z.string().max(500).optional(),
    author: z.string().max(120).optional(),
    license: z.string().min(1).max(200),
    version: semver,
    category: z.string().max(60).optional(),
    tags: z.array(z.string().max(40)).max(20).default([]),
    origin: z.enum(["native", "imported", "ai"]).default("native"),
  }),
  compatibility: z.strictObject({ minZoco: semver }),
  designTokens: z.strictObject({
    colors: z.record(identificador, colorHex),
    fonts: z.strictObject({ headings: z.string().max(120), body: z.string().max(120) }),
    radius: z.record(identificador, z.number({ error: "Escribe el radio en píxeles" }).min(0, "El radio no puede ser negativo").max(64, "El radio es como mucho 64 píxeles")).optional(),
    spacing: z.record(identificador, z.number({ error: "Escribe el espacio en píxeles" }).min(0, "El espacio no puede ser negativo").max(256, "El espacio es como mucho 256 píxeles")).optional(),
  }),
  theme: propiedades.default({}),
  assets: z.array(recurso).max(500).default([]),
  navigation: z.strictObject({
    main: z.array(enlaceMenu).max(12),
    footer: z.array(enlaceMenu).max(30).default([]),
  }),
  pages: z.array(pagina).min(1).max(80),
  seo: seo.optional(),
});

export type Plantilla = z.infer<typeof esquemaPlantilla>;
