"use client";
// El formulario para hacer el pedido: a quién, adónde, cómo llega y cómo se paga, con el total a la vista.
// Las formas de envío se piden de nuevo al cambiar de país. Todo lo escrito se conserva si algo falla.
import { useActionState, useEffect, useMemo, useState } from "react";
import { formasDeEnvio, hacerPedido, type EstadoDePago } from "../../app/[tienda]/acciones";
import type { Cesta, FormaDeEnvio, Tienda } from "../../lib/api";
import { n } from "../../lib/marcar";
import { Icono } from "../Iconos";
import { useFormato, useU } from "./textos";

type Campos = Record<"correo" | "nombre" | "direccion" | "direccion2" | "postal" | "ciudad" | "provincia" | "pais" | "telefono" | "razon" | "nif" | "nota", string>;
/** Qué campo del formulario corresponde a cada dato que señala la API. */
const DE_LA_API: Record<string, keyof Campos | "envio" | "pago" | "paisBanco"> = {
  email: "correo", phone: "telefono", name: "nombre", line1: "direccion", line2: "direccion2", postalCode: "postal", city: "ciudad", region: "provincia", country: "pais",
  company: "razon", taxId: "nif", shippingMethodId: "envio", paymentMethodId: "pago", customerNote: "nota", shippingAddress: "direccion", billingAddress: "direccion",
  payerCountry: "paisBanco",
};
/** Lo que se le explica a quien compra de cada forma de pago. */
const EXPLICACION: Record<string, string> = {
  transferencia: n("Al terminar te damos los datos para la transferencia."),
  contra_reembolso: n("Pagas al recibir el paquete."),
  stripe: n("Al terminar pagas con tu tarjeta en una página segura. No vemos ni guardamos sus números."),
  redsys: n("Al terminar pagas con tu tarjeta en la página segura de tu banco. No vemos ni guardamos sus números."),
  gocardless: n("Al terminar eliges tu banco y autorizas el pago desde su app o su web."),
};
const campoDe = (field: string) => DE_LA_API[field.split(".").at(-1)!] ?? DE_LA_API[field.split(".")[0]!] ?? null;

export function Pago({ t, cesta, base, formasIniciales, cliente }: { t: Tienda; cesta: Cesta; base: string; formasIniciales: FormaDeEnvio[]; cliente?: { correo: string; nombre: string; telefono: string } | null }) {
  const u = useU(), { euros, nombreDePais, plazo } = useFormato();
  const seEnvia = cesta.requiresShipping;
  const paises = t.shipsTo.length ? t.shipsTo : [t.country];
  const [v, setV] = useState<Campos>({ correo: cliente?.correo ?? "", nombre: cliente?.nombre ?? "", direccion: "", direccion2: "", postal: "", ciudad: "", provincia: "", pais: paises.includes(t.country) ? t.country : paises[0]!, telefono: cliente?.telefono ?? "", razon: "", nif: "", nota: "" });
  const [empresa, setEmpresa] = useState(false);
  const [novedades, setNovedades] = useState(false);
  const [formas, setFormas] = useState<FormaDeEnvio[]>(formasIniciales);
  const [envio, setEnvio] = useState(formasIniciales[0]?.id ?? "");
  const [cargando, setCargando] = useState(false);
  const pagos = t.paymentMethods.filter((f) => seEnvia || f.provider !== "contra_reembolso");
  const [pago, setPago] = useState(pagos[0]?.id ?? "");
  const [paisBanco, setPaisBanco] = useState("");
  const [repetir] = useState(() => crypto.randomUUID()); // la misma clave en cada intento: si se pulsa dos veces, sale un solo pedido
  const [estado, enviar, ocupado] = useActionState(hacerPedido.bind(null, t.id), { problema: null, totalNuevo: null, vez: 0 } satisfies EstadoDePago);

  async function cambiarPais(pais: string) {
    setV((x) => ({ ...x, pais }));
    if (!seEnvia) return;
    setCargando(true);
    const nuevas = await formasDeEnvio(t.id, pais);
    setFormas(nuevas); setEnvio(nuevas[0]?.id ?? ""); setCargando(false);
  }
  const forma = formas.find((f) => f.id === envio) ?? null;
  // La tarjeta regalo puesta en la cesta paga lo que alcance (todo menos otras tarjetas regalo que se estén comprando). Si lo paga
  // todo, no hace falta forma de pago (ni se cobra el recargo del contra reembolso).
  const tarjeta = cesta.giftCard && !cesta.giftCard.problem ? cesta.giftCard : null;
  const centimos = (x: string | number | undefined) => Math.round(Number(x ?? 0) * 100);
  const sinRecargo = centimos(cesta.total ?? cesta.subtotal) + (seEnvia && forma ? centimos(forma.price) : 0);
  const paga = (de: number) => (tarjeta ? Math.min(centimos(tarjeta.balance), Math.max(0, de - centimos(tarjeta.notCovered))) : 0);
  const todoConTarjeta = Boolean(tarjeta) && paga(sinRecargo) >= sinRecargo && (!seEnvia || Boolean(forma));
  const metodo = todoConTarjeta ? null : pagos.find((f) => f.id === pago) ?? null;
  const recargo = seEnvia && metodo?.surcharge ? Number(metodo.surcharge) : 0;
  const total = useMemo(() => ((sinRecargo + Math.round(recargo * 100)) / 100).toFixed(2), [sinRecargo, recargo]);
  const cubre = paga(centimos(total)), falta = ((centimos(total) - cubre) / 100).toFixed(2);
  const errores = new Map<string, string>();
  for (const e of estado.problema?.errors ?? []) { const c = campoDe(e.field); if (c && !errores.has(c)) errores.set(c, e.message); }
  const general = estado.problema && (!estado.problema.errors?.length || estado.problema.code === "compra.total_cambiado" || [...(estado.problema.errors ?? [])].some((e) => e.field.startsWith("items.") || e.field === "coupon" || e.field === "giftCard")) ? estado.problema : null;
  // Tras un error, el foco va al primer campo señalado, para que se vea qué hay que corregir.
  useEffect(() => { if (estado.vez && errores.size) document.getElementById([...errores.keys()][0]!)?.focus(); }, [estado.vez]); // eslint-disable-line react-hooks/exhaustive-deps

  const entrada = (id: keyof Campos, etiqueta: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}{extra.required ? null : <span className="opcional"> {u("(opcional)")}</span>}</label>
      <input id={id} name={id} value={v[id]} onChange={(e) => setV((x) => ({ ...x, [id]: e.target.value }))} aria-invalid={errores.has(id) || undefined} aria-describedby={errores.has(id) ? `${id}-error` : undefined} {...extra} />
      {errores.has(id) ? <p className="error" id={`${id}-error`}>{errores.get(id)}</p> : null}
    </div>
  );
  const pideDireccion = seEnvia || empresa;
  // El pago desde el banco solo sirve con bancos de algunos países: con dirección, se mira su país; sin ella, se pregunta.
  const sinPais = (f: (typeof pagos)[number]) => Boolean(f.countries && pideDireccion && !f.countries.includes(v.pais));
  const pidePaisDelBanco = Boolean(metodo?.countries && !pideDireccion);
  const listo = (!seEnvia || Boolean(forma)) && !cesta.giftCard?.problem && (todoConTarjeta || (Boolean(metodo) && !(metodo && sinPais(metodo)) && (!pidePaisDelBanco || Boolean(paisBanco))));

  return (
    <form action={enviar} className="pago" noValidate>
      <input type="hidden" name="seEnvia" value={seEnvia ? "si" : "no"} />
      <input type="hidden" name="empresa" value={empresa ? "si" : "no"} />
      <input type="hidden" name="novedades" value={novedades ? "si" : "no"} />
      <input type="hidden" name="envio" value={envio} />
      <input type="hidden" name="pago" value={todoConTarjeta ? "" : pago} />
      {tarjeta ? <input type="hidden" name="falta" value={falta} /> : null}
      <input type="hidden" name="paisBanco" value={pidePaisDelBanco ? paisBanco : ""} />
      <input type="hidden" name="total" value={estado.totalNuevo ?? total} />
      <input type="hidden" name="repetir" value={repetir} />
      <div className="pasos">
        <section aria-labelledby="t-contacto">
          <h2 className="serif" id="t-contacto">{u("Tus datos")}</h2>
          {entrada("correo", u("Correo electrónico"), { type: "email", autoComplete: "email", inputMode: "email", required: true, maxLength: 254 })}
          <p className="ayuda">{u("Te mandamos ahí la confirmación y el enlace para seguir tu pedido.")}</p>
          {entrada("telefono", u("Teléfono"), { type: "tel", autoComplete: "tel", inputMode: "tel", maxLength: 30 })}
        </section>

        {pideDireccion || !seEnvia ? (
          <section aria-labelledby="t-direccion">
            <h2 className="serif" id="t-direccion">{seEnvia ? u("Adónde lo enviamos") : u("Factura")}</h2>
            {!seEnvia ? <label className="casilla marca-casilla"><input type="checkbox" checked={empresa} onChange={(e) => setEmpresa(e.target.checked)} />{u("Quiero factura a nombre de una empresa o con mi NIF")}</label> : null}
            {pideDireccion ? <>
              {entrada("nombre", u("Nombre y apellidos"), { autoComplete: "name", required: true, maxLength: 160 })}
              {entrada("direccion", u("Dirección"), { autoComplete: "address-line1", required: true, maxLength: 200 })}
              {entrada("direccion2", u("Piso, puerta, escalera"), { autoComplete: "address-line2", maxLength: 200 })}
              <div className="par">
                {entrada("postal", u("Código postal"), { autoComplete: "postal-code", inputMode: "numeric", required: true, maxLength: 12 })}
                {entrada("ciudad", u("Ciudad"), { autoComplete: "address-level2", required: true, maxLength: 120 })}
              </div>
              <div className="par">
                {entrada("provincia", u("Provincia"), { autoComplete: "address-level1", maxLength: 120 })}
                <div className="campo">
                  <label htmlFor="pais">{u("País")}</label>
                  <select id="pais" name="pais" value={v.pais} onChange={(e) => void cambiarPais(e.target.value)} autoComplete="country">
                    {paises.map((p) => <option key={p} value={p}>{nombreDePais(p)}</option>)}
                  </select>
                </div>
              </div>
              {seEnvia ? <label className="casilla marca-casilla"><input type="checkbox" checked={empresa} onChange={(e) => setEmpresa(e.target.checked)} />{u("Quiero factura a nombre de una empresa o con mi NIF")}</label> : null}
              {empresa ? <div className="par">{entrada("razon", u("Empresa"), { autoComplete: "organization", maxLength: 160 })}{entrada("nif", "NIF", { maxLength: 20, autoCapitalize: "characters" })}</div> : null}
            </> : null}
          </section>
        ) : null}

        {seEnvia ? (
          <section aria-labelledby="t-envio">
            <h2 className="serif" id="t-envio">{u("Cómo te llega")}</h2>
            {cargando ? <p className="ayuda">{u("Buscando las formas de envío…")}</p> : formas.length ? (
              <div className="opciones" role="radiogroup" aria-labelledby="t-envio">
                {formas.map((f) => (
                  <label key={f.id} className="casilla opcion-radio">
                    <input type="radio" name="forma-envio" checked={envio === f.id} onChange={() => setEnvio(f.id)} />
                    <span><b>{f.name}</b>{plazo(f.minDays, f.maxDays) ? <span className="det">{u("Llega {cuando}", { cuando: plazo(f.minDays, f.maxDays)! })}</span> : null}</span>
                    <span className="num">{f.free ? u("Gratis") : euros(f.price, t.currency)}</span>
                  </label>
                ))}
              </div>
            ) : <p className="problema"><Icono n="aviso" tam={16} />{u("No enviamos a {pais} lo que llevas en la cesta.", { pais: nombreDePais(v.pais) })}</p>}
            {errores.has("envio") ? <p className="error">{errores.get("envio")}</p> : null}
          </section>
        ) : null}

        <section aria-labelledby="t-pago">
          <h2 className="serif" id="t-pago">{u("Cómo pagas")}</h2>
          {tarjeta ? <p className={todoConTarjeta ? "bien-pago" : "ayuda"}>{todoConTarjeta ? <Icono n="ok" tam={16} /> : null}{todoConTarjeta ? u("Tu tarjeta regalo (····{cifras}) paga todo el pedido: no hace falta nada más.", { cifras: tarjeta.last4 })
            : u("Tu tarjeta regalo (····{cifras}) paga {paga}. Elige cómo pagar los {falta} que faltan.", { cifras: tarjeta.last4, paga: euros((cubre / 100).toFixed(2), t.currency), falta: euros(falta, t.currency) })}</p> : null}
          <div className="opciones" role="radiogroup" aria-labelledby="t-pago" hidden={todoConTarjeta}>
            {pagos.map((f) => (
              <label key={f.id} className={`casilla opcion-radio${sinPais(f) ? " apagada" : ""}`}>
                <input type="radio" name="forma-pago" checked={pago === f.id} onChange={() => setPago(f.id)} disabled={sinPais(f)} />
                <span><b>{f.name}</b><span className="det">{sinPais(f) ? u("No está disponible con bancos de {pais}.", { pais: nombreDePais(v.pais) }) : EXPLICACION[f.provider] ? u(EXPLICACION[f.provider]!) : ""}
                  {f.countries && !sinPais(f) ? ` ${u("Con bancos de {paises}.", { paises: f.countries.map(nombreDePais).join(", ") })}` : ""}</span></span>
                <span className="num">{f.surcharge ? `+ ${euros(f.surcharge, t.currency)}` : ""}</span>
              </label>
            ))}
          </div>
          {errores.has("pago") ? <p className="error">{errores.get("pago")}</p> : null}
          {pidePaisDelBanco ? (
            <div className="campo">
              <label htmlFor="paisBanco">{u("País de tu banco")}</label>
              <select id="paisBanco" value={paisBanco} onChange={(e) => setPaisBanco(e.target.value)} aria-invalid={errores.has("paisBanco") || undefined} aria-describedby={errores.has("paisBanco") ? "paisBanco-error" : undefined}>
                <option value="">{u("Elige el país")}</option>
                {metodo!.countries!.map((p) => <option key={p} value={p}>{nombreDePais(p)}</option>)}
              </select>
              {errores.has("paisBanco") ? <p className="error" id="paisBanco-error">{errores.get("paisBanco")}</p> : null}
            </div>
          ) : null}
          <div className="campo">
            <label htmlFor="nota">{u("Algo que debamos saber")} <span className="opcional">{u("(opcional)")}</span></label>
            <textarea id="nota" name="nota" rows={3} maxLength={1000} value={v.nota} onChange={(e) => setV((x) => ({ ...x, nota: e.target.value }))} />
          </div>
          <label className="casilla marca-casilla"><input type="checkbox" checked={novedades} onChange={(e) => setNovedades(e.target.checked)} />{u("Quiero recibir por correo las novedades de {tienda}", { tienda: t.name })}</label>
        </section>
      </div>

      <aside className="resumen" aria-labelledby="t-resumen">
        <h2 className="serif" id="t-resumen">{u("Tu pedido")}</h2>
        <ul className="mini-lineas">
          {cesta.items.filter((l) => !l.problem).map((l) => <li key={l.id}><span>{l.quantity} × {l.title}{l.variantTitle ? ` · ${l.variantTitle}` : ""}</span><span className="num">{euros(l.total, cesta.currency)}</span></li>)}
        </ul>
        <dl>
          <dt>{u("Subtotal")}</dt><dd className="num">{euros(cesta.subtotal, cesta.currency)}</dd>
          {cesta.discount && Number(cesta.discountTotal) > 0 ? <><dt>{u("Descuento")}{cesta.discount.code ? ` (${cesta.discount.code})` : `: ${cesta.discount.name}`}</dt><dd className="num rebaja">−{euros(cesta.discountTotal!, cesta.currency)}</dd></> : null}
          {seEnvia ? <><dt>{u("Envío")}</dt><dd className="num">{forma ? (forma.free && !recargo ? u("Gratis") : euros((Number(forma.price) + recargo).toFixed(2), t.currency)) : "—"}</dd></> : null}
          <dt className="total">{u("Total")}</dt><dd className="total num">{euros(estado.totalNuevo ?? total, t.currency)}</dd>
          {tarjeta && cubre > 0 ? <><dt>{u("Tarjeta regalo")} (····{tarjeta.last4})</dt><dd className="num rebaja">−{euros((cubre / 100).toFixed(2), t.currency)}</dd>
            <dt className="total">{u("A pagar")}</dt><dd className="total num">{euros(falta, t.currency)}</dd></> : null}
        </dl>
        <p className="nota">{u("Impuestos incluidos.")}</p>
        {cesta.giftCard?.problem ? <p className="problema"><Icono n="aviso" tam={16} />{cesta.giftCard.problem}. <a className="subrayado" href={`${base}/cesta`}>{u("Quítala en la cesta para seguir.")}</a></p> : null}
        <div role="alert">
          {general ? <p className="problema"><Icono n="aviso" tam={16} />{general.code === "compra.total_cambiado" && general.errors?.[0]?.field === "expectedDue" ? u("El saldo de tu tarjeta regalo ha cambiado: ahora te quedan {importe} por pagar. Si te parece bien, confirma otra vez.", { importe: euros(falta, t.currency) })
            : general.code === "compra.total_cambiado" ? u("El total ha cambiado: ahora son {importe}. Si te parece bien, confirma otra vez.", { importe: euros(estado.totalNuevo ?? total, t.currency) }) : general.errors?.[0]?.message ?? `${general.title}. ${general.detail ?? ""}`}</p> : null}
          {general && general.errors?.some((e) => e.field.startsWith("items.")) ? <a className="subrayado" href={`${base}/cesta`}>{u("Revisar la cesta")}</a> : null}
        </div>
        <button className="boton ancho comprar" type="submit" disabled={ocupado || !listo}>{ocupado ? (metodo?.online ? u("Abriendo la página de pago…") : u("Haciendo el pedido…")) : u("Pedido con obligación de pago")}</button>
        {metodo?.online ? <p className="nota">{metodo.provider === "gocardless" ? u("Después pagas en la página segura de GoCardless y de tu banco.") : metodo.provider === "redsys" ? u("Después pagas en la página segura de tu banco.") : u("Después pagas en la página segura de Stripe.")}</p> : null}
        <p className="nota legal">{u("Usamos tus datos para preparar, enviar y cobrar tu pedido.")}</p>
        <div className="enlaces-legales"><a href={`${base}/privacidad`}>{u("Privacidad")}</a><a href={`${base}/aviso-legal`}>{u("Aviso legal")}</a></div>
      </aside>
    </form>
  );
}
