// Cada tienda: sus datos, sus colores, la cabecera con su menú y su cesta, y el pie.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import { Cabecera, Pie } from "../../componentes/Armazon";
import { PuenteDelConstructor } from "../../componentes/cliente/PuenteDelConstructor";
import { claveDelConstructor, leerCategorias, leerCesta, leerTienda } from "../../lib/api";
import { baseDe } from "../../lib/base";
import { animacionesDe, botonesConBorde, plantillaDe, variables } from "../../lib/plantilla";
import { CestaAlLado } from "../../componentes/CestaAlLado";
import { Movimiento } from "../../componentes/cliente/Movimiento";

type Props = { params: Promise<{ tienda: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await leerTienda((await params).tienda);
  if (!t) return { title: "Tienda no encontrada" };
  return {
    title: { default: t.seo.title ?? t.name, template: `%s · ${t.name}` },
    description: t.seo.description ?? undefined,
    // Una tienda en vista previa no la deben guardar los buscadores.
    robots: t.preview ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: { siteName: t.name, locale: "es_ES", type: "website" },
  };
}

/** El origen del panel de ZOCO (https://panel.ejemplo.es), con el que habla la tienda cuando se ve dentro del constructor visual. */
function origenDelPanel(): string | null {
  try { const u = new URL(process.env.ZOCO_URL_PANEL ?? ""); return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null; } catch { return null; }
}

export default async function LayoutDeTienda({ children, params }: Props & { children: ReactNode }) {
  const id = (await params).tienda;
  const t = await leerTienda(id);
  if (!t) notFound();
  const [categorias, cesta, enConstructor] = await Promise.all([leerCategorias(t.id), leerCesta(t.id), claveDelConstructor(t.id)]);
  // Dentro del constructor visual del panel: sin el aviso de vista previa (el panel ya lo dice) y con el puente para hablar con él.
  const panel = enConstructor ? origenDelPanel() : null;
  const base = await baseDe(t.id), p = plantillaDe(t.theme?.template), v = variables(p, t.theme?.tokens?.acento ?? t.branding.accentColor ?? t.branding.primaryColor, { colores: t.theme?.tokens?.colores, letras: t.theme?.tokens?.letras, botones: t.theme?.tokens?.botones });
  // Lo que se mueve: lo dice la raíz, y el CSS y dos piezas pequeñas hacen el resto. La cesta de al lado va también dentro del
  // constructor aunque la tienda no la use, para poder enseñarla de muestra al elegirla.
  const anima = animacionesDe(t.theme?.tokens?.animaciones), conCesta = anima.cesta === "las-dos" || anima.cesta === "deslizante";
  return (
    <div className={`raiz p-${p.metadata.id}${panel ? " en-constructor" : ""}`} style={v as CSSProperties} lang={t.language} data-botones={botonesConBorde(t.theme?.tokens?.botones) ? "borde" : undefined}
      data-anim-botones={anima.botones} data-anim-fotos={anima.fotos} data-anim-secciones={anima.secciones}>
      {/* El fondo de la página entera, también lo que asoma al estirar la pantalla del móvil. */}
      <style>{`html,body{background:${v["--fondo"]}}`}</style>
      {panel ? <PuenteDelConstructor panel={panel} /> : null}
      {t.preview && !panel ? <div className="vista-previa" role="status"><b>Vista previa</b> {t.published
        ? (t.theme?.draft ? "Así se verá la tienda con los cambios sin publicar. El público todavía no los ve, y desde aquí no se puede comprar." : "No hay cambios sin publicar: así la ve el público. Desde aquí no se puede comprar.")
        : "Así se verá la tienda. Aún no está publicada: solo la ve quien tiene este enlace y no se puede comprar."}</div> : null}
      <Cabecera t={t} p={p} base={base} categorias={categorias} unidades={cesta?.itemCount ?? 0} />
      <main id="contenido">{children}</main>
      <Pie t={t} p={p} base={base} categorias={categorias} />
      <Movimiento salto={anima.cesta === "las-dos" || anima.cesta === "salto"} secciones={anima.secciones !== "ninguna"} />
      {conCesta || panel ? <CestaAlLado cesta={cesta} base={base} alAnadir={conCesta} deMuestra={Boolean(panel)} /> : null}
    </div>
  );
}
