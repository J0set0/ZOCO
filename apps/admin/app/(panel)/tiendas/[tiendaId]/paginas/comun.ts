// Lo que comparten la lista de páginas y su editor.
export interface Bloque { id?: string; type: "texto"; props: { titulo?: string; texto: string } }
export interface Pagina {
  id: string; title: string; slug: string; status: "draft" | "published"; seoTitle: string | null; seoDescription: string | null; updatedAt: string;
  content?: { sections: Bloque[] }; version: number; publishedVersion: number | null; hasUnpublishedChanges: boolean;
}
export interface Version { id: string; version: number; note: string | null; createdAt: string; by: string | null; published: boolean }

/** Cómo empezar una página: los bloques salen con su título y el texto en blanco, para escribirlo. Nada se publica con huecos. */
export const MODELOS: { valor: string; nombre: string; titulo: string; bloques: string[] }[] = [
  { valor: "blanco", nombre: "En blanco", titulo: "", bloques: [""] },
  { valor: "nosotros", nombre: "Sobre nosotros", titulo: "Sobre nosotros", bloques: ["Quiénes somos", "Cómo trabajamos"] },
  { valor: "envios", nombre: "Envíos y devoluciones", titulo: "Envíos y devoluciones", bloques: ["Plazos de entrega", "Gastos de envío", "Devoluciones"] },
  { valor: "preguntas", nombre: "Preguntas frecuentes", titulo: "Preguntas frecuentes", bloques: ["¿Cuándo llega mi pedido?", "¿Cómo puedo pagar?", "¿Puedo devolverlo?"] },
];

export const estadoDe = (p: Pick<Pagina, "status" | "hasUnpublishedChanges">): { nombre: string; tono: "bien" | "aviso" | "" } =>
  p.status === "published" ? (p.hasUnpublishedChanges ? { nombre: "Con cambios sin publicar", tono: "aviso" } : { nombre: "Publicada", tono: "bien" }) : { nombre: "Borrador", tono: "" };
