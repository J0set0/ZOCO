// Los avisos de los proveedores de pago (Stripe, Redsys, GoCardless) llegan por la dirección pública de las tiendas y se pasan a la
// API tal cual: los mismos bytes y la firma, para que la API la compruebe. Aquí no se lee ni se cambia nada.
import type { NextRequest } from "next/server";

const API = process.env.API_URL ?? "http://localhost:4000";
const PROVEEDORES = new Set(["stripe", "redsys", "gocardless"]);
const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(peticion: NextRequest, { params }: { params: Promise<{ proveedor: string }> }) {
  const { proveedor } = await params;
  const tienda = peticion.nextUrl.searchParams.get("store") ?? "";
  if (!PROVEEDORES.has(proveedor) || !ES_UUID.test(tienda)) return Response.json({ title: "No existe" }, { status: 404 });
  const cuerpo = await peticion.arrayBuffer();
  if (cuerpo.byteLength > 256 * 1024) return Response.json({ title: "Demasiado grande" }, { status: 413 });
  const cabeceras: Record<string, string> = { "content-type": peticion.headers.get("content-type") ?? "application/octet-stream" };
  for (const n of ["stripe-signature", "webhook-signature"]) { const v = peticion.headers.get(n); if (v) cabeceras[n] = v; }
  const origen = peticion.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (origen) cabeceras["x-forwarded-for"] = origen;
  try {
    const r = await fetch(`${API}/api/v1/payments/webhooks/${proveedor}?store=${tienda}`, { method: "POST", headers: cabeceras, body: cuerpo, cache: "no-store", signal: AbortSignal.timeout(30_000) });
    return new Response(await r.text(), { status: r.status, headers: { "content-type": r.headers.get("content-type") ?? "application/json", "cache-control": "no-store" } });
  } catch {
    // El proveedor lo volverá a mandar más tarde.
    return Response.json({ title: "La tienda no responde" }, { status: 503 });
  }
}
