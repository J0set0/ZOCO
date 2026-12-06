"use server";
// Lo que hace quien entra en «Mi cuenta»: pedir el código, entrar, cambiar sus datos o su contraseña, descargar y salir.
// La sesión vive en una cookie que solo lee el servidor de la tienda; el navegador nunca ve la clave.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ES_UUID, guardarCliente, pedir, uDe, type Cliente } from "../../../lib/api";
import { baseDe } from "../../../lib/base";
import type { U } from "../../../lib/marcar";

const ruta = (tiendaId: string, resto: string) => `/storefront/${tiendaId}/customers${resto}`;
const campo = (d: FormData, n: string) => String(d.get(n) ?? "").trim();
const mensajeDe = (u: U, p: { status: number; title: string; detail?: string; errors?: { message: string }[] }) =>
  p.status === 429 ? u("Demasiados intentos. Espera unos minutos y vuelve a probar.") : p.errors?.[0]?.message ?? p.detail ?? p.title;

export interface EstadoDeEntrar { paso: "correo" | "codigo" | "clave"; correo: string; mensaje: string | null; vez: number }

export async function pedirCodigo(tiendaId: string, antes: EstadoDeEntrar, d: FormData): Promise<EstadoDeEntrar> {
  const correo = campo(d, "correo").toLowerCase(), vez = antes.vez + 1;
  if (!ES_UUID.test(tiendaId)) return { ...antes, vez };
  const u = await uDe(tiendaId);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return { paso: "correo", correo, mensaje: u("Escribe un correo válido, por ejemplo nombre@correo.es"), vez };
  const r = await pedir("POST", ruta(tiendaId, "/login-code"), { email: correo });
  if (!r.ok) return { paso: "correo", correo, mensaje: mensajeDe(u, r.problema), vez };
  return { paso: "codigo", correo, mensaje: null, vez };
}

export async function entrar(tiendaId: string, antes: EstadoDeEntrar, d: FormData): Promise<EstadoDeEntrar> {
  const vez = antes.vez + 1, correo = campo(d, "correo").toLowerCase(), u = await uDe(tiendaId);
  const conClave = d.get("modo") === "clave";
  const cuerpo = conClave ? { email: correo, password: String(d.get("clave") ?? "") } : { email: correo, code: campo(d, "codigo").replace(/\s/g, "") };
  if (!conClave && !/^\d{6}$/.test(cuerpo.code ?? "")) return { paso: "codigo", correo, mensaje: u("El código son 6 cifras."), vez };
  const r = await pedir<{ token: string; expiresAt: string }>("POST", ruta(tiendaId, "/login"), cuerpo);
  if (!r.ok) return { paso: conClave ? "clave" : "codigo", correo, mensaje: mensajeDe(u, r.problema), vez };
  await guardarCliente(tiendaId, r.datos.token, r.datos.expiresAt);
  revalidatePath(`/${tiendaId}`, "layout");
  redirect(`${await baseDe(tiendaId)}/cuenta`);
}

export async function salir(tiendaId: string): Promise<void> {
  await pedir("POST", ruta(tiendaId, "/logout"));
  await guardarCliente(tiendaId, null);
  revalidatePath(`/${tiendaId}`, "layout");
  redirect(`${await baseDe(tiendaId)}/cuenta`);
}

export interface EstadoDeFormulario { ok: boolean; mensaje: string | null; campo: string | null; vez: number }

export async function guardarDatos(tiendaId: string, antes: EstadoDeFormulario, d: FormData): Promise<EstadoDeFormulario> {
  const vez = antes.vez + 1, u = await uDe(tiendaId);
  const r = await pedir<Cliente>("PATCH", ruta(tiendaId, "/me"), { firstName: campo(d, "nombre") || null, lastName: campo(d, "apellidos") || null, phone: campo(d, "telefono") || null });
  if (!r.ok) return { ok: false, mensaje: mensajeDe(u, r.problema), campo: (r.problema as { errors?: { field: string }[] }).errors?.[0]?.field ?? null, vez };
  revalidatePath(`/${tiendaId}`, "layout");
  return { ok: true, mensaje: u("Datos guardados."), campo: null, vez };
}

export async function ponerClave(tiendaId: string, antes: EstadoDeFormulario, d: FormData): Promise<EstadoDeFormulario> {
  const vez = antes.vez + 1, actual = String(d.get("actual") ?? ""), u = await uDe(tiendaId);
  const r = await pedir<Cliente>("POST", ruta(tiendaId, "/me/password"), { password: String(d.get("nueva") ?? ""), ...(actual ? { currentPassword: actual } : {}) });
  if (!r.ok) return { ok: false, mensaje: mensajeDe(u, r.problema), campo: (r.problema as { errors?: { field: string }[] }).errors?.[0]?.field ?? "password", vez };
  revalidatePath(`/${tiendaId}`, "layout");
  return { ok: true, mensaje: u("Contraseña guardada. Ya puedes entrar con ella."), campo: null, vez };
}

/** Descargar: se pide un enlace nuevo para esa descarga y se lleva allí al navegador. */
export async function descargar(tiendaId: string, d: FormData): Promise<void> {
  const id = String(d.get("descarga") ?? "");
  if (!ES_UUID.test(id)) return;
  const r = await pedir<{ url: string }>("POST", ruta(tiendaId, `/me/downloads/${id}/link`));
  if (!r.ok) redirect(`${await baseDe(tiendaId)}/cuenta?descarga=${encodeURIComponent(r.problema.title)}#descargas`);
  redirect(r.datos.url);
}
