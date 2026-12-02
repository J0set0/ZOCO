"use client";

// El puente con el constructor visual del panel. La tienda se ve dentro de un marco del panel y los dos se hablan por mensajes:
// el panel pide «vuelve a leer» cuando guarda un cambio y dice qué sección se está cambiando; la tienda dice qué sección se ha
// tocado y cuáles no se ven ahora mismo. Solo se escucha al panel de ZOCO y solo se le habla a él. Desde aquí no se navega ni se compra.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PROBAR, type Prueba } from "./Movimiento";

const ZONAS = ["botones", "fotos", "secciones", "cesta"];
interface Marca { nombre: string; top: number; left: number; width: number; height: number }

export function PuenteDelConstructor({ panel }: { panel: string }) {
  const router = useRouter();
  const elegida = useRef<{ id: string; nombre: string } | null>(null);
  const [marca, setMarca] = useState<Marca | null>(null);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    setListo(true);
    const decir = (mensaje: Record<string, unknown>) => window.parent.postMessage({ zoco: "constructor", ...mensaje }, panel);
    const seccion = (id: string) => document.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
    let pendiente = 0, vaciasDichas = "";
    function medir() {
      pendiente = 0;
      // Las secciones que ahora no pintan nada (sin categorías, sin productos, sin texto): el panel lo cuenta en su formulario.
      const vacias = [...document.querySelectorAll<HTMLElement>("#contenido > [data-id]")].filter((x) => x.getBoundingClientRect().height < 2).map((x) => x.dataset.id ?? "");
      if (vacias.join(" ") !== vaciasDichas) { vaciasDichas = vacias.join(" "); decir({ que: "vacias", ids: vacias }); }
      const e = elegida.current, el = e ? seccion(e.id) : null, r = el?.getBoundingClientRect();
      setMarca(e && r && r.height >= 2 ? { nombre: e.nombre, top: r.top + window.scrollY, left: r.left + window.scrollX, width: r.width, height: r.height } : null);
    }
    const remedir = () => { if (!pendiente) pendiente = requestAnimationFrame(medir); };

    function alMensaje(e: MessageEvent) {
      const m = e.data as { zoco?: string; que?: string; id?: string | null; nombre?: string; ir?: boolean; zona?: string; valor?: string } | null;
      if (e.origin !== panel || !m || m.zoco !== "constructor") return;
      if (m.que === "refrescar") router.refresh();
      // Se ha elegido una animación: se pone ya (sin esperar a que se guarde) y se enseña una muestra de cómo queda.
      if (m.que === "probar" && typeof m.zona === "string" && typeof m.valor === "string" && ZONAS.includes(m.zona) && /^[a-z-]{1,20}$/.test(m.valor)) {
        const raiz = document.querySelector<HTMLElement>(".raiz");
        if (raiz && m.zona !== "cesta") raiz.setAttribute(`data-anim-${m.zona}`, m.valor);
        window.dispatchEvent(new CustomEvent(PROBAR, { detail: { zona: m.zona, valor: m.valor } satisfies Prueba }));
      }
      // Se están cambiando los botones: si no hay ninguno a la vista, se baja hasta el primero para ver cómo quedan.
      if (m.que === "boton") {
        const botones = [...document.querySelectorAll<HTMLElement>("#contenido .boton")].filter((b) => b.getBoundingClientRect().height >= 2);
        const seVe = (b: HTMLElement) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; };
        if (botones.length && !botones.some(seVe)) botones[0]!.scrollIntoView({ block: "center", behavior: "smooth" });
      }
      if (m.que === "elegir") {
        elegida.current = typeof m.id === "string" ? { id: m.id, nombre: typeof m.nombre === "string" ? m.nombre.slice(0, 60) : "" } : null;
        remedir();
        const el = m.ir && elegida.current ? seccion(elegida.current.id) : null;
        // Se deja a la vista un poco de lo de encima; si la sección está arriba del todo, también la cabecera y el aviso de envíos.
        if (el && el.getBoundingClientRect().height >= 2) { const arriba = el.getBoundingClientRect().top + window.scrollY; window.scrollTo({ top: arriba < 240 ? 0 : arriba - 72, behavior: "smooth" }); }
      }
    }
    // Aquí dentro nada lleva a otra página ni manda nada: tocar una sección es elegirla para cambiarla en el panel.
    function alTocar(e: Event) {
      e.preventDefault(); e.stopPropagation();
      if (e.type !== "click") return;
      const id = (e.target as Element | null)?.closest?.<HTMLElement>("[data-id]")?.dataset.id;
      if (id) decir({ que: "tocada", id });
    }
    window.addEventListener("message", alMensaje);
    window.addEventListener("click", alTocar, true);
    window.addEventListener("submit", alTocar, true);
    window.addEventListener("resize", remedir);
    const cambios = new MutationObserver(remedir), tamano = new ResizeObserver(remedir);
    cambios.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "open"] });
    tamano.observe(document.body);
    decir({ que: "lista" });
    remedir();
    return () => {
      window.removeEventListener("message", alMensaje); window.removeEventListener("click", alTocar, true); window.removeEventListener("submit", alTocar, true);
      window.removeEventListener("resize", remedir); cambios.disconnect(); tamano.disconnect(); if (pendiente) cancelAnimationFrame(pendiente);
    };
  }, [panel, router]);

  if (!listo || !marca) return null;
  return createPortal(
    <div className="marca-constructor" aria-hidden="true" style={{ top: marca.top, left: marca.left, width: marca.width, height: marca.height }}>{marca.nombre ? <span>{marca.nombre}</span> : null}</div>,
    document.body);
}
