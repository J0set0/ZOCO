// Formas de los datos de los clientes y nombres en español de los permisos que dan.
export interface Direccion { id: string; name: string; company: string | null; taxId: string | null; line1: string; line2: string | null; city: string; region: string | null; postalCode: string; country: string; countryName: string; phone: string | null; isDefaultShipping: boolean; isDefaultBilling: boolean }
export interface ClienteEnLista { id: string; email: string; name: string; phone: string | null; createdAt: string; orders: number; marketingEmail: boolean }
export interface Cliente { id: string; email: string; name: string; firstName: string | null; lastName: string | null; phone: string | null; locale: string | null; notes: string | null; anonymizedAt: string | null; createdAt: string; updatedAt: string;
  addresses: Direccion[]; segments: { id: string; name: string }[]; consents: Record<string, boolean>; orders: number }
export interface Grupo { id: string; name: string; customers: number }
export interface Permiso { id: string; purpose: string; granted: boolean; source: string; createdAt: string }

export const FINALIDADES: Record<string, { nombre: string; detalle: string }> = {
  marketing_email: { nombre: "Correos con novedades y ofertas", detalle: "Sin este permiso no se le pueden mandar campañas por correo." },
  marketing_sms: { nombre: "Mensajes al móvil con ofertas", detalle: "SMS o WhatsApp con publicidad." },
  analytics: { nombre: "Medir cómo usa la tienda", detalle: "" }, terms: { nombre: "Condiciones de compra", detalle: "" }, privacy: { nombre: "Política de privacidad", detalle: "" },
};
export const ORIGENES: Record<string, string> = { panel: "apuntado desde el panel", olvido: "al borrar sus datos", tienda: "en la tienda", llamada: "por teléfono" };
