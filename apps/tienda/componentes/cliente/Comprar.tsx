"use client";
// La parte de la ficha que se toca: elegir talla o color, ver la foto y el precio de esa opción y añadirla a la cesta.
import { useActionState, useEffect, useMemo, useState } from "react";
import { anadirALaCesta, type EstadoDeAnadir } from "../../app/[tienda]/acciones";
import type { Producto } from "../../lib/api";
import { Icono } from "../Iconos";
import { ANADIDO } from "./Movimiento";
import { useFormato, useU } from "./textos";

export function Comprar({ p, tiendaId, base, garantias, confirma }: { p: Producto; tiendaId: string; base: string; garantias: string[]; confirma: boolean }) {
  const u = useU(), { euros } = useFormato();
  const inicial = p.variants.find((v) => v.available && v.isDefault) ?? p.variants.find((v) => v.available) ?? p.variants[0]!;
  const [elegidas, setElegidas] = useState<Record<string, string>>(inicial.options);
  const [foto, setFoto] = useState(() => (inicial.imageId ? Math.max(0, p.images.findIndex((f) => f.id === inicial.imageId)) : 0));
  const [estado, anadir, ocupado] = useActionState(anadirALaCesta.bind(null, tiendaId), { ok: false, mensaje: "", vez: 0 } satisfies EstadoDeAnadir);

  // Al añadir algo se avisa a quien anima la cesta (el salto del icono, la cesta de al lado) y, si la tienda lo quiere, el propio
  // botón lo confirma un momento con un visto.
  const [recien, setRecien] = useState(false);
  useEffect(() => {
    if (!estado.ok || estado.vez === 0) return;
    window.dispatchEvent(new CustomEvent(ANADIDO));
    setRecien(true);
    const r = window.setTimeout(() => setRecien(false), 1800);
    return () => window.clearTimeout(r);
  }, [estado]);
  const hecho = recien && confirma && !ocupado;

  // La variante que corresponde a lo elegido. Si una opción no existe con las demás (no hay «L» en negro), no hay variante.
  const variante = useMemo(() => p.variants.find((v) => p.options.every((o) => v.options[o.name] === elegidas[o.name])) ?? null, [p, elegidas]);
  const existe = (nombre: string, valor: string) => p.variants.some((v) => v.options[nombre] === valor && p.options.every((o) => o.name === nombre || v.options[o.name] === elegidas[o.name]));
  const quedan = (nombre: string, valor: string) => p.variants.some((v) => v.available && v.options[nombre] === valor && p.options.every((o) => o.name === nombre || v.options[o.name] === elegidas[o.name]));
  function elegir(nombre: string, valor: string) {
    const nuevas = { ...elegidas, [nombre]: valor };
    setElegidas(nuevas);
    const v = p.variants.find((x) => p.options.every((o) => x.options[o.name] === nuevas[o.name]));
    const i = v?.imageId ? p.images.findIndex((f) => f.id === v.imageId) : -1;
    if (i >= 0) setFoto(i);
  }
  const grande = p.images[foto] ?? null;

  return (
    <div className="ficha">
      <div className="galeria">
        {grande ? (
          <div className="foto" style={{ aspectRatio: "4 / 5" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={grande.url} alt={grande.alt ?? p.title} width={grande.width ?? undefined} height={grande.height ?? undefined} fetchPriority="high" />
          </div>
        ) : <div className="foto sin-foto" style={{ aspectRatio: "4 / 5" }} role="img" aria-label={u("{nombre}, sin foto", { nombre: p.title })}><span>{p.title}</span></div>}
        {p.images.length > 1 ? (
          <div className="miniaturas" role="group" aria-label={u("Fotos")}>
            {p.images.map((f, i) => (
              <button key={f.id} type="button" className={i === foto ? "activa" : ""} aria-pressed={i === foto} aria-label={u("Foto {n} de {total}", { n: i + 1, total: p.images.length })} onClick={() => setFoto(i)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt="" width={f.width ?? undefined} height={f.height ?? undefined} loading="lazy" />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="info">
        {p.categories[0] ? <a className="versalitas apagado" href={`${base}/coleccion/${p.categories[0].slug}`}>{p.categories[0].name}</a> : null}
        <h1 className="serif">{p.title}</h1>
        <div className="precio num" aria-live="polite">
          {variante ? <>{euros(variante.price, p.currency)}{variante.compareAtPrice ? <s className="antes"><span className="oculto">{u("Antes:")} </span>{euros(variante.compareAtPrice, p.currency)}</s> : null}</> : u("Esa combinación no existe")}
        </div>
        <p className="impuestos">{u("Impuestos incluidos.")}</p>

        <form action={anadir}>
          <input type="hidden" name="variante" value={variante?.id ?? ""} />
          {p.options.map((o) => (
            <fieldset key={o.name} className="opcion">
              <legend className="etq">{o.name}: <b>{elegidas[o.name]}</b></legend>
              <div className="valores">
                {o.values.map((valor) => (
                  <button key={valor} type="button" className={`valor${quedan(o.name, valor) ? "" : " sin"}`} aria-pressed={elegidas[o.name] === valor}
                    disabled={!existe(o.name, valor)} onClick={() => elegir(o.name, valor)}>
                    {valor}<span className="oculto">{quedan(o.name, valor) ? "" : ` ${u("(agotado)")}`}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          {variante?.lowStock ? <p className="pocas">{u("Quedan pocas unidades.")}</p> : null}
          <button className={`boton ancho${hecho ? " hecho" : ""}`} type="submit" disabled={!variante || !variante.available || ocupado}>
            {!variante ? u("Elige otra combinación") : !variante.available ? u("Agotado") : ocupado ? u("Añadiendo…") : hecho ? <><Icono n="ok" tam={18} />{u("Añadido")}</> : `${u("Añadir a la cesta")} · ${euros(variante.price, p.currency)}`}
          </button>
          <div className="resultado" role="status" aria-live="polite" key={estado.vez}>
            {estado.mensaje ? (
              <p className={estado.ok ? "bien" : "mal"}>
                <Icono n={estado.ok ? "ok" : "aviso"} tam={18} />{estado.mensaje}
                {estado.ok ? <a className="subrayado" href={`${base}/cesta`}>{u("Ver la cesta")}</a> : null}
              </p>
            ) : null}
          </div>
        </form>

        {garantias.length ? <div className="garantias">{garantias.map((g, i) => <span key={g}><Icono n={i === 0 ? "camion" : "pago"} tam={18} />{g}</span>)}</div> : null}
        {p.bundle?.length ? (
          <details open className="lleva">
            <summary>{u("Lo que lleva")} <Icono n="abajo" tam={16} /></summary>
            <ul>{p.bundle.map((x) => <li key={x.title}><span className="num">{x.quantity} ×</span> {x.title}</li>)}</ul>
          </details>
        ) : null}
        {p.description ? (
          <details open>
            <summary>{u("Descripción")} <Icono n="abajo" tam={16} /></summary>
            {p.description.split(/\n{2,}/).map((parrafo, i) => <p key={i}>{parrafo}</p>)}
          </details>
        ) : null}
        {p.vendor ? <details><summary>{u("Quién lo hace")} <Icono n="abajo" tam={16} /></summary><p>{p.vendor}</p></details> : null}
      </div>
    </div>
  );
}
